import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {gitText} from '../integration-tests/git-fixture.mjs';
import {hash} from '../src/git.mjs';
import {findLeads, verifyPulls} from '../benchmarks/historical/discover-a2.mjs';
import {firstParentChanges, validateInputs} from '../benchmarks/historical/mine.mjs';

const read = name => JSON.parse(readFileSync(new URL('../benchmarks/historical/' + name, import.meta.url)));
test('published discovery pins stay inside public training and cannot grant labels', () => {
  const snapshot = read('a2-leads.json');
  const training = read('training.json');
  const repositories = new Set(training.cases.map(c => c.provenance.repository));
  assert.equal(snapshot.training_cases_sha256, training.cases_sha256);
  assert.equal(snapshot.score_eligible, false);
  assert.equal(snapshot.status, 'public-training-leads');
  assert.match(snapshot.groups_sha256, /^[0-9a-f]{64}$/);
  assert.equal(snapshot.pulls.length, 41);
  validateInputs(snapshot.pulls.map(p => ({...p, fix_pr: p.pr, fixed: p.fixed_merge})));
  for (const pin of snapshot.pulls) {
    assert.ok(repositories.has(pin.repository));
    assert.match(pin.pr_base, /^[a-f0-9]{40}$/);
    assert.ok(!('label' in pin));
  }
});

test('first-parent discovery checks exact branch diffs and refuses partial histories', t => {
  const root = mkdtempSync(join(tmpdir(), 'lumi-a2-'));
  t.after(() => rmSync(root, {recursive: true, force: true}));
  const repository = 'fixture/library';
  const cwd = join(root, repository);
  mkdirSync(cwd, {recursive: true});
  const git = (...args) => gitText(cwd, ...args);
  git('init', '-q', '-b', 'main', '--template=');
  git('config', 'core.autocrlf', 'false');
  const commit = (number, source, test) => {
    writeFileSync(join(cwd, 'file.js'), source + '\n');
    writeFileSync(join(cwd, 'file.test.js'), test + '\n');
    git('add', '.');
    git('-c', 'user.name=Fixture', '-c', 'user.email=a@example.invalid', '-c', 'commit.gpgsign=false',
        'commit', '-qm', 'change (#' + number + ')');
    return git('rev-parse', 'HEAD');
  };
  const base = commit(1, 'a', 'one');
  const lead = commit(2, 'b', "require('node:fs').writeFileSync('executed', 'bad')");
  const parent = commit(3, 'c', 'three');
  const fix = commit(4, 'd', 'four');
  const item = {id: repository + '#4', provenance: {repository, fix_pr: 4},
    revisions: {fixed: fix, buggy_candidate: parent}, source_paths: ['file.js'], regression: [{path: 'file.test.js'}]};
  const history = firstParentChanges(cwd, fix, 3);
  const group = findLeads(item, history);
  assert.deepEqual(group.leads.map(l => [l.pr, l.source_match, l.changed_lines]), [[2, 'file', 4]]);
  assert.equal(group.leads[0].same_test_file, true);
  assert.equal(group.exclusions.overlap, 1);
  assert.equal(group.scanned, 2);
  const report = {groups: [group], training_cases_sha256: hash('training')};
  const pin = {repository, pr: 2, pr_base: base, pr_head: lead, fixed_merge: lead,
    merged_at: '2026-01-01T00:00:00Z', additions: 2, deletions: 2, changed_files: 2};
  const snapshot = {schema_version: 1, milestone: 'A2', score_eligible: false, status: 'public-training-leads',
    training_cases_sha256: report.training_cases_sha256, groups_sha256: hash(JSON.stringify(report.groups)), pulls: [pin]};
  const check = changes => verifyPulls(report, {...snapshot, ...changes}, [item], root);
  assert.equal(check({}), 1);
  assert.throws(() => check({groups_sha256: hash('stale')}), /Stale/);
  assert.throws(() => check({pulls: [{...pin, pr: 5}]}), /conflicting/);
  assert.throws(() => check({pulls: [{...pin, additions: 1, deletions: 3}]}), /branch diff/);
  assert.throws(() => firstParentChanges(cwd, fix, 4), /parent/);
  assert.throws(() => firstParentChanges(cwd, 'HEAD', 3), /bounds/);
  assert.throws(() => firstParentChanges(cwd, fix, 202), /bounds/);
  assert.equal(existsSync(join(cwd, 'executed')), false);
});

test('directory matches, later links, unsupported diffs and missing tests are counted separately', () => {
  const item = {id: 'fixture/lib#10', provenance: {fix_pr: 10}, revisions: {fixed: 'fix', buggy_candidate: 'parent'},
    source_paths: ['src/a.ts'], regression: [{path: 'a.test.ts'}]};
  const row = (pr, files, extra) => ({pr, files, subject: 'change (#' + pr + ')', seconds: 1000,
    commit: 'commit0' + pr, additions: 5, deletions: 3, ...extra});
  const files = ['src/b.ts', 'b.test.ts'];
  const result = findLeads(item, [
    row(10, ['src/a.ts', 'a.test.ts'], {commit: 'fix', parent: 'parent', subject: 'follow up #6 (#10)'}),
    row(9, files), row(8, ['src/b.ts']), row(7, ['other/b.ts', 'b.test.ts']), row(6, files),
    row(5, files, {unsupported: true}), row(4, files, {additions: 30}), row(null, files),
  ]);
  assert.deepEqual(result.leads.map(l => [l.pr, l.source_match]), [[9, 'directory']]);
  assert.equal(result.leads[0].same_test_file, false);
  assert.deepEqual(result.exclusions, {file_classes: 1, other_directory: 1, later_reference: 1,
    unsupported_diff: 1, size: 1, no_pr_number: 1});
  assert.equal(Object.values(result.exclusions).reduce((a, b) => a + b, result.leads.length), result.scanned);
});
