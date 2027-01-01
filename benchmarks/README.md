# Benchmark protocol

See the [A0 training export](historical/README.md), [paired replay and 200-PR experiment](replay-comparison/README.md) and [case leads](candidates.md). No independent held-out detection rate has been established.

[Zero-config mutation runs](auto-mutation/README.md) exercise seven open-source packages with injected changes. Keep them outside the real-defect score.

## Build and freeze the corpus

Use licensed public bug-fix histories or explicitly authorized real changes. Include at least 30 in-scope actual defects and >=60 matched clean controls from several projects. Split by repository before tuning: hold out at least one project and label train/holdout. Include ordinary correctness regressions, changed behavior, boundary conditions, test weakening, skipped/deleted tests, existing flaky tests, configuration changes, coverage/mutation gaps and harmless refactors. Record eligibility and supported stack before observing Lumi outputs. Do not remove misses or difficult cases after seeing results.

The detailed HO-008, HO-010, HO-012, FW-007, FW-008, FW-009 and EX-003 cases and their paired outcomes are public training/mechanics examples; FW-010 now has a paired replay but remains a provisional related Fastify lead. Exclude Hono and Fastify from blind holdout metrics. HO-012 is a test-quality source check and does not run Hono. EX-003 has two targeted control tests that pass in the isolated worker, but its control labels remain provisional and no alternative baseline exists. Koa was publicly named as a prospective holdout before an unseen split was frozen, so it is training-only and excluded from blind metrics. Keep any future heldout repository names, case identities, labels, fixing tests, and results in owner-only custody. A project counts as held out only when its case labels and post-fix tests are withheld from every evaluated tool.

For each real defect, record immutable buggy and fixed revisions, requirement/expected behavior, source of ground truth (issue/PR/test or independent maintainer review), exact reproduction, dependency and environment prerequisites, ordinary CI baseline, and matched clean controls. A benchmark case may include a test written after a bug was discovered; isolate it from the baseline and from tools that would not have had that information. Prevent target leakage by recording what evidence each tool gets.

## Match clean controls

For each scored defect, assign at least two clean controls before viewing any Lumi or alternative output. A matched control must come from the same repository and language/runtime; a cross-repository control remains supplementary and cannot satisfy this requirement. Record changed-file count, additions and deletions, file classes, primary source modules, test locations, CI coverage and the reason each control is comparable. Existing exploratory runs that predate matching remain training/mechanics evidence and stay outside the scored cohort.

For a source-level defect, require each matched control to change runtime source and tests in a comparable subsystem. A docs-only or test-only change cannot stand in for a runtime-and-test change. Prefer the same number of changed files; allow at most one file difference. Keep the total changed-line counts within 2:1. If a candidate misses a rule, retain it as an unmatched lead and state why.

A clean label needs source or requirement review by someone other than the case author, exact base and PR-head revisions, relevant CI outcomes, and no known or reproduced regression. Green CI alone does not prove a control clean. Before scoring, freeze each pair and all exclusions; withhold held-out labels, post-fix tests and match identities from every evaluated tool.

Maintain a separate adversarial synthetic suite for missing, stale, forged or tampered required evidence, disabled checks, timeouts, malformed reports and hostile paths. Synthetic cases demonstrate trust behavior; they are not counted as real production defects.

## Run paired comparisons

Run existing CI, Lumi, and a competent alternative (independent model review or relevant specialist) on identical revisions and equivalent environments. Record exact tool versions, configs, policy hashes, available inputs, machine, runtime, model/token/cost where relevant, and comparable time/compute budgets. Do not weaken the alternative. Use disposable secret-free workers for untrusted code. Run seeded or flaky checks multiple times when appropriate; report run-to-run variance. Separate deterministic from AI-assisted modes. Preserve failures, unknowns and excluded cases with reasons.

A true defect detection requires independent adjudication and a reproducible behavioral discrepancy or established violated requirement, not merely a high risk score or a surviving mutant. A candidate regression is not a confirmed defect until reviewed. Count each distinct defect once. On a clean control, a false block means a valid change would be blocked by the evaluated required policy; report advisory false signals separately. Policy-required unknowns may legitimately block deployment, but count their friction separately and never silently discard them.

## Required metrics

| Metric | Definition / target |
| --- | --- |
| In-scope defect recall | Confirmed detected actual defects / all eligible labeled defects; target >=80%, unknowns are not detections |
| Incremental detection | Confirmed defects found by Lumi but missed by the baseline under the specified budget / all eligible labeled defects; also report raw count |
| False blocking | Clean controls blocked without a legitimate independently defined required failure / all eligible clean controls; target <=5%; report unknown blocking separately |
| Advisory noise | False/unhelpful distinct signals / all reviewed distinct signals, with unresolved count separate |
| Evidence integrity | Zero known false passes for missing/tampered required evidence in the adversarial suite |
| Reproducibility | Independently reproduced counterexamples / all claimed reproducible counterexamples |
| Friction | Install/activation time, human operation and triage minutes, unneeded rework; report p50/p95 and sample size |
| Runtime/cost | Cold/warm, change size, machine, baseline runtime and added runtime; report p50/p95, resource use and model spend |
| Unknowns | Inconclusive, unsupported, timeout, setup error and not-run counts, separately by tool and case |

