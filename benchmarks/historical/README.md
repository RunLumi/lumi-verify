# A0 · Mining public regression tests

**11 merged fixes, 12 test files, one training-only replay, zero independently adjudicated defects.** The [training manifest](training.json) records candidate pairs. Only Git objects and public PR metadata were read during A0 mining. Every published case is training-only. No benchmark score or clean controls are claimed. Candidate-base CI evidence and unknowns are listed in the [A0 review](review.a0.json).

## Upstream metadata recheck · 2026-12-30

`[review.a0.json](review.a0.json)` records a `gh` recheck of all 11 fixing PRs. For every row, the PR is merged and its head SHA, merge SHA, merge time and merge first parent match `inputs.json` and `training.json`. The candidate first parent is therefore bound to the exact merged fix object.

The candidate-base push history contains completed test CI for eight cases. TanStack Query has no test workflow on that candidate commit; Immer's successful run contained a build job but no test job; Vitest's candidate-base CI run was cancelled before tests completed. Those three baseline results remain unknown. Fix-PR head checks are recorded separately; they do not stand in for baseline CI. The original bug-introducing PR or revert is still unverified for all 11 cases.

## A1 · Vitest seed label check

The [A1 case manifest](a1-vitest.json) binds the Vitest fixing test to the A0 export digests, merge parent, fixed merge, source/test blob IDs, lockfile and `threads` project. The [isolated workflow](../../.github/workflows/a1-vitest-label.yml) rebuilds the 11-repository A0 export from exact Git objects and byte-compares it with `training.json`. It builds upstream packages inside the no-network worker, then runs the one fixing test twice on the candidate base and twice on the fixed merge. The successful [A1 review](review.a1.json) and retained raw reports bind every result to exact hashes. This is one training-only case; Vitest's original candidate-base CI was cancelled, so the result cannot establish an incremental catch over green CI.

