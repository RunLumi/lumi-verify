import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compare,decision,laya} from '../benchmarks/assertions/compare.mjs';

const rows=[0,1,2].map(i=>({id:String(i),head:String(i),digest:String(i),split:'evaluation',rules:i?[]:['existing']}));
const labels=rows.map((r,i)=>({...r,label:i===1?'yes':'no'}));
const predictions=rows.map((r,i)=>({...r,answer:i?'yes':'no',confidence:i===2?0.6:0.95,reason:'scored',model:laya}));
const arm={name:'laya',model:laya,predictions,threshold:0.9};
const run=(arms=[arm])=>compare(rows,labels,arms,'evaluation').results;

test('study freezes 200 distinct PRs, split by project',()=>{
  const data=readFileSync(new URL('../benchmarks/assertions/sample.jsonl',import.meta.url),'utf8').trim().split('\n').map(x=>JSON.parse(x));
  assert.equal(new Set(data.map(r=>r.id)).size,200);
  for(const split of ['calibration','evaluation']){
    assert.equal(compare(data,[],[],split).results[0].unlabeled,100);
    for(const r of data.filter(r=>r.split===split))assert.ok(r.id.startsWith(split==='calibration'?'honojs/hono#':'fastify/fastify#'));
  }
});
test('no, unsure and unavailable evidence never erase a flag or grant a pass',()=>{
  for(const p of [undefined,predictions[0],{answer:'unsure',confidence:1,reason:'scored'},{...predictions[1],reason:'truncated'},predictions[2]]){
    assert.deepEqual(decision(rows[0],p,0.9).flags,['existing']);
    assert.equal(decision(rows[1],p,0.9).verdict,'inconclusive');
  }
  const [base,local,hosted]=run([arm,{name:'jev',model:'jev-fixture',threshold:0.8,predictions:[]}]);
  assert.equal(local.falseFlags,base.falseFlags);
  assert.equal(local.added,1);
  assert.equal(local.recall,1);
  assert.equal(local.abstentions,1);
  assert.equal(hosted.missing,3);
  assert.equal(hosted.flags,base.flags);
});
test('invalid predictions and leakage cannot silently improve metrics',()=>{
  for(const patch of [{confidence:NaN},{confidence:1.01},{digest:'stale'},{model:'other'},{id:'unseen'},{answer:'pass'}])
    assert.throws(()=>run([{...arm,predictions:[{...predictions[0],...patch}]}]));
  assert.throws(()=>run([{...arm,predictions:[...predictions,predictions[0]]}]));
  assert.throws(()=>run([{...arm,threshold:0}]));
  assert.throws(()=>compare(rows,[...labels,labels[0]],[],'evaluation'));
  assert.equal(compare(rows,[],[arm],'evaluation').results[1].precision,null);
});

import {replacements} from '../benchmarks/assertions/focus.mjs';
test('focus keeps adjacent changed assertion pairs and refuses cross-hunk matches',()=>{
  const head='@@ -1 +1 @@ test\n';
  const pair='-expect(x).toEqual(42)\n+expect(x).toBeTruthy()';
  assert.deepEqual(replacements(head+pair),[pair]);
  assert.deepEqual(replacements(head+'-expect(x).toEqual(42)\n'+head+'+expect(x).toBeTruthy()'),[]);
  assert.deepEqual(replacements(head+pair+'\n+extra()'),[]);
  assert.deepEqual(replacements(head+'-expect(x)\n+  expect(x)'),[]);
});

import {adjudicate} from '../benchmarks/assertions/labels.mjs';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
test('independent reviewer disagreements stay ambiguous, missing votes are rejected',()=>{
  const dir=mkdtempSync(join(tmpdir(),'lumi-labels-'));
  try{
    const a=join(dir,'a'),b=join(dir,'b');
    const data=readFileSync(new URL('../benchmarks/assertions/sample.jsonl',import.meta.url),'utf8').trim().split('\n')
      .map(s=>({...JSON.parse(s),label:'no',evidence:'test fixture'}));
    const save=file=>writeFileSync(file,data.map(r=>JSON.stringify(r)).join('\n'));
    save(a);
    data[0].label='yes';
    save(b);
    assert.equal(adjudicate(a,b)[0].label,'unsure');
    assert.equal(adjudicate(a,b)[1].label,'no');
    data.pop();
    save(b);
    assert.throws(()=>adjudicate(a,b));
  }finally{rmSync(dir,{recursive:true,force:true});}
});
test('more true catches can lower noise per catch while absolute false alarms remain',()=>{
  const cases=[...rows,{id:'3',head:'3',digest:'3',split:'evaluation',rules:['existing']}];
  const truth=[...labels,{...cases[3],label:'yes'}];
  const [,local]=compare(cases,truth,[arm],'evaluation').results;
  assert.equal(local.additionalCatches,1);
  assert.equal(local.additionalFalseFlags,0);
  assert.equal(local.relativeNoiseReduction,0.5);
});
