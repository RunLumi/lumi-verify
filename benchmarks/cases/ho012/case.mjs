import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';

const base='d21b2d8711dc2f88e45d86bf0fdbc0d910288965';
const fixed='0623157f05a2e5578981705d9083bf226dd4ba46';
const testQualityCheck=`import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';

const project=process.env.LUMI_PROPOSAL_ROOT;
const source=readFileSync(join(project,'src/jsx/components.test.tsx'),'utf8');
const suiteStart=source.indexOf("describe('fallbackRender'");
assert.notEqual(suiteStart,-1,'fallbackRender test suite must exist');
const testStart=source.indexOf("it('no error', async () => {",suiteStart);
assert.notEqual(testStart,-1,'fallbackRender no-error test must exist');
const testEnd=source.indexOf('\\n    })',testStart);
assert.notEqual(testEnd,-1,'fallbackRender no-error test block must be complete');
const testBlock=source.slice(testStart,testEnd);
assert.match(testBlock,/<ErrorBoundary fallbackRender=\\{fallbackRenderer\\} onError=\\{\\(err\\) => errors\\.push\\(err\\)\\}>/,
  'fallbackRender no-error test must observe ErrorBoundary errors');
process.stdout.write('HO012_EXPECTATION_OK');
`;

test('fallbackRender no-error test observes ErrorBoundary errors',()=>{
  const root=process.env.LUMI_PROPOSAL_ROOT;
  assert.ok(root,'LUMI_PROPOSAL_ROOT is required');
  const revision=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
  if(revision!==base&&revision!==fixed)return;
  let child;
  try{
    child=spawnSync(process.execPath,['--input-type=module','--eval',testQualityCheck],{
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
    if(revision===fixed)assert.fail('Fixed revision could not run the test-quality expectation: '+String(child?.error??child?.signal));
    return;
  }
  if(revision===base){
    if(child.status===1&&output.includes('fallbackRender no-error test must observe ErrorBoundary errors')){
      assert.fail('Defective Hono test did not connect its errors array to ErrorBoundary.onError.');
    }
    return;
  }
  assert.equal(child.status,0,output.slice(-6000));
  assert.ok(output.includes('HO012_EXPECTATION_OK'),output.slice(-6000));
});
