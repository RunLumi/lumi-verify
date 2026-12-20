import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync,spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {regressionProposal} from '../src/regression-proposal.mjs';
import {gitText as git} from '../integration-tests/git-fixture.mjs';

const cli=fileURLToPath(new URL('../bin/lumi-verify.mjs',import.meta.url));
function fixture(t,{testBody}={}){
  const dir=mkdtempSync(join(tmpdir(),'lumi-regression-proposal-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const makeRepo=(name,body)=>{
    const root=join(dir,name);git(dir,'init','-q',root);
    git(root,'config','user.name','Lumi');git(root,'config','user.email','test@example.invalid');git(root,'config','commit.gpgsign','false');
    mkdirSync(join(root,'src'));writeFileSync(join(root,'src','value.mjs'),body);
    git(root,'add','.');git(root,'commit','-qm','fixture');return {root,sha:git(root,'rev-parse','HEAD')};
  };
  const defective=makeRepo('defective','export function normalize(value){return value||10;}\n');
  const fixedRoot=join(dir,'fixed');git(dir,'clone',defective.root,fixedRoot);
  git(fixedRoot,'config','user.name','Lumi');git(fixedRoot,'config','user.email','test@example.invalid');git(fixedRoot,'config','commit.gpgsign','false');
  writeFileSync(join(fixedRoot,'src','value.mjs'),'export function normalize(value){return value??10;}\n');
  git(fixedRoot,'add','.');git(fixedRoot,'commit','-qm','fix');
  const fixed={root:fixedRoot,sha:git(fixedRoot,'rev-parse','HEAD')};
  const proposalDir=join(dir,'proposal');mkdirSync(proposalDir);
  const testPath=join(proposalDir,'case.test.mjs'),manifestPath=join(proposalDir,'proposal.json');
  const body=testBody??'import test from "node:test";import assert from "node:assert/strict";import {join} from "node:path";import {pathToFileURL} from "node:url";const {normalize}=await import(pathToFileURL(join(process.env.LUMI_PROPOSAL_ROOT,"src/value.mjs")));test("preserve explicit zero",()=>assert.equal(normalize(0),0));\n';
  writeFileSync(testPath,body);
  const manifest={version:1,id:'preserve-zero',requirement:'An explicit zero must be preserved rather than replaced by the default.',requirementSource:'https://example.invalid/spec/value-defaults',requirementReviewer:'Independent contract reviewer',testFile:'case.test.mjs'};
  const save=()=>writeFileSync(manifestPath,JSON.stringify(manifest));save();
  return {dir,defective,fixed,proposalDir,testPath,manifestPath,manifest,save,
    run:options=>regressionProposal({baseDir:defective.root,fixedDir:fixed.root,base:defective.sha,fixed:fixed.sha,proposalPath:manifestPath,trustProject:true,...options})};
}

test('one external Node test must fail on the defective revision and pass on the fixed revision',t=>{
  const f=fixture(t),r=f.run();
  assert.equal(r.verdict,'proposal-demonstrated');
  assert.equal(r.runs.defective.state,'test-failed');assert.equal(r.runs.defective.counts.tests,1);
  assert.equal(r.runs.fixed.state,'test-passed');assert.equal(r.runs.fixed.counts.tests,1);
  assert.equal(r.input.defective,f.defective.sha);assert.equal(r.input.fixed,f.fixed.sha);
  assert.equal(r.proposal.requirementReviewer,'Independent contract reviewer');
  assert.equal(JSON.stringify(r).includes('ok 1 - preserve explicit zero'),false);
  assert.equal(execFileSync('git',['status','--porcelain'],{cwd:f.defective.root,encoding:'utf8'}),'');
  assert.equal(execFileSync('git',['status','--porcelain'],{cwd:f.fixed.root,encoding:'utf8'}),'');
});

test('explicit trust is required before the proposal test can run',t=>{
  const f=fixture(t),marker=join(f.dir,'ran');
  writeFileSync(f.testPath,'import {writeFileSync} from "node:fs";writeFileSync('+JSON.stringify(marker)+',"yes");\n');f.save();
  assert.throws(()=>f.run({trustProject:false}),/trust-project/);
  assert.equal(existsSync(marker),false);
});

test('CLI refuses proposal execution without the trust flag',t=>{
  const f=fixture(t),r=spawnSync(process.execPath,[cli,'regression-test','--base-dir',f.defective.root,'--fixed-dir',f.fixed.root,
    '--base',f.defective.sha,'--fixed',f.fixed.sha,'--proposal',f.manifestPath],{encoding:'utf8'});
  assert.equal(r.status,3);assert.match(r.stderr,/Explicit --trust-project required/);
});

test('CLI reports a demonstrated proposal only with explicit trust',t=>{
  const f=fixture(t),raw=execFileSync(process.execPath,[cli,'regression-test','--base-dir',f.defective.root,'--fixed-dir',f.fixed.root,
    '--base',f.defective.sha,'--fixed',f.fixed.sha,'--proposal',f.manifestPath,'--trust-project','--json'],{encoding:'utf8'});
  assert.equal(JSON.parse(raw).verdict,'proposal-demonstrated');
});

test('dirty or mismatched workspaces do not execute the proposal test',t=>{
  const f=fixture(t);writeFileSync(join(f.defective.root,'dirty.txt'),'x');
  const r=f.run();assert.equal(r.verdict,'inconclusive');assert.equal(r.runs.defective,null);
  rmSync(join(f.defective.root,'dirty.txt'));
  writeFileSync(join(f.defective.root,'src','value.mjs'),'export function normalize(value){return value||11;}\n');
  git(f.defective.root,'add','.');git(f.defective.root,'commit','-qm','move checkout');
  const mismatch=f.run();assert.equal(mismatch.verdict,'inconclusive');assert.equal(mismatch.runs.defective,null);
});

test('fixed revision must descend from the defective revision',t=>{
  const f=fixture(t),unrelated=join(f.dir,'unrelated');git(f.dir,'init','-q',unrelated);
  git(unrelated,'config','user.name','Lumi');git(unrelated,'config','user.email','test@example.invalid');
  mkdirSync(join(unrelated,'src'));writeFileSync(join(unrelated,'src','value.mjs'),'export function normalize(value){return value??10;}\n');
  git(unrelated,'add','.');git(unrelated,'commit','-qm','unrelated');
  assert.throws(()=>regressionProposal({baseDir:f.defective.root,fixedDir:unrelated,base:f.defective.sha,
    fixed:git(unrelated,'rev-parse','HEAD'),proposalPath:f.manifestPath,trustProject:true}),/same Git history/);
});

test('a test that passes on both revisions is not demonstrated',t=>{
  const f=fixture(t,{testBody:'import test from "node:test";import assert from "node:assert/strict";test("constant control",()=>assert.equal(2+2,4));\n'});
  const r=f.run();assert.equal(r.verdict,'not-demonstrated');
  assert.equal(r.runs.defective.state,'test-passed');assert.equal(r.runs.fixed.state,'test-passed');
});

test('failing both revisions or the fixed revision is not demonstrated',t=>{
  const bothFail=fixture(t,{testBody:'import test from "node:test";import assert from "node:assert/strict";import {join} from "node:path";import {pathToFileURL} from "node:url";const {normalize}=await import(pathToFileURL(join(process.env.LUMI_PROPOSAL_ROOT,"src/value.mjs")));test("wrong expected value",()=>assert.equal(normalize(0),99));\n'});
  const a=bothFail.run();assert.equal(a.verdict,'not-demonstrated');
  assert.equal(a.runs.defective.state,'test-failed');assert.equal(a.runs.fixed.state,'test-failed');
  const reversed=fixture(t,{testBody:'import test from "node:test";import assert from "node:assert/strict";import {join} from "node:path";import {pathToFileURL} from "node:url";const {normalize}=await import(pathToFileURL(join(process.env.LUMI_PROPOSAL_ROOT,"src/value.mjs")));test("asserts the old bug",()=>assert.equal(normalize(0),10));\n'});
  const b=reversed.run();assert.equal(b.verdict,'not-demonstrated');
  assert.equal(b.runs.defective.state,'test-passed');assert.equal(b.runs.fixed.state,'test-failed');
});

test('skipped, todo, zero-test and timed-out proposals remain inconclusive',t=>{
  const skipped=fixture(t,{testBody:'import test from "node:test";test.skip("skip",()=>{});\n'});
  assert.equal(skipped.run().verdict,'inconclusive');
  const todo=fixture(t,{testBody:'import test from "node:test";test.todo("todo");\n'});
  assert.equal(todo.run().verdict,'inconclusive');
  const empty=fixture(t,{testBody:'// no test cases\n'});
  assert.equal(empty.run().verdict,'inconclusive');
  const slow=fixture(t,{testBody:'while(true){}\n'});
  assert.equal(slow.run({timeoutMs:100}).verdict,'inconclusive');
});

test('workspace mutation during execution invalidates proposal evidence',t=>{
  const f=fixture(t),marker=join(f.defective.root,'proposal-mutation.txt');
  writeFileSync(f.testPath,'import test from "node:test";import {writeFileSync} from "node:fs";test("mutate",()=>writeFileSync('+JSON.stringify(marker)+',"x"));\n');f.save();
  const r=f.run();assert.equal(r.verdict,'inconclusive');assert.equal(r.executionInvalidated,true);
  assert.equal(r.runs.defective.state,'inconclusive');assert.equal(r.runs.fixed,null);
});

test('proposal and test files must be outside both workspaces',t=>{
  const f=fixture(t),inside=join(f.defective.root,'proposal.json');writeFileSync(inside,readFileSync(f.manifestPath));
  assert.throws(()=>regressionProposal({baseDir:f.defective.root,fixedDir:f.fixed.root,base:f.defective.sha,fixed:f.fixed.sha,proposalPath:inside,trustProject:true}),/outside/);
  const insideTest=join(f.defective.root,'test.mjs');writeFileSync(insideTest,'// test\n');
  f.manifest.testFile='../defective/test.mjs';f.save();
  assert.throws(()=>f.run(),/sibling .mjs/);
});

test('proposal requires a source and a declared reviewer',t=>{
  const f=fixture(t);delete f.manifest.requirementReviewer;f.save();
  assert.throws(()=>f.run(),/requirement, source, reviewer/);
});
