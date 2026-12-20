# Compile corrections into guardrails

The project-local [skill](../integrations/skills/lumi-guardrail/SKILL.md) helps
an agent turn a human correction into a reproducible check. Prefer a type or
schema, then a focused lint diagnostic, then a behavioral check. Reserve prose
for judgment calls. Installation adds instructions only. No model runs inside Lumi.

## From draft to evidence

1. The author records the requirement owner and a valid control. Put proposed
   manifests under `.lumi/drafts/pending-review/` in this envelope, replacing
   the empty object with the proposed manifest.

   ```json
   {"status":"unreviewed","reviewer":"PENDING_HUMAN_REVIEW","draft":{}}
   ```

   The wrapper lacks the required top-level version and check fields. It cannot
   serve directly as a runnable manifest. Directory names and reviewer strings
   provide no access control. Keep trusted policy storage outside agent control.

2. An independent reviewer checks the requirement, assertions, commands and
   sibling scripts. After review, the reviewer extracts only the draft object
   into a separate evaluation directory outside both checkouts. For a regression
   proposal, record the actual requirementReviewer and keep the sibling test
   beside the extracted JSON. Require explicit trust before execution. Use
   a secret-free restricted disposable worker for untrusted code.
3. Compare the intended failure on the buggy revision with a pass on the fix.
   Inspect the assertion or counterexample. Setup errors leave the result
   inconclusive. See the [CLI examples](../README.md#coding-agent-feedback).
4. The human policy owner decides whether to promote the reviewed files through
   the project's protected review process. Lumi has no promotion command.
   Only use independently maintained policies for gate enforcement. A successful
   run cannot establish reviewer identity or requirement quality.
