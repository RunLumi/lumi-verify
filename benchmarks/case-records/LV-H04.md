# LV-H04 — uninstall must preserve an identical unmanaged skill

**Registration:** 2026-12-21 UTC, after manual discovery. **Status:** confirmed first-party regression; post-hoc training record, not a blind or scored case.

## Expected behavior

Uninstall may remove a skill only when Lumi can establish that it installed the file and that the file is still unchanged. Matching Lumi's current template is not proof of ownership. If a user already has an identical <code>SKILL.md</code> and no Lumi ownership marker, uninstall must refuse and leave the file intact. Install may report that copy as unmanaged and leave it untouched.

## Revisions and evidence

| Item | Evidence |
| --- | --- |
| Buggy revision | Main before the fix: <code>99c349b29a28f824ea016e74d6e4fc3a3d035f75</code>; the behavior originated in PR #35, merged as <code>4e19b95b4960cf1c848876d28cb25e2165d177e8</code>. |
| Fixed revision | PR #37 head <code>d4ddb242d913697dbb57bbc70cc28dbadfa64434</code>; see [PR #37](https://github.com/RunLumi/lumi-verify/pull/37). |
| Reproduction | The new regression in <code>test/init-skill.test.mjs</code> created an identical skill without a marker and invoked <code>uninstall --target codex</code>. Against the buggy revision, the assertion expected exit 3 but got 0; the old code removed the file. |
| Fixed behavior | The fix requires a valid <code>.lumi-verify-owner</code> marker whose digest matches the skill before removal. The test confirms that the unmanaged file remains and uninstall refuses it. |
| Introducing-change report | Pinned alpha.9 [run 50657908094](https://github.com/RunLumi/lumi-verify/actions/runs/50657908094), artifact [17379196441](https://github.com/RunLumi/lumi-verify/actions/runs/50657908094/artifacts/17379196441), PR #35 head <code>2eba137bc51a73451b0ecc77b40cbf242b8172d8</code>, input digest <code>a89a5b0b43cb5abf3321fd8086e2251edfd16e5676b1d943ce89c77064c7ab8c</code>, report JSON SHA-256 <code>01dc1d1f3ea522e97c6b8ee557102c0b90a084958753ae3a2fbf377ce98c0606</code>. It listed seven changed paths, one high-priority path and zero review signals. For <code>src/init-skill.mjs</code> it gave only the generic advice to run affected tests and exercise failure paths; it did not identify the unmanaged-file deletion. |
| Fixed-change checks | [PR #37 checks](https://github.com/RunLumi/lumi-verify/pull/37/checks) pass at the recorded head. Focused tests passed 5/5; the full suite passed 125/125, and demo and packed-install smoke passed. |

## Classification and limits

This is a real first-party user-file preservation defect found in manual review. The PR #35 report did not identify it; its generic test prompt is not an incremental defect catch. PR #37 fixes it, but that does not change the M1 detection result. This case is post-hoc, first-party and unsuitable as a held-out project. Reviewer independence and human time impact are not established. Keep it out of M1 catches and the scored M3 denominator.
