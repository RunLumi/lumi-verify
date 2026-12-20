# Competitive research

## Rattle

[Anthropic’s Rattle](https://github.com/anthropics/rattle/tree/3237c1496bb7566637d2bacf51c67d8c984d4e56) is our primary reference for how developers and agents specify behavior, check it and explain what remains trusted. This review covers the published design at `3237c14`. Upstream describes an unmaintained, unaudited research preview and warns against using it with untrusted code. Lumi has no Rattle runtime dependency.

| Source | What to learn | What it changes in Lumi |
| --- | --- | --- |
| [Expression compiler](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/examples/exprc/README.md) | An interpreter defines the expected output. The theorem covers the generated program. The CLI parser has a narrower guarantee. | Use an independently reviewed expectation and identify the precise entry point exercised. |
| [Threat model](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/docs/THREAT_MODEL.md) | Reviewers still need to check the specification and trust the translation from source to the intermediate representation. | Name the assumptions between a requirement, a test, its runner and the reported verdict. |
| [Agent skill](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/skills/rattle/SKILL.md) | An agent can work on a specific open obligation while keeping the specification fixed. | Give the agent one failing example to replay and preserve the original acceptance criterion through repair. |

### Worked example for a Lumi agent

Consider the [LCOV proposal](../examples/regression-proposal.json). A reporter and checkout share a host. An absolute source path reaches a tracked file through an alias. The expected result is the same repository-relative path as a direct lookup.

Compare both paths against that expectation. Include a path outside the checkout as a negative control. If the host cannot create the alias, record that case as unknown. If the check fails before lookup, diagnose setup before proposing a mapping fix.

A passing lookup supports a claim about path mapping on that host. Coverage freshness, execution of the application tests and behavior on other hosts remain open. The example names a first-party reviewer and ordinary CI already caught the issue. It earns no incremental detection credit.

## Other references

Reference candidates from discovery, not independently benchmarked; verify current documentation and licenses before reuse. No upstream source copied.

| Project | What to evaluate |
|---|---|
| [Mutagate](https://github.com/keyboardsamurai/mutagate) | Changed-code mutation and agent feedback |
| [Trustbut](https://github.com/isAlmogK/trustbut) | Independent behavior and test integrity |
| [Agent-proof](https://github.com/tym83/agent-proof) | Acceptance contracts and anti-tampering |
| [Rung](https://github.com/CalQuity/rung) | Multi-level verification and revision-bound evidence |
| [Treft](https://treft.dev/) | Independent PR execution |
| [Stryker](https://stryker-mutator.io/) | Mature mutation engines |
| [Kani](https://github.com/model-checking/kani) | Bounded Rust verification |
| [CodeRabbit](https://www.coderabbit.ai/) | Commercial review experience |

Hypothesis: a single risk-adaptive harness with independent evidence, low friction and no mandatory LLM beats fragmented tooling. Benchmark first; contribute upstream if no meaningful advantage.

## How to use this research

The rows are discovery leads, not verified current capability comparisons. Recheck repository availability, actual versions, documentation, license and supported workflows before selecting or reusing an engine. Record exact commit and reproducible commands. The primary competitor is ordinary CI plus a capable coding agent, not only other verification products. Test first-run friction, true incremental detection, false blocks/noise, replay, trust boundaries, runtime and maintenance burden under equivalent inputs and budgets. Prefer upstream contribution or composition if it meets the measured user need. No competitor ranking or number-one claim until comparable holdout results exist.
