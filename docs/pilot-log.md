# Pilot run ledger

Append actual observations and reviewer decisions. This is not a benchmark or a place to prefill successful outcomes.

| Date | Repository / PR | Observation | Adjudication |
| --- | --- | --- | --- |
| 2026-12-14 | RunLumi/lumi-verify #4, head 698a23a | [Pinned advisory dogfood job](https://github.com/RunLumi/lumi-verify/actions/runs/49141953351) succeeded; real Go and Stryker checks passed on the same head | Report-generation success only. Report findings have not been independently adjudicated. The native-runner issue was already identified by ordinary CI; not an incremental defect catch. |

Current denominators: 1 observed real-PR dogfood workflow success; 0 fully adjudicated pilot records; 0 confirmed incremental defects recorded; no measured human overhead or external trial users. These are counts of recorded evidence, not estimates of actual prevalence.

Next: inspect the report, classify its signals and record actual developer/reviewer time using [pilot protocol](pilot.md). Use the same schema for subsequent eligible real PRs. Do not fabricate additional PRs to meet the sample target.
