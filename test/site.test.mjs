import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, mkdtempSync, readFileSync, readdirSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {runInNewContext} from 'node:vm';
import {buildSite, BASE, headersFile, render} from '../site/build.mjs';

const out = mkdtempSync(join(tmpdir(), 'lumi-verify-site-'));
test.after(() => rmSync(out, {recursive: true, force: true}));
buildSite(out);
const read = name => readFileSync(join(out, name), 'utf8');

test('emits the expected files', () => {
  const guides = [
    'claude-code-guardrails', 'vitest-mutation-testing', 'stryker-alternative',
    'hono-5636-regression', 'ci-test-integrity'
  ];
  assert.deepEqual(readdirSync(out).sort(), [
    '404.html', '_headers', 'ci-test-integrity', 'claude-code-guardrails',
    'favicon.svg', 'fonts', 'hono-5636-regression', 'index.html',
    'landing-analytics.js', 'llms.txt', 'lumi-logo.svg', 'lumi-tokens.css',
    'sitemap.xml', 'stryker-alternative', 'style.css', 'verify.js',
    'vitest-mutation-testing'
  ]);
  for (const guide of guides) {
    assert.ok(existsSync(join(out, guide, 'index.html')), `${guide} route exists`);
    assert.ok(read(`${guide}/index.html`).includes(`https://runlumi.app/verify/${guide}/`), `${guide} canonical URL`);
  }
  const sitemap = read('sitemap.xml');
  for (const guide of guides) assert.ok(sitemap.includes(`https://runlumi.app/verify/${guide}/`), `${guide} sitemap URL`);
});

test('index is canonical for /verify/ and leaves no placeholders', () => {
  const html = read('index.html');
  assert.match(html, /<link rel="canonical" href="https:\/\/runlumi\.app\/verify\/">/);
  assert.doesNotMatch(html, /\{\{|\}\}/);
  assert.equal((html.match(/<h1[ >]/g) ?? []).length, 1);
  assert.match(html, /<html lang="en">/);
});

test('every root-relative reference sits under the /verify/ base', () => {
  for (const page of ['index.html', '404.html']) {
    const refs = [...read(page).matchAll(/(?:href|src)="(\/[^"]*)"/g)].map(m => m[1]);
    assert.ok(refs.length > 0);
    for (const ref of refs) assert.ok(ref.startsWith(BASE), `${page}: ${ref}`);
  }
});

test('every rendered page loads the shared analytics script and shows its disclosure inside main', () => {
  for (const page of ['index.html', '404.html']) {
    const html = read(page);
    assert.match(html, /<script defer src="\/verify\/landing-analytics\.js"><\/script>/);
    assert.match(html, /<main[\s\S]*class="(?:wrap )?analytics-disclosure"[\s\S]*<\/main>/);
  }
  const analytics = read('landing-analytics.js');
  assert.match(analytics, /G-V8Y0WNBFML/);
  assert.match(analytics, /location\.pathname/);
  assert.doesNotMatch(analytics, /location\.search/);
});

test('analytics sends path-only locations and referrers only on allowed hosts', () => {
  const analytics = read('landing-analytics.js');
  const run = ({hostname = 'runlumi.app', origin = 'https://runlumi.app', pathname = '/verify/', referrer = ''} = {}) => {
    const window = {};
    const appended = [];
    const document = {
      referrer,
      createElement: type => ({type}),
      head: {appendChild: script => appended.push(script)}
    };
    runInNewContext(analytics, {location: {hostname, origin, pathname, search: '?token=private', hash: '#fragment'}, window, document, URL});
    const call = window.dataLayer?.find(args => args[0] === 'config');
    return {config: call?.[2], appended, window};
  };

  const sameOrigin = run({pathname: '/verify/guide', referrer: 'https://runlumi.app/start?token=private#fragment'});
  assert.equal(sameOrigin.config.page_location, 'https://runlumi.app/verify/guide');
  assert.equal(sameOrigin.config.page_referrer, 'https://runlumi.app/start');
  assert.equal(sameOrigin.appended.length, 1);
  assert.equal(sameOrigin.appended[0].src, 'https://www.googletagmanager.com/gtag/js?id=G-V8Y0WNBFML');

  const external = run({referrer: 'https://docs.example/guide?token=private#fragment'});
  assert.equal(external.config.page_referrer, 'https://docs.example/');

  const invalid = run({referrer: 'not a URL'});
  assert.equal(invalid.config.page_referrer, '');

  const blocked = run({hostname: 'staging.runlumi.app'});
  assert.equal(blocked.config, undefined);
  assert.equal(blocked.appended.length, 0);
  assert.equal(blocked.window.dataLayer, undefined);
});

test('CSP allows only reviewed local scripts and the analytics origin, with no inline styles or scripts', () => {
  assert.match(headersFile(), /default-src 'none'; style-src 'self'; font-src 'self'; img-src 'self'/);
  assert.match(headersFile(), /script-src 'self' https:\/\/www\.googletagmanager\.com/);
  assert.match(headersFile(), /connect-src https:\/\/www\.google-analytics\.com/);
  for (const page of ['index.html', '404.html']) {
    const html = read(page);
    const scripts = [...html.matchAll(/<script\b[^>]*>[\s\S]*?<\/script>/g)].map((match) => match[0]);
    const expected = page === 'index.html' ? ['verify.js', 'landing-analytics.js'] : ['landing-analytics.js'];
    assert.deepEqual(scripts, expected.map(name => `<script defer src="/verify/${name}"></script>`));
    assert.doesNotMatch(html, /\sstyle=|<style/i);
  }
});

