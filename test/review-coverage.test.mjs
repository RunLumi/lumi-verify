import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync,mkdirSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {review} from '../src/review.mjs';
import {agentStop} from '../src/agent-stop.mjs';
import {assessCoverage,readLcov,sourcePath} from '../src/coverage.mjs';
const git=(cwd,...args)=>execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
function fixture(t){
  const dir=mkdtempSync(join(tmpdir(),'lumi-review-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const cwd=join(dir,'repo');git(dir,'init','-q','-b','main',cwd);
  git(cwd,'config','user.name','Lumi');git(cwd,'config','user.email','test@example.invalid');git(cwd,'config','commit.gpgsign','false');git(cwd,'config','core.autocrlf','false');
  mkdirSync(join(cwd,'src'));mkdirSync(join(cwd,'tests'));
  writeFileSync(join(cwd,'src','payment.js'),'const a=1;\nconst b=2;\nconst c=3;\n');
  writeFileSync(join(cwd,'tests','payment.test.js'),'test("payment",()=>{expect(1).toBe(1);});\n');
  git(cwd,'add','.');git(cwd,'commit','-qm','base');const base=git(cwd,'rev-parse','HEAD');
  git(cwd,'checkout','-qb','feature');
  writeFileSync(join(cwd,'src','payment.js'),'const a=10;\nconst b=20;\nconst c=30;\n');
  git(cwd,'add','.');git(cwd,'commit','-qm','feature change');
  const reportPath=join(dir,'coverage.lcov');
  const lcov=(body)=>writeFileSync(reportPath,body);
  return {dir,cwd,base,reportPath,lcov};
}
test('review sees committed feature changes plus dirty working changes',t=>{
  const f=fixture(t);writeFileSync(join(f.cwd,'auth.js'),'// untracked\n');
  const r=review({cwd:f.cwd});
  assert.equal(r.input.base,f.base);assert.equal(r.summary.committedPaths,1);assert.equal(r.summary.workingPaths,1);
  assert.equal(r.summary.distinctPaths,2);assert.equal(r.summary.highPriorityPaths,2);
  assert.equal(r.verdict,'inconclusive');assert.deepEqual(r.committed.items[0].testCandidates,['tests/payment.test.js']);
});
test('review discloses unknown committed scope without an integration ref',t=>{
  const f=fixture(t);git(f.cwd,'branch','-D','main');
  const r=review({cwd:f.cwd});assert.equal(r.committed,null);assert.equal(r.summary.committedPaths,null);
  assert.equal(review({cwd:f.cwd,base:f.base}).summary.committedPaths,1);
});
test('Stop hook catches integrity changes already committed by agent',t=>{
  const f=fixture(t);
  writeFileSync(join(f.cwd,'tests','payment.test.js'),'test.skip("payment",()=>{});\n');
  git(f.cwd,'add','.');git(f.cwd,'commit','-qm','skip tests');
  const event=JSON.stringify({hook_event_name:'Stop',stop_hook_active:false});
  const r=agentStop(event,{cwd:f.cwd,repair:true});
  assert.equal(r.decision,'block');assert.match(r.reason,/TEST_FOCUS_OR_SKIP/);assert.doesNotMatch(r.reason,/payment\.test\.js/);
  assert.match(r.reason,/committed and working/);
  assert.equal(agentStop(JSON.stringify({hook_event_name:'Stop',stop_hook_active:true}),{cwd:f.cwd,repair:true}).decision,undefined);
});
test('LCOV maps changed lines and never hides missing instrumentation',t=>{
  const f=fixture(t);f.lcov('TN:\nSF:src/payment.js\nDA:1,3\nDA:2,0\nLF:2\nLH:1\nend_of_record\n');
  const r=assessCoverage(f);
  assert.equal(r.verdict,'inconclusive');assert.deepEqual(r.totals,{changedLines:3,mappedLines:2,hitLines:1,missedLines:1,unmappedLines:1});
  assert.equal(r.coverageOfMapped,50);assert.deepEqual(r.files[0].missed,[2]);assert.deepEqual(r.files[0].unmapped,[3]);
});
test('LCOV merges repeated test records and does not match unrelated same basename',t=>{
  const f=fixture(t);f.lcov('SF:src/payment.js\nDA:1,0\nend_of_record\nSF:src/payment.js\nDA:1,5\nend_of_record\nSF:other/payment.js\nDA:2,5\nend_of_record\n');
  const r=assessCoverage(f);assert.equal(r.totals.hitLines,1);assert.equal(r.totals.unmappedLines,2);
});
test('LCOV handles host absolute paths and rejects traversal',t=>{
  const f=fixture(t);f.lcov('SF:'+join(f.cwd,'src','payment.js')+'\nDA:1,1\nend_of_record\n');
  assert.equal(assessCoverage(f).totals.hitLines,1);
  assert.equal(sourcePath(f.cwd,'src/../payment.js'),null);
  assert.equal(sourcePath(f.cwd,'../payment.js'),null);
});
test('LCOV malformed or truncated data cannot look green',t=>{
  const f=fixture(t);f.lcov('SF:src/payment.js\nDA:1,-1\nend_of_record\n');assert.throws(()=>readLcov(f.cwd,f.reportPath),/Invalid LCOV/);
  f.lcov('SF:src/payment.js\nDA:1,1\n');assert.throws(()=>readLcov(f.cwd,f.reportPath),/Unterminated/);
  f.lcov('SF:unrelated.js\nDA:1,1\nend_of_record\n');const r=assessCoverage(f);assert.equal(r.coverageOfMapped,null);assert.equal(r.totals.unmappedLines,3);
});

test('LCOV canonicalizes a checkout alias and refuses external absolute sources',t=>{
  const f=fixture(t),alias=join(f.dir,'alias');
  symlinkSync(f.cwd,alias,process.platform==='win32'?'junction':'dir');
  f.lcov('SF:'+join(alias,'src','payment.js')+'\nDA:1,1\nend_of_record\n');
  assert.equal(assessCoverage(f).totals.hitLines,1);
  const external=join(f.dir,'payment.js');writeFileSync(external,'unrelated');
  assert.equal(sourcePath(f.cwd,external),null);
  assert.equal(sourcePath(f.cwd,join(f.dir,'missing.js')),null);
});
