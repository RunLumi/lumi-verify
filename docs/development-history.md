# Development history (archived roadmap notes)

The following records preserve prior iteration notes; they contain historical pending states. For current status and priorities see [ROADMAP](../ROADMAP.md). Alpha.8 was subsequently merged after all six PR CI jobs and real Stryker passed ([PR #2](https://github.com/RunLumi/lumi-verify/pull/2)).

# Outcome-gated roadmap

Goal: become the default verification harness because it catches real defects with less friction than alternatives.

| Stage | Scope | Gate |
|---|---|---|
| Alpha 1 | CLI, Git snapshot, diff integrity, trusted command policy, advisory hooks, JSON | Cross-platform CI; no false pass for missing checks |
| Alpha 2 | Versioned Claude, Codex, OpenCode adapters; bounded repair feedback | Native runtime smoke tests, no config clobber, p95 scan <=2s on reference repos |
| Alpha 3 | Independent base/head test execution; changed-code Stryker adapter | Reproducible counterexamples; detect weakened tests |
| Alpha 4 | Property/differential tests, independent test proposals | Unstaged proposals; verify tests against base and head |
| Beta | Risk-adaptive orchestration, protected CI, isolated workers, immutable evidence | Adversarial policy tampering fixtures; no secrets |
| Later | Go/Python/Rust and Kani/Z3/Lean/Dafny for eligible properties | Explicit specification, assumptions, bounds, actual proof or counterexample |
| Launch | /verify website, packages, public comparisons | External adoption and reproducible evidence |

## First validation

30 known historical defects and matched clean controls with holdout projects. Target >=80% in-scope known-defect detection, <=5% false blocking, <5 minute setup. Report actual denominators and uncertainty. Compare normal CI and existing tools. Contribute upstream if equivalent outcomes already exist. No benchmark measurements yet.

Alpha 1 source and tests authored; runtime support, registry publication, mutation/formal engines and protected deployment are not claimed.

## Alpha 2 development

Alpha 1 PR CI: six matrix jobs succeeded (run 49137772159). This revision adds explicit paired-workspace comparison, protocol-level bounded Stop feedback, and imported Stryker report analysis. New tests must pass CI; native runtime integration, automatic mutation execution and protected CI remain pending. Next: independently maintained acceptance tests, actual mutation-engine invocation with fresh report provenance, and portable protected check integration.

## Alpha 3 development

Alpha 2 push CI (49138351351): four Linux/macOS jobs passed; both Windows jobs failed on paired checkout cleanliness. Fixture now applies core.autocrlf=false at clone time rather than after checkout. Alpha 3 adds trusted fresh-report mutation invocation, explicit per-file thresholds, missing/stale/unknown evidence handling, and policy digest revalidation for ordinary checks. Stryker wrapper follows published CLI/configuration contracts; actual engine smoke testing is still pending. Do not merge until the cross-platform matrix is green. Next: real pinned Stryker integration fixture, protected policy execution, and independently maintained acceptance tests.

Added a separate real-engine integration workflow with StrykerJS 9.6.1, weak/strong test controls and version checks. Pending CI; a fixture-generated JSON report is not evidence that Stryker works. The core CLI retains zero mandatory runtime dependencies. External engine install is isolated to the integration job.

Alpha 3 push CI (49138646170): Linux/macOS passed, Windows paired comparison fixture passed, but a new policy-location assertion failed on both Windows jobs. Path containment now checks native realpaths plus filesystem ancestry, and the boundary fixture uses a valid policy to test location independently of schema validation. Cross-platform confirmation remains pending.

## Alpha 4 development

Real Stryker integration succeeded for the latest alpha 3 revision (run 49138926056). Added independently maintained acceptance contracts with exact/JSON behavior assertions and policy/revision binding, shared path boundary helper, opt-in Claude/Codex project hook installers with dry run and non-destructive removal, and protected deployment guidance. No native runtime or deployment validation yet. New tests/CI pending. Next: automatically propose acceptance cases into a separate reviewable file, property-based verification, and actual protected worker integration.

Follow-up: tested uninstall previews for both agent installers and rejected non-finite JSON numbers in acceptance expectations and observed output. These avoid confusing dry-run status and accidental equality on numeric overflow. Windows and Ubuntu jobs on d8befff passed; macOS jobs were still pending at inspection. Latest alpha 4 matrix remains the release gate.

## Alpha 5 development

Previous 0bee360 real-engine jobs passed; Ubuntu unit jobs caught an incorrectly escaped numeric-overflow fixture (the subprocess errored before producing JSON). The fixture now emits the intended raw JSON. Added a portable typed integer-domain property checker with seeded/boundary sampling, bounded exhaustive enumeration, shrinking, replay, confirmation and trust-boundary checks. Nine additional tests cover positive and negative controls, reproducibility, invalid specifications, policy tampering, unknowns and flaky output. Native runtime integration, automatic test proposal generation, protected isolation, solver-backed formal verification and public defect benchmarks remain pending. New CI results are required before merge.

## Alpha 6: daily usefulness

Alpha 5 merged after six OS/Node matrix jobs and real Stryker controls passed (PR runs 49139479758 and 49139479697). Alpha 6 adds zero-configuration advisory plans, path-specific risk suggestions, likely test filenames, composite external-policy gates, a runnable weak-test demo and a package allowlist. New CI must pass before merging. Measure developer adoption and real defect detection before expanding solver scope.

## Alpha 7: everyday code review

Added branch-aware advisory review of committed and working changes, connected Stop feedback to that review, and added LCOV changed-line assessment with explicit unmapped counts and unknown imported provenance. Seven regression tests cover committed-change visibility, missing base, bounded Stop feedback, coverage mapping, duplicate records, traversal and malformed reports. Native runtime and market validation remain pending. Prioritize real repository trials, no-config activation and coverage provenance before adding more engines.

## Alpha 8: PR adoption

Alpha 7 real Stryker and Ubuntu passed; macOS/Windows exposed absolute LCOV path alias handling. Canonical native realpaths now match existing same-host sources, refuse external/missing paths and retain traversal rejection. Added merge-base-aware Markdown/JSON PR reports, a zero-dependency advisory GitHub composite action, installation guide and CI smoke invocation. Five added regression tests exercise path aliases, divergent base changes, coverage, Markdown escaping and CLI output. Cross-platform and real action validation remain pending. Next adoption gate: install in an authorized real project, review ten actual PRs and measure meaningful findings, friction and false positives. Do not claim market superiority based on synthetic fixtures.

## Alpha 9: first-run activation

Alpha 8 merged after all six platform PR jobs, Action smoke tests and real Stryker passed (runs 49140782713, 49140782710). Alpha 9 adds read-only committed-manifest discovery for seven stacks, explicitly trusted native Node/Go execution, structured test counts and a real Go positive/negative integration workflow. Node file-level results cannot establish assertion quality. New CI required. Measure first useful result and adoption in real projects before broadening automatic execution.

Subsequent status: PR #3 merged aeae8acc despite six failed unit CI jobs (49141532800); real Go and Stryker jobs succeeded. Minimal Node 22.16.0 reproduction established inherited NODE_TEST_CONTEXT as the nested test runner issue. Corrective PR pending full CI.
