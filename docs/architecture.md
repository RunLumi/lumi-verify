# Architecture

One portable deterministic CLI; thin adapters; versioned evidence. See [strategy](strategy.md), [ROADMAP](../ROADMAP.md) and [SECURITY](../SECURITY.md) for intent, actual status and boundaries.

## Separation of concerns

- **Inspect:** exact Git range/staged/working inputs, change classification, integrity signals and candidate tests. Read-only by default, no inferred project commands. Path heuristics are not dependency analysis or coverage.
- **Plan:** select cheap relevant checks first, state scope/unknowns and present a focused next action. Discovery suggests commands; it does not grant trust.
- **Execute:** existing runners, independent acceptance, base/head comparison, property and mutation adapters. Explicit local trust; separately isolated workers for untrusted code. Avoid reinventing mature engines. Every adapter states prerequisites, scope, supported versions, timeout and budget.
- **Evidence:** versioned structured report with input revision, policy digest, actual observations, limitations and reproduction where applicable. Imported coverage/mutation reports remain advisory unless independent execution/provenance is established. Digests identify bytes, not authenticity.
- **Integrate:** CLI, Git hooks, host-specific Stop hooks, PR summary Action, optional protected CI in the future. All are thin interfaces to the same core.
- **Repair:** bounded optional agent feedback or test proposals, independently reviewed requirements and explicit human approval before trusted policy/test changes. Never let the PR author approve its own protected evidence.

## Current alpha.9 interfaces

| Interface | Scope |
| --- | --- |
| plan / review / pr-report | Read-only advisory change review; PR report uses merge base |
| check | Diff integrity and explicitly configured trusted commands on clean exact head |
| coverage / mutations | Imported report assessment; not trusted execution evidence |
| compare | Caller-provisioned base and head workspaces; same configured commands, not necessarily same tests/environment |
| contract | External independently reviewed black-box examples and expected results |
| property-run | Bounded integer input properties, seeded/exhaustive cases, counterexample shrinking and confirmation |
| mutation-run | Trusted invocation with fresh report, scoped per-file thresholds; real Stryker controls validated |
| gate | All configured external policies must pass at same revision; local orchestration, not isolated enforcement |
| init / uninstall / agent-stop | Git/Claude/Codex hooks; real agent host compatibility pending |
| action.yml | Advisory PR job summary; no application command execution |

Alpha.9 adds doctor and test-run (Node/Go). The source checkout adds a [language registry](languages.md) that gives doctor, review and pr-report the same read-only rules for 20 languages; `languages` prints the tier each one has reached. PR #4 corrected the nested Node runner and passed all six matrix jobs, real Go and Stryker controls and packed-install smoke. Native runner counts do not establish meaningful assertions. See ROADMAP for evidence and remaining release gates.

## Source CLI after alpha.9

`plan` reuses test patches to find replay candidates. `review` prefers a working-tree question and suppresses a committed question if its file has changed again. `pr-report` fixes a unique merge base and head, reads optional reports, checks diff identity and calls the same ranking code. It first considers eligible replay, then a reported covered survivor, other survivors, reported no coverage, integrity signals and LCOV misses. This is a fixed order, with no risk calibration. The compact view can hide a more important finding.

`behavior` and `mutate` separate read-only discovery from trusted experiments. The narrow edited-case path substitutes only the old primitive expectation, confirms matching test identity and repeats selected cases. Only deletion replay can use the separate historical confirmation protocol. A native result imported by `pr-report` is checked against the planned sample at the requested head even if the checkout differs. The fresh-policy mutation gate remains separate. See [report limits](github-action.md#bring-existing-evidence).

## Evidence semantics

A heuristic review signal is not a reproduced defect. A runner exit zero is not proof expected meaningful assertions executed. A scoped pass means only that the configured check passed under its actual assumptions. Fail means observed failure; unknown includes missing or incomplete execution, unsupported scope, timeout and invalidated evidence. Advisory exit zero can only mean the report was produced, not merge approval. Required checks cannot silently map unknown to pass.

Progressive verification: cheap edit/Stop/commit review; exact push/PR range; explicitly trusted tests; deeper independent acceptance/mutation/properties when justified by risk and budget. Policy and evidence belong to a separate trust boundary for enforcement. Local same-user commands are not isolated, may manipulate output or state, and cannot establish attestation.

## What an agent may conclude

Apply the [Rattle example](landscape.md#rattle) when mapping evidence to a claim. A requirement describes what should happen. The runner observes what happened on particular inputs. A reviewer determines whether the observation answers the requirement.

For `regression-test`, inspect the manifest and test digests, both revisions and both run states. A `proposal-demonstrated` result establishes the observed failure followed by a pass. A missing dependency inside a test can produce the same pattern. Check the original failure against the expected discrepancy before crediting a defect. If only an output digest survives, request a trusted replay and leave the cause unresolved. Keep raw logs out of default agent feedback.

## Future adapter contract

Before adding a runner, show a pilot need. Document capability detection, configuration compatibility, pinned version, resource budget, input identity, output parsing and unsupported states. Include real positive and negative controls, fixtures for malformed/empty output and timeout, and a replay command. Preserve existing developer tooling. Keep the core optional-dependency architecture; reuse native test frameworks, Stryker and mature property/solver tools. Formal verification requires actual checker evidence and an explicit specification, assumptions, bounds and applicable language. Timeout or solver unknown is not a proof.

For agent adapters, verify current runtime docs and execute the exact version. Installation is opt-in, no permission changes, safe dry run/uninstall, bounded feedback and no repeated Stop loops. Git fallback remains available. See [protected CI](protected-ci.md) for the future control-plane/worker separation.
