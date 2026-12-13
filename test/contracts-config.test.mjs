import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,rmSync,mkdirSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {runContracts,readContract} from '../src/contracts.mjs';
import {manageAgentConfig} from '../src/agent-config.mjs';
const git=(cwd,...args)=>execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
function fixture(t){
  const dir=mkdtempSync(join(tmpdir(),'lumi-contract-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const cwd=join(dir,'repo');git(dir,'init','-q',cwd);
  git(cwd,'config','user.name','Lumi');git(cwd,'config','user.email','test@example.invalid');git(cwd,'config','commit.gpgsign','false');git(cwd,'config','core.autocrlf','false');
  const source=join(cwd,'transfer.cjs'),policyPath=join(dir,'contract.json');
  writeFileSync(source,'module.exports=(balance,amount)=>amount>0&&amount<=balance?balance-amount:balance;\n');
  git(cwd,'add','.');git(cwd,'commit','-qm','base');const base=git(cwd,'rev-parse','HEAD');
  const runner='const fs=require("node:fs");const p=JSON.parse(fs.readFileSync(0,"utf8"));console.log(JSON.stringify({balance:require("./transfer.cjs")(p.balance,p.amount)}));';
  const cases=[{id:'exact-balance',requirement:'Transfer exact balance',argv:[process.execPath,'-e',runner],stdin:'{"balance":5,"amount":5}',timeoutMs:5000,expect:{exitCode:0,stdoutJson:{balance:0}}},
    {id:'negative-amount',requirement:'Reject negative amounts',argv:[process.execPath,'-e',runner],stdin:'{"balance":5,"amount":-2}',timeoutMs:5000,expect:{exitCode:0,stdoutJson:{balance:5}}}];
  const save=()=>writeFileSync(policyPath,JSON.stringify({version:1,cases}));
  save();return {cwd,base,policyPath,cases,save,source};
}
test('external acceptance cases check actual JSON behavior',t=>{
  const f=fixture(t),r=runContracts(f);
  assert.equal(r.verdict,'checks-passed');assert.equal(r.checks.length,2);assert.ok(r.checks.every(c=>c.state==='pass'));
  assert.ok(!JSON.stringify(r).includes('{"balance":5,"amount":5}'));
});
test('a false-green implementation is rejected by independent expectations',t=>{
  const f=fixture(t);writeFileSync(f.source,'module.exports=(balance,amount)=>amount<balance?balance-amount:balance;\n');git(f.cwd,'add','.');git(f.cwd,'commit','-qm','bug');
  const r=runContracts(f);assert.equal(r.verdict,'failed');assert.deepEqual(r.checks.map(c=>c.state),['fail','fail']);assert.equal(r.checks[0].mismatches[0].field,'stdoutJson');
});
test('explicit nonzero exit can be an expected behavior',t=>{
  const f=fixture(t);f.cases[0].argv=[process.execPath,'-e','process.exit(4)'];f.cases[0].expect={exitCode:4};f.save();
  assert.equal(runContracts(f).verdict,'checks-passed');
});
test('malformed JSON output fails rather than silently passing',t=>{
  const f=fixture(t);f.cases[0].argv=[process.execPath,'-e','console.log("bad")'];f.save();
  assert.equal(runContracts(f).checks[0].mismatches[0].reason,'invalid-json-or-utf8');
});
test('spawn failure is unknown and cannot pass',t=>{
  const f=fixture(t);f.cases[0].argv=[join(f.cwd,'missing-executable')];f.save();
  assert.equal(runContracts(f).verdict,'inconclusive');
});
test('contract tampering invalidates prior results and skips remaining cases',t=>{
  const f=fixture(t);
  f.cases[0].argv=[process.execPath,'-e','require("fs").appendFileSync(process.argv[1]," ")',f.policyPath];
  f.cases[0].expect={exitCode:0};f.save();
  const r=runContracts(f);assert.equal(r.verdict,'inconclusive');assert.deepEqual(r.checks.map(c=>c.state),['inconclusive','not-run']);
});
test('dirty checkout and in-checkout policy rejected before execution',t=>{
  const f=fixture(t);writeFileSync(join(f.cwd,'dirty'),'x');
  assert.ok(runContracts(f).checks.every(c=>c.state==='not-run'));
  const path=join(f.cwd,'contract.json');writeFileSync(path,readFileSync(f.policyPath));
  assert.throws(()=>runContracts({...f,policyPath:path}),/outside/);
});
test('contract rejects ambiguous expectations and duplicate IDs',t=>{
  const f=fixture(t);f.cases[0].expect.stdout='ambiguous';f.save();
  assert.throws(()=>readContract(f.policyPath),/one stdout/);
  delete f.cases[0].expect.stdout;f.cases[1].id=f.cases[0].id;f.save();assert.throws(()=>readContract(f.policyPath),/duplicate/);
});
for(const agent of ['claude','codex']){
  test(agent+' installer dry run, preservation, idempotence and removal',t=>{
    const f=fixture(t),path=join(f.cwd,agent==='claude'?'.claude/settings.json':'.codex/hooks.json');
    assert.equal(manageAgentConfig({cwd:f.cwd,agent,dryRun:true}).state,'would-install');assert.equal(existsSync(path),false);
    const before={permissions:{deny:['Bash(example)']},hooks:{Stop:[{hooks:[{type:'command',command:'existing'}]}],SessionStart:[{hooks:[{type:'command',command:'other'}]}]}};
    mkdirSync(join(f.cwd,agent==='claude'?'.claude':'.codex'));writeFileSync(path,JSON.stringify(before));
    assert.equal(manageAgentConfig({cwd:f.cwd,agent}).state,'installed');
    assert.equal(manageAgentConfig({cwd:f.cwd,agent}).state,'unchanged');
    assert.equal(manageAgentConfig({cwd:f.cwd,agent,repair:true}).state,'installed');
    const after=JSON.parse(readFileSync(path,'utf8'));assert.equal(after.hooks.Stop.length,2);assert.deepEqual(after.hooks.Stop[0],before.hooks.Stop[0]);
    assert.match(after.hooks.Stop[1].hooks[0].command,/--repair$/);assert.deepEqual(after.permissions,before.permissions);
    assert.equal(manageAgentConfig({cwd:f.cwd,agent,remove:true,dryRun:true}).state,'would-remove');
    assert.deepEqual(JSON.parse(readFileSync(path,'utf8')),after);
    assert.equal(manageAgentConfig({cwd:f.cwd,agent,remove:true}).state,'removed');
    assert.deepEqual(JSON.parse(readFileSync(path,'utf8')),before);
  });
}
test('installer refuses invalid JSON and customized Lumi handlers',t=>{
  const f=fixture(t),dir=join(f.cwd,'.claude'),path=join(dir,'settings.json');mkdirSync(dir);
  writeFileSync(path,'broken');assert.throws(()=>manageAgentConfig({cwd:f.cwd,agent:'claude'}),/Invalid existing JSON/);assert.equal(readFileSync(path,'utf8'),'broken');
  const custom=JSON.stringify({hooks:{Stop:[{matcher:'custom',hooks:[{type:'command',command:'lumi-verify agent-stop'}]}]}});
  writeFileSync(path,custom);assert.throws(()=>manageAgentConfig({cwd:f.cwd,agent:'claude'}),/Customized/);assert.equal(readFileSync(path,'utf8'),custom);
});

test('contract refuses numeric overflow in expectations and results',t=>{
  const f=fixture(t);
  const text=readFileSync(f.policyPath,'utf8').replace('"balance":0','"balance":1e400');
  writeFileSync(f.policyPath,text);
  assert.throws(()=>readContract(f.policyPath),/non-finite/);
  f.cases[0].argv=[process.execPath,'-e','process.stdout.write('+JSON.stringify('{"balance":1e400}')+')'];
  f.save();
  const r=runContracts(f);assert.equal(r.verdict,'failed');assert.equal(r.checks[0].mismatches[0].reason,'unsupported-numeric-or-structural-range');
});
