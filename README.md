# Lumi Verify

**Evidence before merge.**

Local-first, model-independent verification for changes made by humans and coding agents. Challenge completion claims with reproducible evidence, not more AI opinions.

> Early alpha. Diff integrity and explicitly configured command execution only. No mutation engine, generated tests, formal proofs or protected merge gate yet. Findings are review signals, not confirmed defects.

## Try from source

Node.js 22+ and Git, with an existing commit. No runtime dependencies or account.

```sh
git clone https://github.com/RunLumi/lumi-verify.git
cd lumi-verify
npm test
npm link
cd /path/to/your/repository
lumi-verify check --mode staged --advisory
lumi-verify init --git
```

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

## Current capabilities

- Staged, tracked working-tree and explicit Git range inspection.
- Heuristic review signals: deleted tests, added skips/focus, obvious tautologies, reduced assertion-like lines, policy or runner changes.
- Opt-in trusted command execution with time/output bounds and detected checkout-change invalidation.
- Versioned JSON evidence, terminal report, non-destructive Git hook installer.
- Manual Claude Code and Codex advisory hook examples, not yet end-to-end validated.

## Direction

[Roadmap](ROADMAP.md) · [Architecture](docs/architecture.md) · [Landscape](docs/landscape.md) · [Benchmark protocol](benchmarks/README.md) · [Contributing](CONTRIBUTING.md)

Proof-carrying changes: independently trusted requirements, test quality, behavioral counterexamples and selective machine-checked properties tied to a revision. Reuse mature engines; never claim universal correctness.
