// Uses the existing optional Playwright install. Serve only local assets under
// the deployed content policy, never submit a pageview or execute a checkout.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {BASE, buildSite, headersFile} from '../site/build.mjs';

const runtime = createRequire(new URL('../integrations/runtime/package.json', import.meta.url));
const {chromium} = runtime('playwright');
const out = mkdtempSync(join(tmpdir(),'verify-landing-'));
const origin = 'https://preview.invalid';
const csp = headersFile().match(/Content-Security-Policy: (.*)/)[1];
const problems = [];
let browser;
try {
  buildSite(out);
  browser = await chromium.launch({executablePath: process.env.LUMI_CHROMIUM});
  const context = await browser.newContext({reducedMotion:'reduce',permissions:['clipboard-read','clipboard-write']});
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    const name = url.pathname.slice(BASE.length) || 'index.html';
    if (url.origin !== origin || !url.pathname.startsWith(BASE) || !/^(?:fonts\/)?[\w-]+\.[\w]+$/.test(name)) {
      problems.push('Unexpected request ' + url.href);
      return route.abort();
    }
    return route.fulfill({path:join(out,name), headers:{'Content-Security-Policy':csp}});
  });
  await context.addInitScript({path:runtime.resolve('axe-core/axe.min.js')});
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  page.on('pageerror', error => problems.push(error.message));
  page.on('console', msg => { if (msg.type()==='error') problems.push(msg.text()); });
  await page.goto(origin+BASE);
  const text = selector => page.locator(selector).textContent();
  for (const width of [320,375,390,730,768,1024,1280,1440]) {
    await page.setViewportSize({width,height:840});
    await page.evaluate(()=>document.fonts.ready);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    if (![390,1440].includes(width)) continue;
    const issues = await page.evaluate(async () => (await window.axe.run()).violations.map(v=>[v.id,v.nodes.map(n=>n.target)]));
    assert.deepEqual(issues,[], 'axe at '+width+'px '+JSON.stringify(issues));
    if (width === 390) {
      await page.click('.menu');
      assert.equal(await page.locator('nav').isVisible(),true);
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('nav').isVisible(),false);
    }
    for (const button of await page.locator('[data-copy]').all()) {
      await button.click();
      await page.waitForFunction(()=>document.getElementById('notice').textContent.endsWith('copied'));
      const expected = await text('#'+await button.getAttribute('data-copy'));
      await page.waitForFunction(async value=>await navigator.clipboard.readText() === value,expected);
    }
    await page.click('[data-stage="0"]');
    assert.equal(await page.locator('.result:visible').count(),2);
    assert.match(await text('#diagnosis'),/survives/);
    await page.click('#advance');
    assert.equal(await page.locator('.result:visible').count(),3);
    assert.match(await text('.miss'),/false/);
    await page.click('#compare');
    assert.equal(await text('#comparator'),'>=');
    assert.equal(await page.locator('.miss').count(),0);
    await page.click('#advance');
    assert.match(await text('#diagnosis'),/fails on the mutant/);
    assert.equal(await page.locator('.miss').count(),1);
    await page.click('#advance');
    assert.equal(await page.locator('.result:visible').count(),2);
    await page.click('details:last-child summary');
    assert.equal(await page.locator('details:last-child p').first().isVisible(),true);
    await page.click('details:last-child summary');
  }
  await page.evaluate(() => Object.defineProperty(navigator,'clipboard',{value:undefined}));
  await page.click('.secondary');
  assert.equal(await page.evaluate(()=>String(getSelection())),await text('#agent-prompt'));
  await page.goto(origin+BASE+'llms.txt');
  assert.match(await text('body'),/mutate --json/);
  await page.goto(origin+BASE+'404.html');
  await page.click('.primary');
  assert.equal(page.url(),origin+BASE);
  assert.deepEqual(problems,[]);
  console.log('Landing passed viewport, axe, CSP, navigation, clipboard and mutation demo checks.');
} finally {
  await browser?.close();
  rmSync(out,{recursive:true,force:true});
}
