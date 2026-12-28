# M1 real-PR review capture

Use this once per distinct, real PR when the report is available before merge. Exclude reruns and agent-authored benchmark or workflow PRs from the M1 sample. If review happens after merge, mark it retrospective; it cannot count as a pre-merge decision effect.

Record the observation whether Lumi helps, adds noise, or makes no difference. Do not treat a report finding as useful until a reviewer confirms it against source, tests, or another named source. Keep application CI time separate from human review time. Mark estimates as estimates; never infer saved time from a retrospective review.

```markdown
### YYYY-MM-DD — owner/repo#N — report head <short SHA>

- Lumi version and report artifact/digest:
- Base and head revisions:
- Review timing: baseline method and observed minutes (or unknown); Lumi report triage minutes; total human review minutes. Mark any counterfactual estimate.
- Ordinary CI: checks that ran, outcome, and whether they already exposed the issue:
- Reviewer’s intended decision or next step before reading Lumi:
- Lumi output: exact finding/signal or none; priority; changed path:
- First question or silence, additional evidence found only in full review, and strongest alternative:
- Disposition (confirmed regression, intentional change, moved test, equivalent fault, setup, unknown):
- Repair and 14-day follow-up (retained, edited, rejected, removed, pending):
- Confirmation: source/test/evidence checked and result:
- Incremental value: new issue surfaced beyond ordinary CI or existing review? State yes/no/unknown and why:
- Decision effect: what changed, if anything; otherwise say none or unknown:
- Added work caused by Lumi, in human minutes:
- Would the reviewer use Lumi on the next comparable PR? yes/no/unsure; reason:
- Timing and attribution limits:
```

Do not publish private repository reports or sensitive code in this ledger. Keep raw report artifacts private when their repository is private. A correct signal is not a defect catch; an agent review is not independent adoption evidence.
