# StrykerJS adapter (experimental)

Install and pin StrykerJS and its runner plugins in a trusted environment. Prepare a clean disposable checkout with dependencies. Put the reviewed JSON Stryker configuration and Lumi mutation policy outside the checkout. The Stryker configuration must specify `mutate` targets and its test runner. Copy `policy.example.json` and replace absolute paths and required changed source files. Use `lumi-verify mutation-run --base BASE_SHA --head HEAD_SHA --policy /trusted/mutation-policy.json --json`.

The adapter creates a fresh config in Lumi's temporary report directory, uses only JSON reporting, disables incremental reuse, dry-run-only and in-place mutation, and turns off Stryker's aggregate score gate so Lumi can assess each required changed file. It does not install packages or execute via a shell. This is not a sandbox. Toolchain and test code must be trusted or executed in a disposable restricted worker. Runner exit failures, empty or stale evidence, skipped mutants, timeouts or incomplete required files cannot pass. The example runner is not yet validated with a real Stryker release; fixture tests exercise the process/report boundary, not Stryker itself.

Official configuration: https://stryker-mutator.io/docs/stryker-js/configuration/ .
