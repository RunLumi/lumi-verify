# Outcome-gated roadmap

This is the execution source of truth. See [strategy](docs/strategy.md), [AGENTS](AGENTS.md) and [pilot](docs/pilot.md). Old iteration notes are archived in [development history](docs/development-history.md).

## Current baseline — 2026-12-19

| Area | State | Evidence / limitation |
| --- | --- | --- |
| Alpha.8 | Previous validated baseline | [PR #2](https://github.com/RunLumi/lumi-verify/pull/2), merge d5d266b; [six-platform/Node matrix](https://github.com/RunLumi/lumi-verify/actions/runs/49140782713), [real Stryker](https://github.com/RunLumi/lumi-verify/actions/runs/49140782710) passed |
| Planning, Git hooks, branch review, PR Action, LCOV import | Implemented | Advisory, no application tests by default; imported evidence is untrusted |
| Trusted command, acceptance, property, mutation and composite gate | Implemented | Scoped local execution; real Stryker controls passed; no independent sandbox |
| Alpha.9 native discovery/execution | Validated and merged | [PR #4](https://github.com/RunLumi/lumi-verify/pull/4), merge d0110081; all six [unit and packaged-install jobs](https://github.com/RunLumi/lumi-verify/actions/runs/49142316902), [Go](https://github.com/RunLumi/lumi-verify/actions/runs/49142316957), [Stryker](https://github.com/RunLumi/lumi-verify/actions/runs/49142316888) and [dogfood](https://github.com/RunLumi/lumi-verify/actions/runs/49142316881) passed. Registry and native agent-host validation remain separate. |
| Claude/Codex hooks | Experimental installer/protocol | Native Claude Code and Codex host runtimes have not been validated. |
| OpenCode | Git fallback | Native plugin not validated |
| GitHub Marketplace | Published | [Lumi Verify PR plan](https://github.com/marketplace/actions/lumi-verify-pr-plan) and [alpha.9 prerelease](https://github.com/RunLumi/lumi-verify/releases/tag/v0.1.0-alpha.9) verified at commit `c5060f0`. |
| npm registry, production protected CI, automatic test proposals, solver proofs | Not established | Do not advertise as shipped |
| Real-world adoption and defect detection | Unknown | Seven distinct Lumi PRs with successful advisory reporting. Five reports reviewed retrospectively, zero confirmed incremental defects and no independent adopters. The combined count including six read-only reports in a private maintainer ledger is 13. PRs #8–#10 were agent-authored. See the [pilot ledger](docs/pilot-log.md). Synthetic installation observations are not representative performance benchmarks. |

## Execute in this order

Time windows are planning targets from the start of each stage, not guaranteed deadlines. Work on one primary gate at a time. A failure in current CI or evidence correctness preempts all expansion.

| ID / priority | Deliverable | Acceptance / stop condition |
| --- | --- | --- |
| M0 / P0 — completed | Stable first-run candidate | Restore green CI on the merged alpha.9 baseline; inspect and fix failures; real Node/Go controls, all cross-platform CI, demo, actual packed-install/CLI/uninstall smoke. No automatic project execution without explicit trust. Keep alpha.8 usable if alpha.9 is not ready. |
| M1 / P0 — active | Dogfood and first evidence (first 7 days) | Run pinned advisory review on Lumi PRs and at most two other authorized projects. Review >=10 real PRs in total; record useful findings, false signals, baseline and timings. Target 3 useful findings and 1 incremental reproduced defect. Fix the two biggest friction points. If too few PRs, record the shortfall; do not manufacture PRs or outcomes. |
| M2 / P0 — completed | First-run release candidate | The source checkout, demo, direct CLI and packed install smoke ran in the six OS/Node CI matrix on head `8679dd7`; all six jobs passed. The smoke verified read-only first review, refusal without explicit trust, one observed failure and pass, config preservation and safe uninstall. The pinned alpha.9 quickstart was also cloned and demoed locally on macOS with Node 22.14.0. Claude/Codex host runtimes remain untested and are labeled experimental. npm remains unpublished. |
| M3 / P0 | Real defect benchmark and focused missing-test proposals (next 30 days) | Establish baseline corpus before tuning: 30 actual labeled in-scope defects + >=60 clean controls, held-out projects, reproducible results. Add a minimal reviewable regression-test proposal workflow for one supported stack: independent expected behavior, demonstrates fail on defective revision and pass on fixed revision for intended fix, no staging or execution without trust. Compare to plain CI and agent baseline. Target >=80% in-scope detection, <=5% false blocks; zero known false passes on required-evidence adversarial controls. If the target misses, improve the measured weak link before expanding. |
| M4 / P0 | External alpha pilot | Recruit 10 independent developers; >=8 complete unassisted first-run within 60s after prerequisites, >=5 use on real PRs in both week 1 and week 2. Report raw denominators, dropouts and actual feedback. One useful case study with permission. If retention fails, investigate or narrow. |
| M5 / P1 | Trusted merge enforcement | Only after report-only value and noise validated: restricted worker, independently controlled policy/requirements/verifier, authenticated status and stale-revision checks. Test malicious policy changes, forged status, missing evidence, timeout, no secrets and explicit bypass. Do not enforce on untrusted PRs with the current same-user CLI. |
| M6 / P1 | Extend useful coverage | Based on recorded demand: native OpenCode runtime, targeted test selection, flaky-test confirmation, source-bound coverage and API contract compatibility. One adapter at a time, real integration/negative controls, added latency and support cost measured. |
| M7 / P2 | Selective formal verification | Only where a pilot requirement needs it. Integrate one mature checker for a concrete language/property, explicit specification/bounds, real proof/counterexample/unknown controls. No universal proof claim. |
| M8 / P2 | Optional managed service and website | After retained adoption: validate paid demand for isolation, team policy/evidence history or support. Publish reproducible case studies and docs under the maintained product site, not a new dashboard before the core loop works. |

## Immediate next work (P0)

M0 passed and PR #4 merged. M1 is active. Preserve the validated baseline. M2 can proceed in parallel where concrete first-run blockers prevent actual pilot use; do not wait for a full benchmark before talking to users.

1. Retain dogfood evidence as reviewable artifacts with a separately pinned verifier. Retrieval and identity checks succeeded for PRs #6 and #7. Review the next distinct real PR before merge, capture actual human time and findings, and deduplicate reruns.
2. Use the reviewed source quickstart, observe real installation friction and correct the largest observed blocker. Keep Claude and AGENTS.md instructions aligned through the relative Git symlink. Native host validation remains separate.
3. With owner authorization, select at most two more active repositories with existing tests. Observe at least ten distinct real PRs; compare baseline and Lumi results. Do not create artificial PRs to inflate adoption metrics.
4. Freeze and reproduce the first real historical benchmark case in parallel where feasible; do not claim detection before executing and reviewing evidence.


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

2026-12-14 — M0 satisfied: exact PR #4 head 34e0460 passed all four workflows and six installation/OS/Node jobs. Merged d0110081. Linux Node 22 log: 87 tests, 87 passed, zero skipped/failed. Four synthetic timing observations: local package install 293–671 ms and first review 166–478 ms. No real-user or p95 claim. Windows smoke passed; detailed timing logs unavailable at inspection. M1 active. See [pilot log](docs/pilot-log.md).

2026-12-19 — M1 update, [PR #10](https://github.com/RunLumi/lumi-verify/pull/10) merged as `ad910c9`. First-party records cover seven Lumi PRs. The private maintainer ledger adds five telemetry PRs and one live skills-foundry PR, for 13 distinct reports. PR #10 narrowed package alerts to dependency/runtime and verification-script fields; local regression tests pass for compact JSON, staged and range modes. The live skills-foundry report’s CI, AGENTS and alias warnings match real changes; its high-priority package-dependency recommendation was false. Re-running the same inputs with current main removes that priority while retaining the runner-script warning. The Marketplace remains pinned to alpha.9, so it still has the old package alert. Hosted [six-platform CI](https://github.com/RunLumi/lumi-verify/actions/runs/50523467818), [dogfood](https://github.com/RunLumi/lumi-verify/actions/runs/50523467841), [Go](https://github.com/RunLumi/lumi-verify/actions/runs/50523467783) and [Stryker](https://github.com/RunLumi/lumi-verify/actions/runs/50523467820) passed on `8679dd7`; the local suite passed 101/101. No confirmed incremental defect, measured reviewer time or independent reuse is recorded. Next: collect the open report’s human review time and decision impact, then evaluate the next real PR before merge.

2026-12-19 — M1 evidence, noise fixes and Marketplace docs, code commits `eb04b4f843a5f0ac121f8f404cf6515590ae7cf5`, `ad15415a472306abefe537eda820401c7a28af61`, `7d6f02d207cc04d71ef92015737d6544e12c5aeb`, `9c7c4c5c8302af418dc1fbd86904b81a752a64de` and `4d78e69f5ac1cc22b45e3099e42d9b4d77a0aef7`: reviewed reports for PRs #6–#9. Six distinct Lumi PRs have successful advisory runs; four reports were reviewed retrospectively. Added a regression-tested shared-suite candidate fallback for hyphenated modules and updated the published Action docs. No confirmed incremental defect, measured human effort or independent adopter is recorded. Local Node 22 tests passed (100/100) with inherited Git hook variables set. Demo positive/negative controls completed. Packed install/uninstall smoke passed on macOS with Node 22.14.0. Latest synthetic timings were 597 ms to install, 442 ms for first review, 743/702 ms for failing/passing native checks and 190 ms to uninstall. Hosted [six-platform CI](https://github.com/RunLumi/lumi-verify/actions/runs/50520747648), [dogfood](https://github.com/RunLumi/lumi-verify/actions/runs/50520747616), [Go](https://github.com/RunLumi/lumi-verify/actions/runs/50520747667) and [Stryker](https://github.com/RunLumi/lumi-verify/actions/runs/50520747621) passed on head `99704ee`. PR #8 merged as `aeaa354`. Next: capture actual developer/reviewer time before viewing the next distinct real PR, and continue M1 until its defect and utility targets are met.

2026-12-19 — M2 first-run gate completed on the alpha.9 source workflow. The pinned README checkout ran `npm run demo` locally on macOS/Node 22.14.0. CI run [50523467818](https://github.com/RunLumi/lumi-verify/actions/runs/50523467818) passed all six OS/Node jobs on head `8679dd7`, including the packed install/uninstall smoke, direct CLI, read-only review and explicit-trust native controls. Claude/Codex config installers preserve existing settings in the smoke test; native host execution remains experimental and is disclosed in the README. npm publication remains unestablished.
