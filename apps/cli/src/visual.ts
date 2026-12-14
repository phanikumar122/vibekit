import { chromium } from 'playwright-core';
import { PNG } from 'pngjs';
import * as fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';

export async function visual(root: string, address: string, baseline: boolean) {
  const url = new URL(address);
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  )
    throw new Error('Choose a local app URL.');
  const dir = path.join(
    root,
    '.vibekit',
    'visual',
    createHash('sha256').update(url.href).digest('hex').slice(0, 16),
  );
  await fs.mkdir(dir, { recursive: true });
  const browser = await chromium.launch(
    process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' },
  );
  const results = [];
  try {
    for (const viewport of [
      { width: 390, height: 844 },
      { width: 1440, height: 900 },
    ]) {
      const page = await browser.newPage({ viewport, reducedMotion: 'reduce' });
      const response = await page.goto(url.href, { waitUntil: 'networkidle', timeout: 20000 });
      if (!response?.ok()) throw new Error('Page did not load successfully.');
      await page.evaluate('document.fonts.ready');
      const file = path.join(dir, String(viewport.width));
      const image = await page.screenshot({ animations: 'disabled', caret: 'hide' });
      await page.close();
      if (baseline) {
        await fs.writeFile(file + '-baseline.png', image);
        results.push({ ...viewport, changed: 0 });
        continue;
      }
      const expected = PNG.sync.read(
        await fs.readFile(file + '-baseline.png').catch(() => {
          throw new Error('Capture a baseline first with --baseline.');
        }),
      );
      const actual = PNG.sync.read(image);
      if (expected.width !== actual.width || expected.height !== actual.height)
        throw new Error('Screen size changed. Review and capture a new baseline.');
      const diff = new PNG(viewport);
      let changed = 0;
      for (let i = 0; i < actual.data.length; i += 4) {
        const different = [0, 1, 2, 3].some(
          (offset) => actual.data[i + offset] !== expected.data[i + offset],
        );
        if (different) changed++;
        diff.data.set(different ? [255, 40, 98, 255] : [...actual.data.subarray(i, i + 3), 64], i);
      }
      await fs.writeFile(file + '-current.png', image);
      await fs.writeFile(file + '-diff.png', PNG.sync.write(diff));
      results.push({ ...viewport, changed });
    }
    return { dir, baseline, results };
  } finally {
    await browser.close();
  }
}
