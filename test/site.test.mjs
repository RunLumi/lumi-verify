import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, readdirSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {buildSite, BASE, headersFile, render} from '../site/build.mjs';

const out = mkdtempSync(join(tmpdir(), 'lumi-verify-site-'));
test.after(() => rmSync(out, {recursive: true, force: true}));
buildSite(out);
const read = name => readFileSync(join(out, name), 'utf8');

test('emits the expected files', () => {
  assert.deepEqual(readdirSync(out).sort(), ['404.html', '_headers', 'favicon.svg', 'index.html', 'style.css']);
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

test('the CSP allows no inline code, so no inline styles or scripts', () => {
  assert.match(headersFile(), /default-src 'none'; style-src 'self'; img-src 'self'/);
  for (const page of ['index.html', '404.html']) {
    const html = read(page);
    assert.doesNotMatch(html, /<script|\sstyle=|<style/i);
  }
});

test('the page does not claim shipped features the repo says are unestablished', () => {
  const html = read('index.html');
  assert.match(html, /Early alpha/);
  assert.match(html, /Not published to npm/);
  assert.doesNotMatch(html, /sandbox(ed)? (execution|runner)/i);
});

test('unknown template variables fail loudly', () => {
  assert.throws(() => render('{{NOPE}}', {}), /Unknown template variable NOPE/);
});
