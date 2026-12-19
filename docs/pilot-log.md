# Pilot run ledger

Append actual observations and reviewer decisions. This is not a benchmark or a place to prefill successful outcomes.

This public ledger covers Lumi Verify PRs. Additional authorized read-only reports from other public repositories are held in a local maintainer record and included in the combined M1 count, without publishing their findings here.

| Date | Repository / PR | Observation | Adjudication |
| --- | --- | --- | --- |
| 2026-12-14 | RunLumi/lumi-verify #4, head 698a23a | [Pinned advisory dogfood job](https://github.com/RunLumi/lumi-verify/actions/runs/49141953351) succeeded; real Go and Stryker checks passed on the same head | Report-generation success only. Report findings have not been independently adjudicated. The native-runner issue was already identified by ordinary CI; not an incremental defect catch. |
| 2026-12-14 | RunLumi/lumi-verify #5, head 24676f2 | [Advisory job](https://github.com/RunLumi/lumi-verify/actions/runs/49143751653) succeeded in 14 s. Repository CI, Go and Stryker passed. | No downloadable artifact. Findings unknown. |
| 2026-12-19 | RunLumi/lumi-verify #6, head 8303458 | [Advisory job](https://github.com/RunLumi/lumi-verify/actions/runs/50501323347) succeeded in 9 s. [Artifact](https://github.com/RunLumi/lumi-verify/actions/runs/50501323347/artifacts/17314937198) verified. Six CI jobs, Go and Stryker passed. | Three integrity signals. The CI change was a useful prompt to check that the added contract smoke step supplements the existing tests. The dogfood and AGENTS changes were already in the PR diff and part of the stated work. |
| 2026-12-19 | RunLumi/lumi-verify #7, head 8937b0d | [Advisory job](https://github.com/RunLumi/lumi-verify/actions/runs/50501569136) succeeded in 11 s. [Artifact](https://github.com/RunLumi/lumi-verify/actions/runs/50501569136/artifacts/17314049855) verified. Six CI jobs, Go, Stryker and site verification passed. | Three integrity signals. The deployment workflow review was already covered by the stated work. The new landing manifest defines only a build, and the root manifest retains its test command, so both runner warnings added noise. Two further suggestions confused CSS design tokens with credentials. |
| 2026-12-19 | RunLumi/lumi-verify #8, report head 9c7c4c5 | [Advisory job](https://github.com/RunLumi/lumi-verify/actions/runs/50517303940) succeeded in 11 s. [Artifact](https://github.com/RunLumi/lumi-verify/actions/runs/50517303940/artifacts/17321950366) matched merge base `c5060f0` and head `9c7c4c5`. [Six-job CI matrix](https://github.com/RunLumi/lumi-verify/actions/runs/50517303871), Go and Stryker passed. | One high-priority path recommendation misclassified `agent-contract-smoke.mjs` as an external interface. One integrity signal misclassified `stryker-smoke.mjs` as runner configuration. Both were false signals. This PR was agent-authored and reviewed retrospectively. It is internal dogfood, not independent adoption evidence. |
| 2026-12-19 | RunLumi/lumi-verify #9, report head 99704ee | [Advisory job](https://github.com/RunLumi/lumi-verify/actions/runs/50520747616) succeeded in 7 s. [Artifact](https://github.com/RunLumi/lumi-verify/actions/runs/50520747616/artifacts/17322029195) matched merge base `aeaa354` and head `99704ee`. [Six-job CI matrix](https://github.com/RunLumi/lumi-verify/actions/runs/50520747648), Go and Stryker passed. | Seven changed paths, no high-priority paths or integrity signals. The PR was agent-authored and retrospective. The pinned alpha.9 report had no candidate for `src/plan.mjs`; it predates the shared-suite fallback added by this PR. The local regression test covers the new mapping. This is not independent adoption evidence. |
| 2026-12-19 | RunLumi/lumi-verify #10, report head 8679dd7 | [Advisory job](https://github.com/RunLumi/lumi-verify/actions/runs/50523467841) succeeded. [Artifact](https://github.com/RunLumi/lumi-verify/actions/runs/50523467841/artifacts/17324400598) matched merge base `9f3e801` and head `8679dd7`. [Six-job CI matrix](https://github.com/RunLumi/lumi-verify/actions/runs/50523467818), Go and Stryker passed. | Five changed source/test paths, no high-priority paths or integrity signals. This agent-authored corrective PR was reviewed retrospectively and is not independent adoption evidence. |

The same PR at later head 34e0460 passed [dogfood](https://github.com/RunLumi/lumi-verify/actions/runs/49142316881) and [all six matrix jobs](https://github.com/RunLumi/lumi-verify/actions/runs/49142316902), then merged. Rerun, not another eligible PR. The old workflow's job summary was not retrievable through the connector and no downloadable artifact existed. No findings were independently adjudicated.

PRs #6 and #7 used verifier `d011008158decffa87716b5fcce8af7aae774742` on Ubuntu with Node 22. The retained JSON reported `inconclusive` for both and matched the GitHub base and head SHAs. For #6 the base is `763d568738cf4b8181ece7bd5503a69e57802c8f`, head `8303458e1d221042539b1dcf172a84a2b8992fe5`, and merge base `24676f2`. For #7 the base is `a51c15895ffb76bd05f64af1ef32e5c0a377b977`, head `8937b0d04c5275fc1e04250c91b82c805924109b`, and merge base `763d568`. To inspect each report, run `gh run download RUN_ID -n lumi-dogfood-pr-PR_NUMBER-1` in an empty directory. After artifact expiry, replay `node /path/to/pinned-verifier/bin/lumi-verify.mjs pr-report --base BASE_SHA --head HEAD_SHA --json` in a clone with both revisions.

First-party records: **7 distinct Lumi PRs** with successful advisory runs, five retained reports reviewed retrospectively, one useful review prompt, two false signals in PR #8, zero confirmed incremental defects. The M1 target is at least 10 PRs total across Lumi and up to two authorized projects; a private maintainer record adds seven read-only reports, bringing the combined sample to 14. Reports from other repositories remain local. Developer effort, independent reviewer time, attributable rework and willingness to reuse were unmeasured. PRs #8–#10 were agent-authored. No independent adoption is measured.

Next: record actual developer and reviewer time and decision impact on the live maintainer-authorized report, then review the next real PR before merge. The sample-size target is met. The incremental-defect and human-impact targets remain unproven.

## Synthetic installation controls (not adoption)

PR #4 / 34e0460, run 49142316902. All six jobs passed. Timings in ms; single observation per configuration, prerequisites available.

| Runner | Node | Install | First review | Failing native check | Passing native check |
| --- | --- | ---: | ---: | ---: | ---: |
| Linux | 22 | 293 | 166 | 278 | 286 |
| Linux | 24 | 322 | 175 | 306 | 306 |
| macOS | 22 | 370 | 342 | 580 | 597 |
| macOS | 24 | 671 | 478 | 1366 | 1116 |

Windows detailed logs unavailable; both install steps and full jobs passed. Do not add these synthetic controls to the real-defect corpus.
