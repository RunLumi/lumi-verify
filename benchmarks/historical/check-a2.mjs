// Public training metadata only. No test execution, label promotion or scoring.
import {readFileSync, readdirSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {hash} from '../../src/git.mjs';
import {validateA0Manifest} from './a1-vitest.mjs';
import {fileClass, inspectPull, validateInputs} from './mine.mjs';

const directory = fileURLToPath(new URL('.', import.meta.url));
const read = name => JSON.parse(readFileSync(join(directory, name), 'utf8'));
const sha = value => typeof value === 'string' && /^[0-9a-f]{40}$/.test(value);
const count = value => Number.isSafeInteger(value) && value >= 0;

function requireFact(condition, message) {
  if (!condition) throw Error(message);
}

export function readScreens() {
  return readdirSync(directory).filter(name => /^a2-screen-.*\.json$/.test(name)).sort().map(read);
}

function checkPR(repository, row, target, training, gitRoot) {
  const number = target ? row.fix_pr : row.pr;
  const url = target ? row.fix_pr_url : row.url;
  const parent = target ? row.candidate_base : row.merge_parent;
  const id = repository + '#' + number;
  const check = (ok, reason) => requireFact(ok, id + ' ' + reason);
  validateInputs([{repository, fix_pr: number, fixed: row.fixed_merge, pr_head: row.pr_head, merged_at: row.merged_at}]);
  check(url === 'https://github.com/' + repository + '/pull/' + number &&
    (row.repository === undefined || row.repository === repository), 'repository or URL differs');
  check(sha(parent) && sha(row.pr_base) && row.pr_base !== row.pr_head && parent !== row.fixed_merge, 'invalid base or parent');
  check((row.split ?? 'training') === 'training' && (row.score_eligible ?? false) === false, 'outside training');
  const known = training.get(id);
  if (known) {
    check(row.pr_head === known.provenance.pr_head && row.fixed_merge === known.revisions.fixed &&
      row.merged_at === known.provenance.merged_at && parent === known.revisions.buggy_candidate, 'differs from A0');
    check(known.source_paths.every(path => row.source_paths.includes(path)) &&
      known.regression.every(test => row.test_paths.includes(test.path)), 'omits A0 paths');
  }

  const paths = [];
  for (const kind of ['source', 'test', 'other']) {
    const list = row[kind + '_paths'] ?? (kind === 'other' ? [] : null);
    check(Array.isArray(list) && (kind === 'other' || list.length) &&
      list.every(path => fileClass(path) === kind), 'invalid ' + kind + ' paths');
    paths.push(...list);
  }
  check(new Set(paths).size === paths.length && paths.length === row.changed_files, 'inconsistent file counts');
  check([row.additions, row.deletions, row.changed_lines].every(count) && row.changed_lines > 0 &&
    row.additions + row.deletions === row.changed_lines, 'inconsistent line counts');
  if (gitRoot) {
    const result = inspectPull(gitRoot, repository, number, row);
    check(result.parent === parent && result.additions === row.additions && result.deletions === row.deletions &&
      JSON.stringify(result.files) === JSON.stringify(paths.sort()), 'differs from local Git objects');
  }
  return id;
}

function checkScreen(screen) {
  const {cohort, match_rules: rules, target} = screen;
  requireFact(screen.schema_version === 1 && screen.milestone === 'A2' &&
    ['candidate-pair-screened-not-frozen', 'screening-incomplete'].includes(screen.status) &&
    screen.score_eligible === false && screen.lumi_outputs_observed_for_controls === false &&
    cohort.training_repository === target.repository && cohort.frozen === false &&
    Array.isArray(cohort.heldout_repositories) && cohort.heldout_repositories.length === 0,
    'Only unobserved, unfrozen public training screens are supported');
  requireFact(rules.same_repository_and_runtime === true && rules.runtime_source_and_tests_required === true &&
    rules.comparable_subsystem_required === true && rules.changed_file_difference_max === 1 &&
    rules.changed_line_ratio_max === '2:1' && rules.clean_label_requires_independent_review === true &&
    rules.holdout_status === 'not-frozen', 'Unexpected match rules');
  requireFact(Array.isArray(screen.controls), 'Missing control list');
}

export function sizeIssues(target, control) {
  const issues = [];
  if (Math.abs(target.changed_files - control.changed_files) > 1) issues.push('file-count');
  const [a, b] = [target.changed_lines, control.changed_lines];
  if (Math.max(a, b) > 2 * Math.min(a, b)) issues.push('line-ratio');
  return issues;
}

// A traceable CI observation is still only PR metadata, never a clean label.
function ciStatus(repository, evidence) {
  if (evidence?.status === 'success' && Number.isSafeInteger(evidence.run_id) && evidence.run_id > 0 &&
      evidence.url === 'https://github.com/' + repository + '/actions/runs/' + evidence.run_id) return 'success';
  return 'unknown';
}

export function audit(screens, gitRoot) {
  const seed = validateA0Manifest(resolve(directory, '../..'));
  const training = new Map(read('training.json').cases.map(row => [row.id, row]));
  const repositories = new Set([...training.values()].map(row => row.provenance.repository));
  const fixPins = new Set([...training.values()].flatMap(row => [row.provenance.pr_head, row.revisions.fixed]));
  const targets = new Set();
  const seenControls = new Set();
  for (const screen of screens) {
    checkScreen(screen);
    const {target} = screen;
    requireFact(repositories.has(target.repository), 'Repository outside public training');
    const id = checkPR(target.repository, target, true, training, gitRoot);
    requireFact(!targets.has(id), 'Duplicate screen target');
    targets.add(id);
    fixPins.add(target.fixed_merge);
    fixPins.add(target.pr_head);
  }
  const groups = screens.map(({target, controls}) => {
    const repository = target.repository;
    const id = repository + '#' + target.fix_pr;
    const comparisons = controls.map(control => {
      const key = checkPR(repository, control, false, training, gitRoot);
      requireFact(key !== id && !seenControls.has(key) &&
        !seenControls.has(control.fixed_merge) && !seenControls.has(control.pr_head), 'Self or reused control');
      seenControls.add(key);
      seenControls.add(control.fixed_merge);
      seenControls.add(control.pr_head);
      requireFact(['pending', 'provisional-presumed-clean'].includes(control.independent_review?.label) &&
        typeof control.match === 'string' && control.match.trim(), 'Expected provisional review and match rationale');
      const issues = sizeIssues(target, control);
      if (training.has(key) || targets.has(key) || fixPins.has(control.fixed_merge) || fixPins.has(control.pr_head))
        issues.push('also-fix-target');
      if ([target.pr_base, target.candidate_base].includes(control.fixed_merge)) issues.push('control-is-target-base');
      if ([control.pr_base, control.merge_parent].includes(target.fixed_merge)) issues.push('target-is-control-base');
      const base = ciStatus(repository, control.base_ci);
      const head = ciStatus(repository, control.head_ci);
      if (base === 'unknown') issues.push('base-ci-unknown');
      if (head === 'unknown') issues.push('head-ci-unknown');
      return {id: key, review: control.independent_review.label, issues};
    });
    return {id, in_a0: training.has(id), a1_seed: id === seed.case_id,
      missing_candidates: Math.max(0, 2 - controls.length), controls: comparisons};
  });
  return {
    schema_version: 1, milestone: 'A2', status: 'incomplete', score_eligible: false,
    training_cases_sha256: seed.cases_sha256, screens_sha256: hash(JSON.stringify(screens)),
    training_cases: training.size, unscreened: [...training.keys()].filter(id => !targets.has(id)),
    groups, frozen_pairs: 0, heldout_custody: 'unverified',
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    requireFact(!args.length || (args.length === 2 && args[0] === '--git' && args[1]),
      'Usage: check-a2.mjs [--git CLONES_ROOT]');
    const screens = readScreens();
    const report = audit(screens, args[1]);
    if (args[1]) console.error('Git objects checked for ' + screens.reduce((n, s) => n + 1 + s.controls.length, 0) + ' PRs');
    console.log(JSON.stringify(report, null, 2));
    process.exitCode = 2; // Incomplete evidence is never a pass.
  } catch (error) {
    console.error(error.message);
    process.exitCode = 3;
  }
}
