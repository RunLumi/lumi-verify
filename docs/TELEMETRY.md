# Telemetry (Lumi Verify)

`lumi-verify` is a local-first developer CLI. By default it collects **no telemetry**, requires no account or API key, and makes no network requests.

Canonical portfolio telemetry checklist for RunLumi apps, games, and sites: <https://github.com/RunLumi/telemetry/blob/main/docs/ADOPTING.md>.

## Policy

- **CLI stays local-first:** Do not add default network reporting, background telemetry, or tracking to the `lumi-verify` CLI without explicit authorization and documented opt-out/disclosure.
- **Never leak user code or secrets:** Any future telemetry design must never transmit repository contents, diffs, file names, paths, credentials, or test output.
- **When verifying product repos:** Treat telemetry wiring checks (config validation without printing keys, opt-out wipes queue and install ID, allowlist-only payloads, matching privacy/store disclosures) as real verification checks backed by tests—never by assumptions.
