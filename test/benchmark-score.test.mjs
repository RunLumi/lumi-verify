import test from 'node:test';
import assert from 'node:assert/strict';
import {score} from '../benchmarks/score.mjs';
const clear={result:'clear',ms:100,tokens:null};
const rows=['defect','clean','clean'].map((label,i)=>({
  id:'id'+i,repo:'synthetic/example',sha:String(i).repeat(40),source:'synthetic',runtime:'node',
  split:'holdout',label,match:'id0',ci:clear,agent:clear,lumi:{...clear,result:['detected','unknown','clear'][i]}
}));
test('paired scoring keeps unknowns visible and zero baseline gain undefined',()=>{
  const r=score(rows).holdout;
  assert.equal(r.incremental,1);
  assert.equal(r.relativeGain,null);
  assert.equal(r.lumi.unknownClean,1);
  assert.equal(r.lumi.missingTokens,3);
});
test('paired scoring rejects missing controls, reused revisions and leakage',()=>{
  assert.throws(()=>score(rows.slice(0,2)));
  for(const patch of [{sha:rows[0].sha},{split:'train'},{runtime:'go'},{ci:null},{match:'other'}])
    assert.throws(()=>score([rows[0],rows[1],{...rows[2],...patch}]));
});
