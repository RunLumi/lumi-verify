export const guides = [
  {
    slug: 'claude-code-guardrails',
    filename: 'claude-code-guardrails.html',
    kicker: 'AI agent test guardrails',
    title: 'AI coding agent test guardrails for Claude Code, Codex, and Cursor',
    description: 'A read-only test integrity workflow for Claude Code, Codex CLI, Cursor, and other coding agents. Find deleted or weakened tests in Git diffs with Lumi Verify.',
    lead: 'A prompt cannot guarantee that an agent keeps meaningful tests. Lumi reviews the finished Git diff, surfaces test-integrity signals, and gives the developer one focused next check.'
  },
  {
    slug: 'vitest-mutation-testing',
    filename: 'vitest-mutation-testing.html',
    kicker: 'JavaScript and Vitest mutation testing',
    title: 'Vitest mutation testing for JavaScript and TypeScript changes',
    description: 'Learn how mutation testing finds weak Vitest assertions, how Lumi Verify scopes experiments to changed code, and what its experimental TypeScript support covers.',
    lead: 'Line coverage says code ran. Mutation testing asks whether the test suite would notice a small, deliberate fault. Lumi explores that question on supported Node and Vitest projects.'
  },
  {
    slug: 'stryker-alternative',
    filename: 'stryker-alternative.html',
    kicker: 'Mutation tools compared',
    title: 'Looking for a Stryker alternative? Where Lumi Verify fits',
    description: 'Compare Lumi Verify and StrykerJS for JavaScript mutation testing, changed-code review, CI reports, setup, and evidence. No unsupported speed or superiority claims.',
    lead: 'Lumi Verify is not a replacement mutation engine for StrykerJS. It can run a bounded built-in experiment or use a trusted Stryker workflow, then keep the result tied to the change under review.'
  },
  {
    slug: 'hono-5636-regression',
    filename: 'hono-5636-regression.html',
    kicker: 'Historical regression · Hono #5636',
    title: 'False-green CI: how deleted tests hid the Hono #5636 regression',
    description: 'A reproducible Hono #5636 case shows why passing CI can miss deleted-test regressions. See the behavioral replay evidence and its limits.',
    lead: 'Hono #5636 is a retrospective example of green CI after tests were removed. Replaying the deleted checks exposed three broken behaviors that the remaining suite did not catch.'
  },
  {
    slug: 'ci-test-integrity',
    filename: 'ci-test-integrity.html',
    kicker: 'Pull request and merge request checks',
    title: 'PR test integrity in GitHub Actions and GitLab CI',
    description: 'Add an advisory test integrity review to pull requests. Lumi Verify summarizes changed tests, coverage gaps, and one next check without posting comment spam.',
    lead: 'Put test-integrity signals where changes are reviewed. The published GitHub Action writes an advisory job summary; a maintained GitLab CI template is not available yet.'
  }
];
