# Seven open-source mutation experiments

**2026-12-27 · Development evidence · Linux, Node 24.24.0 · [Merged Lumi source](https://github.com/RunLumi/lumi-verify/tree/bfc61771b151b6999b45f3028a92abed71dc765a)**

Four proposed tests made four previously undetected changes fail in separate checkouts. Direct Stryker runs on the affected D3 Array line also went from **9/12 to 12/12**. These are injected faults in real code. We did not establish a new production defect, a missed PR incident, acceptance by another maintainer or a comparative product ranking.

## Observations

| Pinned project | Active tests | Sample / eligible | Killed | Survived | Unknown | New kills | Elapsed |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [d3-array 24c015e](https://github.com/d3/d3-array/tree/24c015e4d894ee44af6cf6a2cc9e300b1885b0d9) | 531 | 3 / 36 | 0 | 3 | 0 | 3 | 219.7 s |
| [d3-color 67b05a9](https://github.com/d3/d3-color/tree/67b05a924a85e79016254dbbd5ddccc46f51edc6) | 170 | 6 / 314 | 4 | 2 | 0 | 1 | 42.7 s |
| [d3-ease 4a37057](https://github.com/d3/d3-ease/tree/4a37057588130cd791ebaaaf079f1a8f9be2b88e) | 77 | 6 / 145 | 0 | 6 | 0 | 0 | 42.0 s |
| [d3-format 36eed1a](https://github.com/d3/d3-format/tree/36eed1a337bac2e38b5b4d70cf7cb127f5de554f) | 168 | 6 / 123 | 5 | 0 | 1 | 0 | 56.1 s |
| [camelcase 78cb275](https://github.com/sindresorhus/camelcase/tree/78cb275991c513b7fc824a4ba8f6a99de021df57) | 37 | 6 / 54 | 2 | 4 | 0 | 0 | 10.9 s |
| [decamelize 4886646](https://github.com/sindresorhus/decamelize/tree/48866469ca1793e1f163a964fc77e839f5038a3f) | 32 | 6 / 15 | 4 | 0 | 2 | 0 | 13.2 s |
| [ansi-regex 7e21a3e](https://github.com/chalk/ansi-regex/tree/7e21a3e137887b61c7f4148992c220548577ba3a) | 543 | 1 / 1 | 0 | 0 | 1 | 0 | 7.0 s |
| **Total** | | **34 selected** | **15** | **15** | **4** | **4** | |

From the 15 survivors, four were detected after copying the generated tests into independent temporary checkouts. Across the 34 selections that gives 19 killed, 11 still surviving and four unknown. Each location counts once. Sample-only runs and the one existing skipped test in D3 Array remain inconclusive. The four unknowns had non-assertion or runner failures. A process error earns no kill.

[Machine-readable runs](runs.jsonl) retain the revisions, original and adopted test inventories, site IDs, timing, skips, hashes and classifications. Each line is one package. Machine-specific output paths are replaced with relative paths. Local adoption commits are disposable and can be reconstructed with the patches below. No changes were sent upstream.

## Two repairs

### D3 Array

At [ticks.js line 9](https://github.com/d3/d3-array/blob/24c015e4d894ee44af6cf6a2cc9e300b1885b0d9/src/ticks.js#L9), the tick size changes at three exact thresholds. The selected mutations replaced each inclusive comparison with a strict comparison, one at a time.

| Call | Original and parent | Mutated |
| --- | ---: | ---: |
| `tickIncrement(0, Math.sqrt(50), 1)` | 10 | 5 |
| `tickIncrement(0, Math.sqrt(10), 1)` | 5 | 2 |
| `tickIncrement(0, Math.sqrt(2), 1)` | 2 | 1 |

The original 531 active tests passed all three changes. [Three new tests](d3-array.patch) raised the active count to 534 and detected all three. The pre-existing skipped bisector case remained skipped. This was a targeted search of three sites among 36 in this file. We chose the file after inspection and used its thresholds during generator development.

Direct StrykerJS 9.6.1 on this one line generated 12 changes. Its three survivors matched Lumi’s selected changes exactly. Adding the proposed tests killed the three without losing the nine existing detections. [Matched changes](stryker.json) preserve the before and after results. Stryker used a command runner, which treats the Vitest process as one check. Lumi also required stable test inventories and the generated assertions themselves to fail.

### D3 Color

At [cubehelix.js line 29](https://github.com/d3/d3-color/blob/67b05a924a85e79016254dbbd5ddccc46f51edc6/src/cubehelix.js#L29), changing the constructor’s arity check from `===` to `!==` survived the original suite. [One new test](d3-color.patch) checks that constructing a color with `(0, 0, 1)` retains the supplied hue field. The observed hue changed from zero to NaN under the mutation. Independent adoption raised the active count from 170 to 171 and the kills from four to five out of six. The other survivor remains unresolved. Whether preserving that field matters for an achromatic color is a requirement question.

### Unresolved cases

D3 Ease had six survivors. A candidate for `backInOut(0.5)` differed by about 1e-16. A roundoff filter now rejects it. Camelcase had four survivors without a distinguishing input. A finite search cannot prove equivalence. D3 Format, decamelize and ansi-regex had four unknowns combined. No patches were produced for these five repositories.

## Reproduce

Use commit `bfc61771b151b6999b45f3028a92abed71dc765a` from the history of `main`. Its executable files match the experiment revision `d764d8a` from [PR #63](https://github.com/RunLumi/lumi-verify/pull/63). A fresh single-branch clone of `main` resolved the merged pin. In a separate shipping-price fixture, two tests missed the equality boundary. After independent adoption, all three tests passed on the original implementation and detected the mutation. This fixture is excluded from the experiment counts.

Use a secret-free, disposable restricted runner, trusted Git and the linked pinned source. Prepare separate clean clones with the recorded HEAD and first parent available. No hosted model, key or external mutation engine is needed by Lumi. Install trusted test dependencies separately with lifecycle scripts disabled. Runtime provisioning is excluded from the timings.

- D3 projects used local Vitest 5.1.0. D3 Array also used internmap 2.0.3, d3-dsv 3.0.1, d3-random 3.0.2 and jsdom 21.1.2.
- The Node test projects ran their native test stage directly. ansi-regex used ansi-escapes 7.3.0. Lint and other script stages were outside this experiment.
- The main runs used the default six-site selection except for D3 Array. D3 Color and Array used the larger execution budget. Use the exact flags in the retained run for each project.

```sh
lumi-verify mutate --json
lumi-verify mutate --trust-project --improve --json
lumi-verify mutate --trust-project --improve --budget-ms 600000 --json
lumi-verify mutate --trust-project --improve --file src/ticks.js --limit 3 --budget-ms 600000 --json
```

Review the report, expected values and patch. In another disposable copy made from the same tracked source, check and apply only the relevant patch, commit the test locally, then repeat the same file and limit with `--all --trust-project` and without `--improve`. Compare IDs, status and original test count. No production code or original tests should change. The [CLI guide](../../docs/auto-mutation.md) explains trust, limits and independent input examples.

To cross-check, install `@stryker-mutator/core@9.6.1` in separate tooling. Use this external Stryker config on two D3 Array copies that differ only by the proposed test file. Run `stryker run /absolute/path/to/config.json` from each copy and keep the reports separate.

```json
{
  "mutate": ["src/ticks.js:9:0-9:73"],
  "testRunner": "command",
  "commandRunner": {"command":"node node_modules/vitest/vitest.mjs run --maxWorkers=2 --no-cache"},
  "coverageAnalysis": "off",
  "concurrency": 1,
  "timeoutMS": 30000,
  "plugins": [],
  "logLevel": "info",
  "reporters": ["json"],
  "jsonReporter": {"fileName":"mutation.json"},
  "thresholds": {"high":80,"low":60,"break":null}
}
```

## Cost and limits

One warm discovery per repository took 140–202 ms wall time including CLI startup. The table records one measured improvement pass per project, including controls and probes. Separate adoption took 62.8 seconds for d3-array and 27.4 seconds for d3-color. The first direct Stryker comparison on that D3 Array line took 145 seconds before and 120 seconds after. A subsequent revision added an exception guard around the same generated calls. The engines used different operators and checks. Concurrent jobs shared a runner. The timing records illustrate cost, with no claim of a speed advantage.

This is a convenience sample. Four packages are from D3. We inspected results while improving numeric probes, object fields and rejection of floating point noise. Do not extrapolate the fraction of survivors detected, add reruns to the denominator, or use these cases for a held-out defect score. The next useful evidence is how often an independent maintainer keeps a suggested test and whether it later catches a real regression.
