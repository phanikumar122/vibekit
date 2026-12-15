import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { startServer } from './dist/server.js';

test('dashboard workflows on desktop and mobile', { timeout: 60000 }, async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'vibekit-ui-'));
  t.after(() => rm(root, { recursive: true, force: true, maxRetries: 3 }));
  await writeFile(
    join(root, 'package.json'),
    JSON.stringify({
      scripts: {
        test: 'node -e "setTimeout(()=>console.log(12345),1000)"',
        lint: 'node -e "process.exit(1)"',
      },
      dependencies: { react: '18', typescript: '5' },
    }),
  );
  await writeFile(join(root, 'theme.css'), ':root {--color-primary:#037ae3;} p {color:#ccc;}');
  const other = await mkdtemp(join(tmpdir(), 'other-'));
  t.after(() => rm(other, { recursive: true, force: true }));
  const server = await startServer({ port: 0, root, projects: [other], host: '127.0.0.1' });
  t.after(() => server.close());
  const browser = await chromium.launch(
    process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' },
  );
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: { width: 1366, height: 880 },
    reducedMotion: 'reduce',
  });
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => {
    if (!r.ok() && r.status() !== 304) errors.push(r.url());
  });
  const checkWidth = async () =>
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
    );
  const download = async (selector) => {
    const [file] = await Promise.all([page.waitForEvent('download'), page.click(selector)]);
    return readFile(await file.path(), 'utf8');
  };
  await page.goto('http://127.0.0.1:' + server.address().port);
  await page.click('#scan');
  await page.locator('#toast').getByText('Project refreshed').waitFor();
  await page.locator('[data-layer="1"] text').hover();
  assert.equal(
    await page
      .locator('.metric.highlight')
      .textContent()
      .then((s) => s.includes('Technologies')),
    true,
  );
  await page.click('[data-layer="1"] text');
  assert.equal(await page.innerText('#dialog-title'), 'Technologies');
  await page.keyboard.press('Escape');
  await page.locator('.metric:first-child').focus();
  await page.waitForSelector('[data-layer="0"].highlight');
  await page.keyboard.press('Enter');
  await page.fill('#filter', 'theme');
  assert.equal(await page.locator('#results .line').count(), 1);
  await page.keyboard.press('Escape');
  await page.waitForSelector('dialog[open]', { state: 'hidden' });
  await page.keyboard.press('Control+k');
  await page.fill('#filter', 'prompt');
  await page.keyboard.press('Enter');
  await page.fill('#original', 'Fix the <header> on narrow screens');
  await page.selectOption('#category', 'bug-fix');
  await page.selectOption('#detailLevel', 'detailed');
  await page.fill('#constraints', 'Keep existing navigation');
  await page
    .locator('#score')
    .getByText(/\d+\/100/)
    .waitFor();
  await page.keyboard.press('Control+Enter');
  await page.waitForSelector('#download');
  const markdown = await download('#download');
  assert.match(markdown, /Implementation plan/);
  assert.match(markdown, /Keep existing navigation/);
  assert.match(markdown, /<header>/);
  await page.click('#clear');
  await page.fill('#search', 'narrow');
  await page.click('.entry');
  assert.equal(await page.inputValue('#category'), 'bug-fix');
  assert.equal(await page.inputValue('#detailLevel'), 'detailed');
  await page.click('#theme');
  await page.reload();
  await page.waitForSelector('html[data-theme=light] #composer');
  await page.setViewportSize({ width: 360, height: 800 });
  await checkWidth();
  async function go(key) {
    await page.click('#toggle');
    await page.click('nav a[href="#' + key + '"]');
  }
  await go('design');
  await page.selectOption('#severity', 'review');
  assert.equal(await page.locator('#findings details').count(), 1);
  assert.match(await download('#download'), /--color-primary: #037ae3/);
  await writeFile(join(root, 'more.css'), '.p {color:#bbb;}');
  await page.click('#rescan');
  await page.locator('#findings details').nth(1).waitFor();
  await checkWidth();
  await go('shield');
  await page.uncheck('[value=lint]');
  await page.click('#run');
  await page.getByText('Running test', { exact: true }).waitFor();
  await go('overview');
  await page.waitForSelector('.metrics');
  await checkWidth();
  await page.click('[data-layer="2"] text');
  assert.equal(await page.innerText('#dialog-title'), 'Design tokens');
  await page.keyboard.press('Escape');
  await page.click('[data-layer="3"] text');
  await page.click('#run-result a');
  await page.click('#detail details:first-of-type summary');
  assert.match(await page.locator('#detail pre').innerText(), /12345/);
  const report = JSON.parse(await download('#export'));
  assert.deepEqual(
    report.checks.map((c) => c.status),
    ['passed'],
  );
  await checkWidth();
  await go('reports');
  await page.waitForSelector('#runs .run');
  assert.equal(await page.locator('#runs .run').count(), 1);
  await checkWidth();
  await go('daily');
  await page.fill('#rules', 'Use tokens');
  await page.click('#memory button[type=submit]');
  await page.getByText('Project memory saved').waitFor();
  assert.match(await download('[data-export="AGENTS.md"]'), /Use tokens/);
  await go('context');
  await page.fill('#request', 'theme');
  await page.click('#builder button');
  await page.waitForSelector('#packet pre');
  assert.match(await page.innerText('#packet pre'), /theme.css/);
  await checkWidth();
  await go('fix');
  await page.fill('#log', 'TypeError: Cannot read properties of undefined');
  await page.click('#diagnosis button');
  await page.waitForSelector('#diagnosed pre');
  await writeFile(join(root, 'Nav.tsx'), 'export function Nav() {return null}');
  execFileSync('git', ['init', '-q'], { cwd: root, windowsHide: true });
  await go('changes');
  await page.waitForSelector('#draft pre');
  assert.match(await download('#draft .saveText'), /Nav.tsx/);
  await checkWidth();
  await go('components');
  await page.fill('#symbol', 'Nav');
  await page.getByText('Nav', { exact: true }).waitFor();
  await checkWidth();
  await go('checkpoints');
  await page.fill('#label', 'Save navigation');
  await page.click('#snapshot button');
  await page.waitForSelector('[data-compare]');
  await writeFile(join(root, 'Nav.tsx'), 'changed');
  await page.click('[data-compare]');
  await page.click('[data-preview]');
  await page.click('#restore');
  await page.waitForSelector('[data-compare="1"]');
  assert.match(await readFile(join(root, 'Nav.tsx'), 'utf8'), /function Nav/);
  await checkWidth();
  execFileSync('git', ['remote', 'add', 'origin', 'git@github.com:example/demo.git'], {
    cwd: root,
    windowsHide: true,
  });
  await writeFile(join(root, 'server.ts'), "app.get('/api/health', handler)");
  await go('playground');
  await page.selectOption('#route', '0');
  await page.click('#http button');
  await page.waitForSelector('#response pre');
  assert.equal(JSON.parse(await page.innerText('#response pre')).ok, true);
  await checkWidth();
  await go('integrations');
  await page.fill('#base', 'main');
  await page.fill('#head', 'feature/cart');
  await page.fill('#pr-title', 'Cart & total');
  const link = new URL(await page.getAttribute('#compare-link', 'href'));
  assert.equal(link.pathname, '/example/demo/compare/main...feature%2Fcart');
  assert.equal(link.searchParams.get('title'), 'Cart & total');
  await checkWidth();
  await page.click('#project');
  await page.click('dialog a:last-of-type');
  await page.waitForSelector('.metrics');
  await go('daily');
  assert.equal(await page.inputValue('#rules'), '');
  assert.deepEqual(errors, []);
});

