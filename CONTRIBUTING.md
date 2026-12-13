# Contributing

Start with [AGENTS](AGENTS.md), [ROADMAP](ROADMAP.md), [strategy](docs/strategy.md) and [SECURITY](SECURITY.md). Node 22+ and Git. Choose the first unmet release gate or a reproducible user issue; open a small PR focused on one outcome. Avoid unrelated feature additions.

Run npm test, npm run demo and applicable integration/packaged-install tests. Add minimal positive, negative and adversarial/unknown regression fixtures. For engine or host adapters, run the real versioned tool rather than only mocks. Explain the user problem, reproduction, evidence, scope, performance impact and known limitations. Keep core dependency-free unless a measured benefit justifies a dependency and its license/version have been reviewed. Use original code or compatible attributed dependencies.

CI is necessary but not sufficient for adoption claims. Record real pilot outcomes and benchmark results using the defined protocols. Do not weaken tests or policies to get green checks. Follow SECURITY.md for vulnerabilities. Do not include secrets, private code or unauthorized customer data in issues/PRs.
