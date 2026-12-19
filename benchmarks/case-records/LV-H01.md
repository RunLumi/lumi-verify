# LV-H01 — same-host absolute LCOV source mapping

**Registration:** 2026-12-19 UTC
**Status:** Pre-registered historical case; provisional corpus label. Exploratory report-only diagnostics are recorded below; no benchmark score is claimed.

## Expected behavior

When an LCOV `SF:` entry names an existing source file inside the same-host checkout by absolute path, Lumi's changed-line coverage import must map it to the repository-relative file and include its `DA:` count. It must keep rejecting traversal, missing files, and absolute paths outside the checkout.

## Revisions and evidence

| Item | Evidence |
| --- | --- |
| Buggy revision | `b87ee9da06111f46dc3ed030c6b3041fe452bd9e` |
| Fixed revision | `bb5917cf6d6d1c3cbad2cc327aec513cef6ee608` |
| Failing assertion | [`LCOV handles host absolute paths and rejects traversal`](https://github.com/RunLumi/lumi-verify/blob/b87ee9d/test/review-coverage.test.mjs#L58-L62) expected `hitLines === 1`; the hosted run reported actual `0`. |
| Buggy-revision CI | [Run 49140502701](https://github.com/RunLumi/lumi-verify/actions/runs/49140502701): macOS Node 22/24 and Windows Node 22/24 failed this assertion; Ubuntu Node 22/24 passed. |
| Fixed-revision CI | [Run 49140782713](https://github.com/RunLumi/lumi-verify/actions/runs/49140782713): all six Ubuntu, macOS, and Windows Node 22/24 jobs passed. |
| Fix behavior | [`src/coverage.mjs` at the fix](https://github.com/RunLumi/lumi-verify/blob/bb5917c/src/coverage.mjs) canonicalizes existing paths with native real paths, maps checkout aliases, and refuses missing or external absolute sources. The regression tests retain traversal rejection and add alias/external-path controls. |

The failure is a valid-source mapping miss, not a false pass: changed lines were left unmapped. The fix is consistent with the documented support for same-host absolute LCOV paths. The test and implementation were authored in the same project; no independent reviewer has adjudicated the ground truth, so this label remains provisional.

## Exploratory read-only report diagnostics (not scored)

On the defect-introducing change (`ea87256e389a77cbe27ef3fb9b0c52a3269d50be` → `b87ee9da06111f46dc3ed030c6b3041fe452bd9e`, input digest `caefdc576e2fe683dea36e050d5af55793e5fa4989ce6f9b70079d851eed56ad`), pinned alpha.9 commit `d011008158decffa87716b5fcce8af7aae774742` reported 10 paths, two high-priority paths, and two integrity signals: `RUNNER_CONFIG_CHANGED` on a version-only `package.json` edit, and `TEST_FOCUS_OR_SKIP` on a string fixture at `test/review-coverage.test.mjs:40`. Both are false/noise signals. The report suggested no test candidate for `src/coverage.mjs` and did not detect the LCOV mapping defect.

The proposed scanner at commit `7aacdfba0efe95a218da3f9352fd6cb10aa7379f` replayed on the same input with zero integrity findings, but still gave no test candidate for `src/coverage.mjs`. It retained one high-priority path recommendation. Neither report executes target code. Ordinary CI caught the defect, so this is not an incremental detection or an M1 catch.

## Benchmark classification and limits

- Proposed class: in-scope LCOV changed-line mapping regression.
- Ordinary baseline: detected by four of six hosted CI jobs before the fix. It is not an incremental detection and must not be counted toward M1's incremental-catch target.
- Repository role: first-party training candidate only; it cannot serve as a held-out project.
- Existing relative-path, same-host absolute-path, checkout-alias, external-path, missing-path, and traversal fixtures are synthetic controls. They do not count toward the required 60 real clean changes.
- No alternative-review result, human time, runtime comparison, or independent ground-truth review has been recorded. Do not include it in benchmark numerator or denominator until eligibility is reviewed and the full baseline corpus is frozen.

## Next evidence

Independently review the expected behavior and reproduce the buggy/fixed pair without using the fix's implementation as the oracle. Keep the current one-case diagnostics out of the score. Freeze the full baseline corpus before any scored Lumi or alternative run, and preserve the ordinary-CI detection for comparison.
