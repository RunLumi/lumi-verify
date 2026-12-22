# Initial historical benchmark leads

These are genuine CI failure/repair leads from this repository, not yet labeled/replayed benchmark cases or bugs prevented by Lumi. They are selected because their failure logs exist, not because Lumi is known to detect them. Use them to validate the harness, then add independently sourced bugs and clean controls from other projects; keep a held-out project. Do not claim all are application defects.

| Candidate | Observed historical evidence | Next reproduction / classification |
| --- | --- | --- |
| LV-H01: absolute LCOV path alias mismatch | Alpha.7 [CI failure](https://github.com/RunLumi/lumi-verify/actions/runs/49140502701), buggy `b87ee9d`; [fixed candidate](https://github.com/RunLumi/lumi-verify/commit/bb5917c); [six-job CI](https://github.com/RunLumi/lumi-verify/actions/runs/49140782713) passed | Pre-registered with exact behavior, revisions, CI outcomes, and limits in [case record](case-records/LV-H01.md). The ordinary CI baseline caught it, so it cannot count as an incremental catch. It remains provisional for the curated corpus until independent ground-truth review and real clean controls are recorded. |
| LV-H02: paired checkout normalization | Alpha.2 [CI](https://github.com/RunLumi/lumi-verify/actions/runs/49138351351), buggy 3972d3b; follow-up 158d394 applied autocrlf at clone time | Reproduce paired workspace setup on Windows; determine whether product bug or fixture/setup failure. Treat as environment-control case unless independently established as real defect. |
| LV-H03: numeric-overflow fixture emitted wrong input | [Alpha.4 history](../docs/development-history.md), 0bee360; corrected 20aa662 | Inspect fixture and prior CI logs; reproduce malformed subprocess output vs intended raw overflow JSON. This is a test-fixture correctness control, not a production bug unless separate evidence establishes one. |
| LV-H04: uninstall removed identical unmanaged skill | PR #35 introduced content-hash-only removal; PR #37 adds an ownership marker and regression test | Confirmed by manual review and fail-before/pass-after regression. See [case record](case-records/LV-H04.md). Post-hoc first-party training evidence only; not an M1 catch or scored M3 case. |

LV-H01 remains provisional pending independent review. LV-H04 was recorded after discovery and cannot serve as a blind case. Keep these first-party records outside the held-out M3 score until eligibility, labels and controls are frozen.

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

## HO-012 — Hono fallbackRender test did not observe boundary errors (test-quality training case)

This MIT case is based on [Hono issue #5785](https://github.com/honojs/hono/issues/5785) and [PR #5786](https://github.com/honojs/hono/pull/5786), merged as `05f8894e83777af6346356f73aa6c06d9c2e8859`. The defective base is `d21b2d8711dc2f88e45d86bf0fdbc0d910288965`; the fixed PR head is `0623157f05a2e5578981705d9083bf226dd4ba46`. The exact changed test-file blobs are `1d7b111ca1f02f49dc4f40d67aeb300cbd4c4f2b` and `2b7d0761b7c5e75fafd7aae847df017734907e2d`.

The test declared an `errors` array and asserted it remained empty, but its `ErrorBoundary` had no `onError` callback to populate it. The PR adds the missing callback. This is a test-quality / false-green case, not an application-runtime defect; the Hono maintainer approved the fix.

The caller-authored source check in `benchmarks/cases/ho012/` failed on the defective test file and passed on the fix in [isolated workflow run 50947316127](https://github.com/RunLumi/lumi-verify/actions/runs/50947316127). The check reads only `src/jsx/components.test.tsx`; it does not run Hono or reproduce the mutation described in the issue. Its [artifact](https://github.com/RunLumi/lumi-verify/actions/runs/50947316127/artifacts/17500202844) retains the result. Manifest SHA-256 `e52151d21223d806fd21cf4a3acf880a26f4397220227df74bd82630155d971f`; test SHA-256 `ddf7a2c9092589a815b04bb560527929bf7006c8a19175feb794dbfa298a0ccc`.

This is a public Hono training/mechanics case. Keep Hono out of blind holdout metrics. No clean control, alternative baseline, independent benchmark adjudication or frozen cohort exists; do not score it.

## HO-005 — Hono Server-Timing must honor precision zero (provisional, pair not frozen)

This MIT candidate is based on Hono [PR #5363](https://github.com/honojs/hono/pull/5363). The exact base is `90e1b948467961718afd3ae34af9dee582b42248`; the exact PR head is `1f5941eafcac97d1fa9ccb1834e776706da939e8`; the merged commit is `edae2bf701e37e49f4603e9ce62d7466624e3ed4`. It changes `src/middleware/timing/index.test.ts` and `src/middleware/timing/timing.ts`: two files and 93 changed lines. The exact PR head's source and test blobs are `405093edb9ff0b1dc99ec3557bb6db069dfc7c28` and `b5cf53e113e0cb86d49f1c3b4cd28410b9089b70`; the base blobs are `bae9b5a6d9ae6915b6e5d325195395aff8edb911` and `ab928b88aa38c6c7b5166d9efedd100e1d6036e6`.

The upstream tests and two Hono maintainers support the narrow expectation: `setMetric(c, 'value', 23.86, undefined, 0)` emits `value;dur=24`; the baseline's `precision || 1` emits `value;dur=23.9`. The fix uses `precision ?? 1`. The PR-head check API returned zero check runs and zero commit statuses. The merged commit has the same timing source blob as the PR head but a later test-file blob. The case is pre-registered; no Lumi or alternative output has been viewed or run.

The control screen was completed before any Lumi or alternative output:

- HO-C15 / Hono [PR #4519](https://github.com/honojs/hono/pull/4519), base `e87c770467860eac33305a667e7578072b3812fc`, PR head `531898fdb20316bf5de572954d337ee945bf599c`, merge `44bb7bb08ab0c6f52e27e59fc2680713b577f72b`. This additive `wrapTime` feature changes the same timing source and test subsystem: three files, 68 changed lines. Hono maintainer `yusukebe` approved it. Exclude it as a clean control: `wrapTime` forwards its optional precision through `endTime` to the same `setMetric` path, so the HO-005 precision-zero defect also affects this feature. The PR head and merge have no check runs or status contexts.
- HO-C16 / Hono [PR #4991](https://github.com/honojs/hono/pull/4991), base `8e2cccc2fb3899519e43c774d0626cebaf79fe5a`, PR head `9c6cada410f0ce2eebdb4d4f497070a3c9705408`, merge `5ef800ee4500bbf5f270bba2d9b7d2b743eb3ddb64b6`. It changes the same timing source and tests: two files, 124 changed lines. The implementation change wraps the existing `endTime` callback body in braces; added tests cover `autoEnd`, `enabled`, totals, and the Date fallback. Exact PR-head workflow 26786553682 passed Node 20/22/24, Bun, Deno, workerd, adapters, coverage, and PR type/bundle checks; publish and main-only checks were skipped. Hono maintainer `yusukebe` approved it. It remains one provisional clean-control lead.
- HO-C17 / Hono [PR #2359](https://github.com/honojs/hono/pull/2359) adds a function-valued `crossOrigin` option and tests. It changes four files, including generated Deno output and a lockfile, against HO-005's two files. The two-file difference exceeds the matching rule; exclude it.

HO-C16 is the only provisional control from this screen. No second eligible control is registered or frozen. Keep HO-005 unscored and Hono out of blind holdout metrics. Do not run Lumi or an alternative on the candidate until two controls pass the existing match rules.

## HO-010 — Hono SSG must recreate removed output directories (public training/mechanics case)

This MIT case is based on Hono [PR #5381](https://github.com/honojs/hono/pull/5381), merged as `7852e0a1e07f1d686f78f91589c7f9b573ca8bae`. The defective base is `edd138ee3049749190de3dcd7e32d7bcbf224e41`; the fixed PR head is `bcf5a8d596b17c04f4fdfd7f6f8212cf00b029f0`. The PR author reports that `toSSG` passed once, then failed with `ENOENT` after its output directory was removed and the same process ran it again. The patch scopes the directory cache to one `toSSG` call and adds a repeated-run test. Hono maintainer `yusukebe` approved the fix; the PR’s available CI checks succeeded.

The caller-authored proposal in `benchmarks/cases/ho010/` uses real `node:fs/promises`: run `toSSG`, remove its output, run it again, and require the nested route file to be recreated. The first run is a setup control. Hosted isolated workflow [50617118637](https://github.com/RunLumi/lumi-verify/actions/runs/50617118637) reproduced one failure on the defective revision and one pass on the fix; the raw diagnostic repeat showed the second baseline write failing with `ENOENT`. Its [result artifact](https://github.com/RunLumi/lumi-verify/actions/runs/50617118637/artifacts/17362307073) has ZIP SHA-256 `be384b36ac65452272f88bbbd5b35de0592d8b5f29354ede8b27abf68d2b8ba8`; manifest SHA-256 `9583e8a9ec82211debcfecb94884cacc9124728be4796ff0f5b247333afdbb1a`; test SHA-256 `37aa3c810d93c438cb7784e418b819daf32b8bd6f9be612ef13b90be3714cc48`. Because this case and its paired outcome are public, it is training/mechanics evidence only and cannot enter blind holdout metrics. It remains unscored; no matched clean control, alternative baseline, or frozen cohort has been reviewed.

## HO-008 — Hono SSG output path follows an outside symlink (public training/mechanics case)

This MIT case is based on Hono [PR #5757](https://github.com/honojs/hono/pull/5757), merged as `958f00c0e328142117b438905275e9d4e23b0892`. The defective base is `e15d4f63d2335a62be249f9e5c315047ff5ac5dc`; the fix head is `68c98e257100209110ae07cd84b7ef631fc462f9`. Eighteen PR checks succeeded and two were skipped.

The baseline already treats output-directory containment as an invariant through `ensureWithinOutDir`, but checks only the lexical path. With a realpath-capable adapter and an existing output root, a symlink below that root can resolve outside it. PR #5757 adds real-path checking and tests both rejecting an outside write and retaining support for valid in-tree symlinks. Maintainer `yusukebe` approved and merged the fix.

The caller-authored proposal in `benchmarks/cases/ho008/` tests both path cases against the exact Hono source revisions. The test is pinned to `tsx@4.20.6` and runs only in the no-network, read-only proposal worker. The [hosted isolated replay](https://github.com/RunLumi/lumi-verify/actions/runs/50614130461) reproduced one test failure on the defective revision and one pass on the fix. Its [result artifact](https://github.com/RunLumi/lumi-verify/actions/runs/50614130461/artifacts/17360987335) has ZIP SHA-256 `50797aa8f40bb6efbab9262d76251da0db4647b78aefad729018c35ea0f2cebf`; the result JSON binds manifest SHA-256 `578f60a60ad1ae1a667fc5d0708139e9ef4dbfbfc979d16aa30df3793b4e0984` and test SHA-256 `0bcf2b6c49fd7bf07a2be4ea114d2f9c14d7420ca7777694dcbaa622bb87cf9e`. A separate diagnostic repeat in the same restricted worker showed `outsideWritten=true` on the baseline and `HO008_EXPECTATION_OK` on the fix; it is not another case. This candidate remains outside the scored denominator: independent benchmark review, a matched clean PR, an alternative baseline, and a frozen cohort are still missing.


## EX-003 — Express retains ETag generation with chunked Transfer-Encoding (provisional, controls registered)

This MIT candidate is based on Express [PR #7459](https://github.com/expressjs/express/pull/7459). The exact base is `023767fe9872e029271df1418f73401bff20ff40`; the exact PR head is `b9d2d1ff81ad55b4e6a6a09e62072f4159a8fc9b`; the merge is `9a34acf03cb818ff3f8bc40e44176e277a25cbb9`. It changes `lib/response.js` and `test/res.send.js`: two files and 25 changed lines. The PR's Node 16–26, Windows/Ubuntu, lint, coverage, CodeQL, and security checks passed; two Express maintainers approved it.

Keep the expected behavior narrow: with a pre-existing `Transfer-Encoding: chunked`, `res.send('hello')` must omit `Content-Length` and still emit the automatic ETag. The upstream test asserts the body, transfer header, missing content-length, and exact ETag. A PR reviewer noted other transfer codings may be invalid; they are outside this case. No Lumi or alternative output has been run.

Two same-repository response controls are pre-registered before any output:

- EX-C11 / Express [PR #6073](https://github.com/expressjs/express/pull/6073), base `d2de128a32f1ce3d360bbe3fad56afa026fc8832`, PR head `85cc7f5649cd610f08bae544d5a889a463607431`, merge `327af123a1833239adf7eb47fee94542b692d451`. It adds the `res.sendFile()` ETag option in `lib/response.js` and tests disabling it: three files, 17 changed lines. Two maintainers approved it; no exact PR-head checks were returned.
- EX-C12 / Express [PR #4885](https://github.com/expressjs/express/pull/4885), base `6ed3439584b6bc77b0f1156f8797700df063fa63`, PR head `94869c7b92fa35aca11f07eb10fe5862048d659e`, merge `caa4f68ee8d32474676fa29cc2086dcc1d62208b`. It adds repeated Link relations in `lib/response.js` with tests: three files, 38 changed lines. Two maintainers approved it; no exact PR-head checks were returned.

Both controls differ by one file and have changed-line ratios 25/17 = 1.47 and 38/25 = 1.52. They modify response runtime code and tests in the same Express project. They remain provisional until their exact added tests pass in the isolated worker; no Lumi or alternative output should run before that validation. Do not score EX-003 yet.

The shared test-tool lock is derived from Express main manifest at `43fca52d28a422c8be48fd489cbd4f2d6152bab6` (Express 5.3.0), SHA-256 `abf06b7d8f7754d72859ac4737757fae0115d94d41659eedfb8918f19515ea77`. The workflow installs it with lifecycle scripts disabled, then tests the exact target revisions in a no-network container. This is a pinned harness, not the historical dependency tree used by each upstream PR.

The isolated test harness uses a shared dependency lock derived from Express main commit `43fca52d28a422c8be48fd489cbd4f2d6152bab6` (Express 5.3.0), SHA-256 `abf06b7d8f7754d72859ac4737757fae0115d94d41659eedfb8918f19515ea77`. The runner installs this tooling with lifecycle scripts disabled, then runs the exact PR source/tests in a no-network container. This is targeted isolated test evidence, not a replacement for the missing upstream control CI.

## EX-003 — Express retains ETag generation with chunked Transfer-Encoding (provisional, controls registered)

This MIT candidate is based on Express [PR #7459](https://github.com/expressjs/express/pull/7459). The exact base is `023767fe9872e029271df1418f73401bff20ff40`; the exact PR head is `b9d2d1ff81ad55b4e6a6a09e62072f4159a8fc9b`; the merge is `9a34acf03cb818ff3f8bc40e44176e277a25cbb9`. It changes `lib/response.js` and `test/res.send.js`: two files and 25 changed lines. The PR's Node 16–26, Windows/Ubuntu, lint, coverage, CodeQL, and security checks passed; two Express maintainers approved it.

Keep the expected behavior narrow: with a pre-existing `Transfer-Encoding: chunked`, `res.send('hello')` must omit `Content-Length` and still emit the automatic ETag. The upstream test asserts the body, transfer header, missing content-length, and exact ETag. A PR reviewer noted other transfer codings may be invalid; they are outside this case. No Lumi or alternative output has been viewed or run.

Two same-repository response controls are pre-registered before any output:

- EX-C11 / Express [PR #6073](https://github.com/expressjs/express/pull/6073), base `d2de128a32f1ce3d360bbe3fad56afa026fc8832`, PR head `85cc7f5649cd610f08bae544d5a889a463607431`, merge `327af123a1833239adf7eb47fee94542b692d451`. It adds the `res.sendFile()` ETag option in `lib/response.js` and tests disabling it: three files, 17 changed lines. Two maintainers approved it; no exact PR-head checks were returned.
- EX-C12 / Express [PR #4885](https://github.com/expressjs/express/pull/4885), base `6ed3439584b6bc77b0f1156f8797700df063fa63`, PR head `94869c7b92fa35aca11f07eb10fe5862048d659e`, merge `caa4f68ee8d32474676fa29cc2086dcc1d62208b`. It adds repeated Link relations in `lib/response.js` with tests: three files, 38 changed lines. Two maintainers approved it; no exact PR-head checks were returned.

Both controls differ by one file and have changed-line ratios 25/17 = 1.47 and 38/25 = 1.52. They modify response runtime code and tests in the same Express project. Their added tests must pass in the exact no-network worker before the candidate proposal runs. The worker installs a pinned shared tooling dependency lock with lifecycle scripts disabled; it does not install dependencies inside the target repositories. Keep EX-003 unscored until the control tests and candidate replay pass, then complete independent labeling and a frozen-cohort comparison.

## FW-004 — Fastify forwarded stale and hop-by-hop Response headers (unmatched)

Fastify remains training data. No Lumi or alternative output has been viewed or run on this case.

- Defect candidate FW-004: [Fastify PR #7287](https://github.com/fastify/fastify/pull/7287), base `92a68f2697d453c4e256c95d1f19405f5f7b4d2f`, fix head `b0a8c97bda0c1959d20ce12932c0030c3a8deaa6`, merge `7beeccfb44f6608aeb21e307e29acbb2a80c8504`. Returning a decoded upstream `Response` could forward stale `Content-Length` and hop-by-hop headers. It changes `lib/reply.js`, two tests and `docs/Reference/Reply.md` (four files, 183 added lines). Base and merge CI passed; PR-head checks returned 26 successes and four skips.
- Former clean-control lead FW-C04 / PR #6932 is reclassified as FW-007 because its exact source and test disagree. Do not count it as a clean control. FW-004 currently has no matched clean control.

## FW-006 — Fastify reused a serializer after metadata changed (one control lead)

Fastify remains training data; no Lumi or alternative output has been viewed or run.

- Defect candidate FW-006: [Fastify PR #6990](https://github.com/fastify/fastify/pull/6990), base `630acd0b6cf8a91322ff05c3d95feb991091866d`, fix head `2dc4c37718dbee24f96db4e9f730033a01058498`, merge `34402707b7743e11e58de0c5f03b455ae7cee41`. Reusing one schema object with different `httpStatus` or `contentType` returned a serializer cached for the first metadata pair. It changes three files and 148 lines. Base checks passed; the PR head had one unrelated `linkChecker` failure and no reported unit-test failure.
- FW-C17 / [Fastify PR #7132](https://github.com/fastify/fastify/pull/7132) is one source-reviewed provisional control lead. It changes four files and 214 lines, including `lib/reply.js`, `lib/schemas.js`, response-serialization docs and tests. It shares the production module and serialization test class; the size ratio is 214/148 = 1.45 and file-count difference is one. Its exact base/head check runs had no failures or cancellations; two maintainers approved it.
- Source review: valid but undeclared Content-Type now throws the specific missing-serializer error; `*/*` still matches, and error responses retain their default serializer. Invalid Content-Type follows the unchanged pre-PR path, which returns the content map and throws during serialization rather than falling back to raw JSON. No new regression was found in the reviewed patch.

FW-006 has only one control lead. No second clean control, frozen pair, Lumi output, alternative output or score exists.

## FW-007 — Fastify `reply.mediaType` returns `/` when Content-Type is unset (replayed, unscored)

The source/test conflict is now reproduced. Fastify PR #6932 added `reply.mediaType` and an unset-header test; its merged source still returned `/`. PR #6942 later changed invalid `ContentType.mediaType` values to `undefined`, fixing this behavior. Keep FW-007 as unscored training evidence.

- Fastify PR [#6932](https://github.com/fastify/fastify/pull/6932), base `2e81c38bfede1858c3705c5a6f7753abd93019b3`, PR head `971211cd9785bd8e4e5d118fd1b7017e6ca2cd33`. Exact PR-head blobs: `lib/reply.js` `05e29135f1eb55ff9b05d17482105295cf4682d2`; `test/reply-media-type.test.js` `5f63b8a5830e5420201e74b1505e2f711e9ae15a`.
- The PR-head `Reply` constructor initializes `kReplyHeaders` to `{}`. Its getter passes the unset header (`undefined`) to `ContentType.from(...).mediaType`. The parser leaves `type` and `subtype` as empty strings, and its getter interpolates them as `/`. The PR's new test expects `undefined`.
- A later follow-up, [PR #7054](https://github.com/fastify/fastify/pull/7054), changes the getter to use `reply.getHeader()` and fixes headers set through `reply.raw`. It does not change the unset-header case.
- The exact PR #6932 head has 31 successful checks and 12 skips; the relevant unit-job log expired with HTTP 410, so test execution is unknown. Its tested merge commit had 12 successful and 5 cancelled check runs. PR #6942's head has 22 successful checks and 8 skips. The fixed replay revision below is later still and has 27 successful checks / 3 skips.
- The safe replay uses merged PR #6932 revision `eaff726a68c629c1aedc99f96b3c4b95dfdb38d1` and downstream revision `e6860c59fcf46653d690bb5890b189732023d5b9`, which contains PR #6942's fix. The defect blobs are `lib/reply.js` `887abae09d7342bf838d8c1b6b99d6ca388b551b`, `lib/content-type.js` `c33842cd4549e618e369d77f4cd8a26841bdc682`, and `test/reply-media-type.test.js` `5f63b8a5830e5420201e74b1505e2f711e9ae15a`. The fixed blobs are `lib/reply.js` `c87c1b888fc5f8fad44fb7930efb527dd9820943` and `lib/content-type.js` `fd7aaba5600a188657a8eef2afcc4346fba2d494`.
- Hosted [isolated replay](https://github.com/RunLumi/lumi-verify/actions/runs/50845482596) failed on the defective merge and passed on the fixed revision: one caller-authored test per side, no skips, todos or cancellations, in the pinned Node 22.14.0/Linux x64 no-network worker. Its [artifact](https://github.com/RunLumi/lumi-verify/actions/runs/50845482596/artifacts/17457012152) retains the result and dependency lock. Manifest SHA-256 `9a0d4a0b3d4be548fa51ddaa0b1de1f0ffe5df93ec20b384e5fe10478eeb1438`; test SHA-256 `ddf5821f5d5538658029086b0e39f8c2ffbcd8b21777482db0f235bbe394bf7e`.

This is safe proposal mechanics evidence, not an M1 catch or M3 score. No two matched clean controls, independent benchmark adjudication, alternative baseline or frozen cohort exists. Keep FW-007 outside the eligible denominator.

## FW-008 — Fastify `reply.mediaType` ignores raw Content-Type headers (provisional lead)

This raw-header defect is source-backed and was safely replayed. FW-007 remains an unresolved unset-header source/test conflict; this replay does not validate FW-007 or settle whether both behaviors belong to one benchmark family.

- Fastify PR [#7054](https://github.com/fastify/fastify/pull/7054), base `e6860c59fcf46653d690bb5890b189732023d5b9`, PR head `7f16cfe3e3c4027206cd94b0c1d0e1ca90537680`, merge `19d5be0daf1c0daace758efe3ea788f924ca1224`.
- The getter read only Fastify's internal header map, so `reply.raw.setHeader('content-type', ...)` was visible to `reply.getHeader()` and `reply.send()` but not `reply.mediaType`. The fix reads through `this.getHeader('content-type')`. Added tests cover raw headers, case-insensitive names, and `reply.type()` precedence.
- Exact base/head check runs reported 30 successes / 3 skips and 26 successes / 3 skips, with no failures, cancellations, or pending checks.
- FW-C18 / [PR #6854](https://github.com/fastify/fastify/pull/6854) and FW-C19 / [PR #7366](https://github.com/fastify/fastify/pull/7366) are provisional shape leads; see their evidence and limits below. Neither is a frozen match, and C19 was screened after this outcome was viewed.
- The hosted [isolated replay](https://github.com/RunLumi/lumi-verify/actions/runs/50837839975) used these exact revisions in the pinned Node 22.14.0/Linux x64 no-network worker. One caller-authored test failed on the defective revision and passed on the fix with no skipped, todo or cancelled tests. Its [artifact](https://github.com/RunLumi/lumi-verify/actions/runs/50837839975/artifacts/17452359967) contains the result JSON and generated dependency lock. The manifest SHA-256 is `1a2b07c0cf7fdea4d4e22786e2d0ac6be0011561b4ad4dfd5af766fe33ad6eae`; the test SHA-256 is `6f742c92e38cafa98c9c8ecf79f41d7d309f0629104384743b8adf323bf70e37`.

This is safe proposal mechanics evidence, not an M1 catch or M3 score. No second matched clean control, alternative baseline, independent benchmark adjudication or frozen cohort exists. Keep FW-008 outside the eligible denominator.

## FW-009 — Fastify response schema lookup misses Content-Type whitespace (replayed, unscored)

Fastify remains training data. The source, RFC 9110 parameter syntax, and upstream regression test support this narrow candidate. It has an isolated replay, but no eligible matched controls or benchmark score.

- Fastify PR [#6685](https://github.com/fastify/fastify/pull/6685), base `d1133d7eac09e075ccfd3b947f6a6e25d727d4d4`, PR head `5229d337e32d9144f5b5ab5db77e2f563bbd8edd`, merge `c06fc06d33e66354cf6f5dc000b1ef2002a5eb96`. It changes `lib/schemas.js` and `test/schema-serialization.test.js` (two files, 133 changed lines). Exact base/head blobs are `lib/schemas.js` `02524c311e65a0963ccd61931626d527faf0c66e` / `971c95c596f6378c2c1236a2302d844c22b0f520` and `test/schema-serialization.test.js` `d2ed451e38dd7df71b01fcdc81feea3ccebdb12c` / `36488b3ff986bea6284185f5f4ea0053d5512747`.
- The baseline split the Content-Type at `;` without trimming the media type. A value such as `application/json ; charset=utf-8` therefore failed to select the `application/json` response schema. The fix uses Fastify's `ContentType` parser. The PR tests space and tab before the semicolon, plus a trailing semicolon, and checks that the response schema removes an undeclared property.
- RFC 9110 permits optional whitespace before a parameter semicolon in §5.6.6 and defines media-type parameters in §8.3.1. Base CI had 10 successful check runs; PR-head CI had 27 successful and 3 skipped runs, with no failures.
- The hosted [isolated workflow run 50984712323](https://github.com/RunLumi/lumi-verify/actions/runs/50984712323) used the exact base/head in the pinned no-network worker on Node 22.14.0/Linux x64. One caller-authored test failed on the defective base (exit 1, one failed, 216 ms) and passed on the fix (exit 0, one passed, 204 ms), with zero skips, todos, or cancellations. [Artifact 17516566053](https://github.com/RunLumi/lumi-verify/actions/runs/50984712323/artifacts/17516566053) retains the result. Result JSON SHA-256 `6f01df51cafd0ad62f0e600e235e9fd91b9852d18c9c4bc177bd29dbd9122771`; manifest SHA-256 `05d70437f495e4dcf543f530388276c88763097763a5f78ea0af37f7496310b5`; test SHA-256 `8aba5c92cadcd40b9a90bf314062e9994fe8291455e216a4f3263696f4c37197`; tooling lock SHA-256 `c1efb72d2796e198635d48a0099b68457a1ac7b974f1635078d4c9b07120ab85`.

Keep FW-009 outside the eligible denominator. Independent benchmark adjudication, two matched clean controls, an alternative baseline, and a frozen cohort are still missing. It is unscored; keep Fastify out of blind holdout metrics.

## FW-010 — Fastify route-first `callNotFound()` skipped not-found preHandler (provisional related lead)

Fastify remains training data. This is a separate trigger in the 404 handler path from FW-001's HTTP/2 unknown-method fallback. A paired Lumi replay has run; no alternative baseline has been run.

- Fastify PR [#6965](https://github.com/fastify/fastify/pull/6965), base `9334d07129589f7340adfa4729ebe6c55e34bbfd`, PR head `f67337e29dba145ac97d1c08b585fbbc339648ed`, merge `4176096a31f5b4c31512c36f578b08a596a72435`. It changes `lib/four-oh-four.js` (+8/-1) and `test/404s.test.js` (+34/-1): two files, 44 changed lines. Exact base checks had 27 successes / 3 skips; PR-head checks had 22 successes / 8 skips, with no failures. Two maintainers approved the PR.
- The PR head is based before the recorded PR base; the merged commit descends from the exact base and retains the same source/test blobs. The isolated replay uses the merge commit as its fixed revision to bind the pair to one history.
- The caller-authored replay in [isolated workflow 50994857929](https://github.com/RunLumi/lumi-verify/actions/runs/50994857929) used Node 22.14.0/Linux x64: one test failed on the base (exit 1, 253 ms) and passed on the merged fix (exit 0, 257 ms), with zero skips/todos/cancellations. [Artifact 17520955435](https://github.com/RunLumi/lumi-verify/actions/runs/50994857929/artifacts/17520955435) result JSON SHA-256: `6465948f3faf22f4dfd0e2f3992e8984cfb1cad47699d429b116002745d0a9c5`.
- When a route is registered before `setNotFoundHandler()` and invokes `reply.callNotFound()`, the not-found handler's declared `preHandler` must still run. The baseline copied a 404 context before `preReady` populated its hooks. The fix links the route-specific context to the live one while keeping the route's own `onSend`; the regression test checks the preHandler's body mutation.

FW-010 is related to FW-001's 404-hook family and remains a provisional candidate, not a distinct scored defect. The requirement and reviewer are caller-declared and await independent benchmark adjudication. No matched controls, alternative baseline, frozen cohort or score exists. Keep Fastify out of blind holdout metrics.

## FW-C18 — Fastify Content-Type serializer cache reuse (provisional control lead)

- Fastify PR [#6854](https://github.com/fastify/fastify/pull/6854), base `6e680c3e8150071be96cba6b30e1d74487559b54`, PR head `309d02a1d97b282920c52d8c7c8c0ba4a86ebab1`. It changes `lib/schemas.js` and `test/schema-serialization.test.js`: two files, 39 changed lines. The source reuses `ContentType.from()` cache entries; the test checks response filtering and cache reuse.
- Exact base/head check runs reported 43 successes / 3 skips and 39 successes / 4 skips, with no failures, cancellations, or pending checks. Source review found no change in serializer selection.
- Compared with FW-008, this has two files / 39 lines versus three / 61, a 1.56 changed-line ratio and one-file difference. The primary modules and exact behavior differ, so it is one provisional shape lead, not a frozen control match.

No Lumi or alternative output has run on FW-C18 itself. No second labeled clean control or score exists. Keep FW-C18 outside the scored denominator.

## FW-C19 — Fastify HTTP/2 Reply payload-length reuse (provisional shape lead)

- Fastify PR [#7366](https://github.com/fastify/fastify/pull/7366), base `4533d76f7ad4ed619a3c135eea8eb6966cc46f3f`, PR head `8bb0990c0cc5441191e7fe1ebf21c2d1612e6bb9`, merge `cb07046b8a75f6ad6708e737e8a5b87b4e9d522d`. It changes `lib/reply.js` (blob `9709ab62d5d0465c0268100d1848bcca96df83e6`) and `test/http2/plain.test.js` (blob `243d956ebf9d58968d323230b5ffcedc453d777e`): two files, 32 changed lines. The feature reuses a computed byte length when chunking HTTP/2 response payloads and adds a multibyte-string regression test.
- Exact base/head check-run views returned 27 successes / 3 skips and 18 successes / 12 skips, with no failures, cancellations, or pending checks. Maintainers `Tony133` and `Eomm` approved the PR. Source review found a narrow performance change and a test that checks both corrected Content-Length and full response body.
- Shape comparison with FW-008: two files / 32 lines versus three / 61, a 1.91 changed-line ratio and one-file difference. Both change `lib/reply.js` and reply-output tests, but HTTP/2 chunking does not test Content-Type lookup.

This was screened after FW-008's isolated output was viewed. It is an exploratory training lead, not a frozen clean-control match or score. Keep it outside the eligible denominator.

## UD-003 / UD-C07 — Undici provisional training match

This is a candidate shape match, not a frozen pair or scored result. Undici remains training data.

- Defect candidate UD-003: [Undici PR #6165](https://github.com/nodejs/undici/pull/6165), base `c1119aaa77be34f83fd4d2bd783073020ca50bf8`, fix head `11af839af9ee3d1f031435c5b40551eee0827b33`, merge `2d940c44f65d9a840bb4d58cd57195b08a79df3f`. A Node-generated `NGHTTP2_ENHANCE_YOUR_CALM` stream reset could leave a busy client session poisoned, making later requests fail. The fix retires the session without replaying the failed request and adds recovery/isolation tests. It changes `lib/dispatcher/client-h2.js` and two HTTP/2 tests (three files, 139 changed lines).
- Clean-control candidate UD-C07: [Undici PR #6314](https://github.com/nodejs/undici/pull/6314), base `c6f9bd86281bd1dde5e6b03edee594946a5b65c8`, PR head `5af47d222d760b40c32fb140d611153bb826727d`, merge `9bcdf5443dd0ecb02eab6dc9d96eb7f2fe384554`. It adds an opt-in `maxRequestsPerClient` limit that drains active streams then rotates the HTTP/2 session, with tests for concurrency, disabled limits, and empty queues. It changes the same production module, docs, and one HTTP/2 test (four files, 160 changed lines). Maintainer `ronag` approved it.
- Shape comparison: same Undici runtime, shared `client-h2.js`, HTTP/2 session-lifecycle area, one-file difference, and changed-line ratio 160/139 = 1.15. The feature tests and defect tests cover different behavior, so the match remains provisional.

Both base revisions have a failed Node 28 nightly shared-builtin check and cancelled Node 28 nightly jobs. The PR heads pass their returned matrices; preserve the base CI anomaly and do not treat it as evidence for or against the candidate behavior. No Lumi or alternative output exists. One clean control does not meet the two-control rule. Keep both outside the scored cohort.
