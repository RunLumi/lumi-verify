# Lumi Verify — engineering operating contract

## First review in this checkout

After reading the project instructions, run `git status --short --branch` and
`node bin/lumi-verify.mjs review --json`. Check the base ref and inspect untracked
files separately. Report the behavior at risk, the smallest useful test and any
missing evidence. For users integrating Lumi elsewhere, follow the
[project quickstart](README.md#first-review) and [agent prompt](README.md#agent-prompt).

## Mission

**Catch regressions that green CI misses.** Behavioral replay and mutation testing are the two flagship capabilities. Give developers and agents a reproducible example of what broke or what the suite failed to detect.

## Before adding a feature

1. Name the decision a maintainer can make sooner. Reproduce the cheapest substitute with Git, the existing suite and a competent agent. For replay compare Goalline, for mutation compare a supported specialist on overlapping sites. See the [competitive review](docs/landscape.md).
2. Prefer a concrete failing example or one question worth asking. Show the revision, location, independent expectation, next check and what remains unknown. Keep the full report available. Never infer a pass from a quiet or compressed response.
3. State the cost in added setup, reviewer minutes and CI runtime. Preserve an offline, no-write first run with no project execution. Keep the existing checks and provide a reversible adoption path.
4. Reject scope expansion when the same result is cheaper upstream. A retained test or a changed decision earns more weight than a higher mutation percentage. Track misses and deliberate behavior changes as carefully as successes.

## How to work on a change

- **Behavioral replay** asks what yesterday’s tests protected. When tests disappear or weaken, identify the requirement owner and check for equivalent coverage. Run the smallest relevant prior test on the base and head in isolation after trust is granted. Keep new tests intact. Repeat failures and distinguish intentional changes, flaky tests and setup errors from regressions.
- **Mutation testing** asks which faults today’s suite would miss. Establish a passing baseline, mutate changed code within a budget and inspect survivors. Check for equivalent behavior and missing coverage. A survivor alone establishes no product defect.
- **Repair** one gap at a time. Derive the expected result from an independent requirement. Propose a focused test in a disposable workspace. Show it passes on correct code and fails for the intended reason on the mutant or defective revision. Rerun the relevant suite after repair. Stop on ambiguous intent, exhausted budget or inconsistent results. Return a reviewable patch and evidence without applying it to the user’s checkout.
- Keep CLI, skills, MCP, hooks, browser checks and CI focused on delivering these findings. Prefer a smaller reproduction or less setup over another integration. Use the [roadmap](ROADMAP.md) to distinguish current commands from planned automation.

Measure **confirmed defects missed by existing CI per 100 PRs** using the [counting rules](docs/strategy.md#5-metrics-and-gates). Exclude synthetic faults, unconfirmed signals and duplicate findings.

## Read before acting

- [README](README.md): actual shipped interfaces and installation.
- [Strategy](docs/strategy.md): customer, wedge, trade-offs, business and distribution.
- [ROADMAP](ROADMAP.md): current status, ordered milestones, exit criteria and next action.
- [Pilot](docs/pilot.md) and [benchmark protocol](benchmarks/README.md): evidence and measurement.
- [SECURITY](SECURITY.md) and [architecture](docs/architecture.md): trust boundaries.
- [Development history](docs/development-history.md): historical implementation and CI, not current backlog.

`AGENTS.md` is the canonical repository instruction source. `CLAUDE.md` is a relative Git symlink to it (mode 120000); do not maintain a divergent copy. On Windows without symlink checkout support, read AGENTS.md directly.

The code and current CI establish what exists. ROADMAP establishes the next priority. Strategy explains why. If these conflict, reconcile them explicitly; do not invent support or measurements.

## Learn from Rattle

[Anthropic’s Rattle](https://github.com/anthropics/rattle/tree/main) is Lumi Verify’s primary learning model for verification and agent workflows. Read the [worked example and source notes](docs/landscape.md#rattle) when designing checks, reports or repair loops.

- Before proposing a fix, state the preconditions, expected behavior and who owns that requirement. Flag any change to the requirement for separate review.
- Keep the expectation fixed through repair. Check that a failure exercises the intended behavior. Report setup failures and missing evidence separately.
- Hand the next developer or agent a reproducible check, the observed result, its assumptions and the smallest unresolved question. Respect existing trust and disclosure limits.

## Evidence used to choose work

- Follow the [autonomous loop](ROADMAP.md#autonomous-loop--2026-12-27). For A0 use the [offline miner](benchmarks/historical/README.md) on pinned Git objects. Verify merged PR identity separately. A fix parent may differ from both the PR branch base and the original regression. Record each role separately.
- Public fixtures and any test seen while tuning stay in training. Keep unseen repositories, labels, fixing tests, future commits and caches outside evaluated workspaces. Report failed setup and unsupported cases. Count an original CI miss only with evidence for that revision.
- Run the [paired replay controls](benchmarks/replay-comparison/README.md) when changing replay. For report changes, test exact merge base, stale and mismatched imports, a silent control, omitted evidence and untrusted strings. Protect the full report and exit contract even when the short view changes.
- Keep the first-review source pin reachable from main. Check it in a fresh clone with the commands on both product pages. Distinguish the source CLI from released Action tags. Preserve all protected-file and owner-review rules below.

## GitHub workflow

Use `git` for local repository state and the `gh` CLI for GitHub operations, including pull requests, issues, reviews, releases, workflow runs, and check status. Prefer `gh` over GitHub's web interface or connector forms. Before a write, inspect the target branch, exact head SHA, and current PR state; after a write, read back the resulting state with `gh`. Do not leave an interactive form as a handoff when an authorized `gh` command can complete the operation. Respect branch protections and explicit authorization for merges, releases, and messages. Follow a task-specific instruction to use the built-in browser when it explicitly requires browser-only interaction, such as Marketplace publication. If `gh` is unavailable or unauthenticated, report that exact blocker instead of silently switching to the web interface.

## When asked to continue

1. Inspect the current branch, open PRs, exact Git SHAs, CI results and the roadmap. Resume unfinished work; do not start another parallel feature branch unnecessarily.
2. Default to the [autonomous improvement loop](docs/strategy.md#primary-execution-the-autonomous-improvement-loop): build its next unmet step in ROADMAP, or run it if it exists. Do not wait for pilot users or outside reviewers to pick work. Otherwise choose the first unmet release gate in ROADMAP. State the user problem, the smallest useful deliverable, its measurable acceptance criteria and the evidence that would falsify it. If there is a failing CI job, reproduce and fix it before adding unrelated features. Do not rewrite strategy or create another planning document just because asked to continue; advance the first incomplete executable task and update the existing record.
3. Implement a thin end-to-end slice. Use mature engines and existing code; avoid speculative abstractions, new frameworks and broad rewrites. Prefer making one real workflow excellent over adding ten shallow integrations.
4. Run relevant tests, the full regression suite, the demo and package smoke tests where available. Test a positive control, a negative control and relevant adversarial/unknown cases. For integrations, exercise the actual runner/runtime; mocks are not compatibility evidence.
5. Record the actual outcome, scope, version, commands, test artifacts, latency where measured, and remaining blockers in ROADMAP or the linked pilot/benchmark record. Update user-facing docs and examples in the same change. A passing fixture is not a customer outcome. Retain the pinned dogfood report, classify its actual signals against existing CI and human review, and count each distinct PR once. Do not count unreviewed suggestions or repeated runs as incremental defects.
6. Submit a small reviewable PR with clear reproduction steps. Check actual CI, not just whether it was queued. Merge only within maintainer authorization and when the applicable release gates are satisfied. Once the accept-or-discard gate (roadmap step A4) exists and its rejection tests pass, the owner gives standing authorization to merge a loop change that passes it and touches no protected file (scorer, labels, held-out list, thresholds, AGENTS.md, loop workflow). Until then, and for every other change, merging needs the owner; do not bypass protection or claim success prematurely. If blocked, leave a coherent branch/PR and identify the exact next action.
7. Repeat only while the current task can be completed safely. Never promise background work, invent test results or call a milestone complete because files were written.

## Product decisions

- **Primary entry point (owner directive, 2027-01-01): GitHub Actions / GitHub Marketplace and GitLab CI, not manual local runs.** Design onboarding, defaults, documentation, landing pages, and release milestones around dropping Lumi Verify into a pull-request / merge-request CI workflow (GitHub Actions via GitHub Marketplace and GitLab CI templates/components) so every PR/MR is audited automatically. The local CLI, Git hooks, and agent prompts remain supported as secondary/local reproduction and agent-loop interfaces, not the primary adoption path.
- First customer: developers and teams shipping frequently on GitHub and GitLab (human + Claude Code/Codex/Cursor PRs). Start with JS/TS depth while expanding Lumi Verify systematically across the **top 20 programming languages** (owner directive, 2027-01-01): **Python, TypeScript, JavaScript, Java, C#, C++, C, Go, Rust, PHP, Swift, Kotlin, Ruby, Dart, SQL, Shell (Bash/POSIX), Scala, R, Elixir, and Lua**. Git remains the universal fallback.
- Top-20 language rollout contract: add each language incrementally as a thin, real-runner adapter without inventing claims before validation. Every language target progresses through explicit, measurable tiers (and must state its actual tier in README/docs rather than claiming blanket support):
  1. **Tier 1 — Discovery & Diff Integrity (`doctor`, `review`, `pr-report`):** manifest/build-file detection, test-file patterns, skip/focus/tautology/assertion heuristics, and comment/string lexical filtering where needed.
  2. **Tier 2 — Native Test Execution (`test-run`):** opt-in `--trust-project` execution against the language's real native test runner with structured test counts, clean-revision binding, and no network/auto-download side effects.
  3. **Tier 3 — Behavioral Replay & Mutation (`behavior`, `mutate` / specialist adapter):** deleted/weakened test recovery and changed-line mutation checking (built-in or thin adapter over a mature language mutation engine), gated by real positive, negative, and unknown controls in CI before marking the language supported.
- First value: add the GitHub Marketplace Action or GitLab CI job to a PR/MR pipeline for an immediate zero-config, read-only audit (job summary / MR report with no write permissions or secret access), then explicitly opt into trusted execution or protected gates in isolated CI workers. Keep the default safe and useful without a model, account, API key, telemetry or network access.
- Primary loop: inspect change -> select relevant checks -> run trusted checks -> produce evidence/counterexample -> propose focused repair -> rerun -> human/protected merge decision.
- Advisory by default; enforcement only after local evidence and explicit independent deployment. A heuristic may suggest investigation, not automatically block or assert a defect.
- Fast, quiet happy path; actionable unhappy path. Show what failed, where, why it matters, how to reproduce, and what remains unknown. Avoid generic AI review spam and false precision.
- Reuse native test tools and mature mutation/property/solver engines. Adapters stay thin and optional; do not build another test framework, agent runtime, IDE, hosted platform or generic security scanner.
- Tests and policies are independently maintained when used for enforcement. AI-generated cases are proposals, not trusted requirements or proof. Do not modify/stage/commit user tests or policies automatically.
- Keep core deterministic and local-first; add dependencies only with a clear benefit, license review, pinned versions and measured cost. No mandatory AI usage or cloud service.

## Non-negotiable evidence and security

- Missing, stale, partial, skipped, malformed, timed-out, unsupported or inconclusive evidence cannot satisfy a required check. Distinguish observed failure, heuristic review, scoped pass and unknown. Report exactly what ran and what did not.
- Bind execution evidence to the relevant revision, policy, tool version, scope and actual environment assumptions. Never reuse evidence across different inputs without a validated identity model.
- A command exit zero is not proof expected tests ran or passed meaningful assertions. Do not claim a formal proof without an actual checker result, specification, assumptions and bounds. Exhaustive tests of a finite input domain are not arbitrary program proofs.
- No automatic execution of project commands on initial discovery or hook installation. Require explicit trust for local execution; untrusted code requires a secret-free restricted disposable worker, protected policies and verifier/evidence storage outside the worker's authority. The existing CLI is not a sandbox.
- The autonomous loop is read-only on repositories we do not own. Never open an issue, PR or comment there automatically; draft it for the owner.
- Preserve existing hook configuration, permissions and user files. Dry run and safe uninstall must be supported and tested for installers. Never silently broaden agent permissions, stage changes, publish code/data, send messages, or deploy to another repository without authorization.
- Prevent command/path/Markdown injection; bound data, execution, output, retries and repair loops. Keep secrets out of evidence and logs. Do not turn tests, rules or thresholds off to get green CI.

## Quality and release discipline

Every release-facing change must satisfy the applicable gates in ROADMAP. Run `npm run smoke:install` for CLI/packaging/install changes: it exercises the actual packed binary, explicit trust, Git hook execution, native positive/negative controls, configuration preservation and uninstall in a disposable fixture. Keep the smoke test independent of the npm registry. CI success is necessary, not sufficient for product claims. Use real defects, matched clean controls and held-out repositories. Report numerator, denominator, unknowns and actual time/cost; never count suggestions, synthetic defects or repeated reports as real bugs prevented.

One user-visible improvement or one material uncertainty removed per iteration. Prioritize, in order: trust/correctness, first-run usefulness, real incremental defect detection, low noise and developer effort, reliable integrations, breadth. No new P2 feature while P0 adoption or evidence gates are unmet without an explicit documented rationale.

The desired outcome is retained users and demonstrably better engineering decisions, not PR count, test count, stars, or feature count.

## Mobile app and game portfolio rule: clever return nudges

Every RunLumi **mobile app and game** is required to ship **very clever, smart, authentic — and, where fitting, unconventional — local return nudges** that invite users back naturally every few days (grounded in real local state, opt-in, capped, respecting quiet hours, zero AI slop or guilt). This repo is a developer CLI, not a mobile app or game; apply this rule when verifying mobile products or writing checks for them.
