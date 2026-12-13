# Pilot run ledger

Append actual observations and reviewer decisions. This is not a benchmark or a place to prefill successful outcomes.

| Date | Repository / PR | Observation | Adjudication |
| --- | --- | --- | --- |
| 2026-12-14 | RunLumi/lumi-verify #4, head 698a23a | [Pinned advisory dogfood job](https://github.com/RunLumi/lumi-verify/actions/runs/49141953351) succeeded; real Go and Stryker checks passed on the same head | Report-generation success only. Report findings have not been independently adjudicated. The native-runner issue was already identified by ordinary CI; not an incremental defect catch. |

The same PR at later head 34e0460 passed [dogfood](https://github.com/RunLumi/lumi-verify/actions/runs/49142316881) and [all six matrix jobs](https://github.com/RunLumi/lumi-verify/actions/runs/49142316902), then merged. Rerun, not another eligible PR. The old workflow's job summary was not retrievable through the connector and no downloadable artifact existed. No findings were independently adjudicated.

Current denominators: 1 distinct real PR (2 successful dogfood runs); 0 fully adjudicated pilot records; 0 confirmed incremental defects recorded; no measured human overhead or external trial users. These are counts of recorded evidence, not estimates of actual prevalence.

Next: inspect the report, classify its signals and record actual developer/reviewer time using [pilot protocol](pilot.md). Use the same schema for subsequent eligible real PRs. Do not fabricate additional PRs to meet the sample target.

## Synthetic installation controls (not adoption)

PR #4 / 34e0460, run 49142316902. All six jobs passed. Timings in ms; single observation per configuration, prerequisites available.

| Runner | Node | Install | First review | Failing native check | Passing native check |
| --- | --- | ---: | ---: | ---: | ---: |
| Linux | 22 | 293 | 166 | 278 | 286 |
| Linux | 24 | 322 | 175 | 306 | 306 |
| macOS | 22 | 370 | 342 | 580 | 597 |
| macOS | 24 | 671 | 478 | 1366 | 1116 |

Windows detailed logs unavailable; both install steps and full jobs passed. Do not add these synthetic controls to the real-defect corpus.
