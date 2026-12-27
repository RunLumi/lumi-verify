# HO-5636 · Removing tests hid a useActionState regression

Hono [#5635](https://github.com/honojs/hono/pull/5635) established pending state, stable dispatch identity and sequential state updates. The [#5636 fix](https://github.com/honojs/hono/pull/5636) for rejected actions also removed those behaviors and 73 lines of tests. The [upstream CI workflow](https://github.com/honojs/hono/actions/runs/43852562715) succeeded on 25dee2d0af7e1f2a1dda8d8361f1d63e1705e047. All three changed files have identical Git blob IDs on that PR head and the merged head. [#5656](https://github.com/honojs/hono/pull/5656) explicitly restored those changes six days later.

## Evidence

The original suite passed 8/8 before the change. The new suite passed 7/7 on the regression. Lumi kept the new tests and inserted the deleted hunk into the later test file, then ran each recovered test twice in a fresh process. The two-revision check uses no repair input. The confirmation independently requires the reconstructed suite to equal the upstream repair's test file byte for byte and checks the full repaired suite (10/10).

| Contract | Observed failure on #5636 | Targeted edit to repaired code | Surviving suite | Recovered test |
| --- | --- | --- | --- | --- |
| Pending during execution | UI stayed idle | Always return false | 7/7 passed | Failed |
| Stable dispatch reference | Function reference changed after rerender | Return a newly bound callback | 7/7 passed | Failed |
| Sequential actions | Two started before the first resolved | Start immediately despite pending work | 7/7 passed | Failed |

Repaired implementation with surviving suite alone also passed 7/7. Each mutant was applied separately to that same implementation. These are exact single-site substitutions in policy.json. No claim about a general mutation score, all Hono tests, or three separate production incidents. The earlier exploratory whole-file replay replaced newer checks, and a combined run allowed unresolved actions to contaminate later tests. Neither run counts here. The evidence uses isolated replay and the one hooks suite under Linux Node 24.24.0, Vitest 5.0.1 and jsdom 22.1.0. This is a retrospective training case with known ground truth.

## Reproduce

Use a disposable secret-free worker. Prepare trusted dependencies separately, then block network externally. Use a bare Git repository with all three commits from policy.json and an empty runtime directory outside both repositories. The optional runtime is independent of the Lumi package. Run only reviewed source, policies and dependencies. The CLI is not a sandbox. Same-user code may read the host, write files or forge output. Do not use this in credentialed or untrusted PR jobs.

```sh
# Start in the Lumi source checkout
cli="$PWD/bin/lumi-verify.mjs"
caseDir="$PWD/benchmarks/cases/ho5636"
runtime=$(mktemp -d)
cp "$caseDir"/runtime/package*.json "$runtime/"
npm ci --prefix "$runtime" --ignore-scripts --no-audit
cd /path/to/hono.git
node "$cli" behavior --base 0d43a74 --head 3548361 --json
node "$cli" behavior --policy "$caseDir/review.json" --runtime "$runtime" --trust-project --json
node "$cli" behavior --policy "$caseDir/policy.json" --runtime "$runtime" --trust-project --json
```

Expected exits are 2, 2 and 1 respectively. Inspect the verdict. Discovery is advisory. The two-revision review reports behavior-change only for repeated assertion failures. A later confirmed historical regression exits 1. Missing proof, setup failures or different outcomes remain inconclusive or produce exit 3 on invalid input. No outcome grants merge approval.

For another change, run from the project root. Review the scan's candidate titles and deleted code against the requirement. Supply full Git object IDs, the suite path and exact reviewed titles in an external review policy. Literal it/test names in deletion-only hunks are heuristic. Whole-file deletions, edits in mixed hunks, dynamic tests and files outside src are outside scope. Replays materialize plain src blobs only, bounded to 3,000 files and 32 MiB. They use a fixed Vitest globals and JSX configuration, up to ten expected titles and ten mutants, and a 45-second timeout per invocation. Application configs, arbitrary setup, custom aliases and other test frameworks are unsupported.
