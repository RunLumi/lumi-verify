# Product strategy

**Lumi Verify helps developers catch regressions that green CI misses.**

Reviewed 2026-12-28. Our first test of value is whether a maintainer changes a decision after seeing a reproducible failure. Day-to-day execution is the [autonomous improvement loop](#primary-execution-the-autonomous-improvement-loop).

## 1. The problem and customer

Code generation is increasingly cheap. The expensive part is knowing that a change satisfies requirements, does not regress important behavior, and has tests that would fail if it were wrong. Existing CI is necessary but frequently checks only the tests someone chose to write. Coding agents can produce the implementation and its tests, so the same mistaken assumption can appear in both.

Start with maintainers of busy JavaScript and TypeScript projects where the same PR changes implementation and tests. They already run CI, see frequent agent-authored patches and can trial a local tool without a company rollout. The urgent question is **which previously required behavior could disappear while this PR stays green?**

Git review is the common entry point. Executable coverage grows one verified runner at a time. A repository without runnable tests can still inspect changes. It cannot get mutation evidence from an empty suite. Teams with a well-run existing specialist should keep it.

### Who adopts, who pays, who can say no

| Person | Reason to decline | What would earn continued use |
| --- | --- | --- |
| Developer or coding agent | Another install, long logs, retry loops | One read-only command, bounded JSON, a location and one input to try. No worktree edits, signup or model requirement. |
| Maintainer | Expected changes presented as bugs | Recover the specific prior expectation, show the repeated result and let the owner explain a deliberate change. Measure false alarms per 100 PRs and minutes spent. |
| Platform lead | Slow queues, monorepos, flaky tests, another runner to own | Import existing reports, record unmapped packages, sample changed sites within budget, compare against existing CI and provide removal in one change. |
| Security and compliance | PR-controlled commands, data export, authority to approve code | Pinned read-only verifier, no secrets or uploads, explicit execution trust. Require isolated execution and independently protected policy before enforcement. |
| Engineering buyer | Existing tools already cover the problem | Show a case CI missed or a measured reduction in total review effort after setup, compute, rejected suggestions and maintenance. Obtain a concrete pilot commitment before building a managed product. |

A company-wide default is earned repository by repository. Recommend against installation when the workflow is unsupported or the incremental value is below the maintenance burden.

## 2. The product

### Two flagship capabilities

| Question | What Lumi does today | Next product goal |
| --- | --- | --- |
| **Behavioral replay** · What protection disappeared? | The `behavior` scan identifies deleted tests and a narrow set of edited expectations. Trusted Vitest replay compares selected cases twice on head after checking both baselines. | Recover eligible tests automatically, preserve the new suite and explain which requirement changed. |
| **Mutation testing** · Which mistakes could still pass? | [`mutate`](auto-mutation.md) discovers Node and Vitest, runs bounded trusted experiments and verifies proposed tests. `mutations` imports reports and `mutation-run` runs a reviewed Stryker policy. | Measure which proposed tests maintainers keep and which expose real faults in prospective changes. |

Lead with replay in the demo. In [Hono #5636](../benchmarks/cases/ho5636/README.md), restoring deleted tests exposed three broken behaviors in one historical incident. On repaired code, the seven surviving tests missed three deliberately introduced faults. The restored tests detected all three. This selected case explains why the techniques belong together. It cannot estimate how often Lumi will help on a new PR.

Use mutation testing even when no test was removed. For example, if changing `>=` to `>` survives, ask whether equality should succeed. Only a requirement owner or independent specification can supply that answer. A proposed equality test earns review when it passes on the intended implementation and fails on the changed comparison.

### The first useful minute

The [source CLI](../README.md#first-review) can show a single lead with `review --brief`. For a committed PR, `pr-report` can combine an existing LCOV report with an existing Lumi or Stryker result. The [200-PR review](../benchmarks/replay-comparison/README.md) found 59 integrity signals across nine PRs. Both replay leads were already signaled. The test of ranking is how often the first question changes a decision and what important evidence the shorter view hides.

If a candidate fails twice, ask who still requires the old behavior. If the requirement changed, document the replacement and close the question. If it stands, show the smallest falsifying input, keep the new tests and verify the repair. A test derived only from current output stays provisional. A human must decide whether to keep it.

### Delivery and cost

The CLI, GitHub Action, hooks, MCP and agent skills carry the same evidence to different workflows. Defer generic AI review and hosted dashboards until developers repeatedly use the two core workflows. Language breadth follows the [tiered top-20 rollout](../ROADMAP.md#top-20-language-rollout--2027-01-01) the owner directed on 2027-01-01: read-only review first, then one validated runner at a time.

### Shipped supporting adapters

Browser verification, the MCP server, property checks, acceptance contracts and the Go runner are shipped. We maintain them. They are optional and experimental, and they exist to supply independent observations for the two flagship questions. They are not separate products.

Each adapter must:

- stay off the default first-run path and add no setup to read-only review;
- require explicit trust before it executes anything;
- keep one real passing control and one real failing control in CI;
- report native-host or real-project validation as unknown until it is measured.

At the M1 review, remove or freeze any adapter that no pilot user has run.

### Time budgets

The following budgets are targets. Read-only discovery must never start project code.

| Boundary | Default experience | Target overhead (not measured) |
| --- | --- | --- |
| First run / edit | Read-only change review; likely relevant checks; no setup questions or code execution | p95 <= 2 seconds after startup on the pilot corpus |
| Agent completion | Compact, bounded, advisory feedback; one opt-in review continuation | p95 <= 3 seconds for advisory checks |
| Commit | Staged diff and test-integrity review; no default heavy blocking | p95 <= 2 seconds |
| Push / PR | Exact range, changed-line coverage, relevant existing tests, concise report | p95 <= 5 seconds for advisory work |
| Explicit trusted run | Existing tests, independent acceptance and changed-code mutation as applicable | Time budget set by user; report added vs baseline runtime |
| Deeper CI | Properties, fresh mutation runs, targeted regression comparison, protected execution when available | Per-stage and overall budgets; never silent timeout-to-pass |

The execution path is discovery -> user trust -> existing tests -> stronger targeted checks -> reproducible evidence -> optional agent repair -> recheck. Never mandate a new test framework. Never let an author silently choose or change protected acceptance criteria. A developer can stop at read-only use.

Start with the reviewed source checkout. Read-only discovery and diff integrity cover the [20 listed languages](../README.md#language-support). Native test execution supports specific Node and Go workflows. The specialized Vitest replay path requires a reviewed policy and runtime. It does not imply automatic support for arbitrary Vitest or Jest scripts. Preserve compact human output, stable JSON, explicit execution trust and offline operation without an account or telemetry.

### How Rattle shapes the product

[Anthropic’s Rattle](landscape.md#rattle) is our primary learning model. The idea to test in existing JS/TS projects is whether a developer can give an agent a precise behavior to preserve and review the result without reconstructing the entire session.

For the next pilot PR, start with one requirement the reviewer cares about. Use plain language and the existing test runner. Give the agent the observed discrepancy, the command to replay it and the assumptions that could change the result. After repair, repeat the same check and show what remains unknown. Keep first use read-only.

Writing a contract adds work and a weak contract can reward the wrong fix. Compare total author and reviewer minutes, including setup, against ordinary CI plus an agent. Record changed decisions and confirmed extra catches. If neither effort nor detection improves, simplify the handoff before adding a checker. Keep formal verification conditional on a concrete pilot need under M7.

## 3. Why this can win — and why it may not

[Goalline, Treft, Reapr and established engines](landscape.md) already cover key parts of the proposed workflow. An agent can also restore tests in a separate Git worktree and run Stryker. Our strongest competitor is that combination inside the team's existing CI. A combined CLI earns its cost only if it catches something extra or shortens the path to a justified decision.

Build the missing connection between a lost expectation, a surviving fault and a repair that changes the result. Reuse existing test runners and reports. Invest in a reproducible public corpus, a separately protected evaluation, locally owned expectations and small handoffs that work across agents. Avoid proprietary lock-in. Keep a no-install comparison in every pilot.

| Assumption at risk | Cheapest way to disprove it | Decision |
| --- | --- | --- |
| Historical failures are useful | Classify intentional changes, moves, equivalent rewrites and unreliable setups beside real regressions. | If most questions are deliberate changes, improve selection and intent capture before adding replay for more languages. |
| The combined workflow adds value | Compare CI plus an agent, that agent with Goalline and direct Stryker, and that agent with Lumi on identical revisions and budgets. | If the strongest baseline is cheaper with equal detection and no more noise, publish the simpler recipe and contribute the useful parts upstream. |
| Teams keep the repair | Ask for an independently reviewed test and inspect whether it is still present and meaningful 14 days later. Count rejected drafts and deletions. | If proposals merely preserve current output, restrict them to independent examples. |

The [pilot ledger](pilot-log.md) records 32 distinct earlier PRs and no confirmed incremental catch. This predates the current replay and mutation pairing. The next decision needs prospective results. Repeated retrospective successes cannot establish retention.

## 4. Execution, adoption and distribution

### Primary execution: the autonomous improvement loop

Decided 2026-12-27. Lumi improves itself against public open-source history, without waiting for a user, a maintainer or a reviewer. This is the main way work gets chosen and accepted. Read-only mining is implemented. Automated validation, scoring and acceptance remain incomplete. The first deliverables are in the [roadmap](../ROADMAP.md#autonomous-loop--2026-12-27).

**Why history helps.** A merged fix and its test can supply an independently written expectation. A revert can also reflect a policy change, feature withdrawal or flaky environment. Require an explicit link to the original change and inspect what actually ran there. A commit title, a green badge or a failing setup cannot label a defect. The [current training export](../benchmarks/historical/README.md) records unscored candidates only.

**The loop.**

1. **Mine.** From public repositories with a runnable JS/TS suite, find merged PRs that were later reverted or fixed by a commit that names them. Keep the buggy revision, the fixed revision and the fixing test.
2. **Check the label by machine.** The fixing test must fail on the buggy revision and pass on the fixed one, twice. Otherwise the case is dropped, not scored.
3. **Match controls.** For each defect take at least two merged PRs from the same repository, of similar size, with no later revert or fix. Call them presumed clean. Report them apart from reviewer-labelled controls.
4. **Run blind.** At the buggy PR, give ordinary CI, Lumi and a capable coding agent the same inputs and time budget. No tool sees the fix, the later test or the label.
5. **Score.** Count defects Lumi reproduced that CI missed, defects the agent baseline also found, false alarms on controls, unknowns and runtime.
6. **Improve.** Take the largest class of misses or false alarms on the training repositories. Make one change to Lumi.
7. **Accept or discard.** Keep the change only if training detection rises or noise falls, nothing else gets worse, the full suite and smoke tests pass, and no evidence rule is weakened. Otherwise discard it and record why.
8. **Repeat** inside a fixed compute and time budget.

**What the loop may not touch.** It cannot change the scorer, the labels, the held-out list, the acceptance thresholds, the security rules in AGENTS.md or its own workflow. Those edits always go to the owner in a separate PR. A loop that can move its own target will hit it and learn nothing.

**Held-out repositories.** Split by repository and freeze the list by digest before any tuning. Score the held-out set only at release checkpoints and log every look. Add fresh repositories each cycle, because a held-out set that is read often stops being held out.

**Other people's code.** Run it only in a disposable worker with no secrets and no network. The loop is read-only upstream. It never opens an issue, a PR or a comment on a repository we do not own. It writes a draft report and the owner decides whether to send it.

**What it proves and what it cannot.** The loop measures detection on past defects. Report it as *retrospective incremental detection on held-out, upstream-confirmed defects*. It is not the north star below, which counts defects caught before merge on live PRs, and it says nothing about whether a developer installs Lumi or comes back. Those still need people. Selection also matters: defects that were later fixed and linked are the visible ones, so the rate will flatter us.

**Stop conditions.** If 200 scored held-out cases yield no defect that Lumi finds and the agent baseline misses, stop and narrow the wedge or contribute the useful parts upstream. Stop any run that exceeds its budget, loses a previous detection or changes a protected file.

### Seven-day test and 30-day decision

**Days 1–2.** The benchmark maintainer checks provenance, setup and rejection reasons for the first ten training projects. The pilot maintainer separately registers the next ten consecutive eligible PRs with permission. Include silent runs and CI failures. No intervention in another repository by default.

**Days 3–7.** Reproduce eligible cases only in the A1 worker. Independently capture baseline decisions before showing Lumi. Record whether the first question helped, evidence the short view missed, repair status and added time. If isolation is absent, continue read-only mining and report execution as unknown. Resolve the two largest measured sources of friction.

**By day 30.** Apply M3 and M4 only when their sample requirements are met. Report shortfalls and keep adoption advisory. As an additional effort hypothesis, require a 20% reduction in median total review minutes on paired tasks with no loss of detections and no more noise before claiming a time advantage. Pre-register the cohort and budget. If neither detection nor effort improves, narrow the target task. If trust fails, disable the affected execution path immediately, retain evidence privately and recheck controls before restoring it.

### Human adoption

1. Dogfood Lumi on its own pull requests using an independently pinned advisory workflow. Select at most two additional maintainer-authorized repositories with real active development and existing tests. Do not change other repositories without permission.
2. Observe at least 10 actual PRs in report-only mode, logging baseline CI, confirmed incremental findings, ignored/false findings, setup time and added overhead. Fix the top two causes of friction rather than adding new engines.
3. Build a reproducible public benchmark of actual historical defects and matched clean changes; demonstrate at least one clear case where ordinary CI passes and stronger verification finds a real problem.
4. The alpha.9 advisory GitHub Action is published on Marketplace. Keep npm publication pending until package name, ownership and registry credentials are verified. Maintain exact commit install instructions, a runnable demo and a concise quickstart.
5. Recruit ten independent developers with the initial problem through opt-in maintainer outreach, useful bug case studies, integrations and relevant OSS communities. No purchased reviews, spam, fake benchmarks or fabricated testimonials. Ask them to try it in a real PR, not merely star it. Follow up with users who stop using it.

Primary growth signal is retained weekly use on real changes. Stars, downloads and page views are diagnostic, not success.

## 5. Metrics and gates

**North star — confirmed defects missed by existing CI per 100 PRs.**

Freeze the prospective cohort and ordinary CI baseline before inspecting results. Count distinct, reviewer-confirmed defects that Lumi first reproduced before merge while ordinary CI passed. Multiply that count by 100 and divide by the number of distinct enrolled PRs. Include skipped, unsupported and inconclusive PRs in the denominator and report each category separately. Report raw counts and the number of PRs affected. With no enrolled PRs the rate is undefined.

Count a root cause once across reruns, tools and symptoms. Keep historical replays, mutation kills, generated tests and useful review prompts separate. Compare replay alone, mutation alone and their overlap on the same changes.

Retain confirmed catches per 10 engineer-hours as an efficiency measure. Include setup, operation, triage and unnecessary rework. Report compute time and necessary fixes separately. Leave efficiency undefined when overhead is zero or unmeasured. Track false alarms, additional runtime and the share of proposed tests maintainers accept.

Guardrails and initial hypotheses:

- First-run activation: at least 8/10 independent trial users complete the useful read-only review without live maintainer assistance in <= 60 seconds after prerequisites are available. Separately measure prerequisite setup and install.
- Retention: at least 5/10 opt-in trial users use Lumi on a real PR in both week 1 and week 2. Report exact cohort and dropouts, including users who did not finish setup.
- Real pilot: 10+ PRs across authorized repositories, at least three useful confirmed findings (not necessarily defects); at least one reproduced incremental defect is a strong continuation signal, not guaranteed.
- Benchmark: 30 labeled historical in-scope defects, at least 60 matched clean controls, held-out projects, baseline and specialist comparisons. Target >= 80% in-scope detection with <= 5% false-blocking on controls and zero known false passes on explicit missing/tampered-required-evidence adversarial cases. Count unknowns separately; small samples do not establish a population guarantee. Also measure advisory false-positive/noise rate.
- Performance: report p50/p95, environment, change size, cold/warm startup, and additional runtime over ordinary CI; initial fast-path targets above.
- Evidence: each confirmed defect has exact revisions, scope, expected/actual behavior, replay and reviewer decision. No duplicate counts or fabricated numbers.

Continue if developers return and defect detection or reviewer effort improves measurably at acceptable overhead. If the pilot yields no incremental reproduced defects and no meaningful effort savings, investigate the false premise; narrow the wedge, improve the two highest-impact failures, or contribute to a better existing project. Do not keep expanding simply because building is easy.

## 6. Sustainable business (after adoption)

Core CLI, local hooks, evidence format, and self-hosted verification remain MIT/open and useful without payment. Potential paid value is managed isolated execution, team policy distribution, auditable evidence history and service/support, not withholding basic correctness features. Test willingness to pay with actual maintainers only after recurring use is demonstrated. No dashboard, enterprise SaaS or pricing project is on the critical path today.

For a team trial, price the actual time and compute consumed. Compare observed reviewer time saved with setup, triage, upkeep and extra CI spend. Record averted incident costs separately as uncertain estimates. Avoid pricing a survivor as a production outage. After retention, ask ten qualified platform owners for a time-bounded pilot. Prioritize a paid operational feature only after two independent teams commit budget and a named owner. These are proposed thresholds, not sales results.

## 7. Decisions and constraints

Do not compete with frontier intelligence; provide repeatable execution, independent evidence and developer ergonomics. Do not build a universal theorem prover. Do not confuse more tests with better tests. Do not add a mandatory LLM or account. Protect trust first.

Long-term expansion is justified by demonstrated demand and a measured adapter benefit. Formal verification is for high-risk, precisely specified properties with a suitable mature checker and bounded scope. It is not required for the first useful release.
