import * as fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { analyzeProject } from '@vibekit/project-analyzer';
import { detectChanges, listReports, readReport, summarizeReport } from '@vibekit/vibeshield';
import { getPromptHistory } from '@vibekit/prompt-engine';
import { git, relative } from './sources.js';

export interface Memory {
  rules: string;
  decisions: string;
  tasks: string;
  notes: string;
  revision: string;
  stack?: string[];
}
export const empty: Memory = { rules: '', decisions: '', tasks: '', notes: '', revision: '' };
export async function memory(root: string): Promise<Memory> {
  try {
    const raw = JSON.parse(await fs.readFile(path.join(root, '.vibekit', 'memory.json'), 'utf8'));
    if (Object.keys(empty).some((k) => typeof raw?.[k] !== 'string'))
      throw new Error('Cannot read project memory.');
    return raw;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return { ...empty };
    throw e;
  }
}
export async function saveMemory(root: string, data: Memory) {
  const dir = path.join(root, '.vibekit');
  await fs.mkdir(dir, { recursive: true });
  const lock = path.join(dir, 'memory.lock');
  try {
    await fs.mkdir(lock);
  } catch {
    throw new Error('Memory is busy. Try saving again.');
  }
  try {
    const prev = await memory(root);
    if (data.revision !== prev.revision)
      throw new Error('Memory changed in another session. Copy your edits and reload.');
    const next = { ...empty };
    for (const k of ['rules', 'decisions', 'tasks', 'notes'] as const) {
      if (typeof data[k] !== 'string' || data[k].length > 8000)
        throw new Error('Each section can contain up to 8,000 characters.');
      next[k] = data[k].trim();
    }
    next.revision = randomUUID();
    next.stack = (await analyzeProject(root)).context.stack;
    const tmp = path.join(dir, next.revision + '.tmp');
    await fs.writeFile(tmp, JSON.stringify(next, null, 2), { flag: 'wx' });
    await fs.rename(tmp, path.join(dir, 'memory.json'));
    return next;
  } finally {
    await fs.rmdir(lock);
  }
}
export function instructions(m: Memory) {
  return [m.rules && '## Project rules\n' + m.rules, m.decisions && '## Decisions\n' + m.decisions]
    .filter(Boolean)
    .join('\n\n');
}
export async function latestReport(root: string) {
  for (const name of (await listReports(root)).slice(0, 20)) {
    try {
      return await readReport(root, name);
    } catch {
      /* skip incomplete reports */
    }
  }
}
export async function resume(root: string) {
  const [m, { context }, changes, report, history, branch, commits] = await Promise.all([
    memory(root),
    analyzeProject(root),
    detectChanges(root),
    latestReport(root),
    getPromptHistory(root).catch(() => []),
    git(root, 'branch', '--show-current').catch(() => ''),
    git(root, 'log', '-3', '--format=%h %s', '--', '.').catch(() => ''),
  ]);
  const files = [
    ...changes.added,
    ...changes.modified,
    ...changes.deleted,
    ...changes.renamed.map((r) => r.to),
  ];
  const last = report ? summarizeReport(report) : undefined;
  const failed = report?.checks.filter((c) => ['error', 'failed'].includes(c.status)) ?? [];
  const stack = context.stack.join(', ');
  const stale = Boolean(m.stack && stack !== m.stack.join(', '));
  const guide = [
    '# ' + context.name,
    'Stack · ' + stack,
    context.testCommands.length ? 'Checks · ' + context.testCommands.join(', ') : '',
    instructions(m),
  ]
    .filter(Boolean)
    .join('\n\n');
  const text = [
    guide,
    'Branch · ' + (branch.trim() || 'Unavailable or detached'),
    changes.available
      ? files.length + ' local changes\n' + files.slice(0, 20).join('\n')
      : 'Git unavailable',
    commits && '## Recent commits\n' + commits.trim(),
    history[0] && '## Last request\n' + history[0].original.slice(0, 1200),
    last &&
      '## Last validation\n' +
        last.createdAt +
        ' · ' +
        last.status +
        ' · ' +
        last.passed +
        '/' +
        last.checks +
        ' passed\n' +
        failed.map((c) => c.name + ' failed').join('\n'),
    m.notes && '## Handoff\n' + m.notes,
    m.tasks && '## Next steps\n' + m.tasks,
  ]
    .filter(Boolean)
    .join('\n\n');
  return {
    memory: m,
    stale,
    stack,
    guide,
    branch: branch.trim(),
    changes: files.length,
    git: changes.available,
    failed,
    last,
    text,
  };
}
const diagnoses: [RegExp, string, string][] = [
  [
    /cannot read propert|is not a function|undefined is not/i,
    'Unexpected value at runtime',
    'Trace the first application frame. Check the value and its loading state before access.',
  ],
  [
    /cannot find module|module not found|ERR_MODULE_NOT_FOUND/i,
    'Unresolved module',
    'Check the import path, capitalization, package manifest and workspace build order.',
  ],
  [
    /TS\d{4}|not assignable to type/i,
    'Type mismatch or invalid TypeScript',
    'Inspect the first compiler diagnostic and compare the expected contract with the actual value.',
  ],
  [
    /EADDRINUSE/i,
    'Port already in use',
    'Choose a different development port or stop your previous development server.',
  ],
  [
    /assertion|expected.*received/i,
    'A test expectation failed',
    'Compare actual and expected values. Reproduce with the smallest failing fixture.',
  ],
  [
    /SyntaxError|unexpected token/i,
    'Parse error',
    'Inspect the reported line and the preceding delimiter or import.',
  ],
];
export async function diagnose(root: string, log: string) {
  if (!log.trim() || log.length > 20000)
    throw new Error('Paste up to 20,000 characters of error output.');
  const match = diagnoses.find(([r]) => r.test(log));
  const { context } = await analyzeProject(root);
  const normalized = log.replaceAll('\\', '/');
  const files = context.files
    .map((f) => relative(root, f))
    .filter((f) => normalized.includes(f) || normalized.includes(path.basename(f)))
    .slice(0, 8);
  const title = match?.[1] ?? 'Unclassified failure';
  const hint =
    match?.[2] ?? 'Start at the earliest error, reproduce it and identify the failing operation.';
  const text = [
    '# Debug ' + title,
    log.trim(),
    files.length ? 'Inspect these possible matches first\n' + files.join('\n') : '',
    hint,
    'Verify the cause before changing code. Make a focused correction, add a regression test and rerun the failing check.',
    context.testCommands.join(', '),
  ]
    .filter(Boolean)
    .join('\n\n');
  return { title, hint, files, text, confidence: match ? 'Pattern match' : 'Needs investigation' };
}
