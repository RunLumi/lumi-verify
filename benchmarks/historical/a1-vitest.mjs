import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const pathPattern = /^[\w@./-]+$/;

function fail(message) {
  throw new Error(message);
}

function assert(condition, message) {
  if (!condition) fail(message);
}

function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function git(root, args, binary = false) {
  return execFileSync('git', [
    '--no-pager',
    '--literal-pathspecs',
    '-c',
    'core.fsmonitor=false',
    ...args,
  ], {
    cwd: root,
    env: {
      PATH: process.env.PATH,
      SystemRoot: process.env.SystemRoot,
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_NO_LAZY_FETCH: '1',
      GIT_NO_REPLACE_OBJECTS: '1',
      GIT_OPTIONAL_LOCKS: '0',
      GIT_TERMINAL_PROMPT: '0',
      LC_ALL: 'C',
    },
    encoding: binary ? undefined : 'utf8',
    maxBuffer: 32 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

export function validateA0Manifest(lumiRoot) {
  const root = resolve(lumiRoot);
  const config = readJson(join(root, 'benchmarks/historical/a1-vitest.json'));
  const inputs = readJson(join(root, 'benchmarks/historical/inputs.json'));
  const training = readJson(join(root, 'benchmarks/historical/training.json'));

  const inputsDigest = sha256(JSON.stringify(inputs));
  const casesDigest = sha256(JSON.stringify(training.cases));
  assert(training.inputs_sha256 === inputsDigest, 'A0 inputs digest does not match training.json');
  assert(training.cases_sha256 === casesDigest, 'A0 cases digest does not match training.json');
  assert(config.training_inputs_sha256 === inputsDigest, 'A1 input digest is stale');
  assert(config.training_cases_sha256 === casesDigest, 'A1 case digest is stale');
  assert(config.case_id === 'vitest-dev/vitest#' + config.fix_pr, 'A1 case id does not match its PR');
  assert(config.repetitions_per_revision === 2, 'A1 requires two runs per revision');
  assert(config.vitest_project === 'threads', 'A1 must use the pinned threads test project');
  assert(config.score_eligible === false, 'The published A0 seed must remain unscored');

  for (const path of [config.source_path, config.test_path]) {
    assert(typeof path === 'string' && pathPattern.test(path), 'A1 path is invalid');
    assert(path.split('/').every(part => part.length > 0), 'A1 path contains an empty component');
    assert(!path.split('/').some(part => part === '..' || part === '.'), 'A1 path escapes its repository');
  }

  const input = inputs.find(row => row.repository === config.repository && row.fix_pr === config.fix_pr);
  const row = training.cases.find(item => item.id === config.case_id);
  assert(input && row, 'A1 case is missing from the A0 input or training export');
  assert(input.fixed === config.fixed_merge && input.pr_head === config.pr_head, 'A1 PR provenance differs from inputs.json');
  assert(row.provenance.fixed === config.fixed_merge && row.provenance.pr_head === config.pr_head, 'A1 provenance differs from training.json');
  assert(row.revisions.buggy_candidate === config.candidate_base && row.revisions.fixed === config.fixed_merge, 'A1 revisions differ from training.json');
  assert(row.source_paths.length === 1 && row.source_paths[0] === config.source_path, 'A1 source path differs from training.json');
  assert(row.regression.length === 1 && row.regression[0].path === config.test_path, 'A1 fixing test differs from training.json');
  assert(row.regression[0].file_sha256 === config.test_file_sha256, 'A1 test file digest differs from training.json');
  assert(row.regression[0].test_patch_sha256 === config.test_patch_sha256, 'A1 test patch digest differs from training.json');
  assert(row.prerequisites.package_manager === 'pnpm@' + config.pnpm_version, 'A1 pnpm version differs from training.json');
  assert(row.prerequisites.lockfiles.length === 1, 'A1 expects exactly one recorded lockfile');
  assert(row.prerequisites.lockfiles[0].path === 'pnpm-lock.yaml', 'A1 lockfile path differs from training.json');
  assert(row.prerequisites.lockfiles[0].sha256 === config.pnpm_lock_sha256, 'A1 lockfile digest differs from training.json');

  return {
    case_id: config.case_id,
    inputs_sha256: inputsDigest,
    cases_sha256: casesDigest,
    test_file_sha256: config.test_file_sha256,
    test_patch_sha256: config.test_patch_sha256,
    vitest_project: config.vitest_project,
  };
}

export function validateUpstreamPair(lumiRoot, upstreamRoot) {
  const manifest = validateA0Manifest(lumiRoot);
  const config = readJson(join(resolve(lumiRoot), 'benchmarks/historical/a1-vitest.json'));
  const root = resolve(upstreamRoot);

  const base = git(root, ['rev-parse', '--verify', config.candidate_base + '^{commit}']).toString().trim();
  const fixed = git(root, ['rev-parse', '--verify', config.fixed_merge + '^{commit}']).toString().trim();
  const firstParent = git(root, ['rev-parse', fixed + '^1']).toString().trim();
  assert(base === config.candidate_base, 'Candidate base commit identity changed');
  assert(fixed === config.fixed_merge, 'Fixed merge commit identity changed');
  assert(firstParent === base, 'Fixed merge first parent is not the recorded candidate base');

  const changed = git(root, ['diff', '--name-only', base, fixed, '--']).toString().split('\n').filter(Boolean).sort();
  const expectedChanged = [config.source_path, config.test_path].sort();
  assert(JSON.stringify(changed) === JSON.stringify(expectedChanged), 'A1 merge changed an unexpected path set');

  const blob = (revision, path) => git(root, ['rev-parse', revision + ':' + path]).toString().trim();
  const observedBlobs = {
    candidate_source: blob(base, config.source_path),
    fixed_source: blob(fixed, config.source_path),
    candidate_test: blob(base, config.test_path),
    fixed_test: blob(fixed, config.test_path),
    candidate_lock: blob(base, 'pnpm-lock.yaml'),
    fixed_lock: blob(fixed, 'pnpm-lock.yaml'),
  };
  assert(observedBlobs.candidate_source === config.source_blobs.candidate_base, 'Candidate source blob differs from A1 manifest');
  assert(observedBlobs.fixed_source === config.source_blobs.fixed_merge, 'Fixed source blob differs from A1 manifest');
  assert(observedBlobs.candidate_test === config.test_blobs.candidate_base, 'Candidate test blob differs from A1 manifest');
  assert(observedBlobs.fixed_test === config.test_blobs.fixed_merge, 'Fixed test blob differs from A1 manifest');
  assert(observedBlobs.candidate_lock === config.pnpm_lock_blob && observedBlobs.fixed_lock === config.pnpm_lock_blob, 'Lockfile changed across the A1 pair');

  const fixedTest = git(root, ['cat-file', 'blob', fixed + ':' + config.test_path], true);
  assert(sha256(fixedTest) === manifest.test_file_sha256, 'Fixed test file SHA-256 differs from A0 training export');
  const lockfile = git(root, ['cat-file', 'blob', fixed + ':pnpm-lock.yaml'], true);
  assert(sha256(lockfile) === config.pnpm_lock_sha256, 'Fixed pnpm lockfile SHA-256 differs from A0 training export');
  const patch = git(root, [
    'diff',
    '--no-ext-diff',
    '--no-textconv',
    '--no-color',
    '--no-renames',
    '--no-indent-heuristic',
    '--diff-algorithm=myers',
    '--full-index',
    '--src-prefix=a/',
    '--dst-prefix=b/',
    '--unified=0',
    base,
    fixed,
    '--',
    config.test_path,
  ], true);
  assert(sha256(patch) === manifest.test_patch_sha256, 'Fixing test patch SHA-256 differs from A0 training export');

  const pkg = JSON.parse(git(root, ['cat-file', 'blob', fixed + ':package.json'], true).toString('utf8'));
  assert(pkg.packageManager === 'pnpm@' + config.pnpm_version, 'Vitest packageManager field changed');
  assert(pkg.engines?.node === config.node_range, 'Vitest Node engine range changed');

  return {
    case_id: manifest.case_id,
    inputs_sha256: manifest.inputs_sha256,
    cases_sha256: manifest.cases_sha256,
    candidate_base: base,
    fixed_merge: fixed,
    first_parent: firstParent,
    changed_paths: changed,
    blobs: observedBlobs,
    test_file_sha256: manifest.test_file_sha256,
    test_patch_sha256: manifest.test_patch_sha256,
    pnpm_lock_sha256: config.pnpm_lock_sha256,
    pnpm_version: pkg.packageManager,
    node_range: pkg.engines.node,
  };
}

function testAssertions(report, testName) {
  if (!Array.isArray(report.testResults)) return [];
  return report.testResults.flatMap(result => Array.isArray(result.assertionResults) ? result.assertionResults : [])
    .filter(assertion => assertion.fullName === testName);
}

export function summarizeA1Runs(lumiRoot, records, workerImageId, pnpmVersion) {
  const {case_id, inputs_sha256, cases_sha256} = validateA0Manifest(lumiRoot);
  const config = readJson(join(resolve(lumiRoot), 'benchmarks/historical/a1-vitest.json'));
  assert(Array.isArray(records), 'A1 run records must be an array');
  const required = [];
  for (const revision of ['candidate_base', 'fixed_merge']) {
    for (let repetition = 1; repetition <= config.repetitions_per_revision; repetition++) required.push(`${revision}-${repetition}`);
  }
  assert(records.length === required.length, `A1 expected ${required.length} runs`);
  const names = records.map(record => `${record.revision}-${record.repetition}`);
  assert(new Set(names).size === required.length && required.every(name => names.includes(name)), 'A1 run set is incomplete or duplicated');
  assert(typeof workerImageId === 'string' && workerImageId.startsWith('sha256:'), 'A1 worker image ID is missing');
  assert(pnpmVersion === config.pnpm_version, 'A1 pnpm version differs from the pinned case');

  const runs = records.map(record => {
    const expected = config.expected[record.revision];
    assert(expected, `Unknown A1 revision label: ${record.revision}`);
    assert(Number.isSafeInteger(record.repetition) && record.repetition >= 1 && record.repetition <= config.repetitions_per_revision, 'A1 repetition number is invalid');
    const matches = testAssertions(record.report, config.test_name);
    assert(matches.length === 1, `${record.revision}-${record.repetition} did not report exactly one target test`);
    const target = matches[0];
    assert(target.status === expected.test_status, `${record.revision}-${record.repetition} target test status was ${target.status}`);
    assert(record.exit_code === expected.exit_code, `${record.revision}-${record.repetition} Vitest exit code was ${record.exit_code}`);
    const success = expected.exit_code === 0;
    assert(record.report.success === success, `${record.revision}-${record.repetition} JSON report success flag disagrees with exit code`);
    assert(record.report.numFailedTests === (success ? 0 : 1), `${record.revision}-${record.repetition} ran unexpected failing tests`);
    assert(record.report.numPassedTests === (success ? 1 : 0), `${record.revision}-${record.repetition} ran unexpected passing tests`);
    assert(typeof record.node_version === 'string' && /^v22\.(?:1[2-9]|[2-9]\d)\./.test(record.node_version), 'A1 worker Node version is outside the pinned Node 22 range');
    return {
      revision: record.revision,
      repetition: record.repetition,
      exit_code: record.exit_code,
      target_test_status: target.status,
      node_version: record.node_version,
      passed_tests: record.report.numPassedTests,
      failed_tests: record.report.numFailedTests,
      pending_tests: record.report.numPendingTests,
      report_sha256: sha256(record.report_bytes),
    };
  });
  assert(new Set(runs.map(run => run.node_version)).size === 1, 'A1 repetitions used different Node versions');

  return {
    schema_version: 1,
    milestone: 'A1',
    case_id,
    status: 'demonstrated',
    split: 'training',
    score_eligible: false,
    unique_case_count: 1,
    repetitions_per_revision: config.repetitions_per_revision,
    candidate_base: config.candidate_base,
    fixed_merge: config.fixed_merge,
    test_path: config.test_path,
    test_name: config.test_name,
    vitest_project: config.vitest_project,
    test_file_sha256: config.test_file_sha256,
    test_patch_sha256: config.test_patch_sha256,
    inputs_sha256,
    cases_sha256,
    worker_image_id: workerImageId,
    worker_node_version: runs[0].node_version,
    pnpm_version: pnpmVersion,
    network: 'none during all test runs',
    project_code_execution: 'isolated container only',
    secrets_in_worker: false,
    original_ci_on_candidate_base: config.buggy_candidate_ci.status,
    runs,
  };
}

function readRunDirectory(resultsRoot, revision, repetition) {
  const directory = join(resultsRoot, `${revision}-${repetition}`);
  const reportBytes = readFileSync(join(directory, 'report.json'));
  const run = readJson(join(directory, 'run.json'));
  assert(run.revision === revision && run.repetition === repetition, `${revision}-${repetition} run metadata is mislabeled`);
  return {
    revision,
    repetition,
    exit_code: run.exit_code,
    node_version: run.node_version,
    report_bytes: reportBytes,
    report: JSON.parse(reportBytes.toString('utf8')),
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, ...args] = process.argv.slice(2);
  if (command === 'validate' && args.length === 3) {
    const [lumiRoot, upstreamRoot, outputPath] = args;
    const result = validateUpstreamPair(lumiRoot, upstreamRoot);
    writeFileSync(outputPath, JSON.stringify(result, null, 2) + '\n');
    console.log(JSON.stringify({ok: true, case_id: result.case_id, fixed: result.fixed_merge, candidate: result.candidate_base}));
  } else if (command === 'summarize' && args.length === 4) {
    const [lumiRoot, resultsRoot, workerImageId, outputPath] = args;
    const trainingBytes = readFileSync(join(resolve(lumiRoot), 'benchmarks/historical/training.json'));
    const rebuiltBytes = readFileSync(join(resultsRoot, 'training-rebuilt.json'));
    const a0Status = readFileSync(join(resultsRoot, 'a0-rebuild.status'), 'utf8').trim();
    assert(a0Status === 'exact-match' && trainingBytes.equals(rebuiltBytes), 'A0 rebuild was not byte-identical');
    const records = [];
    const config = readJson(join(resolve(lumiRoot), 'benchmarks/historical/a1-vitest.json'));
    for (const revision of ['candidate_base', 'fixed_merge']) {
      for (let repetition = 1; repetition <= config.repetitions_per_revision; repetition++) records.push(readRunDirectory(resultsRoot, revision, repetition));
    }
    const pnpmVersion = readFileSync(join(resultsRoot, 'pnpm-version.txt'), 'utf8').trim();
    const result = summarizeA1Runs(lumiRoot, records, workerImageId, pnpmVersion);
    result.a0_export = {
      status: 'byte-identical',
      training_json_sha256: sha256(rebuiltBytes),
      case_count: readJson(join(resolve(lumiRoot), 'benchmarks/historical/training.json')).cases.length,
    };
    writeFileSync(outputPath, JSON.stringify(result, null, 2) + '\n');
    console.log(JSON.stringify({status: result.status, case_id: result.case_id, repetitions_per_revision: result.repetitions_per_revision}));
  } else {
    throw new Error('Usage: a1-vitest.mjs validate LUMI_ROOT VITEST_REPO OUTPUT_JSON | summarize LUMI_ROOT RESULTS_ROOT WORKER_IMAGE_ID OUTPUT_JSON');
  }
}
