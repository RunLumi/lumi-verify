import {spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,realpathSync,rmSync,lstatSync} from 'node:fs';
import {join,dirname,resolve} from 'node:path';
import {parseArgs} from 'node:util';
import {git,hash,commit,filePatch,snapshot} from './git.mjs';
import {maskJavaScriptNonCode} from './js-literals.mjs';
import {inside} from './trust-path.mjs';

const suite=/^src\/(?:[\w.-]+\/)*[\w.-]+\.(?:test|spec)\.[cm]?[jt]sx?$/;
const safe=p=>typeof p==='string'&&!p.split('/').some(x=>!x||x==='.'||x==='..');
export function recover(patch,source){
  const lines=source.split('\n'),blocks=[],titleLines=[];
  for(const h of patch.split(/^@@ /m).slice(1)){
    const match=/^-\d+(?:,(\d+))? \+(\d+),0 @@[^\n]*\n/.exec(h);
    if(!match)continue;
    const removed=h.slice(match[0].length).split('\n').slice(0,Number(match[1]??1));
    if(removed.length!==Number(match[1]??1)||removed.some(s=>!s.startsWith('-')))continue;
    const body=removed.map(s=>s.slice(1));
    const start=Number.parseInt(h.slice(1),10);
    const names=body.flatMap((s,i)=>{
      const m=/^\s*(?:it|test)\(\s*(['"])([^'"\r\n]{1,220})\1\s*,/.exec(s);
      if(m)titleLines.push(start+i);
      return m?[m[2]]:[];
    });
    if(!names.length)continue;
    if(+match[2]>lines.length||removed.length>2000)throw Error('Unsupported deletion range');
    blocks.push({after:+match[2],body,names});
  }
  for(const b of [...blocks].reverse())lines.splice(b.after,0,...b.body);
  return {restored:lines.join('\n'),names:blocks.flatMap(b=>b.names),titleLines};
}

// A literal expectation can change while the title and assertion count stay
// constant. Restrict substitution to a whole, single-line case with only the
// expected primitive changed. Never replace a test file or mix this with
// deletion replay. Confirmed repairs still require the deletion protocol.
const primitive=/^(\s*(?:it|test)\(\s*(['"])([^'"\\\r\n]{1,220})\2\s*,\s*\(\s*\)\s*=>\s*expect\([\w.$]+(?:\([\w$., -]*\))?\)\.toBe\(\s*)(true|false|null|-?\d{1,16})(\s*\)\s*\)\s*;?\s*)$/;
export function restoration(patch,after,readBefore){
  const deleted=recover(patch,after);
  if(deleted.names.length||!patch.includes('.toBe('))return deleted;
  const edits=[];
  for(const h of patch.split(/^@@ /m).slice(1)){
    const pair=/^-(\d+) \+(\d+) @@[^\n]*\n-([^\n]{1,1024})\n\+([^\n]{1,1024})\n/.exec(h);
    if(!pair)continue;
    const a=primitive.exec(pair[3]),b=primitive.exec(pair[4]);
    if(a&&b&&a[1]===b[1]&&a[5]===b[5]&&a[4]!==b[4])
      edits.push({old:+pair[1],current:+pair[2],from:pair[3],to:pair[4],name:a[3]});
  }
  if(!edits.length||edits.length>10)return deleted;
  const before=readBefore();
  if(typeof before!=='string'||before.length>2*1024*1024||after.length>2*1024*1024)return deleted;
  const base=before.split('\n'),lines=after.split('\n');
  const left=maskJavaScriptNonCode(before).split('\n'),right=maskJavaScriptNonCode(after).split('\n');
  const visible=line=>/^\s*(?:it|test)\(/.test(line);
  for(const edit of edits){
    const {old,current,from,to,name}=edit;
    if(base[old-1]!==from||lines[current-1]!==to||!visible(left[old-1])||!visible(right[current-1])||
       [before,after].some(s=>s.indexOf(name)!==s.lastIndexOf(name)))return deleted;
    lines[current-1]=from;
  }
  return {restored:lines.join('\n'),names:edits.map(e=>e.name),titleLines:edits.map(e=>e.old),edited:true};
}

// Stricter than explicit discovery. Avoid recommending a whole-suite
// replay if a title still exists, repeats, or is inside a comment or string.
export function replayCandidate(path,patch,read){
  if(!suite.test(path)||!safe(path)||(!patch.includes('.toBe(')&&!/^@@ -\d+(?:,\d+)? \+\d+,0 @@/m.test(patch)))return null;
  const after=read('head'),before=read('base');
  if([before,after].some(s=>typeof s!=='string'||s.length>2*1024*1024))return null;
  let candidate;
  try{candidate=restoration(patch,after,()=>before);}catch{return null;}
  const {names,titleLines}=candidate;
  if(!names.length||names.length>10||new Set(names).size!==names.length)return null;
  if(candidate.edited)return {path,lines:titleLines,edited:true};
  const code=maskJavaScriptNonCode(before).split('\n');
  if(titleLines.some(n=>!/^\s*(?:it|test)\s*\(/.test(code[n-1]??'')))return null;
  if(names.some(name=>after.includes(name)||before.indexOf(name)!==before.lastIndexOf(name)))return null;
  return {path,lines:titleLines};
}

export function scan(cwd,base,head){
  const snap=snapshot(cwd,{mode:'range',base,head});
  const candidates=[];
  for(const {path,status} of snap.changes){
    if(status!=='M'||!suite.test(path)||!safe(path))continue;
    const source=git(cwd,['show',snap.headSha+':'+path]);
    const {names,restored,edited}=restoration(filePatch(cwd,snap,path),source,()=>git(cwd,['show',snap.baseSha+':'+path]));
    if(names.length)candidates.push({path,names,restoredSha256:hash(restored),...(edited?{edited:true}:{})});
  }
  return {kind:'behavior-scan',schemaVersion:1,base:snap.baseSha,head:snap.headSha,candidates,
    verdict:candidates.length?'review':'inconclusive',scope:'Deleted literal it/test cases or simple single-line .toBe edits in modified src test files. No code executed.'};
}

function file(path,max=1_000_000){
  const s=lstatSync(path);
  if(!s.isFile()||s.size>max)throw Error('Invalid input file');
  return readFileSync(path);
}
function sourceTree(cwd,sha){
  const entries=git(cwd,['ls-tree','-rz',sha,'--','src']).split('\0').filter(Boolean);
  if(!entries.length||entries.length>3000)throw Error('Unsupported tree size');
  const files=entries.map(entry=>{
    const m=/^100(?:644|755) blob ([0-9a-f]{40,64})\t(src\/[A-Za-z0-9_@.+/-]+)$/.exec(entry);
    if(!m||!safe(m[2]))throw Error('Only plain src files supported');
    return m;
  });
  const proc=spawnSync('git',['cat-file','--batch'],{cwd,input:files.map(m=>m[1]+'\n').join(''),
    env:{PATH:process.env.PATH,GIT_NO_REPLACE_OBJECTS:'1',GIT_NO_LAZY_FETCH:'1'},timeout:20000,maxBuffer:32*1024*1024});
  if(proc.status!==0||proc.error)throw Error('Unable to materialize source');
  let offset=0;
  const buf=proc.stdout;
  return new Map(files.map(([,oid,path])=>{
    const end=buf.indexOf(10,offset);
    const [id,type,size]=buf.toString('ascii',offset,end).split(' ');
    if(id!==oid||type!=='blob'||!/^\d+$/.test(size)||end+1+Number(size)>=buf.length)throw Error('Invalid object');
    offset=end+2+Number(size);
    return [path,buf.subarray(end+1,offset-1)];
  }));
}

export function interpret(report,exit,selected){
  const suite=report?.testResults?.[0],all=suite?.assertionResults;
  if(!Array.isArray(all)||all.length!==report.numTotalTests)throw Error('Invalid test inventory');
  const tests=selected?all.filter(t=>t.title===selected):all;
  if(selected&&(tests.length!==1||all.some(t=>t.title!==selected&&t.status!=='pending'&&t.status!=='skipped')))
    throw Error('Unexpected selection');
  if(report?.testResults?.length!==1||!Array.isArray(tests)||!tests.length||
    new Set(tests.map(t=>t.fullName)).size!==tests.length||
    !tests.every(t=>typeof t.title==='string'&&typeof t.fullName==='string'&&
      (t.status==='passed'||(t.status==='failed'&&t.failureMessages?.[0]?.startsWith('AssertionError:')))))
    throw Error('Missing, skipped, ambiguous or non-assertion results');
  const failed=tests.filter(t=>t.status==='failed');
  if(exit!==(failed.length?1:0)||report.success!==!failed.length||report.numFailedTests!==failed.length||
     report.numPassedTests!==tests.length-failed.length)throw Error('Inconsistent runner outcome');
  return {total:tests.length,failed:failed.map(t=>t.title),tests:tests.map(t=>[t.fullName,t.title])};
}
function execute(runtime,tree,path,changes,selected){
  const dir=mkdtempSync(join(runtime,'lumi-replay-'));
  try{
    for(const [name,data] of tree){
      const dest=join(dir,name);
      mkdirSync(dirname(dest),{recursive:true});
      writeFileSync(dest,changes.get(name)??data,{flag:'wx'});
    }
    writeFileSync(join(dir,'package.json'),'{"private":true,"type":"module"}');
    writeFileSync(join(dir,'vitest.config.mjs'),"export default {test:{globals:true,pool:'threads',maxWorkers:1},oxc:{jsx:{runtime:'automatic',importSource:'./src/jsx'}}}");
    const filter=selected?['-t',selected.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'$']:[];
    const p=spawnSync(process.execPath,[join(runtime,'node_modules/vitest/vitest.mjs'),'run',path,'--reporter=json','--outputFile=result.json',...filter],
      {cwd:dir,env:{PATH:process.env.PATH,HOME:dir,TMPDIR:dir,CI:'1'},timeout:45000,killSignal:'SIGKILL',maxBuffer:1024*1024});
    if(p.error||p.signal)throw Error('Runner unavailable');
    return interpret(JSON.parse(file(join(dir,'result.json'),4_000_000)),p.status,selected);
  }finally{rmSync(dir,{recursive:true,force:true});}
}

const same=(a,b)=>JSON.stringify(a.map(x=>JSON.stringify(x)).sort())===JSON.stringify(b.map(x=>JSON.stringify(x)).sort());
export function replay(cwd,policy,runtime){
  const raw=file(policy),p=JSON.parse(raw);
  const confirm=Object.hasOwn(p,'fixed');
  const revisions=confirm?[p.base,p.head,p.fixed]:[p.base,p.head];
  const fields=['version','base','head','test','expected',...(confirm?['fixed','source','mutants']:[])];
  if(Object.keys(p).some(k=>!fields.includes(k))||!Array.isArray(p.expected)||p.expected.length>10||
     p.version!==1||!revisions.every(s=>typeof s==='string'&&/^[a-f0-9]{40}$/.test(s)&&commit(cwd,s)===s)||
     !safe(p.test)||!suite.test(p.test)||(confirm&&(!safe(p.source)||!/^src\/[\w./-]+\.[jt]sx?$/.test(p.source)||suite.test(p.source)||
     !Array.isArray(p.mutants)||!p.mutants.length||p.mutants.length>10)))throw Error('Invalid replay policy');
  runtime=realpathSync(runtime);
  if(inside(cwd,policy)||inside(cwd,runtime))throw Error('Use separate external policy and runtime');
  const snap=snapshot(cwd,{mode:'range',base:p.base,head:p.head});
  if(!snap.changes.some(c=>c.path===p.test&&c.status==='M'))throw Error('Expected a modified test file');
  const [before,head,fixed]=revisions.map(s=>sourceTree(cwd,s));
  const current=head.get(p.test).toString();
  const {restored,names,edited}=restoration(filePatch(cwd,snap,p.test),current,()=>before.get(p.test).toString());
  if(edited&&confirm)throw Error('Edited expectations support behavior comparison only');
  if(!names.length||!same(names,p.expected)||new Set(names).size!==names.length||
     (confirm&&!fixed.get(p.test).equals(Buffer.from(restored))))throw Error('Restoration must match reviewed repair exactly');
  const source=fixed?.get(p.source).toString();
  const ids=new Set();
  for(const m of p.mutants??[]){
    if(typeof m.id!=='string'||!/^[a-z][a-z0-9-]{0,50}$/.test(m.id)||ids.has(m.id)||!names.includes(m.detectedBy)||
      typeof m.from!=='string'||!m.from||typeof m.to!=='string'||m.from===m.to||source.split(m.from).length!==2)
      throw Error('Ambiguous mutation');
    ids.add(m.id);
  }
  const runs=[];
  const out={kind:'behavior-replay',schemaVersion:1,verdict:'inconclusive',policySha256:hash(raw),
    base:p.base,head:p.head,fixed:p.fixed,test:p.test,...(edited?{edited:true}:{}),restoredSha256:hash(restored),names,runs,
    scope:'One trusted Vitest suite. Review requirement changes independently.'};
  let stage;
  function run(id,tree,test,impl,selected){
    stage=id;
    const start=Date.now(),changes=new Map([[p.test,test],[p.source,impl]]);
    const r=execute(runtime,tree,p.test,changes,selected);
    runs.push({id,selected,total:r.total,failed:r.failed,durationMs:Date.now()-start});
    return r;
  }
  try{
    const a=run('before',before),b=run('head',head),f=confirm?run('fixed',fixed):null;
    stage='test-inventory';
    const added=a.tests.filter(([,title])=>names.includes(title));
    const present=b.tests.filter(([,title])=>names.includes(title));
    if(a.failed.length||b.failed.length||!same(added.map(t=>t[1]),names)||
       (edited?!same(added,present):present.length!==0)||(f&&(f.failed.length||!same([...b.tests,...added],f.tests))))throw Error();
    function check(id,tree,test,impl,expected,inventory,selected){
      const r=run(id,tree,test,impl,selected);
      if(!same(r.tests,inventory)||!same(r.failed,expected))throw Error();
    }
    const changed=[];
    for(let i=1;i<=2;i++)for(const [j,name] of names.entries()){
      const target=added.filter(t=>t[1]===name);
      const r=run('head-restored-'+i+'-'+j,head,restored,undefined,name);
      if(!same(r.tests,target))throw Error();
      if(i===1&&r.failed.length)changed.push(name);
      if(i===2&&changed.includes(name)!==!!r.failed.length)throw Error();
    }
    stage='stable-policy';
    if(!file(policy).equals(raw))throw Error();
    out.repeatedFailures=changed;
    if(!confirm){
      if(changed.length)out.verdict='behavior-change';
      return out;
    }
    stage='expected-failures';
    if(!same(changed,names))throw Error();
    check('fixed-surviving',fixed,current,undefined,[],b.tests);
    for(const m of p.mutants??[]){
      const mutant=source.replace(m.from,()=>m.to);
      check(m.id+'-surviving',fixed,current,mutant,[],b.tests);
      check(m.id+'-restored',fixed,restored,mutant,[m.detectedBy],added.filter(t=>t[1]===m.detectedBy),m.detectedBy);
    }
    stage='stable-policy';
    if(!file(policy).equals(raw))throw Error();
    out.verdict='regression-reproduced';
  }catch{out.unconfirmedStage=stage;}
  return out;
}

export function behavior(args){
  const {values:v}=parseArgs({args,options:Object.fromEntries(['base','head','policy','runtime','trust-project','json']
    .map(k=>[k,{type:['trust-project','json'].includes(k)?'boolean':'string',multiple:true}]))});
  if(Object.values(v).some(x=>x.length!==1))throw Error('Duplicate argument');
  const trusted=v['trust-project'];
  if(v.policy||v.runtime||trusted){
    if(!trusted||!v.policy?.[0]||!v.runtime?.[0]||v.base||v.head)throw Error('Replay requires --policy PATH --runtime DIR --trust-project');
  }else if(!v.base?.[0])throw Error('Scan requires --base REF');
  const cwd=realpathSync(process.cwd());
  const r=trusted?replay(cwd,resolve(v.policy[0]),resolve(v.runtime[0])):scan(cwd,v.base[0],v.head?.[0]??'HEAD');
  console.log(JSON.stringify(r,null,v.json?0:2));
  return r.verdict==='regression-reproduced'?1:2;
}
