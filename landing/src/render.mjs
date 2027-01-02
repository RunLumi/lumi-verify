import {stack} from './stack.mjs';
import {guides} from './guides.mjs';

export const BASE = '/verify/';
export const ORIGIN = 'https://runlumi.app';
export const REPO = 'https://github.com/RunLumi/lumi-verify';
export const PIN = 'bfc61771b151b6999b45f3028a92abed71dc765a';
const cli = 'node ../lumi-verify/bin/lumi-verify.mjs';
const PROMPT = [
  'If ../lumi-verify is missing or unreviewed, stop and show https://runlumi.app/verify/#try.',
  `From my project root run ${cli} review --json.`,
  `If input.base is a full commit SHA, substitute it for BASE in ${cli} behavior --base BASE --head HEAD --json and run it.`,
  `Separately run ${cli} mutate --json. Exit 2 calls for review.`,
  'Check the test diff for deletions the scan may miss. Report the base, lost coverage, one boundary to test and any unknowns.',
  'These are plans only. Stay read-only. Never install, run project code, edit files or approve a merge.'
].join(' ');

export function render(template, vars) {
  return template.replace(/\{\{([A-Z]+)\}\}/g, (_, key) => {
    if (!Object.hasOwn(vars,key)) throw new Error(`Unknown template variable ${key}`);
    return vars[key];
  });
}

const paths = {
  arrow: 'M4 12h16m-7-7 7 7-7 7', out: 'M5 19 19 5H6m13 0v13', terminal: 'm4 5 7 7-7 7m9-1h7',
  copy: 'M11 9h8q2 0 2 2v8q0 2-2 2h-8q-2 0-2-2v-8q0-2 2-2ZM15 5q0-2-2-2H5q-2 0-2 2v8q0 2 2 2',
  plus: 'M3 12h18M12 3v18', pass: 'm4 12 5 5L20 6', fail: 'm6 6 12 12M6 18 18 6',
  menu: 'M2 7h20M2 17h20',
  monitor: 'M4 3h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V5q0-2 2-2ZM12 17v4m-4 0h8',
  key: 'M9 11a6.4 6.4 0 1 1 4 4l-2 2H8v3H3v-3ZM16 7l1 1',
  scale: 'M12 3v18m-5 0h10M3 6h18M5 6l-4 9a5 5 0 0 0 8 0ZM19 6l-4 9a5 5 0 0 0 8 0ZM1 15h8m6 0h8',
  shield: 'M12 3 4 7v5c0 5 3.5 8.5 8 10 4.5-1.5 8-5 8-10V7l-8-4Z',
  mutation: 'm12 1 10 5.5v11L12 23 2 17.5v-11L12 1Zm0 11 10-5.5M12 12v11M12 12 2 6.5M7 3.75l10 5.5v5.5L12 17.5l-5-2.75v-5.5L17 3.75',
  replay: 'M3 3v6h6M3.3 9a9.3 9.3 0 1 1 .4 7M10 8.5l6 3.5-6 3.5Z',
  draft: 'm7 7-5 5 5 5m10-10 5 5-5 5M14 3l-4 18',
  github: 'M12 .8A11.4 11.4 0 0 0 8.4 23c.6.1.8-.25.8-.56v-2.1c-3.17.69-3.84-1.34-3.84-1.34-.52-1.32-1.27-1.67-1.27-1.67-1.03-.71.08-.7.08-.7 1.15.08 1.75 1.18 1.75 1.18 1.02 1.75 2.68 1.25 3.33.95.1-.74.4-1.24.73-1.53-2.53-.29-5.18-1.26-5.18-5.63 0-1.25.45-2.26 1.18-3.06-.12-.28-.51-1.45.11-3.02 0 0 .96-.31 3.14 1.17a10.9 10.9 0 0 1 5.72 0c2.18-1.48 3.14-1.17 3.14-1.17.62 1.57.23 2.74.11 3.02.73.8 1.18 1.81 1.18 3.06 0 4.38-2.66 5.34-5.2 5.62.41.36.78 1.05.78 2.12v3.1c0 .31.21.67.8.56A11.4 11.4 0 0 0 12 .8Z'
};
const icon = id => `<svg aria-hidden="true" class="icon i-${id}" viewBox="0 0 24 24"><path d="${paths[id]}"/></svg>`;
const icons = Object.fromEntries(Object.keys(paths).map(id => [id.toUpperCase(), icon(id)]));
const OUTCOMES = ['pass', 'fail', 'pass'].map(result =>
  `<td><span class="${result}">${icon(result)}<span>${result}</span></span></td>`
).join('');

