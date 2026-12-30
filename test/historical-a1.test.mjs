import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {summarizeA1Runs, validateA0Manifest} from '../benchmarks/historical/a1-vitest.mjs';

const lumiRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const testName = 'public parseCLI validates options and required arguments like the CLI';

function run(revision, repetition, status) {
  const passed = status === 'passed';
  const report = {
    success: passed,
    numPassedTests: passed ? 1 : 0,
    numFailedTests: passed ? 0 : 1,
    numPendingTests: 0,
    testResults: [{
      assertionResults: [{fullName: testName, status}],
    }],
  };
  return {
    revision,
    repetition,
    exit_code: passed ? 0 : 1,
    node_version: 'v22.14.0',
    report,
    report_bytes: Buffer.from(JSON.stringify(report)),
  };
}

test('A1 Vitest case is bound to the digest-checked A0 training export', () => {
  const result = validateA0Manifest(lumiRoot);
  assert.equal(result.case_id, 'vitest-dev/vitest#12284');
  assert.equal(result.vitest_project, 'threads');
  assert.match(result.inputs_sha256, /^[0-9a-f]{64}$/);
  assert.match(result.cases_sha256, /^[0-9a-f]{64}$/);
});

test('A1 worker uses the manifest checkout under a read-only container root', () => {
  const workflow = readFileSync(resolve(lumiRoot, '.github/workflows/a1-vitest-label.yml'), 'utf8');
  const worker = readFileSync(resolve(lumiRoot, 'benchmarks/historical/a1-worker.sh'), 'utf8');
  assert.match(workflow, /repository="\$\(jq -r '\.repository' benchmarks\/historical\/a1-vitest\.json\)"/);
  assert.match(workflow, /repo="\$clones\/\$repository"/);
  assert.ok(workflow.includes('printf \'A1_REPO=%s\\n\' "$repo" >> "$GITHUB_ENV"'));
  assert.ok(workflow.includes('repo="${A1_REPO:?A1_REPO missing from setup step}"'));
  assert.match(workflow, /--env A1_REPO=\/repo/);
  assert.match(workflow, /--env A1_PROJECT="\$test_project"/);
  assert.match(workflow, /--mount "type=bind,src=\$repo,dst=\/repo"/);
  assert.match(workflow, /--mount "type=bind,src=\$pnpm_root,dst=\/pnpm,readonly"/);
  assert.match(workflow, /A1 test directory missing:/);
  assert.match(workflow, /--workdir \//);
  assert.match(worker, /pnpm --offline run build/);
  assert.match(worker, /--project "\$A1_PROJECT"/);
  assert.match(worker, /cd "\$A1_REPO\/test\/unit"/);
});

test('A1 requires the fixing test to fail twice on base and pass twice on fixed', () => {
  const runs = [
    run('candidate_base', 1, 'failed'),
    run('candidate_base', 2, 'failed'),
    run('fixed_merge', 1, 'passed'),
    run('fixed_merge', 2, 'passed'),
  ];
  const result = summarizeA1Runs(lumiRoot, runs, 'sha256:fixture-worker-image', '11.29.0');
  assert.equal(result.status, 'demonstrated');
  assert.equal(result.unique_case_count, 1);
  assert.equal(result.repetitions_per_revision, 2);
  assert.equal(result.score_eligible, false);
});

test('A1 rejects a wrong polarity and an incomplete repetition set', () => {
  const wrong = [
    run('candidate_base', 1, 'passed'),
    run('candidate_base', 2, 'failed'),
    run('fixed_merge', 1, 'passed'),
    run('fixed_merge', 2, 'passed'),
  ];
  assert.throws(() => summarizeA1Runs(lumiRoot, wrong, 'sha256:fixture-worker-image', '11.29.0'), /target test status/);

  const incomplete = [
    run('candidate_base', 1, 'failed'),
    run('candidate_base', 2, 'failed'),
    run('fixed_merge', 1, 'passed'),
  ];
  assert.throws(() => summarizeA1Runs(lumiRoot, incomplete, 'sha256:fixture-worker-image', '11.29.0'), /expected 4 runs/);
});
