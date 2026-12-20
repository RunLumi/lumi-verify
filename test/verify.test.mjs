import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync,mkdirSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {verify,statusCode,readPolicy} from '../src/verify.mjs';
import {hunkLines} from '../src/git.mjs';
import {manageGitHooks} from '../src/hooks.mjs';
import {gitText as git} from '../integration-tests/git-fixture.mjs';
function repo(t){
  const cwd=mkdtempSync(join(tmpdir(),'lumi-test-'));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  git(cwd,'init','-q');git(cwd,'config','user.name','Lumi Test');git(cwd,'config','user.email','test@example.invalid');git(cwd,'config','commit.gpgsign','false');
  writeFileSync(join(cwd,'math.test.js'),'test("sum", () => {\n  expect(sum(1,2)).toBe(3);\n});\n');
  git(cwd,'add','.');git(cwd,'commit','-qm','base');return cwd;
}
function policy(t,argv){
  const dir=mkdtempSync(join(tmpdir(),'lumi-policy-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const path=join(dir,'policy.json');writeFileSync(path,JSON.stringify({version:1,commands:[{id:'test',argv,scope:'fixture command',timeoutMs:5000}]}));return path;
}
test('no execution is inconclusive, not pass',t=>{
  const r=verify({cwd:repo(t)});assert.equal(r.verdict,'inconclusive');assert.equal(statusCode(r),2);assert.equal(statusCode(r,{advisory:true}),0);
});
test('staged content not unstaged content inspected',t=>{
  const cwd=repo(t),p=join(cwd,'math.test.js'),original=readFileSync(p);
  writeFileSync(p,'test.skip("sum", () => {});\n');git(cwd,'add','.');writeFileSync(p,original);
  const r=verify({cwd,mode:'staged'});
  assert.ok(r.findings.some(x=>x.code==='TEST_FOCUS_OR_SKIP'));assert.ok(r.findings.some(x=>x.code==='ASSERTION_COUNT_DECREASED'));assert.equal(verify({cwd}).findings.length,0);
});
test('staged JavaScript string fixtures do not look like skipped tests',t=>{
  const cwd=repo(t),p=join(cwd,'math.test.js'),original=readFileSync(p);
  writeFileSync(p,'const generated = \'test.skip("fixture", () => {})\';\n');
  git(cwd,'add','.');writeFileSync(p,original);
  const r=verify({cwd,mode:'staged'});
  assert.ok(!r.findings.some(x=>x.code==='TEST_FOCUS_OR_SKIP'));
});
test('untracked files disclosed',t=>{const cwd=repo(t);writeFileSync(join(cwd,'new.js'),'x');assert.equal(verify({cwd}).input.untrackedCount,1);});
test('deleted tests detected',t=>{const cwd=repo(t);git(cwd,'rm','math.test.js');assert.ok(verify({cwd,mode:'staged'}).findings.some(x=>x.code==='TEST_FILE_DELETED'));});
test('protected policy edit detected',t=>{
  const cwd=repo(t);mkdirSync(join(cwd,'.github','workflows'),{recursive:true});writeFileSync(join(cwd,'.github','workflows','ci.yml'),'name: weakened\n');git(cwd,'add','.');
  assert.ok(verify({cwd,mode:'staged'}).findings.some(x=>x.code==='POLICY_CHANGED'));
});
test('package manifest warns only when test scripts change',t=>{
  const cwd=repo(t),manifest=join(cwd,'package.json');
  writeFileSync(manifest,JSON.stringify({scripts:{test:'node --test',build:'node build.mjs'}})+'\n');git(cwd,'add','.');git(cwd,'commit','-qm','package manifest');
  writeFileSync(manifest,JSON.stringify({scripts:{test:'node --test',build:'node build.mjs --minify'}})+'\n');git(cwd,'add','package.json');
  assert.ok(!verify({cwd,mode:'staged'}).findings.some(x=>x.code==='RUNNER_CONFIG_CHANGED'));
  git(cwd,'commit','-qm','build option');
  writeFileSync(manifest,JSON.stringify({scripts:{test:'node --test --experimental-test-coverage',build:'node build.mjs --minify'}})+'\n');git(cwd,'add','package.json');
  assert.ok(verify({cwd,mode:'staged'}).findings.some(x=>x.code==='RUNNER_CONFIG_CHANGED'));
});
test('Stryker smoke scripts are not mistaken for runner configuration',t=>{
  const cwd=repo(t),integration=join(cwd,'integration-tests');mkdirSync(integration);
  writeFileSync(join(integration,'stryker-smoke.mjs'),'export const smoke = true;\n');git(cwd,'add','.');
  assert.ok(!verify({cwd,mode:'staged'}).findings.some(x=>x.code==='RUNNER_CONFIG_CHANGED'));
  git(cwd,'commit','-qm','Stryker smoke');
  writeFileSync(join(cwd,'stryker.config.mjs'),'export default {};\n');git(cwd,'add','stryker.config.mjs');
  assert.ok(verify({cwd,mode:'staged'}).findings.some(x=>x.code==='RUNNER_CONFIG_CHANGED'));
});
test('range passes only actual configured checks',t=>{
  const cwd=repo(t),base=git(cwd,'rev-parse','HEAD');writeFileSync(join(cwd,'math.js'),'export const sum = (a,b) => a+b;\n');git(cwd,'add','.');git(cwd,'commit','-qm','head');
  const r=verify({cwd,mode:'range',base,policyPath:policy(t,[process.execPath,'-e','process.exit(0)'])});
  assert.equal(r.verdict,'checks-passed');assert.equal(r.checks[0].state,'pass');assert.equal(r.input.head,git(cwd,'rev-parse','HEAD'));
});
test('failed command cannot be overridden by advisory',t=>{
  const r=verify({cwd:repo(t),mode:'range',base:'HEAD',policyPath:policy(t,[process.execPath,'-e','process.exit(7)'])});
  assert.equal(r.verdict,'failed');assert.equal(statusCode(r,{advisory:true}),1);
});
test('commands never run on dirty checkout',t=>{
  const cwd=repo(t);writeFileSync(join(cwd,'dirty'),'x');
  const r=verify({cwd,mode:'range',base:'HEAD',policyPath:policy(t,[process.execPath,'-e','process.exit(0)'])});assert.equal(r.checks[0].state,'not-run');assert.equal(r.verdict,'inconclusive');
});
test('command mutating checkout invalidates evidence',t=>{
  const r=verify({cwd:repo(t),mode:'range',base:'HEAD',policyPath:policy(t,[process.execPath,'-e','require("fs").writeFileSync("math.test.js","changed")'])});
  assert.equal(r.verdict,'inconclusive');assert.equal(r.checks[0].state,'inconclusive');
});
test('hunks preserve lines beginning with plus',()=>{const r=hunkLines('@@ -4 +9 @@\n----x\n++++y\n');assert.deepEqual(r.removed,[{line:4,text:'---x'}]);assert.deepEqual(r.added,[{line:9,text:'+++y'}]);});
test('installer preserves foreign hooks and removes owned hooks',t=>{
  const cwd=repo(t),p=join(cwd,'.git','hooks','pre-commit');const oldGlobal=process.env.GIT_CONFIG_GLOBAL;const oldSystem=process.env.GIT_CONFIG_NOSYSTEM;const emptyConfig=join(cwd,'empty-global-gitconfig');writeFileSync(emptyConfig,'');process.env.GIT_CONFIG_GLOBAL=emptyConfig;process.env.GIT_CONFIG_NOSYSTEM='1';t.after(()=>{if(oldGlobal===undefined)delete process.env.GIT_CONFIG_GLOBAL;else process.env.GIT_CONFIG_GLOBAL=oldGlobal;if(oldSystem===undefined)delete process.env.GIT_CONFIG_NOSYSTEM;else process.env.GIT_CONFIG_NOSYSTEM=oldSystem});writeFileSync(p,'# foreign\n');assert.throws(()=>manageGitHooks(cwd),/Existing hook/);assert.equal(readFileSync(p,'utf8'),'# foreign\n');
  rmSync(p);manageGitHooks(cwd);manageGitHooks(cwd);manageGitHooks(cwd,true);assert.throws(()=>readFileSync(p));
});
test('invalid policy rejected',t=>{const cwd=repo(t),p=join(cwd,'bad.json');writeFileSync(p,'{"version":1,"commands":[{"id":"bad"}]}');assert.throws(()=>readPolicy(p));});