test(
  'visual comparison detects deliberate changes at both viewport sizes',
  { timeout: 60000 },
  async (t) => {
    const { createServer } = await import('node:http');
    const { visual } = await import('../cli/dist/visual.js');
    const root = await mkdtemp(join(tmpdir(), 'visual-test-'));
    t.after(() => rm(root, { force: true, recursive: true, maxRetries: 3 }));
    let background = 'white';
    const server = createServer((_, res) => {
      res.setHeader('Content-Type', 'text/html');
      res.end('<body style="background:' + background + '">');
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    t.after(() => server.close());
    const url = 'http://127.0.0.1:' + server.address().port;
    await visual(root, url, true);
    assert.deepEqual(
      (await visual(root, url, false)).results.map((r) => r.changed),
      [0, 0],
    );
    background = 'black';
    assert.deepEqual(
      (await visual(root, url, false)).results.map((r) => r.changed),
      [390 * 844, 1440 * 900],
    );
  },
);

test('Visual Inspector selects an element, generates a prompt and exits', async (t) => {
  const browser = await chromium.launch(
    process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' },
  );
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  await page.setContent('<button id="cart" style="padding:13px;border-radius:7px">Cart</button>');
  await page.addScriptTag({ path: 'extensions/chrome/inspect.js' });
  await page.click('#cart');
  const prompt = await page.getByLabel('UI prompt').inputValue();
  assert.match(prompt, /button#cart/);
  assert.match(prompt, /padding: 13px/);
  assert.match(prompt, /border-radius: 7px/);
  await page.keyboard.press('Escape');
  assert.equal(await page.getByLabel('UI prompt').count(), 0);
});
