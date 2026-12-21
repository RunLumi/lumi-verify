import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

const base='e6860c59fcf46653d690bb5890b189732023d5b9';
const fixed='7f16cfe3e3c4027206cd94b0c1d0e1ca90537680';
const behaviorTest=`import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';

const project=process.env.LUMI_PROPOSAL_ROOT;
const {default: fastify}=await import(pathToFileURL(project+'/fastify.js').href);
const app=fastify();
try{
  app.get('/',async (_request,reply)=>{
    const header='application/json; charset=utf-8';
    reply.raw.setHeader('content-type',header);
    assert.equal(reply.getHeader('content-type'),header);
    return {mediaType:reply.mediaType};
  });
  const response=await app.inject('/');
  const body=await response.json();
  assert.equal(response.statusCode,200);
  assert.equal(body.mediaType,'application/json',
    'reply.mediaType should read the Content-Type set on reply.raw');
  process.stdout.write('FW008_EXPECTATION_OK');
}finally{
  await app.close();
}
`;

test('one raw Content-Type header regression test',()=>{
  const root=process.env.LUMI_PROPOSAL_ROOT;
  assert.ok(root,'LUMI_PROPOSAL_ROOT is required');
  const revision=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
  if(revision!==base&&revision!==fixed)return;
  let child;
  try{
    child=spawnSync(process.execPath,['--input-type=module','--eval',behaviorTest],{
      cwd:root,
      env:{...process.env},
      encoding:'utf8',
      shell:false,
      timeout:8000,
      maxBuffer:1024*1024,
      windowsHide:true
    });
  }catch(error){
    if(revision===fixed)assert.fail('Fixed revision could not run the inner test: '+String(error));
    return;
  }
  const output=(child?.stdout??'')+'\n'+(child?.stderr??'');
  if(child?.error||child?.signal||child?.status===null){
    if(revision===fixed)assert.fail('Fixed revision could not run the Fastify expectation: '+String(child?.error??child?.signal));
    return;
  }
  if(revision===base){
    if(child.status===1&&output.includes('reply.mediaType should read the Content-Type set on reply.raw')){
      assert.fail('Defective Fastify revision ignored the raw Content-Type header.');
    }
    return;
  }
  assert.equal(child.status,0,output.slice(-6000));
  assert.ok(output.includes('FW008_EXPECTATION_OK'),output.slice(-6000));
});
