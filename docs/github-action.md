# Add Lumi Verify to a pull request workflow

Use the advisory composite action after checking out the exact PR head with full history. It runs Git inspection only, needs no write token, does not post comments, does not install project dependencies, and appends a concise Markdown plan to the Actions job summary. Existing LCOV reports can optionally be mapped to changed lines. No application tests run and a successful action is not evidence of correctness.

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

Pin checkout/setup actions to reviewed SHAs for production supply-chain control. Use a normal pull_request job without secrets, not privileged pull_request_target. If the PR base SHA is missing, fetch the required history in the trusted checkout setup; Lumi will not fetch or silently guess. The report uses a unique merge base and discloses scope. The action accepts `working-directory` and optional `coverage-report`. Only provide trusted local paths; do not pass arbitrary PR metadata as file paths. Imported coverage is advisory and not source-bound. For enforced verification, use the separately protected policy and runner architecture in [protected CI](protected-ci.md), not this advisory check.

Local equivalent: `lumi-verify pr-report --base origin/main --head HEAD` (Markdown) or append `--json` for full machine-readable output.