Report raw numerator/denominator and uncertainty (e.g. Wilson confidence intervals for rates); small samples do not establish guarantees. Report per-stack/defect-class and holdout results. Do not count multiple runs of one case as independent defects. Document any exclusions and why they were predefined. Do not publish an overall ranking before comparable real results.

## Restricted proposal smoke status

PL-001 is a training case. Its caller-authored test and manifest are stored under `benchmarks/cases/pl001/`; `benchmarks/sandbox/Dockerfile` defines a pinned Node worker image. The earlier workstation run is disqualified because it lacked a separate secret-free restricted worker. The hosted [PL-001 isolated workflow run](https://github.com/RunLumi/lumi-verify/actions/runs/50568426521) completed successfully: one caller-authored test failed on the defective revision and passed on the fix in the no-network container. The [result artifact](https://github.com/RunLumi/lumi-verify/actions/runs/50568426521/artifacts/17341523816) preserves the digested output. This is a safe mechanics check only; no benchmark score, independent contract label, matched clean control or alternative baseline is claimed.

## PL-002 safe paired proposal replay — 2026-12-20

The hosted isolated workflow [50601864850](https://github.com/RunLumi/lumi-verify/actions/runs/50601864850) on Lumi head `3348c6f` used exact p-limit base `42599ebbbb1228a5bdab381fcf8f4ac20eb8d551` and fixed head `1183b5d50a21a3b5825bdf111341552d3de35701`. On Node 22.14.0/Linux x64, one caller-authored TAP test failed on the defective revision (exit 1, one failure, 89 ms) and passed on the fix (exit 0, one pass, 113 ms), with no skips/todos/cancellations. Artifact https://github.com/RunLumi/lumi-verify/actions/runs/50601864850/artifacts/17355648025 has ZIP SHA-256 `eae8b622fd919010c6407f2e3a1cc8cb07f1920ba51651f4d626ff976d92d116`; manifest SHA-256 `3859f5b2db3de446a83b7a989fa7b47612ce8a6a8eff649049ec1575ba67eefe`; test SHA-256 `381fe011f204d503bc251331f1a453c3e49bf26b15ed7f85726bcd620acbfa15`; result JSON SHA-256 `7e15a7b15313b2d11e95b5c761ece99a5a323029df95419e3b7d9568974199df`.

This is a safe mechanics result, not a benchmark score or M1 catch. The baseline docs do not promise detached `limit.map()` calls, no independent contract review exists, and no matched clean control or alternative baseline has run. Keep PL-002 provisional and outside the eligible denominator.

## HO-008 safe paired proposal replay — 2026-12-20 (unscored)

The hosted isolated workflow [50614130461](https://github.com/RunLumi/lumi-verify/actions/runs/50614130461) on Lumi head `d5d43edd9e3d96dcb484e259aa2d8e7b0bddc8d9` used exact Hono revisions `e15d4f63d2335a62be249f9e5c315047ff5ac5dc` and `68c98e257100209110ae07cd84b7ef631fc462f9`. On Node 22.14.0/Linux x64 and Git 2.39.5, the pinned worker image `sha256:2526d4822898825a6f4169e8625f635b9d49c00798dc6d3dfb6474ed289006be` ran one caller-authored Node test. It failed on the defective revision (exit 1, one failure, 310 ms) and passed on the fix (exit 0, one pass, 304 ms), with no skips/todos/cancellations. The test first checked a valid in-tree symlink, then verified the outside symlink wrote no file after rejection. The raw diagnostic repeat in the action log showed `outsideWritten=true` on the baseline and `HO008_EXPECTATION_OK` on the fixed revision.

The [result artifact](https://github.com/RunLumi/lumi-verify/actions/runs/50614130461/artifacts/17360987335) has ZIP SHA-256 `50797aa8f40bb6efbab9262d76251da0db4647b78aefad729018c35ea0f2cebf`; manifest SHA-256 `578f60a60ad1ae1a667fc5d0708139e9ef4dbfbfc979d16aa30df3793b4e0984`; test SHA-256 `0bcf2b6c49fd7bf07a2be4ea114d2f9c14d7420ca7777694dcbaa622bb87cf9e`.

This is a safe proposal mechanics result, not a benchmark score or M1 catch. The Hono maintainer approved the fix, but independent benchmark adjudication, a matched clean PR, an alternative baseline, and a frozen cohort are still missing. Keep HO-008 outside the eligible denominator.

## HO-010 safe paired proposal replay — 2026-12-20 (unscored)

The hosted isolated workflow [50617118637](https://github.com/RunLumi/lumi-verify/actions/runs/50617118637) on Lumi head `f99a99aa5198be2566d8e7521f714e22e86da549` used exact Hono base `edd138ee3049749190de3dcd7e32d7bcbf224e41` and PR #5381 head `bcf5a8d596b17c04f4fdfd7f6f8212cf00b029f0`. On Node 22.14.0/Linux x64, one caller-authored test called `toSSG` twice in the same process with real `node:fs/promises`, removing the first output tree between runs. It failed on the defective revision (exit 1, one failure, 394 ms) and passed on the fix (exit 0, one pass, 390 ms), with no skips/todos/cancellations. The diagnostic repeat showed the second baseline write failed with `ENOENT`; the fixed run wrote the nested route again.

Artifact `17362307073` has ZIP SHA-256 `be384b36ac65452272f88bbbd5b35de0592d8b5f29354ede8b27abf68d2b8ba8`; manifest SHA-256 `9583e8a9ec82211debcfecb94884cacc9124728be4796ff0f5b247333afdbb1a`; test SHA-256 `37aa3c810d93c438cb7784e418b819daf32b8bd6f9be612ef13b90be3714cc48`.

This is a safe proposal mechanics result, not a benchmark score or M1 catch. Hono member `yusukebe` approved the fix; separate benchmark adjudication, matched clean controls, a competent alternative, and a frozen cohort remain missing. Keep HO-010 outside the eligible denominator.

## Result record

Commit permissioned evidence or a reproducible reference: case ID, cohort/label, revisions, ground truth, setup, exact commands, versions, baseline outcome, Lumi outcome, alternative outcome, reviewer decision, elapsed time/cost, report hash/artifact, limitations and reproduction. Keep sensitive data private. See [pilot](../docs/pilot.md) for real-PR observational metrics, which are distinct from curated benchmark results.

If the comparison does not improve detection or reduce human effort at acceptable overhead, narrow the problem or reuse/contribute upstream rather than increasing breadth.

[Offline assertion weakening study](assertions/README.md) tracks separate exploratory outcomes. It is excluded from the scored defect corpus.

## Score reviewed pairs

Run `node benchmarks/score.mjs observations.json` on a private JSON array after independent labeling and freezing. Each row needs a unique id, repo, runtime, 40-character `sha`, source record, split (train or holdout), label (defect or clean), and a `comparison` object with `head_sha` (equal to the row's `sha`), `change_role`, `source_kind`, and SHA-256 digests for the blind input packet, shared budget, and common environment profile. `bug-introduction` and `clean-change` rows use `source_kind: pull-request` or `commit` and also require `base_sha` and `patch_sha256`. `issue-reported-defect` rows use `source_kind: issue` with a direct issue URL, set `base_sha` and `patch_sha256` to null, and bind `head_sha` to the exact buggy snapshot; the blind input digest covers the issue report plus that snapshot. Defect rows use `bug-introduction` for an original bug-introducing change or `issue-reported-defect` for an independently reviewed issue-level case; clean rows use `clean-change`. Do not score a fix PR body as an issue report or a defect introduction. It also needs three observations named `ci`, `agent`, and `lumi`.

Each observation has result (`detected`, `clear`, or `unknown`), positive integer `ms`, nonnegative integer `tokens` or null, and the same revision, input, budget, and environment-profile digests as the row. The environment-profile digest names the shared compatibility contract; `environment_sha256` records each actual run environment. For `bug-introduction` and `clean-change` rows, compute `patch_sha256` from the exact `git diff --binary BASE_SHA HEAD_SHA` bytes. Compute JSON-manifest digests from UTF-8 canonical JSON with keys sorted recursively, no insignificant whitespace, and no trailing newline. Compute `artifact_sha256` from the exact retained artifact bytes. Record the tool version, config digest, actual environment digest, and evidence reference. Set `labels_visible` and `fixing_test_visible` to false. Use the whole agent-plus-Lumi run for `lumi`. Clean rows reference their defect id via `match`. See `test/benchmark-score.test.mjs` for synthetic data.

`comparison.input_mode` is either `pr-review` or `issue-triage`. Use one mode, one budget digest, and one environment-profile digest per score call; match each clean control to its defect's mode. PR-review rows cannot reuse a repository commit. Issue-triage rows may share a snapshot only when each issue packet has a distinct digest. Issue-triage controls are nondefect issue reports, not PR changes.

Only independently confirmed detections count. On a clean case detected means a false block. The scorer separates unknowns, requires two distinct controls per defect, rejects repository leakage, fix PRs mislabeled as defect introductions, and mismatched declared revisions, patch/input/budget/environment profiles, and computes median paired time overhead. It cannot authenticate labels, hashes, change roles, or blindness, or assess matching quality. Independent custody review must verify the referenced artifacts and the contents behind each digest. A zero baseline detection count yields undefined relative gain. Do not treat missing token counts as zero.
