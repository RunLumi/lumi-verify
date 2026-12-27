import {spawn,spawnSync} from 'node:child_process';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,realpathSync,rmSync,symlinkSync,writeFileSync,lstatSync} from 'node:fs';
import {dirname,join,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {hash} from '../git.mjs';

const reporter=new URL('./reporter.mjs',import.meta.url).href;
const probe=fileURLToPath(new URL('./probe.mjs',import.meta.url));
const windows=process.platform==='win32';
const maxBytes=4*1024*1024;

function launch(cwd,args,input,timeout){
  return new Promise(resolveRun=>{
    const env={PATH:process.env.PATH,HOME:cwd,USERPROFILE:cwd,TMP:cwd,TEMP:cwd,TMPDIR:cwd,CI:'1',NO_COLOR:'1'};
    if(windows)env.SystemRoot=process.env.SystemRoot;
    const child=spawn(process.execPath,args,{cwd,env,windowsHide:true,detached:!windows,stdio:['pipe','pipe','pipe']});
    let reason,size=0;
    const chunks=[];
    function stop(message){
      if(reason)return;
      reason=message;
      if(!child.pid)return;
      try{
        if(windows)spawnSync(join(env.SystemRoot,'System32','taskkill.exe'),['/pid',String(child.pid),'/t','/f'],{timeout:3000,windowsHide:true,stdio:'ignore'});
        else process.kill(-child.pid,'SIGKILL');
      }catch{/* child may already have exited */}
      child.kill('SIGKILL');
      child.stdout.destroy();
      child.stderr.destroy();
    }
    const timer=setTimeout(()=>stop('timeout'),timeout);
    child.stdin.on('error',()=>{});
    child.stdin.end(input);
    child.on('error',()=>stop('spawn-error'));
    for(const stream of [child.stdout,child.stderr])stream.on('data',buf=>{
      size+=buf.length;
      if(size>maxBytes)stop('output-limit');
      else if(stream===child.stdout)chunks.push(buf);
    });
    child.on('close',(code,signal)=>{
      clearTimeout(timer);
      resolveRun({code,reason:reason??(signal?'signal':null),text:Buffer.concat(chunks).toString('utf8')});
    });
  });
}

function vitestRows(cwd,file,exit){
  const stat=lstatSync(file);
  if(!stat.isFile()||stat.size>maxBytes)throw Error('missing-report');
  const json=JSON.parse(readFileSync(file,'utf8'));
  if(json.success!==(exit===0)||json.numFailedTestSuites&&!json.numFailedTests||json.unhandledErrors?.length)
    throw Error('incomplete-report');
  const rows=[];
  for(const suite of json.testResults){
    const name=relative(cwd,suite.name).replaceAll('\\','/');
    if(!suite.assertionResults?.length)throw Error('empty-suite');
    for(const t of suite.assertionResults){
      const status=['skipped','pending','todo'].includes(t.status)?'skip':t.status==='passed'?'pass':t.status==='failed'&&
        t.failureMessages?.length&&t.failureMessages.every(x=>/^AssertionError\b/.test(x))?'assertion':'error';
      rows.push([name,t.fullName,status]);
    }
  }
  if(rows.length!==json.numTotalTests||rows.filter(x=>x[2]==='assertion'||x[2]==='error').length!==json.numFailedTests)
    throw Error('inconsistent-report');
  return rows;
}

export function inventory(rows,exit,proposal){
  if(!rows.length)return {reason:'no-tests'};
  if(rows.some(([file,name,status])=>typeof file!=='string'||!file||typeof name!=='string'||!name||!['pass','assertion','skip'].includes(status)))
    return {reason:'nonassertion-or-runner-failure'};
  const failures=rows.filter(r=>r[2]==='assertion');
  if(exit!==(failures.length?1:0))return {reason:'inconsistent-exit'};
  const original=rows.filter(r=>r[0]!==proposal);
  const generated=rows.filter(r=>r[0]===proposal);
  const skipped=original.filter(r=>r[2]==='skip');
  if(skipped.length===original.length||generated.some(r=>r[2]==='skip'))return {reason:'no-original-tests'};
  const key=([file,name])=>JSON.stringify([file,name]);
  return {count:original.length-skipped.length,skipped:skipped.length,signature:hash(JSON.stringify([original.map(key).sort(),skipped.map(key).sort()])),
    failures:failures.map(key).sort(),generated:generated.map(r=>r[1]).sort(),
    killedBy:generated.filter(r=>r[2]==='assertion').map(r=>r[1]).sort()};
}

export function mutateBytes(data,site){
  const s=data.toString('utf8');
  if(s.slice(site.offset,site.offset+site.from.length)!==site.from)throw Error('Stale site');
  return s.slice(0,site.offset)+site.to+s.slice(site.offset+site.from.length);
}

export function executor(root,temp,runner,deadline){
  const modules=join(root,'node_modules');
  const deps=existsSync(modules)?realpathSync(modules):null;
  const vitest=join(modules,'vitest','vitest.mjs');
  if(runner.name==='vitest'&&!existsSync(vitest))throw Error('Missing local Vitest. Prepare project dependencies first.');
  if(runner.name==='vitest'){
    const pkg=JSON.parse(readFileSync(join(modules,'vitest','package.json'),'utf8'));
    if(pkg.name!=='vitest'||!/^\d+\.\d+\.\d+$/.test(pkg.version))throw Error('Expected a local Vitest release');
    runner.version=pkg.version;
  }
  const stats={suites:0,probes:0};
  async function run(tree,{site,source,query}={}){
    if(Date.now()>=deadline)return {reason:'budget'};
    const cwd=mkdtempSync(join(temp,'run-'));
    try{
      for(const [path,{data,mode}] of tree){
        const dest=join(cwd,path);
        mkdirSync(dirname(dest),{recursive:true});
        writeFileSync(dest,site?.path===path?mutateBytes(data,site):data,{mode,flag:'wx'});
      }
      if(deps)symlinkSync(deps,join(cwd,'node_modules'),windows?'junction':'dir');
      if(source){
        const path=join(cwd,runner.proposal);
        mkdirSync(dirname(path),{recursive:true});
        writeFileSync(path,source,{flag:'wx',mode:0o600});
      }
      if(Date.now()>=deadline)return {reason:'budget'};
      const json=join(cwd,'.lumi-vitest.json');
      if(existsSync(json))throw Error('Reserved report path already exists');
      const args=query?[probe]:runner.name==='node'?['--test','--test-concurrency=2','--test-reporter='+reporter,
        ...(runner.explicit.length?[...runner.explicit,...(source?[runner.proposal]:[])]:[])]:
        [vitest,'run','--reporter=json','--outputFile='+json,'--maxWorkers=2','--no-cache'];
      stats[query?'probes':'suites']++;
      const r=await launch(cwd,args,query?JSON.stringify(query):'',Math.max(1,Math.min(query?4000:30000,deadline-Date.now())));
      if(r.reason)return {reason:r.reason};
      if(![0,1].includes(r.code))return {reason:'runner-error'};
      try{
        if(query)return r.code===0?JSON.parse(r.text):{reason:'probe-error'};
        const rows=runner.name==='vitest'?vitestRows(cwd,json,r.code):
          r.text.trim().split('\n').filter(Boolean).map(line=>JSON.parse(line)).filter(([file,name,status,line,column])=>
            !(status==='pass'&&line===1&&column===1&&name.replaceAll('\\','/')===file));
        return inventory(rows,r.code,runner.proposal);
      }catch{return {reason:'missing-or-invalid-report'};}
    }finally{rmSync(cwd,{recursive:true,force:true,maxRetries:3});}
  }
  return {run,stats};
}
