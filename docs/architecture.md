# Architecture

One portable deterministic CLI, thin adapters. Separate policy selection, orchestration, execution and rendering. Every check states scope, input identity, result and limits. A successful command is not proof all expected tests ran. A heuristic is not a reproduced defect.

Progressive gates: edit/session advisory inspection; Stop/commit integrity; push exact ref range; PR independent clean head and base comparison; nightly deep mutation, property testing, fuzzing and eligible formal verification. Apply retry/time/token budgets and never loop indefinitely. Planned engines declare supported languages, prerequisites, version, resource bounds and claim scope; produce pass/fail/unknown/not-run and reproducible counterexamples. Reuse Stryker, fast-check, mature test runners, Kani, Z3, Lean and Dafny where appropriate. Formal proof requires explicit specification, supported model, input domain, assumptions and actual checker evidence. Timeout/unknown never pass.

Git works with any agent. Claude/Codex examples require reviewing and merging current hook configuration; Codex requires user trust review. OpenCode V2 integration planned. See https://developers.openai.com/plugins/build/plugins and https://opencode.ai/docs/build/plugins/migrate-v1. Test each runtime before claiming compatibility.

## Implemented alpha 2 interfaces

- `compare`: paired clean workspaces, exact commit/policy binding, same configured commands, explicit candidate classifications. Not sandboxed or a same-test-suite guarantee.
- `agent-stop`: protocol JSON, one opt-in review continuation via the host's stop_hook_active flag. No transcript or path interpolation. Based on Claude Code and Codex documented Stop decision/reason protocol; runtime checks remain pending.
- `mutations`: source-matched imported Stryker report assessment, changed-line scope, separate killed-only and detected scores, no attestation. Automatic execution is still planned.

References: https://learn.chatgpt.com/docs/hooks ; https://code.claude.com/docs/en/hooks ; https://stryker-mutator.io/docs/mutation-testing-elements/mutant-states-and-metrics/ .