The first hosted attempt, [run 52756493682](https://github.com/RunLumi/lumi-verify/actions/runs/52756493682), rebuilt A0 byte for byte and validated the Vitest pair, but Docker could not start the read-only worker because it tried to create the repository path as the container working directory. The worker now starts at `/` and changes to its mounted test directory itself. The attempt did not execute the fixing test and supplies no A1 label.

The second attempt, [run 52757964374](https://github.com/RunLumi/lumi-verify/actions/runs/52757964374), rebuilt A0 and built the worker image, but the worker path pointed to a nonexistent sibling instead of the checkout under `clones/`. It also did not execute the fixing test. The next run derives the path from the manifest and checks the directory before launch.

The third attempt, [run 52759415700](https://github.com/RunLumi/lumi-verify/actions/runs/52759415700), rebuilt A0 and built the worker image; the worker started but could not load `packages/vitest/dist/cli.js`, which was absent because host installation used `--ignore-scripts`. The target test did not run.

The fourth attempt, [run 52760637053](https://github.com/RunLumi/lumi-verify/actions/runs/52760637053), reached the same missing CLI before test collection. The next run builds upstream packages inside the no-network worker, with the temporary clone writable and the pinned pnpm toolchain mounted read-only.

The fifth attempt, [run 52762053668](https://github.com/RunLumi/lumi-verify/actions/runs/52762053668), built Vitest inside the worker and ran the fixing test twice on each revision. The unscoped command ran it in all three configured projects, so each report had three matching entries and the summarizer rejected the run. The A1 manifest now pins the canonical `threads` project for one target result per repetition.

The accepted run, [52763388369](https://github.com/RunLumi/lumi-verify/actions/runs/52763388369), rebuilt A0 byte for byte and reported `failed, failed` on candidate `47e2eb1` and `passed, passed` on fix `dd1caa8`. It used Node 22.14.0, pnpm 11.29.0, no network during tests and no worker secrets. The run artifact is [18246301620](https://github.com/RunLumi/lumi-verify/actions/runs/52763388369/artifacts/18246301620); the committed [A1 evidence](review.a1.json) preserves its summary, report hashes and raw reports. The baseline CI is still unknown, so this is not an incremental catch or a score.

## A2 control screen

On 31 December 2026 the [offline audit](check-a2.mjs) checked three targets and six proposed comparisons against Git objects using Node 24.24.0. Rebuilding all eleven A0 cases produced a byte-identical training export. [The retained report](review.a2.json) lists nine A0 cases with no screen. Only two of the eleven A0 targets have a screen. None of the pairs is frozen. The extra Vue target is public training material outside the A0 export.

| Target | Comparison PRs | Review needed |
| --- | --- | --- |
| [Vitest #12284](a2-screen-vitest-12284.json) | #11896 and #11707 both change CLI option handling and the same unit test file | These changes predate the target by 41 and 51 days. Both PR base CI results and the first PR head CI are unknown. Review the later #12384 change to option normalization. #12378 and #12384 both exceed the size limits. |
| [Zod #6849](a2-screen-zod-6849.json) | #6823 and #6848 | #6848 shares a branch base with the target but merged directly after it. Review that dependency and whether URL validation is comparable to fallback cloning. The target head now matches the full A0 SHA. |
| [Vue #16885](a2-screen-vue-16885.json) | #16871 and #16195 | #16871 is both an A0 fix and the exact base of #16885. Review this overlap and the older #16195 match. The latter lacks exact base CI. |

From the Lumi root, use Node 22+ to reproduce the metadata report. The second command also checks local Git objects.

```sh
node benchmarks/historical/check-a2.mjs
node benchmarks/historical/check-a2.mjs --git CLONES_ROOT
node --test test/historical-a2.test.mjs test/historical-mine.test.mjs
```

Both audit commands return **2** with an incomplete JSON report. Invalid input or missing requested Git objects return **3** without a partial report. The tests check the retained report against all current screen files. For Git verification supply trusted local clones under `CLONES_ROOT/owner/repository` with the pinned PR bases, heads, merge history and common ancestors. The checker reads Git objects only. It compares each PR head against its branch merge base for file counts, paths, additions and deletions. It separately checks the first parent of the merged commit. No upstream code ran and Lumi has not evaluated the controls.

The audit checks recorded metadata offline. It cannot authenticate CI, prove two changes are independent or decide whether they exercise comparable behavior. An empty issue list means the automated checks found no concern. It grants no clean label. Keep public screens out of blind scoring. Resolve missing evidence and review match quality before freezing pairs. Keep held-out projects in separate custody.

## Reproduce the export

Use Node 22+ and Git on a trusted host. Supply local, complete clones under `CLONES_ROOT/owner/repository` with the commits in [inputs.json](inputs.json), including first parents. No checkout is needed. Start from the Lumi root.

```sh
node benchmarks/historical/mine.mjs discover ../mining/vitest-dev/vitest dd1caa81f19efaa06a51b8c6af626b55513cda2e
node benchmarks/historical/mine.mjs build ../mining > ../training.json
cmp benchmarks/historical/training.json ../training.json
node --test test/historical-mine.test.mjs
```

`discover` reads up to 500 first-parent commit subjects for fix or revert leads with a PR number. For this review we checked the PR on GitHub, including merged state, head, actual merge commit and time. Confirm those fields independently for every new input. The local reader cannot authenticate GitHub metadata. The build requires a matching PR number in Git and reads the actual first parent even after a squash. It identifies added case lines and assertion markers in changed JS/TS test files alongside source changes. These are file-level heuristics. Dynamic titles, fixtures, generated tests, partial fixes and unrelated assertions require manual review.

The case includes exact blob content and patch digests, runtime hints, lockfile digests where available, and the Git paths needed to recover the tests without vendoring source. Obtain the test by reading the fixed blob at the recorded path and checking its SHA-256. Derive the patch with the pinned Git diff flags in [mine.mjs](mine.mjs). Inspect the hunks before using them. The two manifest digests hash UTF-8 `JSON.stringify` of the ordered inputs and cases arrays respectively. An unavailable object or unsupported reviewed record stops the build. The initial two exports matched byte for byte.

## Provenance and limits

The December 28 convenience sample prioritizes small merged fixes with both source and test changes across ten Vitest projects and one Node test project. These are distinct repositories with shared dependencies. The selection is biased toward fixes with explicit tests. It cannot measure how frequently real defects occur. Candidate examples include localized formatting, cache behavior, boundary validation, rendering and asynchronous state. See each manifest row for a permalink.

- The [Vitest seed](corpus.a0.json) preserves the original PR branch and upstream report. The merged commit is `dd1caa81` with parent `47e2eb18`. The branch head `19aea591` and its proposed base describe a different pair. The two records count once.
- Excluded [date-fns #4194](https://github.com/date-fns/date-fns/pull/4194). The commit title referred to the PR but GitHub did not identify that PR as merged. The h3 repository moved to [h3js/h3](https://github.com/h3js/h3). Use the canonical name. Jest-only candidates and the Hono, Fastify and D3 development sets are outside this sample.
- A fix parent is a **candidate failing revision**. It may be far newer than the change that introduced the defect. A0 remains open for verified links to the introducing PR or revert, with contemporaneous CI evidence. Retain unmatched fixes as unscored. Do not infer original CI was green.

## Admission and custody

1. Recover the original change and requirement. Check that a test patch applied to the older source tests the same behavior. Obtain dependency versions, build steps and required runtime independently. Treat absent inputs as unknown.
2. A1 runs the test in a secret-free, network-disabled worker. Require a consistent assertion failure before the fix and pass after, twice each. Record build failures, flakes, skips and rejected rows. Do not give later tests or history to a tool under evaluation.
3. A2 freezes new repositories in separate custody by digest before testing. Supply two same-project presumed-clean PRs per defect matched on date, subsystem, size, runner and availability of tests. Report independent clean labels separately. The published cases can never be held out. A digest alone provides no confidentiality.
4. Follow the [paired benchmark protocol](../README.md) and [roadmap](../../ROADMAP.md). Keep matched clean controls, verified defects, synthetic faults and prospective catches in separate denominators.
