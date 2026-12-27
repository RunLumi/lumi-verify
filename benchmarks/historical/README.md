# Historical defect corpus (A0 seed)

This is an incomplete, unscored mining record, not an A0 acceptance result. See [ROADMAP](../../ROADMAP.md). One upstream-reported case, zero independent reproductions, zero matched historical controls. No project code was executed. The Vitest seed is training-only; its fixing test is public and already inspected. Base ancestry, dependency pins and patch digest remain unverified.

## Next mining queue

vitejs/vite, prettier/prettier, eslint/eslint, axios/axios, colinhacks/zod, sindresorhus/execa, rollup/rollup, webpack/webpack, date-fns/date-fns, markedjs/marked. Initial connector searches returned no records; these are candidates, not verified defects. Check existing benchmark work before expansion.

## Admission and custody

A0 requires ten unrelated repositories, exact buggy/fixed revisions, fixing tests, reproducible digest-bound mining and no project execution. Record rejected candidates and provenance. A1 requires two fail/pass repetitions in the isolated worker without secrets or network. A2 requires two same-repository presumed-clean historical controls per defect, matched by date, subsystem, size and test framework, selected without Lumi output. Compatibility assertions are not substitutes. Original CI evidence must be separately verified before claiming incremental detection.

Proposed repository-level split: 70% training, 30% held-out, frozen before Lumi runs. Keep held-out labels and tests in separately restricted custody; publish only the digest commitment. Exposed cases are training-only. Evaluate held-out cases only at release checkpoints. A digest is not confidentiality. Do not expose future fixes through history or caches. Preserve unknowns and do not score incomplete records.

Miner, schema validator, freeze implementation, regression tests and complete corpus remain outstanding. No thresholds or production settings are changed.
