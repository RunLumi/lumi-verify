import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {readPropertyPolicy,generateCases,runProperties} from '../src/property.mjs';
const git=(cwd,...args)=>execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
const input=k=>({input:k}),output=k=>({output:k}),op=(op,...args)=>({op,args});
function fixture(t,bug=false){
  const dir=mkdtempSync(join(tmpdir(),'lumi-property-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const cwd=join(dir,'repo');git(dir,'init','-q',cwd);git(cwd,'config','user.name','Lumi');git(cwd,'config','user.email','test@example.invalid');git(cwd,'config','commit.gpgsign','false');git(cwd,'config','core.autocrlf','false');
  writeFileSync(join(cwd,'transfer.cjs'),bug?'module.exports=(b,a)=>a<=b?b-a:b;\n':'module.exports=(b,a)=>a>0&&a<=b?b-a:b;\n');
  git(cwd,'add','.');git(cwd,'commit','-qm','fixture');
  const base=git(cwd,'rev-parse','HEAD'),policyPath=join(dir,'property.json');
  const runner='const x=JSON.parse(require("fs").readFileSync(0,"utf8"));console.log(JSON.stringify({balance:require("./transfer.cjs")(x.balance,x.amount)}));';
  const p={version:1,argv:[process.execPath,'-e',runner],fields:{balance:{min:0,max:2},amount:{min:-2,max:2}},outputs:{balance:'integer'},
    properties:[{id:'invalid-preserves',requirement:'Invalid transfer leaves balance unchanged',assert:op('implies',op('or',op('lte',input('amount'),0),op('gt',input('amount'),input('balance'))),op('eq',output('balance'),input('balance')))},
    {id:'valid-debits',requirement:'Valid transfer debits exactly the amount',assert:op('implies',op('and',op('gt',input('amount'),0),op('lte',input('amount'),input('balance'))),op('eq',output('balance'),op('sub',input('balance'),input('amount'))))}],
    mode:'exhaustive',maxCases:15,seed:42,timeoutMs:5000,maxTotalMs:90000,maxShrink:8};
  const save=()=>writeFileSync(policyPath,JSON.stringify(p));save();
  return {cwd,base,policyPath,p,save};
}
test('exhaustive finite domain runs all 15 inputs on correct transfer',t=>{
  const f=fixture(t),r=runProperties(f);
  assert.equal(r.verdict,'checks-passed');assert.equal(r.primary.passed,15);assert.equal(r.completeDomain,true);
});
test('negative amount regression yields reproducible shrunk counterexample',t=>{
  const f=fixture(t,true),r=runProperties(f);
  assert.equal(r.verdict,'failed');assert.equal(r.confirmed,true);assert.equal(r.counterexample.observation.property,'invalid-preserves');
  assert.equal(r.counterexample.input.amount,-1);assert.equal(r.counterexample.originalInput.amount,-2);
  const replay=runProperties({...f,replay:r.counterexample.replayJson});
  assert.equal(replay.verdict,'failed');assert.equal(replay.confirmed,true);assert.deepEqual(replay.counterexample.input,r.counterexample.input);
});
test('passing replay never claims the entire policy passed',t=>{
  const f=fixture(t),r=runProperties({...f,replay:'{"balance":2,"amount":1}'});
  assert.equal(r.verdict,'inconclusive');assert.equal(r.primary.passed,1);
});
test('sampling is deterministic, unique, bounded and includes boundaries',t=>{
  const f=fixture(t);f.p.mode='sample';f.p.fields.balance.max=10000;f.p.fields.amount.max=10000;f.p.maxCases=32;f.save();
  const p=readPropertyPolicy(f.policyPath),cases=generateCases(p);
  assert.deepEqual(cases,generateCases(p));assert.equal(cases.length,32);assert.equal(new Set(cases.map(x=>JSON.stringify(x))).size,32);
  assert.ok(cases.some(x=>x.balance===10000&&x.amount===10000));
  assert.ok(cases.every(x=>x.balance>=0&&x.balance<=10000&&x.amount>=-2&&x.amount<=10000));
});
test('rejects unsupported expressions, bad replay and excessive exhaustive domains',t=>{
  const f=fixture(t);f.p.maxCases=1;f.save();assert.throws(()=>readPropertyPolicy(f.policyPath),/exceeds/);
  f.p.maxCases=15;f.save();assert.throws(()=>runProperties({...f,replay:'{"balance":3,"amount":1}'}),/within its domain/);
  f.p.properties[0].assert=op('add',1,2);f.save();assert.throws(()=>readPropertyPolicy(f.policyPath),/return boolean/);
  f.p.properties[0].assert=op('eq',input('constructor'),1);f.save();assert.throws(()=>readPropertyPolicy(f.policyPath),/Invalid expression/);
});
test('missing runner and dirty checkout never pass',t=>{
  const f=fixture(t);f.p.argv=[join(f.cwd,'missing-executable')];f.save();
  assert.equal(runProperties(f).verdict,'inconclusive');
  writeFileSync(join(f.cwd,'dirty'),'x');assert.equal(runProperties(f).primary.attempted,0);
});
test('policy modification invalidates evidence immediately',t=>{
  const f=fixture(t);f.p.argv=[process.execPath,'-e','require("fs").appendFileSync(process.argv[1]," ");console.log("{}")',f.policyPath];f.save();
  const r=runProperties(f);assert.equal(r.verdict,'inconclusive');assert.equal(r.evidenceInvalidated,true);assert.equal(r.counterexample,null);
});
test('malformed output is a reproducible contract failure, not property proof',t=>{
  const f=fixture(t);f.p.argv=[process.execPath,'-e','console.log("not-json")'];f.save();
  const r=runProperties(f);assert.equal(r.verdict,'failed');assert.equal(r.confirmed,true);assert.equal(r.counterexample.observation.reason,'invalid-json-output');assert.equal(r.shrinkAttempts,0);
});
test('nonreproducible failure remains unknown',t=>{
  const f=fixture(t),marker=join(f.cwd,'..','marker');
  f.p.argv=[process.execPath,'-e','const fs=require("fs");const p=process.argv[1];if(!fs.existsSync(p)){fs.writeFileSync(p,"x");console.log("bad");}else console.log(JSON.stringify({balance:0}));',marker];f.save();
  const r=runProperties(f);assert.equal(r.verdict,'inconclusive');assert.equal(r.confirmed,false);
});
