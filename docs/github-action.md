# Add Lumi Verify to a pull request workflow

Use the advisory composite action after checking out the exact PR head with full history. It runs Git inspection only, needs no write token, does not post comments, does not install project dependencies, and appends a concise Markdown plan to the Actions job summary. The source Action can optionally import existing LCOV and mutation reports. No application tests run and a successful action is not evidence of correctness.

Lumi Verify alpha.9 is published on [GitHub Marketplace](https://github.com/marketplace/actions/lumi-verify-pr-plan). npm publication remains pending. Replace `REVIEWED_COMMIT_SHA` with the full SHA of a reviewed Lumi commit containing `action.yml`.

```yaml
name: Lumi Verify
on: pull_request
permissions:
  contents: read
jobs:
  advisory:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          ref: ${{ github.event.pull_request.head.sha }}
          fetch-depth: 0
          persist-credentials: false
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - uses: RunLumi/lumi-verify@REVIEWED_COMMIT_SHA
        with:
          base: ${{ github.event.pull_request.base.sha }}
          head: ${{ github.event.pull_request.head.sha }}
```

The test-integrity section of the report applies the same read-only rules to the [20 listed languages](languages.md): deleted test files, new skip or focus markers, tautologies and fewer assertion-like lines, with comments and string literals ignored. The published alpha.9 tag predates this; pin a reviewed commit from `main` that contains `src/languages.mjs` to get it. The Action still needs only Node.js and Git, whatever language the repository uses.

Pin checkout/setup actions to reviewed SHAs for production supply-chain control. Use a normal pull_request job without secrets, not privileged pull_request_target. If the PR base SHA is missing, fetch the required history in the trusted checkout setup; Lumi will not fetch or silently guess. The report uses a unique merge base and discloses scope. The source action accepts `working-directory`, `coverage-report` and `mutation-report`. Only provide trusted local paths; do not pass arbitrary PR metadata as file paths. Imported coverage is advisory and not source-bound. For enforced verification, use the separately protected policy and runner architecture in [protected CI](protected-ci.md), not this advisory check.

The local equivalent is `lumi-verify pr-report --base origin/main --head HEAD` (Markdown) or append `--json` for full machine-readable output.

## Bring existing evidence

Use a reviewed source pin containing [PR #65](https://github.com/RunLumi/lumi-verify/pull/65). The earlier Marketplace tag lacks mutation imports. Add either or both optional inputs under the Lumi step's `with` block only when the files already exist. Use operator-controlled, regular local files. No dependency installation or application execution is required to read them.

```yaml
coverage-report: coverage/lcov.info
mutation-report: reports/mutations.json
```

The CLI accepts `--report PATH` for LCOV and `--mutations PATH` for a Stryker report or measured Lumi experiment. Add `--brief --json` for a single question. A malformed or missing requested input is an error. Inspect full reports for omissions.

| Import | Checked | Still uncertain |
| --- | --- | --- |
| LCOV | Exact path and changed line with an explicit hit or miss | Revision, freshness, branches and whether tests asserted the result |
| Stryker | Matching source bytes at the inspected head and changed-line overlap | Runner identity, completeness and unrepresented changes |
| Lumi `mutate` | Measured mode, exact merge base and head, site identity, order and pre-proposal counts | Who ran it, skipped tests and unselected sites |

For an authorized, trusted project with a clean HEAD, run this separately in a disposable worker. Do not run it on untrusted forks. Redirect outside the checkout. A completed run with survivors returns 1. An incomplete run returns 2 and may have no usable baseline. Preserve the exit code and inspect issues.

```sh
base=$(git merge-base origin/main HEAD) || exit 2
node ../lumi-verify/bin/lumi-verify.mjs mutate --base "$base" --trust-project --json > ../mutations.json
```

Lumi joins a reported survivor's start to at most the first 100 changed hit lines per file. At most 100 Stryker findings enter that comparison. An absent match means unknown. No comparison checks that two runs shared a runner, inputs or timestamp. Never promote imported evidence to a required pass. Keep the normal checks running. Remove the optional inputs or advisory step to roll back.
