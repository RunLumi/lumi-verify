import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {build,discover,inspectPull,validateInputs} from '../benchmarks/historical/mine.mjs';
import {gitText} from '../integration-tests/git-fixture.mjs';
import {hash} from '../src/git.mjs';

const read=name=>JSON.parse(readFileSync(new URL('../benchmarks/historical/'+name+'.json',import.meta.url)));
test('published fix records are training only and byte-bound to reviewed inputs',()=>{
  const inputs=read('inputs'),report=read('training'),review=read('review.a0');
  validateInputs(inputs);
  assert.equal(report.inputs_sha256,hash(JSON.stringify(inputs)));
  assert.equal(report.cases_sha256,hash(JSON.stringify(report.cases)));
  assert.equal(review.training_inputs_sha256,report.inputs_sha256);
  assert.equal(review.training_cases_sha256,report.cases_sha256);
  assert.equal(review.fix_pr_metadata_verified,inputs.length);
  assert.equal(review.candidate_parent_links_verified,inputs.length);
  assert.equal(review.original_introducing_changes_verified,0);
  assert.equal(review.cases.length,inputs.length);
  for(const [i,c] of review.cases.entries()){
    assert.equal(c.repository,inputs[i].repository);
    assert.equal(c.fix_pr,inputs[i].fix_pr);
    assert.equal(c.pr_head,inputs[i].pr_head);
    assert.equal(c.fixed_merge,inputs[i].fixed);
    assert.equal(c.merged_at,inputs[i].merged_at);
    assert.equal(c.candidate_base,report.cases[i].revisions.buggy_candidate);
    assert.equal(c.verification.state,'MERGED');
    assert.equal(c.verification.head_matches_inputs,true);
    assert.equal(c.verification.merge_matches_inputs,true);
    assert.equal(c.verification.merged_at_matches_inputs,true);
    assert.equal(c.verification.fixed_first_parent_matches_candidate_base,true);
    assert.ok(['success','partial','not-observed'].includes(c.fix_pr_head_test_ci.status));
    assert.equal(c.eligible_for_scoring,false);
  }
  assert.deepEqual(report.cases.map(c=>inputs.find(i=>i.fixed===c.revisions.fixed)),inputs);
  assert.ok(new Set(inputs.map(i=>i.repository.toLowerCase())).size>=10);
  for(const [i,c] of report.cases.entries()){
    assert.deepEqual(c.provenance,{...inputs[i],url:'https://github.com/'+inputs[i].repository+'/pull/'+inputs[i].fix_pr});
    assert.equal(c.split,'training');
    assert.equal(c.eligible_for_scoring,false);
    assert.equal(c.reproduced,false);
    assert.equal(c.original_ci,'unknown');
    assert.match(c.revisions.buggy_candidate,/^[0-9a-f]{40}$/);
    assert.ok(c.source_paths.length&&c.regression.length);
    for(const r of c.regression){
      assert.ok(r.added_test_lines.length);
      assert.match(r.test_patch_sha256,/^[0-9a-f]{64}$/);
      assert.match(r.file_sha256,/^[0-9a-f]{64}$/);
    }
  }
  const item=inputs[0];
  assert.throws(()=>validateInputs([item,item]),/Duplicate/);
  for(const repository of ['honojs/hono','fastify/fastify','d3/d3-array','../else','a/b/c'])
    assert.throws(()=>validateInputs([{...item,repository}]));
  for(const invalid of [{fixed:'HEAD'},{pr_head:null},{merged_at:null},{fix_pr:-1}])
    assert.throws(()=>validateInputs([{...item,...invalid}]));
});

test('the miner reads immutable Git objects and cannot execute a test or count test-only changes',t=>{
  const root=mkdtempSync(join(tmpdir(),'lumi-a0-')),repository='fixture/lib',cwd=join(root,repository);
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  mkdirSync(cwd,{recursive:true});
  const git=(...a)=>gitText(cwd,...a);
  git('init','-q','-b','main','--template=');
  git('config','core.autocrlf','false');
  git('config','commit.gpgsign','false');
  const commit=subject=>{
    git('add','.');
    git('-c','user.name=Fixture','-c','user.email=test@example.invalid','commit','-qm',subject);
    return git('rev-parse','HEAD');
  };
  const write=(p,s)=>writeFileSync(join(cwd,p),s);
  write('package.json','{"scripts":{"test":"vitest run"}}');
  write('a.js','export const a=0\n');
  const base=commit('start');
  write('a.js','export const a=1\n');
  write('a.test.js',"require('node:fs').writeFileSync('executed','bad')\nit('one',()=>expect(a).toBe(1))\n");
  const fixed=commit('fix: correct a (#12)');
  const row={repository,fix_pr:12,fixed,pr_head:fixed,merged_at:'2026-12-10T20:00:00Z'};
  assert.deepEqual(discover(cwd,fixed),[{fixed,fix_pr:12}]);
  const a=build(root,[row]);
  assert.equal(a.cases[0].revisions.buggy_candidate,base);
  assert.deepEqual(a.cases[0].regression[0].added_test_lines,[2]);
  write('a.test.js','// removed\n');
  assert.deepEqual(build(root,[row]),a);
  assert.throws(()=>build(root,[{...row,fix_pr:1}]),/matching fix/);
  const next=commit('fix: only test changes (#13)');
  assert.throws(()=>build(root,[{...row,fixed:next,fix_pr:13}]),/runtime source/);
  // A separate change lands before the squash. Exclude it from PR statistics.
  git('switch','-qc','other',base);
  write('readme.md','unrelated\n');
  const other=commit('unrelated');
  write('a.js','export const a=1\n');
  write('a.test.js',"require('node:fs').writeFileSync('executed','bad')\nit('one',()=>expect(a).toBe(1))\n");
  const squash=commit('fix: correct a (#12)');
  const pins={pr_base:base,pr_head:fixed,fixed_merge:squash};
  assert.deepEqual(inspectPull(root,repository,12,pins),{
    parent:other,additions:3,deletions:1,files:['a.js','a.test.js']
  });
  assert.throws(()=>inspectPull(root,repository,13,pins),/mismatched/);
  assert.throws(()=>inspectPull(root,repository,12,{...pins,pr_base:'HEAD'}),/Invalid PR pin/);
  git('switch','-q','main');
  write('a.js','export const a=2\n');
  write('a.test.js',"it('nothing',()=>{})\n");
  const empty=commit('fix: no assertion (#14)');
  assert.throws(()=>build(root,[{...row,fixed:empty,fix_pr:14}]),/assertion/);
  assert.equal(existsSync(join(cwd,'executed')),false);
});
