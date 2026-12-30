import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {audit, readScreens, sizeIssues} from '../benchmarks/historical/check-a2.mjs';

const cli = fileURLToPath(new URL('../benchmarks/historical/check-a2.mjs', import.meta.url));
const retained = JSON.parse(readFileSync(new URL('../benchmarks/historical/review.a2.json', import.meta.url)));
const screen = number => readScreens().find(item => item.target.fix_pr === number);

test('public A2 audit reproduces the retained report and never counts a third A0 target', () => {
  const result = spawnSync(process.execPath, [cli], {encoding: 'utf8'});
  assert.equal(result.status, 2, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), retained);
  assert.equal(retained.status, 'incomplete');
  assert.equal(retained.score_eligible, false);
  assert.equal(retained.frozen_pairs, 0);
  assert.equal(retained.groups.filter(g => g.in_a0).length + retained.unscreened.length, retained.training_cases);
  assert.equal(retained.unscreened.length, 9);
  assert.ok(retained.unscreened.includes('vuejs/core#16871'));
  const seed = retained.groups.find(g => g.a1_seed);
  assert.equal(seed.id, 'vitest-dev/vitest#12284');
  assert.deepEqual(seed.controls[0].issues, ['base-ci-unknown', 'head-ci-unknown']);
  assert.equal(seed.controls[1].review, 'pending');
  const missing = spawnSync(process.execPath, [cli, '--git', cli], {encoding: 'utf8'});
  assert.equal(missing.status, 3);
  assert.equal(missing.stdout, '');
});

test('A2 flags both directions of dependence and preserves missing candidates', () => {
  const vue = screen(16885);
  const zod = screen(6849);
  const [first, second] = audit([vue, zod]).groups;
  assert.equal(first.in_a0, false);
  assert.deepEqual(first.controls[0].issues, ['also-fix-target', 'control-is-target-base', 'base-ci-unknown']);
  assert.deepEqual(second.controls[0].issues, []);
  assert.deepEqual(second.controls[1].issues, ['target-is-control-base']);
  const before = audit([zod]);
  zod.controls.pop();
  const after = audit([zod]);
  assert.notEqual(after.screens_sha256, before.screens_sha256);
  assert.equal(after.groups[0].missing_candidates, 1);
  assert.equal(after.score_eligible, false);
  assert.equal(audit([]).unscreened.length, before.training_cases);
});

test('size limits are inclusive and symmetric, rejected leads stay visible', () => {
  const {target, search} = screen(12284);
  for (const changed_lines of [14, 56])
    assert.deepEqual(sizeIssues(target, {changed_files: 3, changed_lines}), []);
  for (const changed_lines of [13, 57])
    assert.deepEqual(sizeIssues(target, {changed_files: 3, changed_lines}), ['line-ratio']);
  for (const row of search.unmatched_leads)
    assert.deepEqual(sizeIssues(target, {...row, changed_lines: row.additions + row.deletions}), ['file-count', 'line-ratio']);
});

test('stale revisions, exposure, label promotion, invalid paths and reused PRs fail closed', () => {
  const edits = [
    s => { s.target.pr_head = '0f237159725efe6d0f16e73d64224595398b'; },
    s => { s.target.pr_head = 'a'.repeat(40); },
    s => { s.target.candidate_base = 'a'.repeat(40); },
    s => { s.score_eligible = true; },
    s => { s.lumi_outputs_observed_for_controls = true; },
    s => { s.cohort.frozen = true; },
    s => { s.cohort.heldout_repositories.push('other/repo'); },
    s => { s.match_rules.changed_file_difference_max = 2; },
    s => { s.controls[0].independent_review.label = 'clean'; },
    s => { s.controls[0].url = 'https://github.com/other/repo/pull/6823'; },
    s => { s.controls[0].source_paths = ['docs/example.ts']; },
    s => { s.controls[0].source_paths = ['../src/a.ts']; },
    s => { s.controls[0].test_paths = []; },
    s => { s.controls[0].deletions++; },
    s => { s.controls.push(s.controls[0]); },
  ];
  for (const edit of edits) {
    const row = screen(6849);
    edit(row);
    assert.throws(() => audit([row]), String(edit));
  }
  assert.throws(() => audit([screen(6849), screen(6849)]), /Duplicate screen/);
});
