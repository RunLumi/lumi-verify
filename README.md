# Lumi Verify

**Know what to test. Prove what passed.**

Local-first, model-independent verification for changes made by humans and coding agents. Challenge completion claims with reproducible evidence, not more AI opinions.

> Early alpha. Zero-config planning, branch-aware agent review, changed-line LCOV assessment, independent acceptance and property checks, real Stryker mutation runs and a unified required-stage gate. No automatic test generation, formal proofs, sandbox or deployed protected merge gate yet.

## Start here

Lumi aims to make every change easier to verify, not to replace CI or coding agents. Start with read-only review; enable execution only for trusted code and reviewed policies. The initial focus is developers with existing JS/TS tests and GitHub PRs. [Product strategy](docs/strategy.md) · [Current roadmap and status](ROADMAP.md) · [Pilot guide](docs/pilot.md) · [Benchmark protocol](benchmarks/README.md).

**Release status:** alpha.9 passed all six OS/Node CI combinations, actual local package installation and uninstall, real Go and Stryker tests and the advisory dogfood workflow. [Validated PR #4](https://github.com/RunLumi/lumi-verify/pull/4). Early alpha: no npm publication, actual Claude/Codex host validation or external adoption claim.

## Try from source

Node.js 22+ and Git, with an existing commit. No runtime dependencies or account.

Try the reviewed CLI without installing a package or modifying your project:

```sh
git clone https://github.com/RunLumi/lumi-verify.git
cd lumi-verify
git checkout --detach d011008158decffa87716b5fcce8af7aae774742
npm run demo
```

In your own Git repository, run `node /absolute/path/to/lumi-verify/bin/lumi-verify.mjs` (quote paths containing spaces). Add `review` for branch-aware suggestions. To install on your PATH, explicitly run `npm link` in the reviewed Lumi checkout. Hooks are optional: `lumi-verify init --git`, and remove with `lumi-verify uninstall --git` before `npm unlink --global lumi-verify`. Maintainers run `npm test` and `npm run smoke:install` before release. No npm registry publication yet.

The maintainers' `npm run smoke:install` exercises a real local tarball install, CLI invocation, Git hooks, native test failure/repair, agent-config round trip and uninstall in a temporary fixture. It does not publish to npm or verify real Claude/Codex host behavior. See ROADMAP for CI status.

Running Lumi without arguments produces a prioritized, read-only verification plan with likely test filenames, path-based risk suggestions and integrity signals. No project tests are executed. A successful plan is not approval to merge. Use `plan --json` for machine-readable suggestions.

The installer adds advisory pre-commit and pre-push hooks without overwriting existing hooks. `uninstall --git` removes only exact Lumi-owned scripts. Local hooks can be bypassed. New remote refs without a known base report incomplete.

```sh
lumi-verify check --mode working --json
lumi-verify check --mode range --base origin/main --head HEAD --policy /trusted/policy.json --json
```

Commands execute only at a clean checkout of the requested head; no dependency installation. Only use trusted commands in disposable restricted runners. Lumi is not a sandbox. See SECURITY.md.

| Exit | Meaning |
|---|---|
| 0 | Configured checks passed or explicit advisory mode |
| 1 | Executed check failed |
| 2 | Inconclusive or requires review |
| 3 | Tool/configuration error |

Advisory does not override a failed executed check. Diff-only scans never claim behavioral verification. JSON binds to inspected diff and policy digests, omits raw command output, and lists missing evidence. Working mode excludes untracked contents.

## Discover and run your existing tests

```sh
lumi-verify doctor
lumi-verify test-run --base origin/main --trust-project
```

`doctor` inspects committed manifests and suggests existing test commands across Node, Go, Rust, Python, Swift, Maven and Gradle projects, including monorepo directories. No dependencies are installed and no project code is executed. `test-run` initially executes only the exact built-in Node `node --test` script (without lifecycle hooks) and Go's JSON test runner; select `--project PATH` and `--runner node|go` for nested projects. Explicit `--trust-project` is required. It checks the clean revision, captures reported test counts, rejects missing/unknown evidence and invalidates results if the checkout changes. A Node file-level pass is not proof that meaningful assertions ran. Other stacks and custom scripts use a reviewed `gate` policy. Go runs with module proxy and automatic toolchain downloads disabled; missing cached dependencies may fail. Do not run untrusted tests on a credentialed host.

## Review the entire task, not just the dirty diff

```sh
lumi-verify review --base origin/main --json
lumi-verify coverage --base origin/main --report coverage/lcov.info --advisory
```

`review` shows committed branch changes relative to a local integration merge base and separate working changes. It never fetches; without an explicit base it tries local origin HEAD/main/master and local main/master. Missing or stale base is a disclosed limitation. Stop hooks use this review, so committing changes before finishing no longer hides them. Earlier committed issues may already be fixed in the working tree; inspect both scopes before acting.

`coverage` maps existing LCOV line records to changed source lines. It highlights reported misses and separately counts unmapped lines, including uninstrumented or nonexecutable lines. It never interprets an imported report as fresh or trusted execution evidence, never matches by basename and never claims a verified coverage pass. Supports repository-relative and same-host absolute source paths. Use existing coverage tools to produce LCOV (for example Vitest, Jest, coverage.py or lcov).

## Put Lumi in every pull request

```sh
lumi-verify pr-report --base origin/main --head HEAD
```

The Markdown report shows high-priority paths, suggested checks, test candidates, integrity signals and optional LCOV gaps against the PR merge base. Use [the GitHub Action](docs/github-action.md) to get this in the job summary without write permissions or running project commands. This is advisory, not an independent merge gate. The alpha.9 Action is available on [GitHub Marketplace](https://github.com/marketplace/actions/lumi-verify-pr-plan); npm publication is pending.

## One gate for all required checks

```sh
lumi-verify gate --base origin/main --head HEAD --policy /trusted/gate.json --json
```

Combine existing commands, acceptance, property and mutation checks using an external manifest ([example](examples/gate-policy.json)). Each stage is mandatory. All policies must be valid before execution; stage evidence is tied to the same revision and pinned policy content. No automatically inferred commands execute. A failed, unknown or missing stage cannot produce an overall pass. Use `npm run demo` to observe an existing unit test pass while an independent contract catches a boundary bug, and a subsequent repair pass both stages.

The gate is not a sandbox; use the documented protected trust boundary.

## Current capabilities

- Staged, tracked working-tree and explicit Git range inspection.
- Heuristic review signals: deleted tests, added skips/focus, obvious tautologies, reduced assertion-like lines, policy or runner changes.
- In `.js`, `.mjs`, `.cjs`, `.ts`, `.mts` and `.cts` tests, marker text inside strings, comments, common regex literals and template text is ignored; executable template interpolations remain visible. This is lexical filtering, not a JavaScript parser; JSX/TSX and other languages retain line-based heuristic scanning.
- Opt-in trusted command execution with time/output bounds and detected checkout-change invalidation.
- Versioned JSON evidence, terminal report, non-destructive Git hook installer.
- Experimental Claude Code and Codex hook integrations. Configuration preservation is covered by the install smoke; native host behavior has not been validated.

## Compare behavior across revisions

Prepare separate clean checkouts, provision dependencies and identical trusted check commands yourself, then run:

```sh
lumi-verify compare --base-dir ../base --head-dir ../head --base BASE_SHA --head HEAD_SHA --policy /trusted/policy.json --json
```

A base pass/head fail is a regression candidate, not proof of a defect. Both fail means both failed, not that the failure is identical. Test suites and dependencies may differ; use independently maintained acceptance tests for meaningful comparisons. Changes to workspace or policy invalidate evidence. This is not execution isolation; never run untrusted PR code with secrets.

## Experimental: validate a regression-test proposal (Node)

This command is available only from a source checkout; the `v0.1.0-alpha.9` tag does not include it. Write one focused Node test from an independently reviewed requirement, and keep both the proposal file and test outside the defective and fixed checkouts. The manifest points to a sibling `.mjs` test file; that file can import the target revision through `LUMI_PROPOSAL_ROOT`. Start from [the manifest](examples/regression-proposal.json) and [test template](examples/regression-proposal.mjs), then edit them for the actual requirement.

The included example exercises Lumi's own earlier LCOV path fix, which ordinary CI caught. It demonstrates the command mechanics, not independent benchmark detection.

```sh
lumi-verify regression-test \
  --base-dir ../buggy --fixed-dir ../fixed \
  --base BUGGY_SHA --fixed FIXED_SHA \
  --proposal /trusted/proposals/case.json \
  --trust-project --json
```

The command runs exactly one built-in Node test on each clean, exact revision. The fixed commit must descend from the defective commit in the same Git history; use full-history clones or worktrees. `proposal-demonstrated` means the test failed on the defective revision and passed on the fixed revision with complete TAP counts. Skips, todos, zero or multiple tests, runner errors, timeouts, changed inputs, and other pass/fail patterns remain inconclusive or not demonstrated. It does not edit or stage the proposal. The manifest records a requirement source and reviewer, but Lumi does not authenticate either or verify independence. The result is not a benchmark score or proof of correctness. The test and target code execute after explicit trust. Lumi is not a sandbox, so use a secret-free restricted worker for untrusted code. The command does not install dependencies or generate the test.

## Coding-agent feedback

Install a project-level Stop hook explicitly: `lumi-verify init --claude --dry-run`, then `lumi-verify init --claude`; or use `lumi-verify init --codex`. Both merge into existing JSON without replacing other settings or hooks; `uninstall` removes only the exact Lumi group. Claude writes `.claude/settings.json` (shared project); Codex writes `.codex/hooks.json` and still requires review/trust via `/hooks`. Use `--repair` to opt into bounded review feedback. Inspect changes before committing. No user-global or managed settings are touched. Manual examples remain under `integrations/`. `lumi-verify agent-stop` emits protocol JSON; optional `--repair` requests one additional review turn for heuristic integrity findings and respects the runtime's `stop_hook_active` flag. It does not run repository commands, read transcripts, or expose file paths in feedback. Native Claude Code/Codex runtime tests are still pending. Use Git hooks for OpenCode today.

### Compile corrections into guardrails

From a source checkout, run `lumi-verify init --skill --dry-run` in the project, then
`lumi-verify init --skill` to install the optional authoring skill into existing
`.claude/` and `.agents/` directories. Use `--target claude`, `--target codex` or
`--target all` to select and create destinations explicitly. With no detected
directory, specify a target. Run `lumi-verify uninstall --skill` with the same
options to remove only unchanged copies of the bundled template.

The skill turns corrections into types, lint rules or [behavioral drafts for human review](docs/guardrail-authoring.md).
It installs no hooks and grants no execution permissions.

## Inspect mutation evidence

```sh
lumi-verify mutations --base origin/main --head HEAD --report reports/mutation/mutation.json --advisory
```

Run Stryker separately with JSON reporting. Lumi compares report source against Git blobs, restricts counts to mutations overlapping changed lines, lists unrepresented files, and reports killed-only and Stryker-style detected scores separately. Imported reports are not authenticated, and always remain inconclusive as verification evidence. No report is never a pass. See [the Stryker report format](https://github.com/stryker-mutator/mutation-testing-elements/blob/master/packages/report-schema/src/mutation-testing-report-schema.json).

## Run mutation checks

```sh
lumi-verify mutation-run --base origin/main --policy /trusted/mutation-policy.json --json
```

The trusted policy defines an absolute runner executable, one fresh `{report}` argument, a timeout, required changed source files and a killed-only score threshold per file. Lumi refuses dirty or mismatched checkouts, changed policy, missing/stale/empty reports, incomplete required files, timeouts and unresolved mutants. A surviving mutant can fail its scoped threshold; a successful run only establishes the configured check within the trust assumptions. See [Stryker adapter](integrations/stryker/README.md) for the experimental wrapper. Real-engine CI passed weak/strong controls using StrykerJS 9.6.1 (run 49138926056). Synthetic fixture tests are not Stryker validation. Never run untrusted code in a credentialed environment.

## Verify acceptance criteria independently

```sh
lumi-verify contract --base origin/main --head HEAD --policy /trusted/acceptance.json --json
```

Keep the reviewed contract outside the proposed checkout. Each case declares a requirement, explicit runner argv, optional stdin, bounded timeout, expected exit code and optional exact stdout/stderr or structural JSON expectation. A weak test suite cannot turn incorrect observed behavior into a pass. Output is digested, not copied into reports; failures identify the assertion that differed. Cases do not auto-generate or modify tests. See [example](examples/acceptance-contract.json) and [protected deployment guide](docs/protected-ci.md). Execute only in the documented trust boundary.

## Challenge behavior with properties

```sh
lumi-verify property-run --base origin/main --policy /trusted/properties.json --json
```

Declare bounded integer input domains and independently reviewed invariants. The runner receives JSON inputs; Lumi checks typed JSON output, generates reproducible boundary and seeded cases, shrinks logical failures, and confirms a counterexample with a second execution. Replay with `--replay '<JSON>'`. Exhaustive finite-domain mode refuses domains larger than the configured case budget. No mathematical proof or universal correctness is claimed. See [property checking](docs/property-testing.md) and [example](examples/property-policy.json).

## Repository agent instructions

[`AGENTS.md`](AGENTS.md) is the single source of repository instructions; `CLAUDE.md` is a relative symlink to it. Windows Git checkouts without symlink support may materialize a target-name file; read AGENTS.md directly. This is not a native agent compatibility claim.

## Direction

[Strategy](docs/strategy.md) · [Outcome-gated roadmap](ROADMAP.md) · [Pilot](docs/pilot.md) · [Architecture](docs/architecture.md) · [What we learn from Rattle](docs/landscape.md#rattle) · [Landscape](docs/landscape.md) · [Benchmark protocol](benchmarks/README.md) · [Contributing](CONTRIBUTING.md)

Proof-carrying changes: independently trusted requirements, test quality, behavioral counterexamples and selective machine-checked properties tied to a revision. Reuse mature engines; never claim universal correctness.
