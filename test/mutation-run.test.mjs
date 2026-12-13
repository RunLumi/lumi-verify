import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {runMutation,readMutationPolicy} from '../src/mutation-run.mjs';
import {verify} from '../src/verify.mjs';
const git=(cwd,...args)=>execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
function fixture(t,status='Killed',mode='normal'){
  const dir=mkdtempSync(join(tmpdir(),'lumi-run-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const cwd=join(dir,'repo');git(dir,'init','-q',cwd);git(cwd,'config','user.name','Lumi Test');git(cwd,'config','user.email','test@example.invalid');git(cwd,'config','commit.gpgsign','false');git(cwd,'config','core.autocrlf','false');
  writeFileSync(join(cwd,'logic.mjs'),'export const ok = true;\n');git(cwd,'add','.');git(cwd,'commit','-qm','base');const base=git(cwd,'rev-parse','HEAD');
  const source='export const ok = false;\n';writeFileSync(join(cwd,'logic.mjs'),source);git(cwd,'add','.');git(cwd,'commit','-qm','head');
  const report={schemaVersion:'2',files:{'logic.mjs':{source:mode==='stale'?'old':source,mutants:status==='empty'?[]:[{id:'1',status,location:{start:{line:1,column:19},end:{line:1,column:24}}}]}}};
  const runner=join(dir,'runner.mjs'),policyPath=join(dir,'policy.json');
  let body='import {writeFileSync,appendFileSync} from "node:fs";\n';
  if(mode!=='missing')body+='writeFileSync(process.argv[2],'+JSON.stringify(JSON.stringify(report))+');\n';
  if(mode==='mutate-policy')body+='appendFileSync('+JSON.stringify(policyPath)+'," ");\n';
  if(mode==='fail')body+='process.exit(1);\n';
  writeFileSync(runner,body);
  writeFileSync(policyPath,JSON.stringify({version:1,argv:[process.execPath,runner,'{report}'],timeoutMs:10000,minKilledScore:80,requiredFiles:['logic.mjs']}));
  return {cwd,base,policyPath,dir};
}
test('fresh successful invocation can pass only scoped mutation checks',t=>{
  const r=runMutation(fixture(t));assert.equal(r.verdict,'checks-passed');assert.equal(r.checks[0].score,100);assert.equal(r.execution.exitCode,0);assert.ok(r.input.reportSha256);
});
test('survivor fails configured threshold',t=>{
  const r=runMutation(fixture(t,'Survived'));assert.equal(r.verdict,'failed');assert.equal(r.checks[0].score,0);
});
for(const [status,mode] of [['Timeout','normal'],['Pending','normal'],['empty','normal'],['Killed','missing'],['Killed','stale'],['Killed','fail'],['Killed','mutate-policy']]){
  test('cannot pass incomplete evidence: '+status+'/'+mode,t=>{
    const r=runMutation(fixture(t,status,mode));assert.equal(r.verdict,'inconclusive');assert.ok(r.limitations.length);
  });
}
test('dirty checkout refuses execution',t=>{
  const f=fixture(t);writeFileSync(join(f.cwd,'dirty'),'x');
  const r=runMutation(f);assert.equal(r.verdict,'inconclusive');assert.equal(r.execution,null);
});
test('missing changed scope refuses execution',t=>{
  const f=fixture(t),p=JSON.parse(readFileSync(f.policyPath,'utf8'));p.requiredFiles=['not-changed.mjs'];writeFileSync(f.policyPath,JSON.stringify(p));
  const r=runMutation(f);assert.equal(r.execution,null);assert.equal(r.verdict,'inconclusive');
});
test('policy rejects ambiguous report argument and in-checkout location',t=>{
  const f=fixture(t),p=JSON.parse(readFileSync(f.policyPath,'utf8'));p.argv.push('{report}');writeFileSync(f.policyPath,JSON.stringify(p));assert.throws(()=>readMutationPolicy(f.policyPath),/exactly one/);
  p.argv.pop();
  const inside=join(f.cwd,'policy.json');writeFileSync(inside,JSON.stringify(p));
  assert.doesNotThrow(()=>readMutationPolicy(inside));
  assert.throws(()=>runMutation({...f,policyPath:inside}),/outside/);
});
test('ordinary verification invalidates modified policy',t=>{
  const f=fixture(t),p=join(f.dir,'check.json');
  writeFileSync(p,JSON.stringify({version:1,commands:[{id:'test',scope:'fixture',timeoutMs:5000,argv:[process.execPath,'-e','require("fs").appendFileSync(process.argv[1]," ")',p]}]}));
  const r=verify({cwd:f.cwd,mode:'range',base:f.base,policyPath:p});
  assert.equal(r.verdict,'inconclusive');assert.equal(r.checks[0].state,'inconclusive');
});