test('the page does not claim shipped features the repo says are unestablished', () => {
  const html = read('index.html');
  assert.match(html, /Early alpha/);
  assert.match(html, /Not published to npm/);
  assert.match(html, /0\.1\.0-alpha\.9 is a published early advisory prerelease/);
  assert.match(html, /Lumi is not a sandbox/);
  assert.match(html, /reviewed policy, a compatible Vitest project and explicit trust/);
  assert.doesNotMatch(html, /sandbox(ed)? (execution|runner)/i);
  assert.match(html, /No independent adoption or comparative latency result is established. Human review time is unmeasured./);
});

test('unknown template variables fail loudly', () => {
  assert.throws(() => render('{{NOPE}}', {}), /Unknown template variable NOPE/);
});

test('uses the canonical Lumi colour contract and stays light only', () => {
  const tokens = read('lumi-tokens.css');
  const canonical = {
    'lumi-blue': '#006093', 'lumi-blue-hover': '#004f80', 'lumi-blue-active': '#003e6a', 'lumi-blue-soft': '#e4f3fc',
    'civic-navy': '#102a43', ink: '#172033', 'soft-slate': '#5e6677', 'paper-white': '#f4f0e8', 'surface-white': '#ffffff',
    'archive-gray': '#e7eaf0', 'border-subtle': '#e7eaf0', border: '#d9dee8', 'border-strong': '#c8d0de',
    'signal-amber': '#f4a62a', 'amber-soft': '#fff4dc', 'risk-red': '#c2410c', 'red-soft': '#fff1ec',
    'success-green': '#1f7a4d', 'green-soft': '#e9f7ef'
  };
  for (const [name, hex] of Object.entries(canonical)) assert.ok(tokens.includes(`--color-${name}:${hex};`), name);
  assert.match(tokens, /color-scheme:light;/);
  assert.doesNotMatch(read('style.css'), /prefers-color-scheme|#[0-9a-f]{6}\b/i);
  assert.ok(read('index.html').includes('lumi-logo.svg'));
});

const source = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8').replaceAll('\r\n','\n');

test('the pinned quickstart and agent handoff contain read-only commands only', () => {
  const page = read('index.html').replaceAll('\r\n','\n');
  const guide = source('README.md');
  const checkout = page.match(/<code id="checkout">([^<]+)<\/code>/)[1];
  const review = page.match(/<code id="review">([^<]+)<\/code>/)[1];
  const pin = 'bfc61771b151b6999b45f3028a92abed71dc765a';
  assert.equal(checkout, 'git clone https://github.com/RunLumi/lumi-verify.git ../lumi-verify &amp;&amp;\ngit -C ../lumi-verify checkout --detach ' + pin);
  assert.equal(review, 'node ../lumi-verify/bin/lumi-verify.mjs review\nnode ../lumi-verify/bin/lumi-verify.mjs mutate');
  const prompt = page.match(/<p id="agent-prompt">([^<]+)<\/p>/)[1];
  for (const command of review.split('\n')) {
    assert.ok(guide.includes(command));
    assert.ok(prompt.includes(command+' --json'));
  }
  // Review can report zero signals even when a whole test block was removed.
  assert.match(prompt, /input\.base is a full commit SHA/);
  assert.ok(prompt.includes('node ../lumi-verify/bin/lumi-verify.mjs behavior --base BASE --head HEAD --json'));
  assert.match(prompt, /test diff for deletions/);
  assert.match(read('llms.txt'), /deletion-only hunks of modified test files under src\//);
  assert.ok(read('llms.txt').includes(prompt));
  assert.ok(read('llms.txt').includes('/tree/'+pin));
  assert.doesNotMatch(page.split('id="try"')[1].split('</section>')[0], /npm link|init --|--trust-project/);
  assert.doesNotMatch(read('llms.txt'), /--trust-project|--improve/);
});

test('historical replay and synthetic claims match checked-in evidence', () => {
  const html = read('index.html');
  const replay = JSON.parse(source('benchmarks/cases/ho5636/policy.result.json'));
  assert.equal(replay.verdict, 'regression-reproduced');
  assert.equal(replay.repeatedFailures.length, 3);
  assert.equal(replay.runs.filter(run=>run.id.startsWith('head-restored-') && run.failed.length === 1).length, 6);
  assert.equal(replay.runs.find(run=>run.id === 'head').total, 7);
  assert.equal(replay.runs.find(run=>run.id === 'fixed').total, 10);
  assert.equal((html.match(/<span class="fail">/g) ?? []).length, 3);
  assert.match(html, /One historical regression|Historical regression/);
  const {changes} = JSON.parse(source('benchmarks/auto-mutation/stryker.json'));
  for (const key of ['before','after']) {
    const killed = changes.filter(c=>c[key] === 'Killed').length;
    assert.ok(html.includes(killed+'/'+changes.length+' detected'));
  }
  const runs = source('benchmarks/auto-mutation/runs.jsonl').trim().split('\n').map(row => JSON.parse(row));
  assert.equal(runs.length, 7);
  assert.equal(runs.reduce((sum,r)=>sum+r.before.survived,0),15);
  assert.equal(runs.reduce((sum,r)=>sum+(r.independentAdoption?.before ?? r.before).survived,0),11);
  assert.match(html,/synthetic faults.+four of 15 surviving mutations/);
});

test('fragment navigation, copy controls and drawing references resolve uniquely', () => {
  const html = read('index.html');
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map(m => m[1]);
  assert.equal(ids.length, new Set(ids).size);
  for (const m of html.matchAll(/(?:href="#|url\(#|data-copy="|aria-controls=")([\w-]+)/g)) {
    assert.ok(ids.includes(m[1]), m[1]);
  }
});