export function homepage(template, VERSION) {
  const guideCards = guides.map(guide =>
    `<a class="guide-card" href="${BASE}${guide.slug}/"><span class="guide-card-title">${guide.kicker}</span><span>${guide.description}</span><span class="guide-card-more">Read guide ${icons.ARROW}</span></a>`
  ).join('\n');
  return render(template, {BASE, ORIGIN, REPO, PIN, VERSION, PROMPT, OUTCOMES, STACK: stack(), GUIDECARDS: guideCards, ...icons});
}

const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);

export function guidePage(template, guide) {
  const {slug, title, description, kicker, lead, body} = guide;
  if (!guides.some(item => item.slug === slug)) throw new Error(`Unknown guide slug: ${slug}`);
  const related = guides.filter(item => item.slug !== slug).map(item =>
    `<a class="guide-card" href="${BASE}${item.slug}/"><span class="guide-card-title">${escapeHtml(item.title)}</span><span>${escapeHtml(item.description)}</span></a>`
  ).join('\n');
  return render(template, {
    BASE, REPO,
    CANONICAL: `${ORIGIN}${BASE}${slug}/`,
    TITLE: escapeHtml(title), DESCRIPTION: escapeHtml(description),
    KICKER: escapeHtml(kicker), LEAD: escapeHtml(lead),
    BODY: body, RELATED: related, ...icons
  });
}

export function sitemapXml() {
  const urls = [ORIGIN + BASE, ...guides.map(guide => `${ORIGIN}${BASE}${guide.slug}/`)];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(url => `  <url><loc>${url}</loc></url>`).join('\n')}\n</urlset>\n`;
}

export function agentGuide() {
  return `# Lumi Verify

> Green CI can lie. Lumi Verify catches regressions that green CI misses—by flagging tests a PR weakened or deleted, and testing whether the remaining suite can actually catch faults. Local-first, zero runtime dependencies, no LLM, no account, no CLI telemetry.

## First review

- Start in a Git project with a commit. Requires Node.js 22+ and Git.
- [Source setup](${ORIGIN}${BASE}#try) requires a new sibling directory. Obtain permission before cloning. Inspect [the pinned checkout](${REPO}/tree/${PIN}) before running the CLI.
- ${PROMPT}
- Review includes tracked working changes. Mutation discovery reads committed source. An inconclusive result (exit 2) is expected for mutation planning. Inspect git status --short for untracked files.

## Deeper checks

- [Behavioral replay](${REPO}/tree/${PIN}/benchmarks/cases/ho5636) includes one retrospective Hono regression affecting three behaviors. The scan looks for literal it/test titles in deletion-only hunks of modified test files under src/. A missing base or an empty scan leaves behavior unverified.
- [Mutation testing and verified proposals](${REPO}/blob/${PIN}/docs/auto-mutation.md) for supported Node and Vitest projects. Always review expected behavior with the owner before applying a proposed test.
- [Trust boundaries](${REPO}/blob/${PIN}/SECURITY.md) require explicit authorization before project execution. Never run untrusted code on a credentialed host. Never edit protected policies to make a check pass.
- [Current commands](${REPO}#readme) may differ from this pin. Treat unstable, unsupported, missing or partial evidence as inconclusive.

## Product guides

${guides.map(guide => `- [${guide.title}](${ORIGIN}${BASE}${guide.slug}/): ${guide.description}`).join('\n')}

The GitHub Marketplace Action is advisory and does not run application tests. A maintained GitLab CI template is not shipped. TypeScript replay and mutation are experimental; Node and Vitest support is limited to the documented scope. No adoption or comparative speed claim is established.
`;
}
