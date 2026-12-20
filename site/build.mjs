import {cpSync, mkdirSync, readFileSync, rmSync, writeFileSync, copyFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

export const BASE = '/verify/';
export const ORIGIN = 'https://runlumi.app';
export const REPO = 'https://github.com/RunLumi/lumi-verify';

const here = dirname(fileURLToPath(import.meta.url));
const headers = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Content-Security-Policy': "default-src 'none'; style-src 'self'; font-src 'self'; img-src 'self' https://www.google-analytics.com https://www.googletagmanager.com; script-src 'self' https://www.googletagmanager.com; connect-src https://www.google-analytics.com https://region1.google-analytics.com; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
};

export function headersFile() {
  return BASE + '*\n' + Object.entries(headers).map(([k, v]) => `  ${k}: ${v}\n`).join('');
}

export function render(template, vars) {
  return template.replace(/\{\{([A-Z]+)\}\}/g, (_, key) => {
    if (!(key in vars)) throw new Error(`Unknown template variable ${key}`);
    return vars[key];
  });
}

export function buildSite(outDir = resolve(here, '..', 'dist')) {
  const {version} = JSON.parse(readFileSync(join(here, '..', 'package.json'), 'utf8'));
  const vars = {BASE, ORIGIN, REPO, VERSION: version};
  rmSync(outDir, {recursive: true, force: true});
  mkdirSync(outDir, {recursive: true});
  for (const page of ['index.html', '404.html']) {
    writeFileSync(join(outDir, page), render(readFileSync(join(here, page), 'utf8'), vars));
  }
  for (const asset of ['style.css', 'lumi-tokens.css', 'lumi-logo.svg', 'favicon.svg']) copyFileSync(join(here, asset), join(outDir, asset));
  copyFileSync(join(here, '..', 'landing', 'public', 'landing-analytics.js'), join(outDir, 'landing-analytics.js'));
  cpSync(join(here, 'fonts'), join(outDir, 'fonts'), {recursive: true});
  writeFileSync(join(outDir, '_headers'), headersFile());
  return outDir;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  console.log(`Built Lumi Verify site into ${buildSite()}`);
}
