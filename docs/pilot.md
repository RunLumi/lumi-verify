# Adoption pilot: evidence before expansion

Purpose: determine whether Lumi improves real developer decisions enough to earn repeated use. [Pilot log](pilot-log.md) is the living run ledger; append observed outcomes instead of creating a new plan. Run the pilot before broadening engine scope. All targets are hypotheses. No users, measurements, or defects are claimed here until recorded.

## Register a trial before seeing the answers

Record the project, reviewer, start and end, eligibility, existing checks, ordinary agent, strongest specialist and compute budget. Enroll the next ten consecutive eligible PRs across authorized projects. A quiet report, unsupported stack, failed install or expired artifact remains in the denominator. Never replace those with interesting changes.

For each PR, save the normal decision first. Show one short question and record what the reviewer would change. Open the full report and check whether another signal matters more. Audit silent changes against ordinary review and later fixes. Keep observed triage time separate from estimated savings. Use [the capture form](m1-review-capture.md).

To test time savings, give independent reviewers the same changes under the same budget. Alternate who gets each tool across different changes to limit familiarity bias. Include setup and rework. Without paired timing, report only observed overhead. Check adopted tests again after 14 days. Stop an unsafe trial, remove the optional workflow or hooks and retain only approved evidence. See [decision criteria](strategy.md#seven-day-test-and-30-day-decision).

## Stage A — internal dogfood, report-only

Start with Lumi Verify itself. The pinned advisory workflow in .github/workflows/dogfood.yml uses the independently selected validated alpha.9 merge from a separate checkout. It retains Markdown/JSON for 14 days and logs bounded counts with exact revision identities. It is advisory, does not execute target code, and uses read-only permissions. Artifacts include changed filenames: keep them within authorized repository access. The pinned release predates compact ranking, trusted replay and native mutation experiments. Record the separate source SHA for any such run. Previous successful reports are not adjudicated findings.

With maintainer authorization, select up to two more active JS/TS or validated Go repositories that already run tests. Do not install hooks, edit CI, add telemetry, read private code or publish findings from other repositories without authorization. Record consent and use a local private log when necessary.

For each repository:

1. Record existing CI/test commands, baseline branch, relevant language/runtime, and existing review/agent workflow. Verify the installation path and use a pinned reviewed Lumi commit/release. For the source baseline, run the existing README quickstart; no registry package availability assumed.
2. On each distinct eligible real PR, preserve ordinary CI and reviewer workflow. Keep reruns attached to that PR's ledger record. Download retained reports before expiry and verify the base/head identity. Run `lumi-verify pr-report --base BASE_SHA --head HEAD_SHA` (or the advisory Action). Optionally import an existing LCOV report; mark it advisory. Record start/finish and exact inputs.
3. Before looking at Lumi, record ordinary CI result and findings already known. Then review Lumi signals. For suspected defects, establish the intended behavior from independently reviewed requirements, reproduce on the defective revision, and confirm expected behavior on the corrected revision. Use restricted disposable runners and trusted policy if executing code. If a proposed test fails on both, passes on both or lacks a credible expectation, do not call it a confirmed regression.
4. Mark each signal useful, false/noise, already known, duplicate or unresolved. Distinguish a confirmed defect from a useful test suggestion. Measure added human time and compute overhead. Do not count a defect as prevented unless identified before merge; don't count repeated signals twice.
5. Ask the developer whether they would use it on the next PR and what made them hesitate. Fix the two most frequent actionable barriers. Repeat to >=10 eligible real PRs. Do not create artificial work to inflate the sample.

The pinned dogfood report is intentionally read-only; actual behavioral experiments require separately authorized execution. A successful job summary does not mean code passed verification.

## Stage B — external alpha, after first-run readiness

Invite 10 independent developers already shipping frequently with existing tests. Use a concrete offer: "Try the read-only report on your next PR; tell us which checks were useful and what was noise." Use opt-in communities or direct consent-based outreach; no automated unsolicited messages. Give only the documented quickstart. Record install/activation success, time to first useful report (and prerequisites separately), reason for failure, and actual usage on real PRs in weeks 1 and 2. Avoid live assistance for the unassisted activation metric; offer help afterward.

Target >=8/10 activate in <=60 seconds after prerequisites and >=5/10 use in both weeks. Count all eligible invitees who agreed to trial in the denominator, including dropouts; record cohort and dates. Interview non-retained users. Collect no source, secret, raw command output or sensitive filenames without explicit informed permission. Publish anonymized aggregates and permissioned reproducible examples.

## Per-PR record (copy one per eligible PR)

| Field | Value |
| --- | --- |
| Pilot case ID / date | |
| Repository (public URL or private pseudonym) / consent | |
| Base / head / fixed SHA if available | |
| Lumi version / policy / environment | |
| Existing CI and review baseline (before Lumi) | |
| Commands / evidence location / limitations | |
| Finding classifications (useful, false/noise, duplicate, known, unknown) | |
| Confirmed incremental defect IDs and reproduction | |
| Identified before merge? reviewer decision | |
| Human setup + operation + triage minutes | |
| Unnecessary rework minutes attributable to Lumi | |
| Baseline CI runtime / added compute time | |
| Would use next PR? why? | |
| Next product action | |

## Review after each 10 PRs

Report exact eligible, run, completed, unknown, skipped and actionable counts, distinct confirmed incremental defects, noisy signals and total human minutes. Report overhead p50/p95 where sample size permits, with cold/warm labels. Record user interviews and top two causes of friction. Do not publish sensitive records. Continue if useful findings or effort savings justify overhead and developers voluntarily return; otherwise narrow the workflow, improve a measured bottleneck or stop broadening. Do not switch to required blocking just because installation succeeded.
