import { it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { buildContext, saveMemory, empty, resume, diagnose, git } from './index.js';
let root: string;
beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'daily-'));
  await fs.writeFile(path.join(root, 'cart.ts'), "import './total.js'; export const cart=1;");
  await fs.writeFile(path.join(root, 'total.ts'), 'const total=42;'.repeat(200));
});
afterEach(() => fs.rm(root, { force: true, recursive: true }));
it('restores project notes and prevents stale replacement', async () => {
  await saveMemory(root, { ...empty, rules: 'Keep the checkout flow', tasks: 'Write tests' });
  await expect(saveMemory(root, empty)).rejects.toThrow('another session');
  expect((await resume(root)).text).toContain('Write tests');
});
it('ranks imports, honors selection and excludes ignored files', async () => {
  await git(root, 'init', '-q');
  await fs.writeFile(path.join(root, '.gitignore'), 'local.ts');
  await fs.writeFile(path.join(root, 'local.ts'), 'cart');
  const packet = await buildContext(root, 'cart', 250);
  expect(packet.files[0]).toMatchObject({ name: 'cart.ts', imports: ['total.ts'] });
  expect(packet.files).toHaveLength(2);
  expect(packet.tokens).toBeLessThanOrEqual(250);
  expect((await buildContext(root, 'cart', 300, ['total.ts'])).included).toEqual(['total.ts']);
});
it('links errors to matching files', async () => {
  const d = await diagnose(root, 'TS2322 in cart.ts');
  expect(d.title).toContain('Type');
  expect(d.files).toEqual(['cart.ts']);
});
