import { promises as fs } from 'node:fs';
import * as path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { PromptInput } from './index.js';

export interface PromptHistoryEntry {
  original: string;
  improved: string;
  score: number;
  category?: string;
  detailLevel?: PromptInput['detailLevel'];
  constraints?: string[];
  provider?: string;
  createdAt: string;
}

export async function getPromptHistory(root: string): Promise<PromptHistoryEntry[]> {
  try {
    const entries = JSON.parse(
      await fs.readFile(path.join(root, '.vibekit', 'prompt-history.json'), 'utf8'),
    );
    if (
      !Array.isArray(entries) ||
      entries.some(
        (e) =>
          typeof e?.original !== 'string' ||
          typeof e.improved !== 'string' ||
          typeof e.score !== 'number',
      )
    )
      throw new Error('Invalid prompt history.');
    return entries.slice(0, 50);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw new Error('Could not read prompt history. Check .vibekit/prompt-history.json.');
  }
}

export async function appendPromptHistory(root: string, entry: PromptHistoryEntry): Promise<void> {
  const dir = path.join(root, '.vibekit');
  await fs.mkdir(dir, { recursive: true });
  const file = path.join(dir, 'prompt-history.json');
  const tmp = file + '.' + randomUUID() + '.tmp';
  // CLI and web can write to the same history. Lock the read/modify/rename sequence.
  const lock = file + '.lock';
  for (let i = 0; ; i++) {
    try {
      await fs.mkdir(lock);
      break;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'EEXIST' || i >= 100)
        throw new Error('Prompt history is busy. Try again.');
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
  }
  try {
    const entries = await getPromptHistory(root);
    entries.unshift(entry);
    await fs.writeFile(tmp, JSON.stringify(entries.slice(0, 50), null, 2), { flag: 'wx' });
    await fs.rename(tmp, file);
  } finally {
    await fs.unlink(tmp).catch(() => {});
    await fs.rmdir(lock);
  }
}
