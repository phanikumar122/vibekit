import { createHash, randomUUID } from 'node:crypto';
import * as fs from 'node:fs/promises';
import path from 'node:path';
import { sourceNames, sourceFile, validateName } from './sources.js';

type Entry = { name: string; text: string };
type Snapshot = { id: string; label: string; createdAt: string; entries: Entry[]; skipped: number };
const digest = (text: string) => createHash('sha256').update(text).digest('hex');
async function directory(root: string) {
  let dir = root;
  for (const part of ['.vibekit', 'checkpoints']) {
    dir = path.join(dir, part);
    await fs.mkdir(dir, { recursive: true });
    const st = await fs.lstat(dir);
    if (!st.isDirectory() || st.isSymbolicLink()) throw new Error('Use a local checkpoint folder.');
  }
  return dir;
}
function summary({ id, label, createdAt, entries, skipped }: Snapshot) {
  return { id, label, createdAt, count: entries.length, skipped };
}
async function persist(root: string, label: string, entries: Entry[], skipped = 0) {
  const id = Date.now() + '-' + randomUUID();
  const s = { id, label, entries, skipped, createdAt: new Date().toISOString() };
  const dir = await directory(root);
  const tmp = path.join(dir, id + '.tmp');
  await fs.writeFile(tmp, JSON.stringify(s), { flag: 'wx', mode: 0o600 });
  await fs.rename(tmp, path.join(dir, id + '.json'));
  return summary(s);
}
export async function checkpoint(root: string, label: string) {
  if (!label.trim() || label.length > 100)
    throw new Error('Name this checkpoint in 1–100 characters.');
  const entries: Entry[] = [];
  let bytes = 0,
    skipped = 0;
  for (const name of await sourceNames(root)) {
    const text = await sourceFile(root, name).catch(() => null);
    if (text === null) {
      skipped++;
      continue;
    }
    bytes += Buffer.byteLength(text);
    if (bytes > 32 * 1024 * 1024)
      throw new Error('Source exceeds 32 MiB. Select a smaller project.');
    entries.push({ name, text });
  }
  if (!entries.length) throw new Error('No supported sources to save.');
  return persist(root, label.trim(), entries, skipped);
}
const valid = /^\d{13}-[a-f0-9-]{36}$/;
async function read(root: string, id: string): Promise<Snapshot> {
  if (!valid.test(id)) throw new Error('Select a checkpoint.');
  const file = path.join(await directory(root), id + '.json');
  if (!(await fs.lstat(file)).isFile()) throw new Error('Invalid checkpoint.');
  const s: Snapshot = JSON.parse(await fs.readFile(file, 'utf8'));
  if (s.id !== id || !Array.isArray(s.entries)) throw new Error('Invalid checkpoint.');
  return s;
}
export async function checkpoints(root: string) {
  const result = [];
  const names = await fs.readdir(await directory(root));
  for (const file of names.sort().reverse()) {
    if (!file.endsWith('.json') || !valid.test(file.slice(0, -5))) continue;
    result.push(summary(await read(root, file.slice(0, -5))));
  }
  return result;
}
async function current(root: string, name: string) {
  validateName(name);
  try {
    return await sourceFile(root, name);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}
export async function compare(root: string, id: string) {
  const s = await read(root, id);
  const changes = [];
  for (const { name, text } of s.entries) {
    try {
      const now = await current(root, name);
      if (now !== text) changes.push({ name, status: now === null ? 'missing' : 'modified' });
    } catch {
      changes.push({ name, status: 'unavailable' });
    }
  }
  return { ...summary(s), changes };
}
export async function preview(root: string, id: string, name: string) {
  const entry = (await read(root, id)).entries.find((e) => e.name === name);
  if (!entry) throw new Error('File missing from checkpoint.');
  const before = await current(root, name);
  return {
    name,
    before,
    after: entry.text,
    revision: digest(JSON.stringify([id, name, before, entry.text])),
  };
}
export async function restore(
  root: string,
  id: string,
  name: string,
  revision: string,
  confirmed: boolean,
) {
  const p = await preview(root, id, name);
  if (confirmed !== true || revision !== p.revision || p.before === p.after)
    throw new Error('Review the latest preview and confirm the restore.');
  const backup =
    p.before === null
      ? null
      : await persist(root, 'Before restoring ' + name, [{ name, text: p.before }]);
  const file = path.join(root, name);
  const tmp = path.join(path.dirname(file), '.' + randomUUID() + '.tmp');
  const mode = p.before === null ? 0o644 : (await fs.lstat(file)).mode;
  await fs.writeFile(tmp, p.after, { flag: 'wx', mode });
  try {
    if ((await current(root, name)) !== p.before) throw new Error('File changed. Preview again.');
    if (p.before === null) await fs.link(tmp, file);
    else await fs.rename(tmp, file);
  } finally {
    await fs.unlink(tmp).catch(() => {});
  }
  return { name, backup };
}
