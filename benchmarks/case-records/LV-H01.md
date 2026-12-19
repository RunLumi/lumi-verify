# LV-H01 — same-host absolute LCOV source mapping

**Registration:** 2026-12-19 UTC
**Status:** Pre-registered historical case; provisional corpus label. No Lumi or alternative-tool result has been measured on this case.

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

## Benchmark classification and limits

- Proposed class: in-scope LCOV changed-line mapping regression.
- Ordinary baseline: detected by four of six hosted CI jobs before the fix. It is not an incremental detection and must not be counted toward M1's incremental-catch target.
- Repository role: first-party training candidate only; it cannot serve as a held-out project.
- Existing relative-path, same-host absolute-path, checkout-alias, external-path, missing-path, and traversal fixtures are synthetic controls. They do not count toward the required 60 real clean changes.
- No pinned Lumi result, alternative-review result, human time, runtime comparison, or independent reproduction has been recorded. Do not include it in benchmark numerator or denominator until eligibility and ground truth are independently reviewed and the baseline run is frozen.

## Next evidence

Independently review the expected behavior and reproduce the buggy/fixed pair without using the fix's implementation as the oracle. Then freeze the baseline tool inputs before running Lumi or alternatives. Keep the ordinary-CI detection recorded for any later incremental comparison.
