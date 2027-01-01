# Messaging & Positioning Guide

Canonical developer-facing messaging for Lumi Verify. Keep every external description grounded in verified repository evidence—never overstate alpha maturity, never claim sandboxed execution, and never present retrospective or synthetic cases as prospective production catches.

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
