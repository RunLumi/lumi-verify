// Discovery is training-only. Commit subjects suggest PR numbers. Verify each
// one with the host, the actual PR diff and independent review before use.
import {readFileSync} from 'node:fs';
import {join, posix, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {validateA0Manifest} from './a1-vitest.mjs';
import {sizeIssues} from './check-a2.mjs';
import {fileClass, firstParentChanges, inspectPull, validateInputs} from './mine.mjs';
import {hash} from '../../src/git.mjs';

const directory = fileURLToPath(new URL('.', import.meta.url));
const depth = 200;
const size = row => ({changed_files: row.files.length, changed_lines: row.additions + row.deletions});
const statsDigest = row => hash(JSON.stringify([[...row.files].sort(), row.additions, row.deletions]));
const read = name => JSON.parse(readFileSync(join(directory, name), 'utf8'));

function matchSource(item, files) {
  const sources = files.filter(p => fileClass(p) === 'source');
  if (!sources.length || !files.some(p => fileClass(p) === 'test')) return 'file_classes';
  if (sources.some(p => item.source_paths.includes(p))) return 'file';
  const directories = new Set(item.source_paths.map(p => posix.dirname(p)));
  return sources.some(p => directories.has(posix.dirname(p))) ? 'directory' : 'other_directory';
}

export function findLeads(item, [fix, ...history]) {
  if (fix.commit !== item.revisions.fixed || fix.parent !== item.revisions.buggy_candidate ||
      fix.pr !== item.provenance.fix_pr || fix.unsupported || !item.source_paths.every(p => fix.files.includes(p)) ||
      !item.regression.every(test => fix.files.includes(test.path)))
    throw Error('Target does not match A0 for ' + item.id);
  const exclusions = {};
  const leads = [];
  const newer = [fix];
  const seen = new Set([fix.pr]);

  function exclude(reason) {
    exclusions[reason] = (exclusions[reason] ?? 0) + 1;
  }
  for (const row of history) {
    const match = matchSource(item, row.files);
    if (!row.pr) exclude('no_pr_number');
    else if (seen.has(row.pr) || row.commit === fix.parent) exclude('overlap');
    else if (row.unsupported) exclude('unsupported_diff');
    else if (sizeIssues(size(fix), size(row)).length) exclude('size');
    else if (match !== 'file' && match !== 'directory') exclude(match);
    else if (newer.some(next => next.subject.match(/#\d+\b/g)?.includes('#' + row.pr) ||
      next.subject.includes(row.commit.slice(0, 7)))) exclude('later_reference');
    else leads.push({
      pr: row.pr, merge: row.commit, source_match: match,
      same_test_file: item.regression.some(test => row.files.includes(test.path)),
      ...size(row), stats_sha256: statsDigest(row), days_before_fix: Math.trunc((fix.seconds - row.seconds) / 86400),
    });
    seen.add(row.pr);
    newer.push(row);
  }
  return {id: item.id, scanned: history.length, exclusions, leads};
}

// The public snapshot binds the discovery result to separately retrieved PR
// metadata. A missing or conflicting record invalidates the whole comparison.
export function verifyPulls(report, snapshot, cases, root) {
  if (snapshot.schema_version !== 1 || snapshot.milestone !== 'A2' || snapshot.score_eligible !== false ||
      snapshot.status !== 'public-training-leads' || snapshot.training_cases_sha256 !== report.training_cases_sha256 ||
      snapshot.groups_sha256 !== hash(JSON.stringify(report.groups)))
    throw Error('Stale or ineligible A2 snapshot');
  const pins = snapshot.pulls;
  validateInputs(pins.map(p => ({...p, fix_pr: p.pr, fixed: p.fixed_merge})));
  const pending = new Map(pins.map(p => [p.repository + '#' + p.pr, p]));
  for (const group of report.groups) {
    const item = cases.find(c => c.id === group.id);
    for (const lead of group.leads) {
      const key = item.provenance.repository + '#' + lead.pr;
      const pin = pending.get(key);
      if (!pin || pin.fixed_merge !== lead.merge || pin.changed_files !== lead.changed_files ||
          pin.additions + pin.deletions !== lead.changed_lines)
        throw Error('Missing or conflicting PR metadata for ' + key);
      const diff = inspectPull(root, pin.repository, pin.pr, pin);
      if (statsDigest(diff) !== lead.stats_sha256 || diff.additions !== pin.additions || diff.deletions !== pin.deletions ||
          diff.files.length !== pin.changed_files || matchSource(item, diff.files) !== lead.source_match)
        throw Error('PR branch diff differs from lead for ' + key);
      pending.delete(key);
    }
  }
  if (pending.size) throw Error('Unmatched PR metadata');
  return pins.length;
}

export function discoverAll(clones, pulls) {
  const {cases_sha256} = validateA0Manifest(resolve(directory, '../..'));
  const {cases} = read('training.json');
  const groups = cases.map(item => {
    const cwd = join(clones, item.provenance.repository);
    const changes = firstParentChanges(cwd, item.revisions.fixed, depth + 1);
    return findLeads(item, changes);
  });
  const report = {schema_version: 1, milestone: 'A2', status: 'training-leads', score_eligible: false,
    training_cases_sha256: cases_sha256, history_depth: depth, groups_sha256: hash(JSON.stringify(groups)), groups};
  report.pr_diffs_checked = 0;
  if (pulls) {
    const snapshot = read('a2-leads.json');
    report.pr_diffs_checked = verifyPulls(report, snapshot, cases, pulls);
    report.pulls_sha256 = hash(JSON.stringify(snapshot.pulls));
  }
  return report;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [root, flag, pulls, ...extra] = process.argv.slice(2);
    if (!root || extra.length || (flag !== undefined && (flag !== '--verify-pulls' || !pulls)))
      throw Error('Usage: discover-a2.mjs CLONES_ROOT [--verify-pulls PR_CLONES_ROOT]');
    console.log(JSON.stringify(discoverAll(root, pulls), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 3;
  }
}
