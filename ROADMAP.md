# Outcome-gated roadmap

This is the execution source of truth. See [strategy](docs/strategy.md), [AGENTS](AGENTS.md) and [pilot](docs/pilot.md). Old iteration notes are archived in [development history](docs/development-history.md).

## Current baseline — 2026-12-14

| Area | State | Evidence / limitation |
| --- | --- | --- |
| Alpha.8 | Last fully green baseline | [PR #2](https://github.com/RunLumi/lumi-verify/pull/2), merge d5d266b; [six-platform/Node matrix](https://github.com/RunLumi/lumi-verify/actions/runs/49140782713), [real Stryker](https://github.com/RunLumi/lumi-verify/actions/runs/49140782710) passed |
| Planning, Git hooks, branch review, PR Action, LCOV import | Implemented | Advisory, no application tests by default; imported evidence is untrusted |
| Trusted command, acceptance, property, mutation and composite gate | Implemented | Scoped local execution; real Stryker controls passed; no independent sandbox |
| Alpha.9 native discovery/execution | Merged on main, not release-ready | [PR #3](https://github.com/RunLumi/lumi-verify/pull/3), merge aeae8acc; [Go smoke](https://github.com/RunLumi/lumi-verify/actions/runs/49141532848) and [Stryker](https://github.com/RunLumi/lumi-verify/actions/runs/49141532929) passed, but [all six Node/OS CI jobs](https://github.com/RunLumi/lumi-verify/actions/runs/49141532800) failed. Restore green CI before further features. |
| Claude/Codex hooks | Implemented installer/protocol | Real host-runtime smoke tests still needed |
| OpenCode | Git fallback | Native plugin not validated |
| Registry, production protected CI, automatic test proposals, solver proofs | Not established | Do not advertise as shipped |
| Real-world adoption, latency and defect-detection metrics | Unknown | No pilot/benchmark results yet |

## Execute in this order

Time windows are planning targets from the start of each stage, not guaranteed deadlines. Work on one primary gate at a time. A failure in current CI or evidence correctness preempts all expansion.

| ID / priority | Deliverable | Acceptance / stop condition |
| --- | --- | --- |
| M0 / P0 | Stable first-run candidate | Restore green CI on the merged alpha.9 baseline; inspect and fix failures; real Node/Go controls, all cross-platform CI, demo, actual packed-install/CLI/uninstall smoke. No automatic project execution without explicit trust. Keep alpha.8 usable if alpha.9 is not ready. |
| M1 / P0 | Dogfood and first evidence (first 7 days) | Run pinned advisory review on Lumi PRs and at most two other authorized projects. Review >=10 real PRs in total; record useful findings, false signals, baseline and timings. Target 3 useful findings and 1 incremental reproduced defect. Fix the two biggest friction points. If too few PRs, record the shortfall; do not manufacture PRs or outcomes. |
| M2 / P0 | First-run release candidate | One documented source or package install path verified on Linux/macOS/Windows; first-run review, existing-test execution with explicit trust and meaningful observed counts; clear unsupported states, concise outputs and safe removal. Test real Claude/Codex runtimes with pinned versions or label experimental. No npm publication until package name/ownership and release permission verified. |
| M3 / P0 | Real defect benchmark and focused missing-test proposals (next 30 days) | Establish baseline corpus before tuning: 30 actual labeled in-scope defects + >=60 clean controls, held-out projects, reproducible results. Add a minimal reviewable regression-test proposal workflow for one supported stack: independent expected behavior, demonstrates fail on defective revision and pass on fixed revision for intended fix, no staging or execution without trust. Compare to plain CI and agent baseline. Target >=80% in-scope detection, <=5% false blocks; zero known false passes on required-evidence adversarial controls. If the target misses, improve the measured weak link before expanding. |
| M4 / P0 | External alpha pilot | Recruit 10 independent developers; >=8 complete unassisted first-run within 60s after prerequisites, >=5 use on real PRs in both week 1 and week 2. Report raw denominators, dropouts and actual feedback. One useful case study with permission. If retention fails, investigate or narrow. |
| M5 / P1 | Trusted merge enforcement | Only after report-only value and noise validated: restricted worker, independently controlled policy/requirements/verifier, authenticated status and stale-revision checks. Test malicious policy changes, forged status, missing evidence, timeout, no secrets and explicit bypass. Do not enforce on untrusted PRs with the current same-user CLI. |
| M6 / P1 | Extend useful coverage | Based on recorded demand: native OpenCode runtime, targeted test selection, flaky-test confirmation, source-bound coverage and API contract compatibility. One adapter at a time, real integration/negative controls, added latency and support cost measured. |
| M7 / P2 | Selective formal verification | Only where a pilot requirement needs it. Integrate one mature checker for a concrete language/property, explicit specification/bounds, real proof/counterexample/unknown controls. No universal proof claim. |
| M8 / P2 | Optional managed service and website | After retained adoption: validate paid demand for isolation, team policy/evidence history or support. Publish reproducible case studies and docs under the maintained product site, not a new dashboard before the core loop works. |

## Immediate next work (P0)

Use the smallest sequence that produces evidence. M0 is the active gate; do not start another engine. Internal dogfood can run while CI validates M0. Once M2 is ready, external feedback and the historical benchmark can proceed concurrently; do not delay talking to real users until the full 30-defect corpus is finished.

1. Restore green CI on the merged alpha.9 baseline (aeae8acc). PR #3 merged despite failed CI. Logs showed the nested native Node runner did not actually execute tests. A local Node 22.16.0 reproduction confirmed inherited NODE_TEST_CONTEXT causes a recursive-run warning, zero exit status and empty stdout; removing it enabled actual TAP execution. The corrective PR clears this variable for the new child runner and tightens the zero-test control. Run all six jobs and check actual results before merge; do not assume the minimal reproduction proves the full suite. Review skipped/todo, compilation errors and file-level Node passes; never present runner counts as assertion quality.
2. Run the newly authored **actual install -> review -> explicit test execution -> evidence -> uninstall** smoke (`npm run smoke:install`) on all six CI configurations. The test packs the CLI, installs the local tarball into a disposable project with spaces in its path, invokes the installed bin via npm, checks no implicit test execution, observes a real Git commit hook, confirms failure and repair, preserves unrelated hooks/agent settings and removes the installed package. No registry release or native agent-host claim. A passing smoke is an installation control, not adoption evidence. Keep install commands pinned and verified. Run full CI and merge only when authorized and validated.
3. Use the repo's pinned dogfood workflow as the first pilot surface. Review [pilot instructions](docs/pilot.md) and start recording eligible real PRs. Choose further repos with owner permission, and use report-only first.
4. Build the smallest real benchmark from [candidate cases](benchmarks/candidates.md), freeze labels and controls, reproduce baseline results, and extend to independently sourced cases. Do not claim the candidates were detected by Lumi until executed and reviewed.

## Release rubric

- Actual user path works from a clean install and can be reversed without clobbering files or permissions.
- Positive, negative and relevant adversarial/unknown controls pass; all applicable CI on exact revision succeeds; no suppressed tests or bypassed checks.
- Native runtime support only claimed after real versioned integration smoke; package/Marketplace availability only claimed after verified publication.
- Reports state exact scope, evidence identity, expected/actual behavior, unknowns and reproduction. No false pass on missing required evidence.
- Performance, noise and adoption claims require measured data and denominators; do not invent or silently change targets.
- SECURITY and current docs agree with implementation. Known limitations and rollback are visible.

## Work log template

For each completed or blocked task, append a short entry here (or link a committed pilot/benchmark record): date, milestone, exact SHA/PR, observable outcome, tests and CI links, measured values/denominators, limitations, and next highest-priority action. Do not mark a feature available until verified on the intended branch.

2026-12-14 — strategy reset: alpha.8 verified; alpha.9 recovered and found already merged with failed unit CI. The strategy branch incorporates the latest main without dropping the existing native runner work and includes a narrow P0 fix. Local nested-Node reproduction verified the environment-variable mechanism on Node 22.16.0; full CI, dogfood workflow and actual packaged-install smoke remain pending. No real-world adoption measurements or comparative benchmark outcomes yet.

2026-12-14 — PR #4 corrective revision 698a23a: [native Go](https://github.com/RunLumi/lumi-verify/actions/runs/49141953353), [real Stryker](https://github.com/RunLumi/lumi-verify/actions/runs/49141953290) and [pinned dogfood](https://github.com/RunLumi/lumi-verify/actions/runs/49141953351) passed. Four Linux/macOS jobs in [unit CI](https://github.com/RunLumi/lumi-verify/actions/runs/49141953315) passed; two Windows jobs were in progress at inspection. Added the packaged install smoke to CI; new full matrix must pass. [Pilot log](docs/pilot-log.md) records the first dogfood run without claiming adjudicated findings. Next: validate smoke and CI, fix failures, then gather real user evidence.
