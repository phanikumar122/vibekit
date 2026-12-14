import { it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {
  git,
  review,
  components,
  checkpoint,
  checkpoints,
  compare,
  preview,
  restore,
} from './index.js';
let root: string;
const write = (name: string, text: string) => fs.writeFile(path.join(root, name), text);
beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'review-'));
  await write('Cart.tsx', 'export function Cart() {return null}');
  await write('package.json', '{}');
});
afterEach(() => fs.rm(root, { recursive: true, force: true }));
it('distinguishes scope hints from Git facts and drafts release notes', async () => {
  await git(root, 'init', '-q');
  const r = await review(root, 'Fix cart totals');
  expect(r.rows.find((x) => x.file === 'Cart.tsx')).toMatchObject({
    attention: false,
    status: 'added',
  });
  expect(r.ship).toContain('dependency');
  expect(r.ship).toContain('Fix cart totals');
  expect(await components(root)).toEqual([
    { name: 'Cart', file: 'Cart.tsx', line: 1, kind: 'Component candidate' },
  ]);
});
it('requires confirmation, rejects stale edits and saves a recovery copy', async () => {
  const { id } = await checkpoint(root, 'start');
  await write('Cart.tsx', 'edit');
  const p = await preview(root, id, 'Cart.tsx');
  await expect(restore(root, id, p.name, p.revision, false)).rejects.toThrow();
  await write('Cart.tsx', 'new edit');
  await expect(restore(root, id, p.name, p.revision, true)).rejects.toThrow();
  await write('package.json', '{"name":"new"}');
  const result = await restore(root, id, p.name, (await preview(root, id, p.name)).revision, true);
  expect((await preview(root, result.backup!.id, p.name)).after).toBe('new edit');
  expect((await compare(root, id)).changes).toEqual([{ name: 'package.json', status: 'modified' }]);
  expect(await checkpoints(root)).toHaveLength(2);
});
it('restores an individually deleted file and leaves additions alone', async () => {
  const { id } = await checkpoint(root, 'base');
  await fs.unlink(path.join(root, 'Cart.tsx'));
  await write('add.ts', 'new');
  const p = await preview(root, id, 'Cart.tsx');
  expect(p.before).toBeNull();
  await restore(root, id, p.name, p.revision, true);
  expect(await fs.readFile(path.join(root, 'add.ts'), 'utf8')).toBe('new');
  expect((await compare(root, id)).changes).toHaveLength(0);
});
