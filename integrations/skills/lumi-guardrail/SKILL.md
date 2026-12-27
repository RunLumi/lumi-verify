---
name: lumi-guardrail
description: Turn a bug fix, PR correction, or repeated agent mistake into the cheapest deterministic check that catches it.
---

# Compile a correction into a guardrail

Record the trigger, expected behavior and requirement owner. Keep that expectation fixed.
You draft checks. A human independently reviews them. Never weaken thresholds, skip
tests, use .only or add tautologies. Never write to trusted policy paths or promote drafts.

## Choose the first reliable layer

1. **Type or schema.** Exclude invalid states with a discriminated union, branded ID
   or existing boundary validator. Confirm the original input fails for the intended
   reason and a valid neighbor passes.
2. **Lint or AST.** For recurring structural mistakes, use the existing linter.
   Name the forbidden pattern, invariant and exact replacement including import path
   in the diagnostic. Add a failing fixture and a valid neighbor.
3. **Behavior.** Draft one focused requirement using the narrowest check below.
   Prefer no new dependencies.
4. **Judgment only.** If no automated check applies, propose at most two lines
   for AGENTS.md with a trigger and counterexample.

## Stage behavioral checks

Use .lumi/drafts/pending-review/ or an explicitly designated untrusted staging
directory. Wrap every manifest as
`{"status":"unreviewed","reviewer":"PENDING_HUMAN_REVIEW","draft":{}}`
with the proposed manifest inside draft. Keep scripts alongside it. Never supply
the wrapper as policy. Wait for independent review and explicit execution trust.
Only run reviewed, extracted inputs outside both clean checkouts. Use a restricted
secret-free disposable worker for untrusted code. Lumi provides no sandbox.

- Known regression. Follow examples/regression-proposal.json with
  requirementReviewer set to PENDING_HUMAN_REVIEW until human review. Write one
  sibling Node .mjs test using LUMI_PROPOSAL_ROOT. Run
  `lumi-verify regression-test --base-dir ../buggy --fixed-dir ../fixed --base BUGGY_SHA --fixed FIXED_SHA --proposal REVIEWED_JSON --trust-project --json`.
  Require proposal-demonstrated and inspect the actual failing assertion.
- CLI or API boundary. Follow examples/acceptance-contract.json with argv, stdin,
  expect.exitCode and exact output. Run
  `lumi-verify contract --base BASE_SHA --head REV --policy REVIEWED_JSON --json`.
- Pure logic. Follow examples/property-policy.json with bounded integer fields
  and an invariant. Run
  `lumi-verify property-run --base BASE_SHA --head REV --policy REVIEWED_JSON --json`.
  Capture the defective counterexample and report the tested bounds.

For the last two, use a common earlier base and run each revision as REV in
its own clean checkout. Keep the same reviewed expectation for both runs.

## Strengthen a weak test

Run `lumi-verify mutate --json` for read-only discovery on a clean Git revision.
Report the runner, scope and sampled lines. With explicit execution trust, use
`lumi-verify mutate --trust-project --improve --json` on a disposable worker.
This can invoke current and historical exports with synthetic data. Require
trusted side-effect-free code or supply owner-approved external examples with
`--examples FILE` to disable probing. Never expand the scope or budget silently.

Separate the original kills, survivors, skips and unknowns from the proposed
result. Prior behavior can encode a bug. Check each expected result against
the owner's requirement. Return the test, tests.patch and report.json paths.
Never apply the patch automatically. After independent adoption, repeat the same
scope and verify the previously surviving mutations now fail.

## Handoff

Report the layer, why earlier layers fell short, the failing evidence and the
passing control. Distinguish setup failures and pending review from observed
behavior. For drafts list every path, the human review steps and any documented
project promotion command. Lumi has no built-in promotion command. Never claim
independent approval or a passing result without evidence.
