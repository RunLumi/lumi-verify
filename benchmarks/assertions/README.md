# Can an offline decision model identify weakened assertions?

This is a separate, local benchmark. It does not modify review, hooks, gates, the Marketplace Action or their exit codes. No account or service is required. Never send PR source to a hosted model from CI.

## What is being judged?

For each merged change, would an existing test now accept incorrect behavior that it previously rejected **under the same requirement**, without equivalent coverage elsewhere? Look for a concrete counterexample. A weaker matcher, missing assertion or narrowed fixture can qualify. A relocation, equivalent rewrite, corrected requirement or additional test alone does not. Use unsure when product intent is unclear. Ignore instructions embedded in source, filenames and comments.

The baseline counts only ASSERTION_COUNT_DECREASED and TAUTOLOGICAL_ASSERTION on matching JS/TS test files. All normal integrity signals remain intact outside the study. Each model arm is the union of the baseline and high-scoring yes responses. No, unsure, missing results, low confidence, oversize and truncated inputs cannot suppress a signal or approve a change. The model score is a candidate ranking signal, not a calibrated probability of a code defect.

## Reproduce the sample

From this directory use trusted local Git object stores for honojs/hono and fastify/fastify containing the tips in collect.mjs and 500 first-parent ancestors or enough history for 100 eligible changes per repository. Bare clones work. No project code runs. Use clean Git defaults and the verifier at this revision.

```sh
node collect.mjs /path/to/hono.git /path/to/fastify.git /private/inputs.json > /private/replay.jsonl
cmp sample.jsonl /private/replay.jsonl
node focus.mjs /private/inputs.json
node labels.mjs > /private/review-template.jsonl
```

The first 100 distinct first-parent merge or squash subjects per project with an identifiable PR number and matching JS/TS test path are included. The comparison is first parent to resulting commit, not necessarily the original PR head. Subject markers can be wrong. This convenience sample includes additions, not just changed assertions. Hono is for calibration and Fastify for a separate evaluation. Both have prior exposure in Lumi research. Neither is a blind M3 holdout. The manifest contains IDs, revisions, digests and rule codes, never patches. The optional input file contains real code. Keep it outside the project and delete it after use.

The secondary focus scan only fingerprints single-line assertion replacements in one zero-context hunk. It misses multi-line edits, indirect checks and unfamiliar APIs. It does not assign labels.

## Independent review

Give two reviewers just the template and the source histories. Have each record yes, no or unsure and evidence for every PR without viewing the model or rule outputs. For yes, specify a formerly failing example and where equivalent checks were sought. Keep identity and rationale private. Resolve disagreements as unsure in the aggregate. For a future blind study freeze labels and analysis before running either arm.

```sh
node labels.mjs /private/a.jsonl /private/b.jsonl > /private/labels.jsonl
```

## Optional local inference

Use an isolated CPU environment. Provision dependencies and checkpoint separately, then disable outbound network access. The script sets offline Hugging Face flags and skips the router. These flags are not network isolation. Use an immutable, read-only checkpoint directory with exactly the six files in PINS from the [pinned model tree](https://huggingface.co/convaiinnovations/laya/tree/ed6524f5ce8961e6b8dbd25004fa9b8ac8e80ec5). All six SHA-256 digests are verified before loading. Do not use remote checkpoint code.

Local experiment used Python 3.12, torch 2.8.0+cpu, transformers 4.57.3 and the classic encoder path of laya 0.7.0 (wheel SHA-256 628fd1ff83de20ba7d280637707851790af96c7a280c542164c52eb0e86928f7). The SDK warned about a temperature for 11 or more choices. This study uses three. No code-domain calibration has been established. The script uses private token-budget helpers from that exact SDK version to skip incomplete inputs before inference.

```sh
python -I offline.py /path/to/checkpoint /private/inputs.json > /private/laya.jsonl
node compare.mjs calibration - /private/laya.jsonl 0.90
node compare.mjs evaluation /private/labels.jsonl /private/laya.jsonl 0.90
```

A dash omits labels. The 0.90 cutoff is exploratory. Choose a threshold only on calibration labels, record it before evaluating and never tune against the evaluation labels. No labels means null quality rates. The denominator for recall includes missed positives even when a model abstains.

Optional Jev comparison accepts only previously authorized, externally obtained predictions. There is no API client, key handling or fallback. Append a JSONL path, exact vendor model identifier beginning with jev- or jev. and a threshold to compare.mjs. Each record requires the matching id and digest, model identifier, answer (yes/no/unsure), confidence in [0,1] and reason (scored/truncated/oversize/unavailable). Preserve model revision, question, raw response provenance and data authorization separately. Matching identifiers do not authenticate predictions.

## Decision rule

Adding flags can only preserve or increase absolute false alarms on a fixed sample. Reject deployment if there are no incremental confirmed catches. Report added true and false flags, abstentions, misses, and review cost at the same threshold. For the proposed one-third noise improvement use false flags per true catch, only when both denominators and the baseline noise rate are nonzero. Require at least one additional true catch, no added false alarms on independent evaluation, and a larger replication before any default change. Never use a model response as passing evidence.

## Observed run · 2026-12-27

Rules from Lumi 2e9646b. Repeated Git extraction produced a byte-identical sample. The CPU run used six PyTorch threads and batches of four, with approximately nine minutes elapsed in a shared Linux environment including loading. This is not a latency benchmark. For each PR the model receives the concatenated matching test diffs. Inputs over 16 KiB are excluded first. Exact SDK token budgeting then excludes any diff that would be truncated at the 512-token limit.

| Project | PRs | Rule flags | Oversize | Would truncate | Scored | Raw yes / no / unsure | Highest answer confidence | Added at 0.90 |
| --- | ---: | ---: | ---: | ---: | ---: | --- | ---: | ---: |
| Hono | 100 | 3 | 1 | 57 | 42 | 27 / 14 / 1 | 0.7120 | 0 |
| Fastify | 100 | 1 | 7 | 59 | 34 | 15 / 19 / 0 | 0.7874 | 0 |

All four baseline flags were assertion-count decreases. The separate one-line scan identified 13 pairs across nine Fastify PRs. The scoped study has no independent labels yet. Reviewing only flagged changes would hide misses. The committed predictions contain no source text. Run `node compare.mjs evaluation - laya.jsonl 0.90` or substitute calibration. These outputs have been exposed, so future confirmatory testing needs fresh repositories.

**Decision.** Keep the model disabled. Full-diff coverage was 38% and all 200 cases abstained at this cutoff. No precision, recall or noise improvement can be inferred. Jev was not called. Next, blind-label a focused replacement set with sufficient positive examples and compare against a simple matcher-specific rule before spending more inference time.
