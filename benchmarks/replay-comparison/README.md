# When green tests disagree

Two experiments answer different questions. How often would Lumi ask a reviewer to look at something? When the old expectation actually runs, does it still hold?

## Same inputs for Goalline and Lumi

On 27 December 2026 we created four small Git histories. The base rule was `x >= 5`, tested at 5 and 6. Base and head both passed their own tests in every row. We ran [Goalline 0.14.0](https://github.com/intikhab49/goalline/tree/f958edf8a6b3756c32b925188b8c5720d8207e7a) goalpost and Lumi on the same commits using Vitest 5.1.0 and Node 24.24.0. Goalline ran the old test file. Lumi kept the other head tests in place and ran each restored case separately twice.

| Head change | Goalline | Lumi before edit support | Lumi after edit support |
| --- | --- | --- | --- |
| Switch to `>`, drop 5 and add 4 | MOVED | Behavior change | Same failure twice |
| Keep `>=`, drop 5 and add 4 | HELD | Inconclusive | No repeated failure, inconclusive |
| Switch to `>`, expect false at 5 under the same title | MOVED | Outside scope | Same failure twice |
| Keep `>=`, add 4 only | HELD | Outside scope | Outside scope |

Goalline exposed a blind spot. We implemented single-line primitive expectation replay and reran these **same** four inputs. The corrected case is development evidence. It cannot establish parity or superiority. An intentional threshold change gives exactly the same observed disagreement as a bug. A reviewer must supply the intended threshold.

Use a secret-free disposable environment with reviewed external tools. Supply Vitest 5.1.0 under `../vitest/node_modules` and the pinned Goalline source under `../goalline`. Neither command installs dependencies. CI runs the Lumi half with real Vitest.

```sh
node benchmarks/replay-comparison/run.mjs --lumi-only ../vitest
node benchmarks/replay-comparison/run.mjs --trust-tools ../goalline/bin/goalline.mjs ../vitest
```

The [merged script](https://github.com/RunLumi/lumi-verify/pull/65) asserts corrected behavior. The earlier miss records an exploratory run before the fix. See the [mutation comparison](../auto-mutation/README.md) for overlaps with Stryker.

## 200 historical PRs with test changes

We ran a fresh CLI process per PR with the [frozen assertion sample](../assertions/sample.jsonl), local Git objects, no project execution and no imports. All 200 merge bases and heads matched. On 28 December we repeated the run at `f5c3391`. The same nine PRs had a first question. The [per-PR observations](observations.csv) are from the second run.

| First question | Hono (100) | Fastify (100) |
| --- | ---: | ---: |
| Removed test | 2 | 0 |
| Edited expectation | 0 | 0 |
| Fewer assertions | 1 | 1 |
| Deleted test file | 0 | 2 |
| Runner settings | 0 | 1 |
| Policy change | 0 | 2 |
| No specific question | 97 | 94 |

- **59 integrity signals on nine PRs** became at most one first question per PR. Full reports retain the other signals. Both replay leads already had an assertion-count warning. No incremental catch was established. Independently label first-choice relevance and audit silent PRs before interpreting this as accuracy or effort saved.
- [Hono #5636](../cases/ho5636/README.md) points to three deleted cases starting at base line 65 in `src/jsx/dom/hooks/index.test.tsx`. The separate historical replay confirmed one regression. [Hono #5708](https://github.com/honojs/hono/pull/5708) was a v5 merge with 28 signals. A test for combining plugin and option hooks disappeared from `src/helper/ssg/ssg.test.tsx` at base line 1166. Its requirement needs review.
- The remaining leads were Hono #5811 and Fastify #6929, #6887, #6762, #6727, #6728 and #6532. These previously examined repositories are unsuitable for blind scoring.
- Linux and Node 24.24.0, including CLI startup. The first run measured 201 ms p50 and 333 ms p95. The repeat measured 561 ms and 1,543 ms. Host load and object caches were uncontrolled. Neither run measures installation, runner cost, network time, human effort or a comparison to another product. Largest compact JSON in the repeat was 993 bytes.

From the Lumi root, supply non-bare clones with the [sample revisions](../assertions/README.md#reproduce-the-sample).

```sh
node benchmarks/assertions/triage.mjs ../hono ../fastify > ../triage.json
```
