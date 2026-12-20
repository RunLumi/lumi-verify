import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';

const loader='/lumi-ho008-tools/tsx/dist/loader.mjs';
const base='e15d4f63d2335a62be249f9e5c315047ff5ac5dc';
const fixed='68c98e257100209110ae07cd84b7ef631fc462f9';
const behaviorName='SSG rejects outside symlinks and preserves valid in-tree symlinks';
const behaviorTest=`import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,realpath,rm,symlink,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

const source=join(process.env.LUMI_PROPOSAL_ROOT,'src/helper/ssg/ssg.ts');
const {saveContentToFile}=await import(pathToFileURL(source).href);

test('${behaviorName}',async()=>{
  const root=await mkdtemp(join(tmpdir(),'lumi-ho008-'));
  try{
    const out=join(root,'out'),inside=join(out,'inside'),outside=join(root,'outside');
    await mkdir(inside,{recursive:true});
    await mkdir(outside);
    await symlink(inside,join(out,'alias'),'dir');
    const outLink=join(root,'out-link');
    await symlink(out,outLink,'dir');
    const nodeFs={
      writeFile:(path,data)=>writeFile(path,data),
      mkdir:(path,options)=>mkdir(path,options),
      realpath:path=>realpath(path)
    };

    const validPath=await saveContentToFile(
      Promise.resolve({routePath:'/alias/page',content:'ok',mimeType:'text/html'}),nodeFs,outLink);
    assert.ok(validPath);
    assert.equal(await readFile(join(inside,'page.html'),'utf8'),'ok');

    await symlink(outside,join(out,'escape'),'dir');
    let rejection;
    try{
      await saveContentToFile(Promise.resolve({routePath:'/escape/pwned',content:'owned',mimeType:'text/html'}),nodeFs,out);
    }catch(error){
      rejection=error;
    }
    let escapedContent;
    try{
      escapedContent=await readFile(join(outside,'pwned.html'),'utf8');
    }catch{}
    assert.ok(rejection instanceof Error&&/Path traversal detected/.test(rejection.message)&&escapedContent===undefined,
      'Expected outside symlink writes to be rejected before writing.');
  }finally{
    await rm(root,{recursive:true,force:true});
  }
});
`;

test('one Hono SSG regression test',()=>{
  const root=process.env.LUMI_PROPOSAL_ROOT;
  assert.ok(root,'LUMI_PROPOSAL_ROOT is required');
  const revision=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
  if(revision!==base&&revision!==fixed)return;
  let child;
  try{
    const temp=mkdtempSync(join(tmpdir(),'lumi-ho008-run-'));
    try{
      const testPath=join(temp,'case.behavior.mjs');
      writeFileSync(testPath,behaviorTest,{flag:'wx'});
      child=spawnSync(process.execPath,['--import',loader,'--test',testPath],{
        cwd:root,
        env:{...process.env,HOME:temp,XDG_CACHE_HOME:temp,TMPDIR:temp,TMP:temp,TEMP:temp},
        encoding:'utf8',
        shell:false,
        timeout:8000,
        maxBuffer:1024*1024,
        windowsHide:true
      });
    }finally{
      rmSync(temp,{recursive:true,force:true});
    }
  }catch(error){
    if(revision===fixed)assert.fail('Fixed revision could not run the inner test: '+String(error));
    return;
  }
  if(!child){
    if(revision===fixed)assert.fail('Fixed revision did not start the inner test.');
    return;
  }
  const output=(child.stdout??'')+'\n'+(child.stderr??'');
  if(process.env.LUMI_HO008_DIAGNOSTIC==='1')process.stderr.write('HO008_INNER_BEGIN\n'+output+'\nHO008_INNER_END\n');
  const counts={};
  for(const [key,label] of Object.entries({tests:'tests',passed:'pass',failed:'fail',skipped:'skipped',todo:'todo',cancelled:'cancelled'})){
    const found=[...output.matchAll(new RegExp('^# '+label+' ([0-9]+)\\s*$','gm'))];
    if(found.length!==1){
      if(revision===fixed)assert.fail('Fixed revision did not produce one complete inner Node test.');
      return;
    }
    counts[key]=Number(found[0][1]);
  }
  const complete=counts.tests===1&&!counts.skipped&&!counts.todo&&!counts.cancelled&&
    !child.error&&!child.signal&&child.status!==null;
  if(!complete){
    if(revision===fixed)assert.fail('Fixed revision did not produce one complete inner Node test.');
    return;
  }
  if(revision===base){
    if(child.status===1&&counts.failed===1&&counts.passed===0&&output.includes(behaviorName)&&
      output.includes('Expected outside symlink writes to be rejected before writing.')){
      assert.fail('Defective Hono revision wrote through an outside output symlink.');
    }
    return;
  }
  assert.deepEqual(counts,{tests:1,passed:1,failed:0,skipped:0,todo:0,cancelled:0},output.slice(-6000));
  assert.equal(child.status,0,output.slice(-6000));
});
