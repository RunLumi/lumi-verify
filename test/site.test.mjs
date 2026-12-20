import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, readdirSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {runInNewContext} from 'node:vm';
import {buildSite, BASE, headersFile, render} from '../site/build.mjs';

const out = mkdtempSync(join(tmpdir(), 'lumi-verify-site-'));
test.after(() => rmSync(out, {recursive: true, force: true}));
buildSite(out);
const read = name => readFileSync(join(out, name), 'utf8');

test('emits the expected files', () => {
  assert.deepEqual(readdirSync(out).sort(), ['404.html', '_headers', 'favicon.svg', 'fonts', 'index.html', 'landing-analytics.js', 'lumi-logo.svg', 'lumi-tokens.css', 'style.css']);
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

test('the CSP allows only the external analytics script, with no inline styles or scripts', () => {
  assert.match(headersFile(), /default-src 'none'; style-src 'self'; font-src 'self'; img-src 'self'/);
  assert.match(headersFile(), /script-src 'self' https:\/\/www\.googletagmanager\.com/);
  assert.match(headersFile(), /connect-src https:\/\/www\.google-analytics\.com/);
  for (const page of ['index.html', '404.html']) {
    const html = read(page);
    const scripts = [...html.matchAll(/<script\b[^>]*>[\s\S]*?<\/script>/g)].map((match) => match[0]);
    assert.deepEqual(scripts, ['<script defer src="/verify/landing-analytics.js"></script>']);
    assert.doesNotMatch(html, /\sstyle=|<style/i);
  }
});

test('the page does not claim shipped features the repo says are unestablished', () => {
  const html = read('index.html');
  assert.match(html, /Early alpha/);
  assert.match(html, /Not published to npm/);
  assert.match(html, /0\.1\.0-alpha\.9 is a published early advisory prerelease/);
  assert.match(html, /Seven Lumi PRs reported/);
  assert.match(html, /no incremental defect confirmed/i);
  assert.doesNotMatch(html, /sandbox(ed)? (execution|runner)/i);
  const landing = readFileSync(new URL('../landing/src/pages/index.astro', import.meta.url), 'utf8');
  assert.match(landing, /v0\.1\.0-alpha\.9 is a published early advisory prerelease/);
  assert.match(landing, /No independent adoption or comparative latency result is established. Human review time is unmeasured./);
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

test('both quickstarts match the read-only README workflow', () => {
  const source = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
  const normalize = text => text.replaceAll('\r\n', '\n');
  const guide = normalize(source('README.md'));
  const commands = guide.split('## First review\n')[1].split('```sh\n')[1].split('\n```')[0];
  assert.match(commands, /checkout --detach [a-f0-9]{40}\nnode ..\/lumi-verify\/bin\/lumi-verify.mjs review$/);
  for (const page of [read('index.html'), source('landing/src/pages/index.astro')].map(normalize)) {
    assert.ok(page.includes('<code>' + commands + '</code>'));
    assert.match(page, /id="agents"/);
    assert.ok(page.includes('node ../lumi-verify/bin/lumi-verify.mjs review --json'));
    assert.doesNotMatch(page.split('id="try"')[1].split('<\/section>')[0], /npm link|init --/);
  }
});
