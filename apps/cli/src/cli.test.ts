import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import * as path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const cliPath = path.resolve(__dirname, '../dist/cli.js');
const repoRoot = path.resolve(__dirname, '../../..');

describe('VibeKit CLI', () => {
  let project: string;
  beforeAll(async () => {
    project = await fs.mkdtemp(path.join(tmpdir(), 'vibekit-cli-'));
    await fs.cp(path.join(repoRoot, 'examples/shield-demo'), project, {
      recursive: true,
      filter: (file) => !['.git', '.vibekit'].includes(path.basename(file)),
    });
  });
  afterAll(async () => fs.rm(project, { recursive: true, force: true }));

  it('displays help text with --help', async () => {
    const { stdout } = await execFileAsync(process.execPath, [cliPath, '--help']);
    expect(stdout).toContain('vibekit — quality tooling for vibe coding');
    expect(stdout).toContain('vibekit scan');
    expect(stdout).toContain('vibekit prompt');
    expect(stdout).toContain('vibekit web');
  });

  it('displays config with vibekit config', async () => {
    const { stdout } = await execFileAsync(process.execPath, [cliPath, 'config']);
    expect(stdout).toContain('AI provider:');
    expect(stdout).toContain('Root:');
  });

  it('runs scan on examples/demo-app', async () => {
    const demoPath = path.join(repoRoot, 'examples/demo-app');
    const { stdout } = await execFileAsync(process.execPath, [cliPath, 'scan', '--cwd', demoPath]);
    expect(stdout).toContain('VibeKit scan:');
    expect(stdout).toContain('Framework: Next.js');
    expect(stdout).toContain('Source files: 3');
  });

  it('runs prompt generation and displays quality score', async () => {
    const reqPath = path.join(repoRoot, 'examples/request.md');
    const { stdout } = await execFileAsync(process.execPath, [
      cliPath,
      'prompt',
      '--file',
      reqPath,
      '--cwd',
      project,
    ]);
    expect(stdout).toContain('--- Improved prompt ---');
    expect(stdout).toContain('## Objective');
    expect(stdout).toContain('Quality score:');
  });

  it('tracks prompt history', async () => {
    const { stdout } = await execFileAsync(process.execPath, [
      cliPath,
      'prompt',
      '--history',
      '--cwd',
      project,
    ]);
    expect(stdout).toMatch(/Prompt history:|No prompt history found\./);
  });

  it('runs design scan on examples/demo-app', async () => {
    const demoPath = path.join(repoRoot, 'examples/demo-app');
    const { stdout } = await execFileAsync(process.execPath, [
      cliPath,
      'design',
      'scan',
      '--cwd',
      demoPath,
    ]);
    expect(stdout).toContain('Design scan:');
    expect(stdout).toContain('issue(s) found.');
  });

  it('runs design tokens on examples/demo-app', async () => {
    const demoPath = path.join(repoRoot, 'examples/demo-app');
    const { stdout } = await execFileAsync(process.execPath, [
      cliPath,
      'design',
      'tokens',
      '--cwd',
      demoPath,
    ]);
    expect(stdout).toContain(':root {');
    expect(stdout).toContain('--color-primary:');
  });

  it('runs shield checks on examples/shield-demo', async () => {
    const demoPath = project;
    const { stdout } = await execFileAsync(process.execPath, [
      cliPath,
      'shield',
      '--cwd',
      demoPath,
    ]);
    expect(stdout).toContain('VIBESHIELD REPORT');
    expect(stdout).toContain('typecheck: PASSED');
    expect(stdout).toContain('lint: PASSED');
    expect(stdout).toContain('test: PASSED');
    const { stdout: reportText } = await execFileAsync(process.execPath, [
      cliPath,
      'report',
      '--cwd',
      demoPath,
    ]);
    expect(reportText).toContain('check(s)');
    expect(reportText).toContain('passed');
  }, 30000);

  it('produces parseable prompt JSON with explicit detail, task and project context', async () => {
    const { stdout } = await execFileAsync(process.execPath, [
      cliPath,
      '--json',
      'prompt',
      '--text',
      'Fix the sum',
      '--category',
      'bug-fix',
      '--detail',
      'detailed',
      '--cwd',
      project,
    ]);
    const prompt = JSON.parse(stdout);
    expect(prompt.improved).toContain('Implementation plan');
    expect(prompt.improved).toContain('npm run test');
    expect(prompt.improved).not.toContain(project);
  });

  it('returns exit code 1 and machine-readable output when validation fails', async () => {
    const failing = await fs.mkdtemp(path.join(project, 'fail-'));
    await fs.writeFile(
      path.join(failing, 'package.json'),
      JSON.stringify({ scripts: { test: 'node -e "process.exit(3)"' } }),
    );
    const result = await execFileAsync(process.execPath, [
      cliPath,
      'shield',
      '--json',
      '--checks',
      'test',
      '--cwd',
      failing,
    ]).catch((error) => error);
    expect(result.code).toBe(1);
    expect(JSON.parse(result.stdout).checks[0].status).toBe('failed');
    const { stdout } = await execFileAsync(process.execPath, [
      cliPath,
      'report',
      '--json',
      '--cwd',
      failing,
    ]);
    expect(JSON.parse(stdout)).toHaveLength(1);
  }, 20000);
});
