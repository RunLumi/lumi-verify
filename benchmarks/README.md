# Benchmark protocol

The benchmark is the project quality anchor, not marketing decoration. No measured corpus results exist as of 2026-12-14. [Candidate cases](candidates.md) are leads, not completed runs.

## Build and freeze the corpus

Use licensed public bug-fix histories or explicitly authorized real changes. Include at least 30 in-scope actual defects and >=60 matched clean controls from several projects. Split by repository before tuning: hold out at least one project and label train/holdout. Include ordinary correctness regressions, changed behavior, boundary conditions, test weakening, skipped/deleted tests, existing flaky tests, configuration changes, coverage/mutation gaps and harmless refactors. Record eligibility and supported stack before observing Lumi outputs. Do not remove misses or difficult cases after seeing results.

For each real defect, record immutable buggy and fixed revisions, requirement/expected behavior, source of ground truth (issue/PR/test or independent maintainer review), exact reproduction, dependency and environment prerequisites, ordinary CI baseline, and matched clean controls. A benchmark case may include a test written after a bug was discovered; isolate it from the baseline and from tools that would not have had that information. Prevent target leakage by recording what evidence each tool gets.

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

## Result record

Commit permissioned evidence or a reproducible reference: case ID, cohort/label, revisions, ground truth, setup, exact commands, versions, baseline outcome, Lumi outcome, alternative outcome, reviewer decision, elapsed time/cost, report hash/artifact, limitations and reproduction. Keep sensitive data private. See [pilot](../docs/pilot.md) for real-PR observational metrics, which are distinct from curated benchmark results.

If the comparison does not improve detection or reduce human effort at acceptable overhead, narrow the problem or reuse/contribute upstream rather than increasing breadth.
