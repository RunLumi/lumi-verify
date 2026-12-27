# Find a test gap and verify a proposed repair

A shipping rule grants free delivery at $50. Tests cover $49 and $51. Both still pass if someone changes `>= 50` to `> 50`. Lumi tries that change in a disposable copy. If it survives, Lumi looks for an input such as $50 and checks whether a new test distinguishes the two implementations. The requirement owner decides what should happen at $50.

## Start in the project root

Use a trusted source checkout containing `mutate`, Node 22+ and Git. The commands below assume the CLI is on PATH. No Lumi policy, mutation engine, model, key or install step in the target project is required. Existing dependencies must be available locally.

```sh
lumi-verify mutate
lumi-verify mutate --trust-project
lumi-verify mutate --trust-project --improve --json
```

The first command reads committed Git objects and shows the runner, paths, lines and operator changes. The second runs the test suite. The third performs the entire experiment and proposes tests. Use it only for projects whose code, dependencies, relevant history and synchronous exports are safe to execute with synthetic data. These commands are independent. The third command can be used alone.

**Trust boundary.** Run in a secret-free disposable environment with network access restricted externally. Lumi launches Node or a locally installed Vitest directly. It never runs npm lifecycle commands or downloads dependencies. Test discovery, Vitest configuration, plugins, imports and application functions can still execute arbitrary code. The child receives a reduced environment and shares the existing node_modules via a link. Filesystem copies and timeouts do not provide isolation. Never give an agent standing approval to probe arbitrary repositories.

## Choose the scope

| Option | Meaning |
| --- | --- |
| No range | Use committed lines added since a distinct local merge base with origin/HEAD, origin/main, origin/master, main or master, in that order. Otherwise consider all eligible tracked source lines. No fetch. |
| `--base REF` | Compare that exact local commit with HEAD. Pass a merge base for a three-dot comparison. |
| `--all` | Consider the entire eligible tree at HEAD. Mutually exclusive with --base. |
| `--file src/fees.js` | Restrict the chosen scope to one repository-relative path. |
| `--limit 6` | Select 1–50 changes. Default 6. Interleave files and prefer comparisons, logical operators and booleans over arithmetic within a file. |
| `--budget-ms 180000` | Default 3 minutes, maximum 10 minutes. Each suite has at most 30 seconds, each probe 4 seconds and child output 4 MiB. Git, filesystem work and cleanup can add overhead. |
| `--out DIR` | Existing directory outside the project. Create a fresh private subdirectory only for confirmed proposals. Defaults to the system temporary directory. |
| `--examples FILE` | Optional external examples for this exact HEAD. Requires --improve. Disables synthetic probing and historical inference. |

The target must be a clean Git checkout for execution. Uncommitted edits are outside discovery. A plan with no supported sites, a missing baseline or an unsupported runner stays inconclusive. Test-only changes may need `--all --file` to probe the protected source.

## What counts as evidence

1. Run the original suite twice. Require a nonempty, stable inventory and zero failures. Track skipped tests separately.
2. Change one operator in a fresh copy. Repeat each valid run and compare assertion failures by test file and title. A **kill** means a repeatable assertion failure. A **survivor** means the observed tests still passed. An uncovered line, equivalent behavior and a weak test can all produce survivors. Crashes, timeouts, inventory drift and inconsistent runs remain unknown. Incomplete mutant measurements stop the improvement phase.
3. For each survivor, try the already proposed tests first. Otherwise search for a distinguishing input, trying up to three candidate tests. Reuse tests that detect additional mutants. A candidate must pass with the original suite and fail by its own named assertion on the targeted change. An error thrown by the project itself, even an assertion, cannot substitute for the generated comparison.
4. Rerun the combined suite on the original code and each selected mutant. Withhold the entire proposal on lost kills, changed original failures, missing generated tests, unstable confirmation, budget exhaustion or checkout drift. Checkouts sharing dependencies can still affect one another.
5. Review unresolved cases and inspect the new-file patch. No proposal changes the original score or exit code. Recheck the same scope after independent adoption.

