import { walkSourceFiles } from '@vibekit/project-analyzer';
import * as fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

export const git = async (root: string, ...args: string[]) =>
  (
    await promisify(execFile)('git', args, {
      cwd: root,
      windowsHide: true,
      maxBuffer: 8 * 1024 * 1024,
      timeout: 15000,
    })
  ).stdout;
export const relative = (root: string, file: string) =>
  path.relative(root, file).replaceAll('\\', '/');
export function validateName(name: string) {
  if (
    !name ||
    name.includes('\\') ||
    name.includes(':') ||
    name
      .split('/')
      .some((p) => !p || p.startsWith('.') || ['node_modules', 'dist', 'build'].includes(p)) ||
    !/\.(?:[cm]?[jt]sx?|json|css|scss|less|vue|svelte|html)$/i.test(name) ||
    /^(?:(?:package|npm-shrinkwrap)-lock|credentials?|secrets?)\.json$/i.test(path.basename(name))
  )
    throw new Error('Choose a supported project source file.');
}
export async function sourceNames(root: string) {
  const files = (await walkSourceFiles(root, 2000))
    .map((file) => relative(root, file))
    .filter((name) => {
      try {
        validateName(name);
        return true;
      } catch {
        return false;
      }
    });
  // Exclude project-local ignored files, even when an entire directory is ignored.
  const ignored = await git(
    root,
    'ls-files',
    '-z',
    '--others',
    '--ignored',
    '--exclude-standard',
    '--directory',
    '--',
    '.',
  ).catch(() => null);
  if (ignored === null) return files;
  const set = new Set(ignored.split('\0'));
  return files.filter(
    (file) =>
      !set.has(file) &&
      !file.split('/').some((_, i) => set.has(file.split('/').slice(0, i).join('/') + '/')),
  );
}
export async function sourceFile(root: string, name: string) {
  validateName(name);
  let current = root;
  for (const part of name.split('/')) {
    current = path.join(current, part);
    const stat = await fs.lstat(current);
    if (stat.isSymbolicLink()) throw new Error('Linked files are excluded.');
    if (current === path.join(root, name) && (!stat.isFile() || stat.size > 512 * 1024))
      throw new Error('Only text files up to 512 KiB are supported.');
  }
  const bytes = await fs.readFile(current);
  const content = bytes.toString('utf8');
  if (content.includes('\0') || !Buffer.from(content).equals(bytes))
    throw new Error('Binary sources are excluded.');
  return content;
}
export function terms(text: string) {
  return [
    ...new Set(
      text
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .toLowerCase()
        .match(/[\p{L}\d]{3,}/gu) ?? [],
    ),
  ]
    .filter(
      (t) =>
        ![
          'and',
          'the',
          'with',
          'for',
          'from',
          'this',
          'that',
          'add',
          'fix',
          'new',
          'use',
          'file',
          'into',
          'update',
          'function',
        ].includes(t),
    )
    .slice(0, 25);
}
export const estimate = (text: string) => Math.ceil(Buffer.byteLength(text, 'utf8') / 4);
export async function buildContext(
  root: string,
  request: string,
  budget = 3000,
  selected?: string[],
) {
  if (!Number.isInteger(budget) || budget < 250 || budget > 20000)
    throw new Error('Choose a budget from 250 to 20,000 tokens.');
  if (!request.trim() || request.length > 4000)
    throw new Error('Describe the task in 1–4,000 characters.');
  const names = await sourceNames(root),
    keys = terms(request);
  if (selected && (!Array.isArray(selected) || selected.some((f) => !names.includes(f))))
    throw new Error('Refresh the source list and select project files.');
  const rows = names
    .map((name) => ({
      name,
      score: keys.filter((t) => name.toLowerCase().includes(t)).length * 8,
      imports: [] as string[],
      text: '',
    }))
    .sort((a, b) => b.score - a.score);
  const lookup = new Map(rows.map((row) => [row.name.replace(/\.[^.]+$/, ''), row]));
  let skipped = 0;
  const pool = [...rows];
  for (let i = 0; i < pool.length; i += 12)
    await Promise.all(
      pool.slice(i, i + 12).map(async (row) => {
        try {
          const source = await sourceFile(root, row.name);
          const lower = source.slice(0, 24000).toLowerCase();
          row.score += keys.filter((k) => lower.includes(k)).length;
          const start =
            keys
              .map((t) => lower.indexOf(t))
              .filter((i) => i >= 0)
              .sort((a, b) => a - b)[0] ?? 0;
          row.text = source.slice(Math.max(0, start - 400), Math.max(0, start - 400) + 5000);
          for (const m of source.matchAll(
            /(?:from\s*|import\s*|require\(\s*)['"](\.[^'"]+)['"]/g,
          )) {
            const base = path.posix
              .join(path.posix.dirname(row.name), m[1]!)
              .replace(/\.[cm]?[jt]sx?$/, '');
            const target = lookup.get(base) ?? lookup.get(base + '/index');
            if (target && !row.imports.includes(target.name)) row.imports.push(target.name);
          }
        } catch {
          skipped++;
        }
      }),
    );
  const ranked = rows.filter((r) => r.text).sort((a, b) => b.score - a.score);
  const links = new Set(
    ranked
      .slice(0, 4)
      .filter((r) => r.score > 0)
      .flatMap((r) => r.imports),
  );
  for (const row of ranked) if (links.has(row.name)) row.score += 3;
  ranked.sort((a, b) => b.score - a.score);
  const chosen = selected ?? ranked.slice(0, 5).map((r) => r.name);
  let text = '# Task\n' + request.trim() + '\n';
  if (estimate(text) > budget) throw new Error('Increase the context budget to fit the task.');
  const included: string[] = [];
  for (const row of ranked.filter((r) => chosen.includes(r.name))) {
    const prefix = '\n## ' + row.name + ' (excerpt)\n';
    const room = budget * 4 - Buffer.byteLength(text + prefix);
    if (room < 80) break;
    let excerpt = row.text.slice(0, room);
    while (Buffer.byteLength(excerpt) > room)
      excerpt = excerpt.slice(0, Math.floor(excerpt.length * 0.9));
    text += prefix + excerpt;
    included.push(row.name);
  }
  return {
    text,
    tokens: estimate(text),
    budget,
    skipped,
    included,
    omitted: chosen.filter((f) => !included.includes(f)),
    files: ranked.map(({ name, score, imports }) => ({ name, score, imports })),
  };
}
