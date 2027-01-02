import {cpSync, mkdirSync, readFileSync, rmSync, writeFileSync, copyFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

import {BASE, ORIGIN, REPO, render, homepage, agentGuide, guidePage, sitemapXml} from '../landing/src/render.mjs';
import {guides} from '../landing/src/guides.mjs';
export {BASE, ORIGIN, REPO, render};

const here = dirname(fileURLToPath(import.meta.url));
const headers = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Content-Security-Policy': "default-src 'none'; style-src 'self'; font-src 'self'; img-src 'self' https://www.google-analytics.com https://www.googletagmanager.com; script-src 'self' https://www.googletagmanager.com; connect-src https://www.google-analytics.com https://region1.google-analytics.com https://analytics.google.com https://*.analytics.google.com; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
};

export function headersFile() {
  return BASE + '*\n' + Object.entries(headers).map(([k, v]) => `  ${k}: ${v}\n`).join('');
}

export function buildSite(outDir = resolve(here, '..', 'dist')) {
  const {version} = JSON.parse(readFileSync(join(here, '..', 'package.json'), 'utf8'));
  const vars = {BASE, ORIGIN, REPO, VERSION: version};
  rmSync(outDir, {recursive: true, force: true});
  mkdirSync(outDir, {recursive: true});
  const template = readFileSync(join(here, '..', 'landing', 'src', 'index.html'), 'utf8');
  writeFileSync(join(outDir, 'index.html'), homepage(template, version));
  writeFileSync(join(outDir, 'llms.txt'), agentGuide());
  const guideTemplate = readFileSync(join(here, '..', 'landing', 'src', 'guide-shell.html'), 'utf8');
  for (const guide of guides) {
    const body = readFileSync(join(here, '..', 'landing', 'src', 'guide-content', guide.filename), 'utf8');
    const dir = join(outDir, guide.slug);
    mkdirSync(dir, {recursive: true});
    writeFileSync(join(dir, 'index.html'), guidePage(guideTemplate, {...guide, body}));
  }
  writeFileSync(join(outDir, 'sitemap.xml'), sitemapXml());
  writeFileSync(join(outDir, '404.html'), render(readFileSync(join(here, '404.html'), 'utf8'), vars));
  const assets = join(here, '..', 'landing', 'public');
  for (const file of ['style.css', 'lumi-tokens.css', 'lumi-logo.svg', 'favicon.svg', 'verify.js', 'landing-analytics.js']) {
    copyFileSync(join(assets, file), join(outDir, file));
  }
  cpSync(join(assets, 'fonts'), join(outDir, 'fonts'), {recursive: true});
  writeFileSync(join(outDir, '_headers'), headersFile());
  return outDir;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  console.log(`Built Lumi Verify site into ${buildSite()}`);
}
