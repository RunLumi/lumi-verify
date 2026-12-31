# When would a team choose Lumi Verify?

Research snapshot, 28 December 2026. We compared the jobs a team can already get done, including writing a short script or doing nothing. We inspected primary documentation, project sources and research. The [Goalline comparison](../benchmarks/replay-comparison/README.md) and [Stryker comparison](../benchmarks/auto-mutation/README.md) are the hands-on tests. Other entries describe published capabilities or evaluation targets. Product pages do not establish accuracy, deployment safety, adoption, commercial terms or current support. Private tools and unpublished capabilities are outside this review.

## Decision

Start with maintainers of busy JS/TS projects who already have CI and let agents change code and tests in one PR. Offer one concrete question in the existing review. On trusted inputs, show the smallest test that disagrees, a proposed repair and the result of running the same check again. Measure whether that changed the decision and what it cost.

The strongest alternative is a capable agent with Git, the existing suite and a specialist tool. If those give the same answer faster, document that workflow or contribute upstream. Replay, mutation, test generation, local execution, MCP and a PR summary are all available elsewhere. Combining them only earns a place if a reviewer saves time or catches a consequential mistake.

## Direct substitutes

| A team can already… | Evidence and overlap | What Lumi must demonstrate |
| --- | --- | --- |
| Replay prior tests on a PR | [Goalline](https://intikhab49.github.io/goalline/) compares old tests on new code, checks new tests against old code and produces review records. [Treft](https://treft.dev/) describes independent runs with retained tests from the base. | Preserve new tests, identify the exact failing prior case twice and make a change of intent cheap to dismiss. Measure edited, renamed, split and deleted cases separately. |
| Prove a fix with a red test | [TestDelta](https://github.com/mertdotdev/testdelta), [Trustbut](https://github.com/isAlmogK/trustbut) and [AgentProof](https://github.com/GenRamzi/AgentProof) compete on before/after evidence. | Check the failure reason, test identity, actual assertions, environment parity and a valid neighbor. Distinguish a broken test harness from a failing requirement. |
| Notice weaker tests at diff time | [Honest CI](https://github.com/ChrisShips/honest-ci), [CheckWash](https://pypi.org/project/checkwash/) and a repository's own diff rule are low-cost alternatives. | Beat simple rules on edits with unchanged assertion counts. Report equivalent coverage, legitimate deletions and refactors as distinct dispositions. |
| Challenge agent-written tests | [Reapr](https://github.com/reapr-corp/reapr), [Mutagate](https://github.com/keyboardsamurai/mutagate), [Supercov](https://github.com/supercorp-ai/supercov), [mutation-gate](https://github.com/rorshopping/mutation-gate) and [mutation-agent](https://github.com/trbarron/mutation-agent) cover variants of survivor feedback and test improvement. | From an uncovered requirement to a reviewable, independently checked test in fewer minutes. Use the same sites and budget. Count equivalent mutants, retained tests and unresolved gaps. |
| Demand evidence before an agent stops | [Rung](https://github.com/CalQuity/rung), [agent-proof](https://github.com/tym83/agent-proof), [Rattle](#rattle) and a protected CI job illustrate different ways to specify or record verification. | Explain exactly who could change an expectation, a runner or a result. Keep user-approved expectations fixed. Show which revision ran. A local report cannot establish independent execution. |

### What changed our minds

1. Goalline's authors [report](https://intikhab49.github.io/goalline/) that 31 flags in 200 merged Click and Jinja PRs all corresponded to intentional changes. Their sample differs from ours. Even a perfectly reproduced difference can waste time. Ask for the requirement before assigning blame. Keep a reviewed reason and revisit it when the requirement changes.
2. On four [controlled histories](../benchmarks/replay-comparison/README.md), Goalline caught an edited equality test Lumi initially missed. We closed that particular gap for simple one-line expectations. The fixture informed the implementation. It provides no independent accuracy estimate.
3. In the [D3 experiment](../benchmarks/auto-mutation/README.md), Stryker confirmed three changes that the improved suite caught. An existing Stryker user should be able to bring their report. The useful test is whether Lumi cuts time to a retained repair.
4. The [advisory pilot](pilot-log.md) now records 33 distinct PRs and no confirmed incremental catch. On PR #35 manual review found a user-file deletion risk that the report missed. A generic recommendation to run tests would not have prevented it. Evaluate a file-preservation property on similar, unseen changes.

## Alternatives competing for the same time and budget

| Decision already served | Primary sources | Build, integrate or decline |
| --- | --- | --- |
| Review and generate tests in the existing agent | [Copilot code review](https://docs.github.com/en/copilot/how-tos/copilot-on-github/use-copilot-agents/copilot-code-review), [Codex review rules](https://developers.openai.com/blog/custom-code-review-rules-for-codex), [Cursor Bugbot](https://cursor.com/changelog/02-26-26), [Greptile](https://www.greptile.com/agent), [CodeRabbit](https://docs.coderabbit.ai/finishing-touches/index), [Qodo Cover](https://github.com/qodo-ai/qodo-cover/blob/main/docs/features.md), [Diffblue Cover](https://cover-docs.diffblue.com/get-started/what-is-diffblue-cover) | Let the agent propose changes. Give it structured evidence, one unresolved input and an explicit stop condition. Compete against a competent agent using the same time budget. |
| Run deeper mutation analysis | [StrykerJS incremental](https://stryker-mutator.io/docs/stryker-js/incremental/), [PIT](https://pitest.org/), [Arcmutate](https://docs.arcmutate.com/docs/github/overview.html), [cargo-mutants](https://mutants.rs/in-diff.html), [mutmut](https://mutmut.readthedocs.io/en/latest/index.html), [Mutant](https://github.com/mbj/mutant), [go-mutesting](https://github.com/avito-tech/go-mutesting) | Keep Lumi's small local experiment. Use specialist results for larger suites. Stryker is the current import path. Require fresh equivalence checks before reusing incremental results. Avoid comparing incompatible mutation percentages. |
| Set a minimum quality bar | [Codecov patch status](https://docs.codecov.com/docs/commit-status), [diff-cover](https://github.com/benboerva/diff-cover), [Sonar quality gates](https://docs.sonarsource.com/sonarqube-cloud/standards/managing-quality-gates/introduction-to-quality-gates), [GitLab test reports](https://docs.gitlab.com/ci/testing/unit_test_reports/) | Preserve existing checks. An LCOV hit plus a surviving mutation on the same changed line deserves inspection. Neither report proves the two tools exercised the same revision. |
| Keep CI fast in a monorepo | [Nx affected](https://nx.dev/docs/features/ci-features/affected), [Datadog Test Impact Analysis](https://docs.datadoghq.com/getting_started/test_impact_analysis/), [Meta predictive selection](https://engineering.fb.com/2018/11/21/developer-tools/predictive-test-selection/) | Accept existing test selection when available. Compare selected tests with full runs. Declare misses, cache invalidation, runner costs and unsupported projects. Filename matching is only a suggestion. |
| Prevent API and integration regressions | [Pact](https://docs.pact.io/pact_broker/can_i_deploy), [Schemathesis](https://schemathesis.readthedocs.io/en/stable/), [Keploy](https://keploy.io/docs/traffic-replay/overview/), [Microsoft differential REST testing](https://www.microsoft.com/en-us/research/publication/differential-regression-testing-for-rest-apis/), [Diffy archive](https://github.com/twitter-archive/diffy/blob/master/README.md) | A consumer contract can be a better expectation than yesterday's output. Prefer those tools when the failure needs a service. Keep production payloads and credentials outside Lumi by default. |
| Validate end-to-end behavior | [Playwright traces](https://playwright.dev/docs/trace-viewer), [QA.tech](https://qa.tech/blog/test-pull-requests-beyond-code-review), [Qodex](https://qodex.ai/) | Use actual browser or API observations when the unit boundary is inadequate. Keep the optional static web check scoped. Buying an existing environment can be cheaper than building one. |
| Verify a precise invariant | [Kani](https://github.com/model-checking/kani), [Rattle](#rattle) | Use a mature checker when a real specification and supported model exist. State the bounds and missing assumptions. A killed mutant cannot prove an invariant. |
| Control who can merge | [GitHub secure use](https://docs.github.com/en/actions/reference/security/secure-use), [required checks and queues](https://docs.github.com/en/enterprise-cloud%40latest/pull-requests/how-tos/merge-and-close-pull-requests/troubleshooting-required-status-checks) | Prefer existing branch rules. Keep fork reviews read-only. For any future enforcement, verify the exact merge candidate, expected issuer, policy and evidence outside the PR's authority. Test merge queues, stale checks and rollback first. |

## Lessons for the design

[Google's mutation study](https://research.google/pubs/state-of-mutation-testing-at-google/) describes selecting changed, covered lines, filtering unhelpful candidates and limiting reviewer burden. [Meta ACH](https://engineering.fb.com/2025/02/05/security/revolutionizing-software-testing-llm-powered-bug-catchers-meta-ach/) starts from a specific concern and generates tests against candidate faults. [Testora](https://www.software-lab.org/publications/icse2026_Testora.pdf) examines intent in regression detection. These are design leads. Their results do not transfer automatically to arbitrary Git projects.

Test one improvement at a time. Compare the current deterministic order against coverage-guided sampling at equal cost. Preserve an exploration sample of unmapped and uncovered lines so the ranking cannot hide misses. Report excluded and equivalent sites. For a patch that merely locks in current behavior, say who must supply the intended result.

## How we decide whether to keep building

Preselect equivalent tasks and freeze versions, data, budgets and outcomes before running. Preserve failures to install, unsupported scopes, abstentions and timeouts. Count setup separately and include warm reruns. No evaluated tool sees the later fix. A Goalline comparison needs a matched replay task. Stryker needs overlapping mutation sites. A plain agent should have its normal Git and test tools. Compare the combined workflow against that same agent plus the best specialist for each task.

Record incremental confirmed catches, actionable first questions, median reviewer minutes, flakiness, tests retained after 14 days and p95 overhead. Publish aggregate negatives alongside wins with permission. Use the [stopping rules](strategy.md#5-metrics-and-gates). Recheck this landscape when a pilot user names a better substitute, an integration changes, or a release makes a comparative claim. Verify licenses before taking code. No market-share or exhaustive coverage claim.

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
