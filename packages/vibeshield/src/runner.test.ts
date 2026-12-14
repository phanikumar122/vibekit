import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { runShield, detectChanges, hasChanges, formatReport } from './index.js';

describe('VibeShield Git integration', () => {
  let cwd: string;
  const git = (...args: string[]) => promisify(execFile)('git', args, { cwd });
  beforeEach(async () => {
    cwd = await fs.mkdtemp(join(tmpdir(), 'vk-git-'));
    await git('init', '-q');
    await fs.writeFile(
      join(cwd, 'package.json'),
      JSON.stringify({ scripts: { test: 'node -e "console.log(1)"' } }),
    );
    await fs.writeFile(join(cwd, 'yarn.lock'), '');
    await git('add', '.');
    await git(
      '-c',
      'user.name=Fixture',
      '-c',
      'user.email=test@example.invalid',
      '-c',
      'commit.gpgsign=false',
      'commit',
      '-qm',
      'fixture',
    );
  }, 15000);
  afterEach(async () => fs.rm(cwd, { recursive: true, force: true, maxRetries: 3 }));
  it('skips a clean tree even after saving local reports', async () => {
    const result = await runShield({ cwd, changedOnly: true, allowExecution: true });
    expect(result.report.changeSet.available).toBe(true);
    expect(result.report.checks).toEqual([]);
    expect(result.text).toContain('skipped');
    expect(hasChanges(await detectChanges(cwd))).toBe(false);
  });
  it('runs checks for a deleted lockfile', async () => {
    await fs.unlink(join(cwd, 'yarn.lock'));
    const { report } = await runShield({ cwd, changedOnly: true, allowExecution: true });
    expect(report.changeSet.dependencyChanges).toBe(true);
    expect(report.checks[0]?.status).toBe('passed');
    expect(formatReport(report)).not.toContain('No changes detected');
  }, 15000);
  it('handles renamed files with Unicode and spaces', async () => {
    await git('mv', 'yarn.lock', 'renamed café.txt');
    const changes = await detectChanges(cwd);
    expect(changes.renamed).toEqual([{ from: 'yarn.lock', to: 'renamed café.txt' }]);
    expect(changes.dependencyChanges).toBe(true);
    expect(hasChanges(changes)).toBe(true);
  });
});
