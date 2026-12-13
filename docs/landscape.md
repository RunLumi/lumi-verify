# Competitive research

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
