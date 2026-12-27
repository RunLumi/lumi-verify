# Verify a static browser flow

Use a **trusted source checkout of this branch**. Older quickstart pins do not contain these commands. Node 22+ and Git are required. Core commands still work without installing anything.

```sh
cd /path/to/lumi-verify
npm ci --prefix integrations/runtime --ignore-scripts
integrations/runtime/node_modules/.bin/playwright install chromium
LUMI="$PWD/bin/lumi-verify.mjs"
cd /path/to/trusted-app
node "$LUMI" review
```

Use a disposable, resource-limited environment without credentials. The browser runs project code. Only run reviewed apps and policies. Playwright offline mode and request interception provide observations, not OS isolation. A trusted Chromium executable may be selected with LUMI_CHROMIUM. Install Poppler's pdftotext on PATH for PDF assertions.

## Define the expectation before repair

The requirement owner keeps this example as ../checkout.json outside the app Git root. Adapt the selectors, fixture data and expected outcome to the actual product. Do not accept the implementation's current output as a baseline without review.

```json
{
  "version": 1, "id": "checkout", "entry": "index.html",
  "assets": ["app.js", "style.css"], "width": 390, "height": 844,
  "steps": [
    {"selector": "#email", "fill": "buyer@example.test"},
    {"selector": "#buy", "click": true},
    {"selector": "#receipt", "expectText": "Paid"}
  ],
  "loadMs": 3000, "accessibility": true
}
```

```sh
mkdir -p ../evidence
node "$LUMI" web --policy ../checkout.json --trust-project --out ../evidence --json
# Add existing command, contract, property or mutation stages on a clean HEAD
node "$LUMI" web --policy ../checkout.json --trust-project --gate ../gate.json --base origin/main --json
```

See the [gate format](../README.md#one-gate-for-all-required-checks). Build static assets before running. A gate must preserve those assets and the policy. Use separate command IDs for builds, type checks, API tests and unit tests. The combined report includes stage verdicts and digests. Use gate directly for full diagnostics. Browser-only checks use working files, including ignored assets. HEAD alone cannot identify their contents.

- Paths use simple relative names under the Git root for entry and assets. Declare all dependencies. The synthetic origin is https://lumi.invalid/ and paths mirror the root. Only listed GET resources are served. No server, service workers or live API access. Use a bundled static build.
- Use one operation per step. Additional operations are `{"selector":"h1","visible":true}`, `{"selector":"input","upload":"sample.txt"}` and `{"selector":"#export","pdfText":"Invoice 42"}`. The last clicks and requires text in a downloaded PDF. Uploads and the optional top-level `"baseline":"approved.png"` resolve beside the external policy. No baseline generation or approval is automatic. Exact pixels depend on OS, fonts and browser. PDF text containment does not validate layout or conversion fidelity.
- Policy ≤64 KiB, 100 additional assets, 8 MB per file, 32 MB input total, 30 steps. At least one assertion is required. Visible text is trimmed and compared exactly when the element becomes visible. Wait for a completion marker before checking asynchronous results. A control missing the three-second action deadline fails. Setup errors, incomplete axe checks and unsupported input cannot pass.
- Load measures navigation through the load event. It excludes browser startup. This single sample is sensitive to machine load. Runtime exceptions, console errors and intercepted outside requests fail the run. Observation ends 250 ms after checks. No claims about later requests, real devices, installability, production analytics or full accessibility compliance.
- Exit 0 means scoped pass, 1 observed failure, 2 unknown, 3 usage or runtime error. Use the step number to locate the action in the pinned policy. Preserve the same hashes through repair except the changed application inputs. HTML, JSON and viewport evidence go to a fresh directory only with --out. Screenshots can contain secrets. Use synthetic data, keep outputs private and do not upload automatically.

## MCP over stdio

Set the host working directory to the trusted app. Use an absolute CLI path.

```json
{"mcpServers":{"lumi":{"command":"node","args":["/path/to/lumi-verify/bin/lumi-verify.mjs","mcp"]}}}
```

By default only review and discover summaries are available. To allow repeated browser execution, the operator appends `--policy /absolute/checkout.json --trust-project` at launch. The verify_web tool takes no arguments. Policy and fixture hashes are fixed until restart. Review changes before restarting. No remote listener or arbitrary command tool. Use only in an operator-controlled checkout because the app may change between calls.

## Reproduce controls

Run `node integrations/runtime/smoke.mjs` with the prerequisites above. It creates temporary repositories and exercises the CLI and MCP SDK client. The optional lockfile includes MIT, ISC, BSD, Apache-2.0 and MPL-2.0 dependencies. The core package excludes nested node_modules.
