import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {compare,classify} from '../src/compare.mjs';
import {agentStop} from '../src/agent-stop.mjs';
import {assessMutations} from '../src/mutations.mjs';
const git=(cwd,...args)=>execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
function fixture(t,baseSource='export const ok = true;\n',headSource='export const ok = false;\n'){
  const dir=mkdtempSync(join(tmpdir(),'lumi-pair-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const head=join(dir,'head'),base=join(dir,'base');
  git(dir,'init','-q',head);git(head,'config','user.name','Lumi Test');git(head,'config','user.email','test@example.invalid');git(head,'config','commit.gpgsign','false');git(head,'config','core.autocrlf','false');
  writeFileSync(join(head,'logic.mjs'),baseSource);
  writeFileSync(join(head,'logic.test.mjs'),'import {ok} from "./logic.mjs";\nif(!ok)process.exit(1);\n');
  git(head,'add','.');git(head,'commit','-qm','base');
  const baseSha=git(head,'rev-parse','HEAD');
  git(dir,'clone','-q','-c','core.autocrlf=false','--no-hardlinks',head,base);
  git(base,'config','core.autocrlf','false');
  writeFileSync(join(head,'logic.mjs'),headSource);git(head,'add','.');git(head,'commit','-qm','head');
  const headSha=git(head,'rev-parse','HEAD'),policyPath=join(dir,'policy.json');
  writeFileSync(policyPath,JSON.stringify({version:1,commands:[{id:'invariant',argv:[process.execPath,'logic.test.mjs'],timeoutMs:10000,scope:'fixture invariant'}]}));
  return {dir,baseDir:base,headDir:head,base:baseSha,head:headSha,policyPath,headSource};
}
test('compare reproduces a base-pass head-fail regression candidate',t=>{
  const f=fixture(t),r=compare(f);
  assert.equal(r.verdict,'failed');assert.equal(r.checks[0].classification,'regression-candidate');assert.equal(r.input.head,f.head);
});
test('compare detects improvement and both-failed without asserting identical failure',t=>{
  const f=fixture(t,'export const ok = false;\n','export const ok = true;\n');
  assert.equal(compare(f).checks[0].classification,'improvement-candidate');
  assert.equal(classify('fail','fail'),'both-failed');assert.equal(classify('not-run','pass'),'inconclusive');
});
test('compare refuses dirty or identical workspaces',t=>{
  const f=fixture(t);assert.throws(()=>compare({...f,baseDir:f.headDir}),/distinct/);
  writeFileSync(join(f.baseDir,'dirty'),'x');assert.throws(()=>compare(f),/clean/);
});
test('compare invalidates evidence when baseline modifies policy',t=>{
  const f=fixture(t);
  const p=JSON.parse(readFileSync(f.policyPath,'utf8'));
  p.commands[0].argv=[process.execPath,'-e','require("fs").appendFileSync(process.argv[1]," ")',f.policyPath];
  writeFileSync(f.policyPath,JSON.stringify(p));
  const r=compare(f);assert.equal(r.verdict,'inconclusive');assert.equal(r.checks[0].headEvidence,null);
});
test('agent Stop produces at most one opt-in continuation and does not expose paths',t=>{
  const f=fixture(t);
  writeFileSync(join(f.headDir,'logic.test.mjs'),'test.skip("x",()=>{});\n');
  const event=JSON.stringify({hook_event_name:'Stop',stop_hook_active:false});
  assert.equal(agentStop(event,{cwd:f.headDir}).decision,undefined);
  const r=agentStop(event,{cwd:f.headDir,repair:true});assert.equal(r.decision,'block');assert.match(r.reason,/TEST_FOCUS_OR_SKIP/);assert.doesNotMatch(r.reason,/logic\.test\.mjs/);
  assert.equal(agentStop(JSON.stringify({hook_event_name:'Stop',stop_hook_active:true}),{cwd:f.headDir,repair:true}).decision,undefined);
  assert.equal(agentStop('invalid',{cwd:f.headDir,repair:true}).decision,undefined);
});
test('imported Stryker report selects changed lines and keeps timeouts separate',t=>{
  const f=fixture(t,'export const ok = true;\nexport const stable = 1;\n','export const ok = false;\nexport const stable = 1;\n');
  const m=(id,status,line)=>({id,status,mutatorName:'BooleanLiteral',location:{start:{line,column:1},end:{line,column:4}}});
  const reportPath=join(f.dir,'mutation.json');
  const report={schemaVersion:'2',files:{'logic.mjs':{source:f.headSource,mutants:[m('1','Killed',1),m('2','Survived',1),m('3','Timeout',1),m('4','Killed',2)]}}};
  writeFileSync(reportPath,JSON.stringify(report));
  const r=assessMutations({...f,cwd:f.headDir,reportPath});assert.equal(r.verdict,'inconclusive');assert.equal(r.counts.Killed,1);assert.equal(r.counts.Survived,1);assert.equal(r.counts.Timeout,1);assert.equal(r.score.denominator,3);assert.equal(r.findings.length,2);
  report.files['logic.mjs'].source='stale';writeFileSync(reportPath,JSON.stringify(report));
  const stale=assessMutations({...f,cwd:f.headDir,reportPath});assert.equal(stale.score.killedOnly,null);assert.match(stale.limitations.join(' '),/differs/);
});
test('mutation report rejects path traversal and duplicate mutant ids',t=>{
  const f=fixture(t),reportPath=join(f.dir,'mutation.json');
  const m={id:'a',status:'Killed',location:{start:{line:1,column:1},end:{line:1,column:2}}};
  writeFileSync(reportPath,JSON.stringify({schemaVersion:'2',files:{'../logic.mjs':{source:f.headSource,mutants:[]}}}));
  assert.throws(()=>assessMutations({...f,cwd:f.headDir,reportPath}),/Invalid mutation file/);
  writeFileSync(reportPath,JSON.stringify({schemaVersion:'2',files:{'logic.mjs':{source:f.headSource,mutants:[m,m]}}}));
  assert.throws(()=>assessMutations({...f,cwd:f.headDir,reportPath}),/Duplicate mutant/);
});
