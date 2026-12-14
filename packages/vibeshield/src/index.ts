import { exec, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { promises as fs } from 'node:fs';
import { randomUUID } from 'node:crypto';
import * as path from 'node:path';
import type { ChangeSet, ShieldReport, CheckResult } from '@vibekit/shared-types';

const execP: (
  command: string,
  options: { cwd: string; timeout: number; maxBuffer: number; windowsHide: boolean },
) => Promise<{ stdout: string; stderr: string }> = promisify(exec);
const execFileP = promisify(execFile);

/**
 * VibeShield — validate changes and protect existing behavior.
 *
 * Change detection uses Git metadata only. VibeShield never discards or resets
 * user changes, and it never runs arbitrary commands without an explicit,
 * authorized execution path (see `runCheck`).
 */

export interface ShieldOptions {
  cwd: string;
  changedOnly?: boolean;
  allowExecution?: boolean;
  timeoutMs?: number;
}

/** Detect the current Git change set. Falls back to a disabled mode without Git. */
export async function detectChanges(cwd: string): Promise<ChangeSet> {
  const noChangeSet: ChangeSet = {
    modified: [],
    added: [],
    deleted: [],
    renamed: [],
    dependencyChanges: false,
    available: false,
    message: 'Git is not available or this directory is not a Git repository.',
  };

  try {
    // NUL delimiters preserve spaces, newlines, Unicode and literal " -> " in names.
    // Porcelain paths are relative to the repo, even when running in a subdirectory.
    const { stdout } = await execFileP(
      'git',
      [
        'status',
        '--porcelain=v1',
        '-z',
        '--untracked-files=all',
        '--',
        '.',
        ':(exclude).vibekit/**',
      ],
      { cwd, windowsHide: true, maxBuffer: 8 * 1024 * 1024 },
    );
    const records = stdout.split('\0');
    const modified: string[] = [];
    const added: string[] = [];
    const deleted: string[] = [];
    const renamed: ChangeSet['renamed'] = [];

    for (let i = 0; i < records.length; i++) {
      const record = records[i];
      if (!record) continue;
      const code = record.slice(0, 2);
      const file = record.slice(3);
      if (/[RC]/.test(code)) {
        const from = records[++i];
        if (code.includes('R') && from) renamed.push({ from, to: file });
        else added.push(file);
      } else if (code.includes('D')) deleted.push(file);
      else if (/[A?]/.test(code)) added.push(file);
      else modified.push(file);
    }

    const depFiles = [
      'package.json',
      'package-lock.json',
      'pnpm-lock.yaml',
      'yarn.lock',
      'bun.lock',
      'bun.lockb',
      'npm-shrinkwrap.json',
    ];
    const dependencyChanges = [
      ...modified,
      ...added,
      ...deleted,
      ...renamed.flatMap((r) => [r.from, r.to]),
    ].some((f) => depFiles.includes(path.basename(f)));

    return {
      modified,
      added,
      deleted,
      renamed,
      dependencyChanges,
      available: true,
      message: 'Detected changes via git status --porcelain.',
    };
  } catch {
    return noChangeSet;
  }
}

/** Discover available check commands from a package manifest. */
export function discoverChecks(
  pkg: Record<string, unknown>,
): Array<{ name: string; command: string }> {
  const scripts = pkg['scripts'];
  const checks: Array<{ name: string; command: string }> = [];
  if (scripts && typeof scripts === 'object') {
    const s = scripts as Record<string, string>;
    const order = ['typecheck', 'lint', 'test', 'test:unit', 'test:integration', 'build'];
    for (const name of order) {
      if (typeof s[name] === 'string' && s[name]?.trim())
        checks.push({ name, command: `npm run ${name}` });
    }
  }
  return checks;
}
/**
 * Select tests conservatively based on changed files.
 * Transparent heuristic: if unsure, returns the full suite.
 */
export function selectTests(changeSet: ChangeSet, testFiles: string[]): string[] {
  const changedNames = new Set(
    [...changeSet.modified, ...changeSet.added].map((f) => path.basename(f)),
  );
  const selected = testFiles.filter((tf) => {
    const base = path.basename(tf);
    for (const name of changedNames) {
      // e.g. `Button.tsx` matches `Button.test.tsx`
      if (base.includes(name.replace(/\.[jt]sx?$/, ''))) return true;
    }
    return false;
  });
  return selected.length ? selected : testFiles;
}

export interface RunCheckOptions {
  cwd: string;
  timeoutMs?: number;
}
/**
 * Run a single check command through a shell.
 *
 * Commands are trusted project scripts discovered from package.json and running
 * them is an explicit, authorized action. Running through a shell is required
 * on Windows where `npm`, `npx`, and other Node-shipped CLIs are `.cmd` shims.
 * The command string is never derived from untrusted AI output; callers must
 * authorize the specific scripts they run.
 */
export async function runCheck(
  name: string,
  command: string,
  options: RunCheckOptions,
): Promise<CheckResult> {
  const started = Date.now();
  if (!command.trim()) {
    return {
      name,
      command,
      status: 'error',
      exitCode: null,
      durationMs: 0,
      outputPreview: 'Empty command.',
    };
  }
  try {
    const res = await execP(command, {
      cwd: options.cwd,
      timeout: options.timeoutMs ?? 120000,
      maxBuffer: 8 * 1024 * 1024,
      windowsHide: true,
    });
    const preview = outputPreview(res);
    return {
      name,
      command,
      status: 'passed',
      exitCode: 0,
      durationMs: Date.now() - started,
      outputPreview: preview,
    };
  } catch (err) {
    const e = err as { code?: string | number; stdout?: string; stderr?: string; killed?: boolean };
    const exitCode = typeof e.code === 'number' ? e.code : null;
    const preview = outputPreview(e, String(err));
    return {
      name,
      command,
      status: exitCode === null ? 'error' : 'failed',
      exitCode,
      notes: e.killed ? 'Check exceeded its time or output limit.' : undefined,
      durationMs: Date.now() - started,
      outputPreview: preview,
    };
  }
}
/** Render a human-readable VibeShield report. */
export function formatReport(report: ShieldReport): string {
  const lines: string[] = [];
  lines.push('VIBESHIELD REPORT');
  lines.push('-----------------');
  lines.push(`Created: ${report.createdAt}`);
  lines.push('');
  lines.push('Change:');
  if (!report.changeSet.available) {
    lines.push(`  (reduced mode) ${report.changeSet.message}`);
  } else {
    if (report.changeSet.modified.length)
      lines.push(`  Modified: ${report.changeSet.modified.join(', ')}`);
    if (report.changeSet.added.length) lines.push(`  Added: ${report.changeSet.added.join(', ')}`);
    if (report.changeSet.deleted.length)
      lines.push(`  Deleted: ${report.changeSet.deleted.join(', ')}`);
    if (report.changeSet.dependencyChanges) lines.push('  Dependencies changed.');
    for (const rename of report.changeSet.renamed)
      lines.push('  Renamed: ' + rename.from + ' -> ' + rename.to);
    if (!hasChanges(report.changeSet)) lines.push('  No changes detected.');
  }
  lines.push('');
  lines.push('Checks:');
  for (const c of report.checks) {
    lines.push(`  - ${c.name}: ${c.status.toUpperCase()}`);
    if (c.notes) lines.push(`      note: ${c.notes}`);
    if (c.outputPreview) lines.push(`      ${c.outputPreview.slice(0, 120).replace(/\n/g, ' ')}`);
  }
  lines.push('');
  if (report.potentialConcerns.length) {
    lines.push('Potential concerns:');
    for (const c of report.potentialConcerns) lines.push(`  - ${c}`);
    lines.push('');
  }
  if (report.nextActions.length) {
    lines.push('Next actions:');
    for (const a of report.nextActions) lines.push(`  - ${a}`);
  }
  return lines.join('\n');
}

function outputPreview(result: { stdout?: string; stderr?: string }, fallback = '(no output)') {
  const text = [result.stdout, result.stderr].filter(Boolean).join('\n').trim();
  return text.length > 8000
    ? text.slice(0, 1500) + '\n… [truncated] …\n' + text.slice(-6400)
    : text || fallback;
}

export function hasChanges(set: ChangeSet): boolean {
  return Boolean(
    set.added.length || set.deleted.length || set.modified.length || set.renamed.length,
  );
}

export async function inspectShield(cwd: string) {
  const changeSet = await detectChanges(cwd);
  let checks: ReturnType<typeof discoverChecks> = [];
  try {
    checks = discoverChecks(JSON.parse(await fs.readFile(path.join(cwd, 'package.json'), 'utf8')));
  } catch {
    /* A manifest is optional. */
  }
  return { changeSet, checks };
}

export type ShieldPlan = Awaited<ReturnType<typeof inspectShield>>;
export interface Progress {
  plan: ShieldPlan;
  current: string | null;
  completed: CheckResult[];
}

export class InvalidSelection extends Error {}

export async function runShield(
  options: ShieldOptions & {
    selected?: string[];
    onProgress?: (progress: Progress) => void;
  },
) {
  const { cwd, selected, onProgress } = options;
  const plan = await inspectShield(cwd);
  if (selected) {
    const filtered = plan.checks.filter((c) => selected.includes(c.name));
    if (!filtered.length || filtered.length !== selected.length)
      throw new InvalidSelection('Choose one or more available checks.');
    plan.checks = filtered;
  }
  const { changeSet, checks } = plan;
  const report: ShieldReport = {
    id: 'shield_' + randomUUID(),
    createdAt: new Date().toISOString(),
    checks: [],
    changeSet,
    potentialConcerns: [],
    nextActions: [],
  };
  if (options.changedOnly && changeSet.available && !hasChanges(changeSet)) {
    report.nextActions.push('No changes detected. Checks were skipped.');
  } else if (!checks.length) {
    report.potentialConcerns.push('No supported scripts found in package.json.');
    report.nextActions.push('Add a test, lint or typecheck script to enable checks.');
  } else {
    if (!options.allowExecution)
      throw new Error('Running project scripts requires explicit authorization.');
    if (options.changedOnly && !changeSet.available)
      report.potentialConcerns.push(
        'Git unavailable. Running the selected checks without filtering.',
      );
    for (const check of checks) {
      onProgress?.({ plan, current: check.name, completed: [...report.checks] });
      const result = await runCheck(check.name, check.command, options);
      report.checks.push(result);
      if (result.status === 'failed' || result.status === 'error') {
        report.potentialConcerns.push(
          check.name +
            ' ' +
            result.status +
            (result.exitCode === null ? '' : ' (exit ' + result.exitCode + ')') +
            '.',
        );
        report.nextActions.push('Review the ' + check.name + ' output before shipping.');
      }
    }
  }
  onProgress?.({ plan, current: null, completed: report.checks });
  const dir = path.join(cwd, '.vibekit');
  await fs.mkdir(dir, { recursive: true });
  const name = 'shield-' + Date.now() + '-' + report.id.slice(7, 15) + '.json';
  const file = path.join(dir, name);
  await fs.writeFile(file + '.tmp', JSON.stringify(report, null, 2), { flag: 'wx' });
  await fs.rename(file + '.tmp', file);
  return { report, name, file, text: formatReport(report) };
}

export function isReportName(name: string) {
  return /^shield-\d+(?:-[\da-f]{8})?\.json$/.test(name);
}

export async function listReports(root: string) {
  try {
    const files = await fs.readdir(path.join(root, '.vibekit'), { withFileTypes: true });
    return files
      .filter((f) => f.isFile() && isReportName(f.name))
      .map((f) => f.name)
      .sort()
      .reverse();
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw err;
  }
}

export async function readReport(root: string, name: string): Promise<ShieldReport> {
  if (!isReportName(name)) throw new Error('Invalid report name.');
  const file = path.join(root, '.vibekit', name);
  if (!(await fs.lstat(file)).isFile()) throw new Error('Invalid report file.');
  const report = JSON.parse(await fs.readFile(file, 'utf8')) as ShieldReport;
  if (
    !Array.isArray(report?.checks) ||
    !report.changeSet ||
    !['modified', 'added', 'deleted', 'renamed'].every((key) =>
      Array.isArray(report.changeSet[key as keyof ChangeSet]),
    ) ||
    report.changeSet.renamed.some(
      (rename) => !rename || typeof rename.to !== 'string' || typeof rename.from !== 'string',
    ) ||
    !report.createdAt ||
    !Array.isArray(report.nextActions) ||
    !Array.isArray(report.potentialConcerns) ||
    report.checks.some(
      (c) =>
        !c ||
        !Number.isFinite(c.durationMs) ||
        !['passed', 'failed', 'skipped', 'error'].includes(c.status),
    )
  ) {
    throw new Error('Unreadable report.');
  }
  return report;
}

export function summarizeReport(report: ShieldReport) {
  const checks = report.checks.length;
  const failed = report.checks.filter((c) => c.status === 'failed' || c.status === 'error').length;
  const passed = report.checks.filter((c) => c.status === 'passed').length;
  return {
    checks,
    failed,
    passed,
    createdAt: report.createdAt,
    durationMs: report.checks.reduce((sum, c) => sum + c.durationMs, 0),
    status: failed ? 'failed' : passed && checks === passed ? 'passed' : 'skipped',
  };
}
