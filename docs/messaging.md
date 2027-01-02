# Messaging & Positioning Guide

Canonical developer-facing messaging for Lumi Verify. Keep every external description grounded in verified repository evidence—never overstate alpha maturity, never claim sandboxed execution, and never present retrospective or synthetic cases as prospective production catches.

## Landing pages and keyword scope

The owner-supplied shortlist contains 40 search phrases across coding-agent test integrity and JavaScript mutation testing. It has no verified monthly volume, CPC, or difficulty data. Treat demand and ranking as hypotheses; page views and impressions do not establish adoption.

The landing page groups those intents into five guides. Each page answers a distinct question, links to the current source docs, and states the evidence boundary:

| Page | Search intent | Claim boundary |
| --- | --- | --- |
| [Claude Code guardrails](https://runlumi.app/verify/claude-code-guardrails/) | Stop an agent deleting tests; Claude Code, Codex CLI, and Cursor test guardrails; reward hacking; local, model-independent review | Diff signals are advisory. Native Claude/Codex host behavior remains experimental; there is no Cursor hook installer or guarantee that rules prevent test tampering. |
| [Vitest mutation testing](https://runlumi.app/verify/vitest-mutation-testing/) | JavaScript, Vitest, TypeScript, zero-config and diff-scoped mutation testing; mutation testing versus coverage; boundary cases | Node and Vitest support is experimental and bounded. TypeScript Tier 3 is experimental; no universal runner or mutation score is claimed. |
| [Stryker alternative](https://runlumi.app/verify/stryker-alternative/) | StrykerJS alternative, incremental mutation testing, CI, surviving mutants, open-source tooling | Lumi is not a replacement for Stryker’s engine. No comparative speed or superiority result is established. |
| [Hono #5636 regression](https://runlumi.app/verify/hono-5636-regression/) | False-green CI, deleted tests, weak assertions, pull-request regression checks | One retrospective case with known ground truth. It is not a prospective catch or a general detection rate. |
| [CI test integrity](https://runlumi.app/verify/ci-test-integrity/) | GitHub Action, PR test integrity, coverage triage, concise review without comment spam | The Marketplace Action is advisory and runs no application tests. GitLab is a target; no maintained template is shipped. |

**Phrase coverage map (internal):**

- Agent guardrails: stop Claude Code deleting tests; AI coding agent reward hacking tests; Claude Code test guardrail; AI coding agents deleting tests; verify AI generated code; Codex CLI guardrails; Cursor rules prevent deleting tests; vibe coding verification tool; agent-proof tests; test tamper gate; zero telemetry developer CLI; model-independent code verification.
- Vitest mutation: mutation testing for AI generated code; diff-driven mutation testing Vitest; mutation testing JavaScript; Vitest mutation testing; mutation testing vs code coverage; why code coverage lies; how to test your tests; zero config mutation testing; boundary testing JavaScript; mutation testing Node.js; mutation testing TypeScript (experimental).
- Stryker: Stryker alternative; mutation testing in CI; incremental mutation testing; surviving mutants; open source mutation testing tool.
- Hono replay: false green CI; AI test theater; perpetually green tests; catch regressions in pull requests; find weak assertions in unit tests; detect deleted tests in Git diff.
- CI: detect weakened assertions in a pull request; AI code review without comment spam; PR test integrity GitHub Action; unit test quality tool; PR test coverage audit. The homepage also covers local-first CLI developer tools.

Do not turn keyword demand into feature commitments. The primary adoption target is GitHub Actions / Marketplace and GitLab CI. The Marketplace Action is available; a maintained GitLab template is not shipped. Language, runner, replay, mutation, and trust claims follow [README](../README.md), [language tiers](languages.md), and [ROADMAP](../ROADMAP.md). Keep automated test-improvement patches scoped to the experimental, explicitly trusted proposal loop; never imply automatic application.

## The One-Liner

> Lumi Verify catches regressions that green CI misses—by flagging tests a PR weakened or deleted, and testing whether the remaining suite can actually catch faults.

## The 30-Second Pitch (Problem → How → Proof)

- **The problem:** Passing tests don't guarantee working code. Whether it's a rushed PR or an AI coding agent "fixing" a failure by deleting or loosening an assertion, CI stays green while real regressions slip through.
- **What Lumi Verify does:** It asks two questions on your git diff:
  1. **What behavior did this PR stop testing?** It flags removed, skipped, or weakened test cases—and can replay removed tests against your new code.
  2. **What bugs would the remaining tests miss?** It runs zero-config mutation testing (flipping one operator at a time on supported Node and Vitest projects) and proposes focused tests for faults your suite lets through.
- **Why trust it:** Zero runtime dependencies, no hosted LLM, no account, and no CLI telemetry—just Node.js 22+ and Git. On a real historical incident ([Hono #5636](../benchmarks/cases/ho5636/README.md)), all 7/7 remaining tests passed, yet restoring the 3 removed tests immediately exposed 3 failures (reproduced twice each in isolation).

## Tailored Versions by Context

### Show HN / X / Reddit Launch Post

> I built Lumi Verify to catch bugs that slip past green CI—especially when PRs (or coding agents) quietly weaken, skip, or delete tests.
>
> It reads your git diff to flag dropped coverage, replays removed tests against the new code, and runs zero-config mutation testing (Node & Vitest) to find faults your remaining suite misses—then proposes a targeted test patch. Zero runtime dependencies, no hosted LLM, no account, no CLI telemetry.
>
> Tested retrospectively on real incidents like Hono #5636 (where 7/7 remaining tests passed, but replaying 3 removed tests caught 3 failures twice each). Early alpha, MIT-licensed, source install today.

### AI Coding Agent Users (Claude Code, Codex, Cursor)

> Coding agents are great at making CI turn green—sometimes by deleting or softening the exact test that caught a bug. Lumi Verify acts as a read-only guardrail: it inspects the diff, outputs a single prioritized `nextCheck` in JSON (`review --brief --json`), and forces the agent (or reviewer) to verify dropped tests and surviving mutations before merging.

### Engineering Leads & Teams

> Standard CI only tells you if the current tests pass. Lumi Verify audits the integrity of the test suite on every PR—catching silently removed assertions and weak test coverage without adding cloud services, API keys, or external dependencies.

## Messaging Guardrails

1. **Name the human + AI agent PR problem clearly.** Developers immediately recognize coding agents gaming assertions to turn CI green; lead with that urgency.
2. **Lead with Hono #5636, not CLI flags.** One verifiable incident (`7/7` remaining tests passed; `3` restored tests caught `3` failures) beats a list of subcommands. Always label it as a retrospective historical case.
3. **Separate the pitch from safety caveats.** Keep honesty prominent—early alpha, source install, not a sandbox, inconclusive exit-2 verdicts—right after the value proposition and quickstart rather than tangling it into the first sentence.
4. **Distinguish CLI vs. website telemetry.** The `lumi-verify` CLI collects zero telemetry and makes no network requests ([TELEMETRY.md](TELEMETRY.md)); the public `runlumi.app/verify/` website loads disclosed Google Analytics.
5. **Never inflate evidence.** Synthetic mutation results (e.g., 4 of 15 surviving mutations caught across 7 D3 runs, Stryker 9/12 → 12/12 on `ticks.js`) are synthetic experiments, not confirmed product defects.
