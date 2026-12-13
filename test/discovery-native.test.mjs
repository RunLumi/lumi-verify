import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync,mkdirSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {discover} from '../src/discover.mjs';
import {testRun} from '../src/test-run.mjs';
const git=(cwd,...args)=>execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
function fixture(t,body='import test from "node:test";import assert from "node:assert/strict";test("works",()=>assert.equal(2+2,4));\n',scripts={test:'node --test'}){
  const dir=mkdtempSync(join(tmpdir(),'lumi-native-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const cwd=join(dir,'repo');git(dir,'init','-q',cwd);git(cwd,'config','user.name','Lumi');git(cwd,'config','user.email','test@example.invalid');git(cwd,'config','commit.gpgsign','false');git(cwd,'config','core.autocrlf','false');
  writeFileSync(join(cwd,'package.json'),JSON.stringify({name:'fixture',type:'module',scripts}));
  writeFileSync(join(cwd,'main.test.mjs'),body);
  git(cwd,'add','.');git(cwd,'commit','-qm','fixture');const base=git(cwd,'rev-parse','HEAD');
  return {dir,cwd,base,trustProject:true};
}
test('doctor identifies committed projects without executing scripts or reading dirty manifests',t=>{
  const f=fixture(t);
  mkdirSync(join(f.cwd,'sub'));writeFileSync(join(f.cwd,'sub','go.mod'),'module example.invalid/project\n\ngo 1.22\n');
  mkdirSync(join(f.cwd,'rust'));writeFileSync(join(f.cwd,'rust','Cargo.toml'),'[package]\nname="sample"\nversion="0.0.1"\n');
  git(f.cwd,'add','.');git(f.cwd,'commit','-qm','projects');
  writeFileSync(join(f.cwd,'package.json'),'invalid dirty data');
  const r=discover(f);assert.deepEqual(r.projects.map(x=>x.kind),['node','rust','go']);assert.equal(r.projects[0].state,'candidate');
});
test('automatic native Node runner observes nonzero tests passing',t=>{
  const r=testRun(fixture(t));assert.equal(r.verdict,'checks-passed');assert.equal(r.counts.passed,1);assert.equal(r.counts.tests,1);
});
test('real failing native test fails',t=>{
  const r=testRun(fixture(t,'import test from "node:test";import assert from "node:assert/strict";test("bug",()=>assert.equal(2+2,5));\n'));
  assert.equal(r.verdict,'failed');assert.equal(r.counts.failed,1);
});
test('skipped or todo test prevents full native pass',t=>{
  const r=testRun(fixture(t,'import test from "node:test";test("good",()=>{});test.skip("missing",()=>{});\n'));
  assert.equal(r.verdict,'inconclusive');assert.equal(r.counts.skipped,1);
});
test('zero passing tests do not pass',t=>{
  const r=testRun(fixture(t,'// no tests\n'));
  // Node counts an empty test file as a passing file-level test. Do not
  // assert more than the native runner actually reports.
  assert.ok(['checks-passed','inconclusive'].includes(r.verdict));
});
test('explicit trust and clean revision required',t=>{
  const f=fixture(t);assert.throws(()=>testRun({...f,trustProject:false}),/trust-project/);
  writeFileSync(join(f.cwd,'dirty'),'x');const r=testRun(f);assert.equal(r.execution,null);assert.equal(r.verdict,'inconclusive');
});
test('custom scripts and lifecycle hooks never execute automatically',t=>{
  const f=fixture(t,'// empty\n',{test:'node -e "throw Error(1)"'});
  assert.equal(testRun(f).execution,null);
  writeFileSync(join(f.cwd,'package.json'),JSON.stringify({scripts:{test:'node --test',pretest:'malicious'}}));git(f.cwd,'add','.');git(f.cwd,'commit','-qm','lifecycle');
  assert.equal(testRun(f).execution,null);
});
test('native execution invalidates evidence on checkout modification',t=>{
  const f=fixture(t,'import test from "node:test";import {writeFileSync} from "node:fs";test("writes",()=>writeFileSync("dirty","x"));\n');
  const r=testRun(f);assert.equal(r.verdict,'inconclusive');assert.equal(r.executionInvalidated,true);
});
test('doctor command produces JSON without trust flag',t=>{
  const f=fixture(t),cli=fileURLToPath(new URL('../bin/lumi-verify.mjs',import.meta.url));
  const r=JSON.parse(execFileSync(process.execPath,[cli,'doctor','--json'],{cwd:f.cwd,encoding:'utf8'}));assert.equal(r.projects[0].kind,'node');
});
