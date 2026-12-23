import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync,mkdirSync,existsSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {plan,classifyPath} from '../src/plan.mjs';
import {runGate} from '../src/gate.mjs';
import {gitText as git} from '../integration-tests/git-fixture.mjs';
function fixture(t){
  const dir=mkdtempSync(join(tmpdir(),'lumi-daily-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const cwd=join(dir,'repo');git(dir,'init','-q',cwd);
  git(cwd,'config','user.name','Lumi');git(cwd,'config','user.email','test@example.invalid');git(cwd,'config','commit.gpgsign','false');git(cwd,'config','core.autocrlf','false');
  mkdirSync(join(cwd,'src'));mkdirSync(join(cwd,'tests'));
  writeFileSync(join(cwd,'src','payment.js'),'module.exports=(a,b)=>a-b;\n');
  writeFileSync(join(cwd,'tests','payment.test.js'),'// existing test\n');
  git(cwd,'add','.');git(cwd,'commit','-qm','base');const base=git(cwd,'rev-parse','HEAD');
  writeFileSync(join(cwd,'src','payment.js'),'module.exports=(a,b)=>a+b;\n');
  const command=join(dir,'command.json'),contract=join(dir,'contract.json'),policyPath=join(dir,'gate.json');
  const c={version:1,commands:[{id:'unit',scope:'fixture command',argv:[process.execPath,'-e','process.exit(0)'],timeoutMs:5000}]};
  const a={version:1,cases:[{id:'acceptance',requirement:'Expected payment result',argv:[process.execPath,'-e','console.log(JSON.stringify(require("./src/payment.js")(4,2)))'],timeoutMs:5000,expect:{exitCode:0,stdoutJson:6}}]};
  const g={version:1,stages:[{id:'unit',kind:'check',policy:'command.json'},{id:'acceptance',kind:'contract',policy:'contract.json'}]};
  const save=()=>{writeFileSync(command,JSON.stringify(c));writeFileSync(contract,JSON.stringify(a));writeFileSync(policyPath,JSON.stringify(g));};save();
  const commitHead=()=>{git(cwd,'add','.');git(cwd,'commit','-qm','change');};
  return {dir,cwd,base,policyPath,c,a,g,save,commitHead,contract,command};
}
test('zero-config plan prioritizes payment and finds filename-based tests',t=>{
  const f=fixture(t),r=plan({cwd:f.cwd});assert.equal(r.verdict,'inconclusive');assert.equal(r.summary.highPriority,1);
  assert.deepEqual(r.items[0].testCandidates,['tests/payment.test.js']);assert.equal(r.items[0].kind,'financial');
});
test('plan respects staged scope and does not read untracked contents',t=>{
  const f=fixture(t);writeFileSync(join(f.cwd,'README.md'),'# new\n');git(f.cwd,'add','README.md');writeFileSync(join(f.cwd,'auth.py'),'private contents\n');
  const staged=plan({cwd:f.cwd,mode:'staged'});assert.deepEqual(staged.items.map(x=>x.path),['README.md']);assert.equal(staged.items[0].priority,'low');
  const working=plan({cwd:f.cwd});assert.ok(working.items.some(x=>x.status==='?'&&x.kind==='security'));assert.ok(!JSON.stringify(working).includes('private contents'));
});
test('range plan reads tests from requested revision',t=>{
  const f=fixture(t);f.commitHead();rmSync(join(f.cwd,'tests','payment.test.js'));
  assert.deepEqual(plan({cwd:f.cwd,mode:'range',base:f.base}).items[0].testCandidates,['tests/payment.test.js']);
});
test('plan suggests a shared test suite for a hyphenated module',t=>{
  const f=fixture(t);
  writeFileSync(join(f.cwd,'src','payment-dashboard.js'),'module.exports = true;\n');
  const item=plan({cwd:f.cwd}).items.find(x=>x.path==='src/payment-dashboard.js');
  assert.deepEqual(item.testCandidates,['tests/payment.test.js']);
});
test('plan finds a test named after the changed module directory',t=>{
  const f=fixture(t),source='src/apps/oven-temp-converter/oven.ts',candidate='tests/oven-temp-converter.test.js';
  mkdirSync(join(f.cwd,'src','apps','oven-temp-converter'),{recursive:true});
  writeFileSync(join(f.cwd,source),'export const convert = () => 1;\n');
  writeFileSync(join(f.cwd,candidate),'// focused unit test\n');
  git(f.cwd,'add',source,candidate);
  const item=plan({cwd:f.cwd,mode:'staged'}).items.find(x=>x.path===source);
  assert.deepEqual(item.testCandidates,[candidate]);
});
test('package scripts alone do not look like dependency changes',t=>{
  const f=fixture(t),manifest=join(f.cwd,'package.json');
  writeFileSync(manifest,JSON.stringify({scripts:{test:'node --test'}})+'\n');git(f.cwd,'add','package.json');git(f.cwd,'commit','-qm','manifest baseline');
  writeFileSync(manifest,JSON.stringify({scripts:{test:'node --test',build:'node build.mjs'}})+'\n');git(f.cwd,'add','package.json');
  const scriptsOnly=plan({cwd:f.cwd,mode:'staged'}).items.find(x=>x.path==='package.json');
  assert.equal(scriptsOnly.kind,'other');
  git(f.cwd,'commit','-qm','add build script');
  const base=git(f.cwd,'rev-parse','HEAD');
  writeFileSync(manifest,JSON.stringify({scripts:{test:'node --test',build:'node build.mjs'},devDependencies:{typescript:'5.0.0'}})+'\n');git(f.cwd,'add','package.json');
  const dependencyChange=plan({cwd:f.cwd,mode:'staged'}).items.find(x=>x.path==='package.json');
  assert.equal(dependencyChange.kind,'dependency');
  assert.equal(dependencyChange.priority,'high');
  git(f.cwd,'commit','-qm','add dependency');
  const rangeChange=plan({cwd:f.cwd,mode:'range',base}).items.find(x=>x.path==='package.json');
  assert.equal(rangeChange.kind,'dependency');assert.equal(rangeChange.priority,'high');
});
test('policy classification takes priority over documentation',()=>{
  assert.equal(classifyPath('AGENTS.md').priority,'high');assert.equal(classifyPath('.github/workflows/test.yml').kind,'policy');
  assert.equal(classifyPath('src/payment.test.ts').kind,'test');assert.equal(classifyPath('README.md').priority,'low');
});
test('localization JSON gets key and placeholder review guidance',()=>{
  for(const path of ['src/apps/oven-temp-converter/locales/ko.json','src/i18n/translations/zh-hans.json']){
    const result=classifyPath(path);
    assert.equal(result.kind,'localization');
    assert.equal(result.priority,'standard');
    assert.match(result.recommendation,/locale-key and placeholder parity/);
    assert.match(result.recommendation,/cannot prove translation accuracy/);
  }
  assert.equal(classifyPath('src/apps/oven-temp-converter/locales/runtime.ts').kind,'source');
});
test('design-token stylesheets do not look like credential files',()=>{
  assert.equal(classifyPath('site/lumi-tokens.css').kind,'other');
  assert.equal(classifyPath('src/auth/tokens.ts').kind,'security');
});
test('integration smoke scripts are classified as tests',()=>{
  assert.equal(classifyPath('integration-tests/agent-contract-smoke.mjs').kind,'test');
});
test('plain CLI produces advisory plan',t=>{
  const f=fixture(t),cli=fileURLToPath(new URL('../bin/lumi-verify.mjs',import.meta.url));
  const stdout=execFileSync(process.execPath,[cli],{cwd:f.cwd,encoding:'utf8'});assert.match(stdout,/WHAT TO VERIFY/);assert.match(stdout,/payment/);assert.match(stdout,/no project tests executed/i);
});
test('gate combines required observed checks',t=>{
  const f=fixture(t);f.commitHead();const r=runGate(f);assert.equal(r.verdict,'checks-passed');
  assert.ok(r.stages.every(x=>x.verdict==='checks-passed'&&x.report.input.head===r.input.head&&x.report.input.policySha256===x.policySha256));
});
test('unit pass cannot hide failed acceptance',t=>{
  const f=fixture(t);f.a.cases[0].expect.stdoutJson=2;f.save();f.commitHead();
  const r=runGate(f);assert.equal(r.verdict,'failed');assert.deepEqual(r.stages.map(x=>x.verdict),['checks-passed','failed']);
});
test('unknown stage never passes',t=>{
  const f=fixture(t);f.a.cases[0].argv=[join(f.dir,'missing')];f.save();f.commitHead();assert.equal(runGate(f).verdict,'inconclusive');
});
test('dirty checkout executes no stages',t=>{
  const f=fixture(t),r=runGate(f);assert.equal(r.verdict,'inconclusive');assert.ok(r.stages.every(x=>x.verdict==='not-run'));
});
test('policy tampering invalidates prior composite evidence',t=>{
  const f=fixture(t);f.c.commands[0].argv=[process.execPath,'-e','require("fs").appendFileSync(process.argv[1]," ")',f.contract];f.save();f.commitHead();
  const r=runGate(f);assert.equal(r.verdict,'inconclusive');assert.equal(r.evidenceInvalidated,true);assert.equal(r.stages[0].report,null);assert.equal(r.stages[1].verdict,'not-run');
});
test('gate refuses in-checkout policy and incorrect pinned digest',t=>{
  const f=fixture(t),inside=join(f.cwd,'policy.json');writeFileSync(inside,readFileSync(f.command));f.g.stages[0].policy=inside;f.save();assert.throws(()=>runGate(f),/outside the checkout/);
  f.g.stages[0].policy='command.json';f.g.stages[0].sha256='0'.repeat(64);f.save();assert.throws(()=>runGate(f),/digest mismatch/);
});
test('gate validates all policies before running any stage',t=>{
  const f=fixture(t),marker=join(f.dir,'marker');f.c.commands[0].argv=[process.execPath,'-e','require("fs").writeFileSync(process.argv[1],"executed")',marker];
  f.a.cases=[];f.save();f.commitHead();assert.throws(()=>runGate(f),/contract/);assert.equal(existsSync(marker),false);
});

test('Claude instruction alias is a policy change, not harmless documentation',t=>{
  const f=fixture(t);
  writeFileSync(join(f.cwd,'CLAUDE.md'),'AGENTS.md');git(f.cwd,'add','CLAUDE.md');
  const r=plan({cwd:f.cwd,mode:'staged'});
  assert.equal(r.items[0].kind,'policy');assert.equal(r.items[0].priority,'high');
  assert.ok(r.findings.some(x=>x.code==='POLICY_CHANGED'&&x.path==='CLAUDE.md'));
});
