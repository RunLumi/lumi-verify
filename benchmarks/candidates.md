# Initial historical benchmark leads

These are genuine CI failure/repair leads from this repository, not yet labeled/replayed benchmark cases or bugs prevented by Lumi. They are selected because their failure logs exist, not because Lumi is known to detect them. Use them to validate the harness, then add independently sourced bugs and clean controls from other projects; keep a held-out project. Do not claim all are application defects.

| Candidate | Observed historical evidence | Next reproduction / classification |
| --- | --- | --- |
| LV-H01: absolute LCOV path alias mismatch | Alpha.7 [CI failure](https://github.com/RunLumi/lumi-verify/actions/runs/49140502701), buggy `b87ee9d`; [fixed candidate](https://github.com/RunLumi/lumi-verify/commit/bb5917c); [six-job CI](https://github.com/RunLumi/lumi-verify/actions/runs/49140782713) passed | Pre-registered with exact behavior, revisions, CI outcomes, and limits in [case record](case-records/LV-H01.md). The ordinary CI baseline caught it, so it cannot count as an incremental catch. It remains provisional for the curated corpus until independent ground-truth review and real clean controls are recorded. |
| LV-H02: paired checkout normalization | Alpha.2 [CI](https://github.com/RunLumi/lumi-verify/actions/runs/49138351351), buggy 3972d3b; follow-up 158d394 applied autocrlf at clone time | Reproduce paired workspace setup on Windows; determine whether product bug or fixture/setup failure. Treat as environment-control case unless independently established as real defect. |
| LV-H03: numeric-overflow fixture emitted wrong input | [Alpha.4 history](../docs/development-history.md), 0bee360; corrected 20aa662 | Inspect fixture and prior CI logs; reproduce malformed subprocess output vs intended raw overflow JSON. This is a test-fixture correctness control, not a production bug unless separate evidence establishes one. |

Start with a pre-registered case record for LV-H01. Record exact commands and environment, whether ordinary CI already detects it, and results from the actual Lumi version under test. Do not count these leads toward the 30 actual defect denominator until eligibility, labels and controls are frozen.

## PL-001 — p-limit limited-function queue clearing (training case)

This public MIT case is based on [p-limit PR #109](https://github.com/sindresorhus/p-limit/pull/109). Baseline `df476048d023ff868cd45b35ee47f5fb0ca2b25a` passed its ordinary CI; the fixed PR head is `e7ad1d7688b111c7406869971e5e6d61a385007e`. The caller-authored test and manifest are in `benchmarks/cases/pl001/`.

The first workstation run is disqualified: it did not use the required secret-free restricted worker. The hosted [isolated workflow run](https://github.com/RunLumi/lumi-verify/actions/runs/50568426521) later ran one test in a no-network container on exact revisions `df476048d023ff868cd45b35ee47f5fb0ca2b25a` and `e7ad1d7688b111c7406869971e5e6d61a385007e`. It failed once on the baseline and passed once on the fix (Node 22.14.0, Linux x64, 94/105 ms). The [artifact](https://github.com/RunLumi/lumi-verify/actions/runs/50568426521/artifacts/17341523816) is retained 14 days. This remains unscored: exact upstream source review now supports the wrapper contract and confirms a real API defect, but reviewer independence is not established; no matched clean control, alternative baseline, or frozen cohort exists.

## PL-001 independent source review — 2026-12-20

- Reviewed the exact baseline and PR-head `readme.md` blobs, plus the merged PR diff. At baseline, `limitFunction()` accepts and documents `rejectOnClear`, while `clearQueue()` is only exposed on the separate `pLimit()` result; the wrapper implementation returns a function without a clearing method. The merged fix exposes the internal method, adds the TypeScript return type, documents the wrapper method, and adds a regression test for one running and one pending call.
- Label: confirmed documented API defect, narrowly scoped to missing `limitedFunction.clearQueue()` and pending-promise rejection under `rejectOnClear: true`. Already-running work is not cancelled. This source review resolves the contract ambiguity; it does not establish an independent human reviewer.
- The hosted replay remains a mechanics result, not a score or M1 catch. The case still lacks a matched clean control, an alternative baseline, and a frozen cohort.

## PL-002 — p-limit detached `limit.map()` call (provisional training lead)

This public MIT candidate comes from [p-limit PR #108](https://github.com/sindresorhus/p-limit/pull/108). Buggy base: `42599ebbbb1228a5bdab381fcf8f4ac20eb8d551`; fixed PR head: `1183b5d50a21a3b5825bdf111341552d3de35701`.

The PR reports that `const {map} = limit; map(items, mapper)` throws `TypeError: this is not a function` because the method uses dynamic `this`; the fix closes over the limiter generator. Its regression test mixes a detached `map()` call with a direct limited call and checks the shared concurrency bound. PR-head Node 20, 22, and 24 checks passed in [run 29749202211](https://github.com/sindresorhus/p-limit/actions/runs/29749202211).

**Label status: provisional.** The baseline README documents `limit.map(iterable, mapperFunction)` as a method call, but does not promise that a destructured method works. No separate issue or independent contract review is recorded. Exact baseline CI passed in [run 26170700564](https://github.com/sindresorhus/p-limit/actions/runs/26170700564); a safe replay is recorded below, but the expected behavior remains provisional. Keep this lead out of the eligible defect denominator until the expected behavior and controls are independently confirmed.

## PL-002 safe paired proposal replay — 2026-12-20

The hosted isolated workflow [50601864850](https://github.com/RunLumi/lumi-verify/actions/runs/50601864850) on Lumi head `3348c6f` used exact p-limit base `42599ebbbb1228a5bdab381fcf8f4ac20eb8d551` and fixed head `1183b5d50a21a3b5825bdf111341552d3de35701`. On Node 22.14.0/Linux x64, one caller-authored TAP test failed on the defective revision (exit 1, one failure, 89 ms) and passed on the fix (exit 0, one pass, 113 ms), with no skips/todos/cancellations. Artifact https://github.com/RunLumi/lumi-verify/actions/runs/50601864850/artifacts/17355648025 has ZIP SHA-256 `eae8b622fd919010c6407f2e3a1cc8cb07f1920ba51651f4d626ff976d92d116`; manifest SHA-256 `3859f5b2db3de446a83b7a989fa7b47612ce8a6a8eff649049ec1575ba67eefe`; test SHA-256 `381fe011f204d503bc251331f1a453c3e49bf26b15ed7f85726bcd620acbfa15`; result JSON SHA-256 `7e15a7b15313b2d11e95b5c761ece99a5a323029df95419e3b7d9568974199df`.

This is a safe mechanics result, not a benchmark score or M1 catch. The baseline docs do not promise detached `limit.map()` calls, no independent contract review exists, and no matched clean control or alternative baseline has run. Keep PL-002 provisional and outside the eligible denominator.

## HO-010 — Hono SSG must recreate removed output directories (held-out candidate)

This MIT case is based on Hono [PR #5381](https://github.com/honojs/hono/pull/5381), merged as `7852e0a1e07f1d686f78f91589c7f9b573ca8bae`. The defective base is `edd138ee3049749190de3dcd7e32d7bcbf224e41`; the fixed PR head is `bcf5a8d596b17c04f4fdfd7f6f8212cf00b029f0`. The PR author reports that `toSSG` passed once, then failed with `ENOENT` after its output directory was removed and the same process ran it again. The patch scopes the directory cache to one `toSSG` call and adds a repeated-run test. Hono maintainer `yusukebe` approved the fix; the PR’s available CI checks succeeded.

The caller-authored proposal in `benchmarks/cases/ho010/` uses real `node:fs/promises`: run `toSSG`, remove its output, run it again, and require the nested route file to be recreated. The first run is a setup control. This is a held-out candidate, not a scored case; the safe replay, alternative baseline, matched clean PR and frozen-cohort checks remain pending.

## HO-008 — Hono SSG output path follows an outside symlink (held-out candidate)

This MIT case is based on Hono [PR #5757](https://github.com/honojs/hono/pull/5757), merged as `958f00c0e328142117b438905275e9d4e23b0892`. The defective base is `e15d4f63d2335a62be249f9e5c315047ff5ac5dc`; the fix head is `68c98e257100209110ae07cd84b7ef631fc462f9`. Eighteen PR checks succeeded and two were skipped.

The baseline already treats output-directory containment as an invariant through `ensureWithinOutDir`, but checks only the lexical path. With a realpath-capable adapter and an existing output root, a symlink below that root can resolve outside it. PR #5757 adds real-path checking and tests both rejecting an outside write and retaining support for valid in-tree symlinks. Maintainer `yusukebe` approved and merged the fix.

The caller-authored proposal in `benchmarks/cases/ho008/` tests both path cases against the exact Hono source revisions. The test is pinned to `tsx@4.20.6` and runs only in the no-network, read-only proposal worker. The [hosted isolated replay](https://github.com/RunLumi/lumi-verify/actions/runs/50614130461) reproduced one test failure on the defective revision and one pass on the fix. Its [result artifact](https://github.com/RunLumi/lumi-verify/actions/runs/50614130461/artifacts/17360987335) has ZIP SHA-256 `50797aa8f40bb6efbab9262d76251da0db4647b78aefad729018c35ea0f2cebf`; the result JSON binds manifest SHA-256 `578f60a60ad1ae1a667fc5d0708139e9ef4dbfbfc979d16aa30df3793b4e0984` and test SHA-256 `0bcf2b6c49fd7bf07a2be4ea114d2f9c14d7420ca7777694dcbaa622bb87cf9e`. A separate diagnostic repeat in the same restricted worker showed `outsideWritten=true` on the baseline and `HO008_EXPECTATION_OK` on the fix; it is not another case. This candidate remains outside the scored denominator: independent benchmark review, a matched clean PR, an alternative baseline, and a frozen cohort are still missing.
