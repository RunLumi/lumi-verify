import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';

const base='eaff726a68c629c1aedc99f96b3c4b95dfdb38d1';
const fixed='e6860c59fcf46653d690bb5890b189732023d5b9';
const behaviorTest=`import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';

const project=process.env.LUMI_PROPOSAL_ROOT;
const {default: fastify}=await import(pathToFileURL(project+'/fastify.js').href);
const app=fastify();
let observed;
try{
  app.addHook('onRequest',async (_request,reply)=>{observed=reply.mediaType;});
  app.get('/',(_request,reply)=>reply.send({ok:true}));
  const response=await app.inject('/');
  assert.equal(response.statusCode,200);
  assert.equal(observed,undefined,
    'reply.mediaType should be undefined when no Content-Type is set');
  process.stdout.write('FW007_EXPECTATION_OK');
}finally{
  await app.close();
}
`;

test('one missing Content-Type media type regression test',()=>{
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
    if(child.status===1&&output.includes('reply.mediaType should be undefined when no Content-Type is set')){
      assert.fail('Defective Fastify revision returned a media type without a Content-Type header.');
    }
    return;
  }
  assert.equal(child.status,0,output.slice(-6000));
  assert.ok(output.includes('FW007_EXPECTATION_OK'),output.slice(-6000));
});
