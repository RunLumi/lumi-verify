# Property checking

`lumi-verify property-run --base BASE_SHA --head HEAD_SHA --policy /trusted/properties.json --json`

The external policy specifies the trusted executable (absolute path), its argv, 1–8 bounded integer input fields, typed output fields, and boolean assertions. The runner reads one JSON object from stdin and writes one JSON object to stdout; exit zero is required. Use synthetic data. Every assertion must have an independently reviewed requirement and an id. No eval, generated code, shell or model is used by the expression interpreter.

## Expression language

Literals: booleans, safe integers. References: `{"input":"amount"}`, `{"output":"balance"}`. Operators: `eq`, `ne` (same type); `lt`, `lte`, `gt`, `gte`, `add`, `sub` (integers); `and`, `or`, `not`, `implies` (booleans); `if` (boolean condition, two same-type branches). Write `{"op":"gte","args":[{"output":"balance"},0]}`. Boolean operators and conditionals short-circuit. Unsupported types or arithmetic overflow are never silently coerced.

## Sampling, shrinking and replay

Sample mode tests anchor values and boundary cases, then unique SHA-256-seeded integer combinations. It is deterministic, not a statistical coverage guarantee. Exhaustive mode enumerates every tuple only when the full domain fits maxCases (1–128); a sample also enumerates a small domain that fits. Input fields range from -1,000,000 to 1,000,000. Scope includes only specified input fields and observed output properties.

On a logical failure, bounded coordinate shrinking moves values toward their nearest zero anchor and preserves the failing property. A second execution must reproduce the failure before the report is failed; otherwise it is inconclusive. This does not establish a global minimal counterexample or full determinism. Replay the report's `counterexample.replayJson` with `--replay '<JSON>'`, same revision and policy. A successful replay does not imply the entire policy passed. Output contents are not stored, only hashes; generated counterexample inputs ARE included. Do not use secrets.

Policy, exact Git revision and diff identity are checked throughout. A checkout or policy modification invalidates observations. No sandbox, dependency isolation or formal proof is claimed. An exhaustive run is evidence of observed behavior over a finite declared input domain, not a proof about arbitrary code, schedules or environments. Timeout budgets include a best-effort overall budget and per-process timeouts; Git checks and descendant processes can extend wall time. Use a disposable externally limited worker.

See `examples/property-policy.json`. This initial constrained engine is intended for portable black-box integer properties. Mature language-native generators and solvers remain future adapters; do not expand the DSL into a general-purpose language.
