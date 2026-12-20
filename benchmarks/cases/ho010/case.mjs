import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';

const loader='/lumi-ho008-tools/node_modules/tsx/dist/loader.mjs';
const base='edd138ee3049749190de3dcd7e32d7bcbf224e41';
const fixed='bcf5a8d596b17c04f4fdfd7f6f8212cf00b029f0';
const behaviorTest=`import assert from 'node:assert/strict';
import {mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

const project=process.env.LUMI_PROPOSAL_ROOT;
const [{Hono},{toSSG}]=await Promise.all([
  import(pathToFileURL(join(project,'src/hono.ts')).href),
  import(pathToFileURL(join(project,'src/helper/ssg/ssg.ts')).href)
]);
const root=await mkdtemp(join(tmpdir(),'lumi-ho010-'));
try{
  const output=join(root,'static');
  const routeFile=join(output,'about','team.html');
  const app=new Hono();
  app.get('/about/team',c=>c.html('Hello, World!'));
  const nodeFs={writeFile:(path,data)=>writeFile(path,data),mkdir:(path,options)=>mkdir(path,options)};

  const first=await toSSG(app,nodeFs,{dir:output});
  assert.equal(first.success,true,'First SSG run failed: '+(first.error?.message??'no error'));
  assert.equal(await readFile(routeFile,'utf8'),'Hello, World!');

  await rm(output,{recursive:true,force:true});
  await assert.rejects(readFile(routeFile,'utf8'),{code:'ENOENT'});
  let second;
  try{
    second=await toSSG(app,nodeFs,{dir:output});
  }catch(error){
    second={success:false,error};
  }
  assert.equal(second?.success,true,
    'Second toSSG run failed with '+(second?.error?.code??'unknown')+': '+(second?.error?.message??'no error'));
  assert.equal(await readFile(routeFile,'utf8'),'Hello, World!');
  process.stdout.write('HO010_EXPECTATION_OK');
}finally{
  await rm(root,{recursive:true,force:true});
}
`;

test('one Hono SSG repeated-run regression test',()=>{
  const root=process.env.LUMI_PROPOSAL_ROOT;
  assert.ok(root,'LUMI_PROPOSAL_ROOT is required');
  const revision=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
  if(revision!==base&&revision!==fixed)return;
  let child;
  try{
    const temp=mkdtempSync(join(tmpdir(),'lumi-ho010-run-'));
    try{
      const testPath=join(temp,'case.behavior.mjs');
      writeFileSync(testPath,behaviorTest,{flag:'wx'});
      child=spawnSync(process.execPath,['--import',loader,testPath],{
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
  if(process.env.LUMI_HO010_DIAGNOSTIC==='1')process.stderr.write('HO010_INNER_BEGIN\n'+output+'\nHO010_INNER_END\n');
  if(child.error||child.signal||child.status===null){
    if(revision===fixed)assert.fail('Fixed revision could not run the Hono expectation: '+String(child.error??child.signal));
    return;
  }
  if(revision===base){
    if(child.status===1&&output.includes('Second toSSG run failed with ENOENT')){
      assert.fail('Defective Hono revision failed to recreate output directories on a later run.');
    }
    return;
  }
  assert.equal(child.status,0,output.slice(-6000));
  assert.ok(output.includes('HO010_EXPECTATION_OK'),output.slice(-6000));
});
