import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';

test(
  'Pages dashboard works under the repository path without a backend',
  { timeout: 90000 },
  async (t) => {
    const browser = await chromium.launch(
      process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' },
    );
    t.after(() => browser.close());
    const page = await browser.newPage({
      viewport: { width: 1366, height: 880 },
      reducedMotion: 'reduce',
    });
    page.setDefaultTimeout(10000);
    const errors = [];
    const live = process.env.VIBEKIT_PAGES_URL;
    const base = live || 'https://example.test/vibekit/';
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('response', (r) => {
      if (!r.ok() && r.status() !== 304) errors.push(r.url());
    });
    await page.route('**/*', async (route) => {
      const url = route.request().url();
      const file = url.slice(base.length) || 'index.html';
      if (!url.startsWith(base) || !/^(client\/)?[\w.-]+\.(js|html|svg|css|woff2)$/.test(file)) {
        errors.push(url);
        return route.abort();
      }
      if (live) return route.continue();
      return route.fulfill({ path: 'apps/web/dist/pages/' + file });
    });
    const fits = async () =>
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        page.url(),
      );
    const go = async (key) => {
      if (await page.locator('#sidebar').evaluate((e) => e.inert)) await page.click('#toggle');
      await page.click('nav a[href="#' + key + '"]');
      await page.waitForSelector('nav a[aria-current][href="#' + key + '"]', { state: 'attached' });
      await page.waitForSelector('main h1');
      await fits();
    };
    await page.goto(base);
    await page.waitForSelector('html[data-pages] .metrics');
    assert.match(await page.innerText('h1'), /demo-app/);
    await page.click('[data-layer="0"] text');
    assert.match(await page.innerText('#results'), /pages\/index.tsx/);
    await page.keyboard.press('Escape');
    await page.click('#browse');
    await page.waitForSelector('#results');
    await page.keyboard.press('Escape');
    await page.click('.intro a[href="#prompt"]');
    await page.waitForSelector('#composer');
    assert.equal(await page.locator('nav .local-only').count(), 5);
    await go('daily');
    await page.fill('#rules', 'Keep the layout responsive');
    await page.click('#memory button[type=submit]');
    await page
      .locator('#brief pre')
      .getByText(/Keep the layout responsive/)
      .waitFor();
    await go('prompt');
    await page.fill('#original', 'Improve the dashboard navigation');
    await page.keyboard.press('Control+Enter');
    const [file] = await Promise.all([page.waitForEvent('download'), page.click('#download')]);
    assert.match(await readFile(await file.path(), 'utf8'), /Keep the layout responsive/);
    await page.reload();
    await page.click('.entry');
    assert.match(await page.inputValue('#original'), /dashboard navigation/);
    await page.setViewportSize({ width: 360, height: 800 });
    await fits();
    await go('context');
    await page.fill('#request', 'Update Dashboard in index.tsx');
    await page.click('#builder button');
    await page.waitForSelector('#packet pre');
    assert.match(await page.innerText('#packet pre'), /function Dashboard/);
    await page.uncheck('input[value="pages/index.tsx"]');
    await page.click('#builder button');
    await page.waitForFunction(
      () => !document.querySelector('#packet pre').textContent.includes('function Dashboard'),
    );
    await fits();
    await go('fix');
    await page.fill('#log', 'TypeError: Cannot read properties of undefined at pages/index.tsx:6');
    await page.click('#diagnosis button');
    assert.match(await page.innerText('#diagnosed pre'), /index.tsx/);
    await go('design');
    await page.waitForSelector('#findings details');
    await fits();
    await go('components');
    assert.match(await page.innerText('#symbols'), /Dashboard/);
    await go('integrations');
    await page.waitForSelector('#mcp');
    for (const key of ['shield', 'reports', 'changes', 'checkpoints', 'playground']) {
      await go(key);
      assert.match(await page.innerText('main'), /Available in the local dashboard/);
    }
    await page.click('#theme');
    await go('overview');
    await page.waitForSelector('html[data-theme=light] .metrics');
    await fits();
    assert.deepEqual(errors, []);
  },
);