Lumi uses direct synchronous exports, up to six functions of at most four declared arguments. It probes small numbers, thresholds from code, strings, booleans and arrays. It observes simple return values, short arrays and selected own numeric or boolean fields. It ignores thrown inputs, async results, unsupported values and differences within eight scaled machine epsilons. A bounded search cannot establish equivalence. Fresh native suite runs verify the proposed test.

**Expectations have different sources.** `prior-agreement` requires the same observable result at HEAD and the comparison revision, with an isolated recheck on the older version. Whole-tree runs use the first parent when available. If the module is new, `new-module-characterization` records current behavior only. Missing shallow history blocks inference. Either revision may contain the same bug. Review the input domain and expected outcome before adopting any characterization.

## Supply an independent example

When intent is known, keep the reviewed example outside the project. Replace the placeholder with the full output of `git rev-parse HEAD`. For a changed requirement, have the owner approve the new expectation first.

```json
{
  "schemaVersion": 1,
  "head": "FULL_COMMIT_ID",
  "examples": [
    {"path":"src/shipping.js","export":"free","args":[50],"expected":true}
  ]
}
```

```sh
lumi-verify mutate --trust-project --improve --examples ../shipping.json --file src/shipping.js --json
```

Use `"export":"default"` for default exports and an optional `property` for one result field. Up to 30 examples, three per file, four arguments each. Values are simple JSON scalars or short flat arrays. The 32 KiB file limit, exact revision check and SHA-256 digest bind the supplied data. They cannot certify its author. Only these examples can produce `external-example` tests. A contradicted or missing example never falls back to behavior observed in the code.

## Read and adopt

JSON includes the revision, scope, selected sites, initial counts in `before`, runner version where available, inventory digest, execution counts, time and limitations. Stable site IDs describe a location and replacement. Compare them only with the revision and source. `loop.newlyDetected` and `withProposal` describe the hypothetical result. Original failures remain hashed. The output directory contains the proposed test at its intended relative path, `tests.patch` and `report.json`. The report includes SHA-256 digests of the test and patch.

Review the assertions and any sensitive values before sharing. In a separate review checkout on the same revision, run `git apply --check /path/to/tests.patch`. Only after approval, apply the patch and run the ordinary suite. For an explicit Node file list, include the new file in that list. After committing the reviewed test, repeat the original scope with the same base, file and limit. The checkout, test files, policy, Git index and branch are never automatically updated by Lumi.

| Exit | Observed result |
| --- | --- |
| 0 | All eligible sites in the requested scope were exercised and killed by the original tests. Advisory only. |
| 1 | The completed scope has survivors, even if a proposal detects all of them. |
| 2 | Discovery, sampling, skips, unsupported input, setup failure or incomplete evidence. Inspect `issues` and per-site reasons. |
| 3 | Invalid CLI arguments or an output error. |

## Current limits

Root packages with simple `node --test` scripts, optional literal tracked JS file lists or `vitest`, `vitest run`, `vitest --run`. Other stages in an `&&` chain are omitted. With no test script Lumi can infer Node from test imports or Vitest from devDependencies. This is a test-runner experiment, separate from the full project CI pipeline.

The lexical scanner targets common JS and TS comparisons, booleans, logical and arithmetic operators. It skips common test, fixture, generated and config paths, loop headers, comments and literals. It can miss sites or select invalid syntax. JSX, framework-specific transforms, workspaces and custom runner flags are outside the supported scope. TypeScript probes require Node-compatible direct imports. Git snapshots are limited to 4,000 entries and 32 MiB of object output. Top-level Markdown links are omitted. Other links and submodules are rejected. Oversized or non-text candidate files above the 256 KiB source limit are reported as omitted.

Use [the Stryker adapter](../integrations/stryker/README.md) for broader mutation operators and a reviewed threshold policy. The local experiment cannot satisfy a protected check.
