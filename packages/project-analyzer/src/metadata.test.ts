import { it, expect } from 'vitest';
import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { analyzeProject, extractCssCustomProperties } from './index.js';
it.each([
  ['yarn.lock', 'yarn'],
  ['pnpm-lock.yaml', 'pnpm'],
  ['bun.lockb', 'bun'],
])('reads %s at root independently of file count', async (file, manager) => {
  const root = await fs.mkdtemp(join(tmpdir(), 'vk-scan-'));
  try {
    await fs.writeFile(
      join(root, 'package.json'),
      JSON.stringify({
        devDependencies: { typescript: '5', vitest: '2' },
        scripts: { test: 'vitest' },
      }),
    );
    await fs.writeFile(join(root, file!), '');
    const { context } = await analyzeProject(root, { maxFiles: 1 });
    expect(context.packageManager).toBe(manager);
    expect(context.framework).toBe('unknown');
    expect(context.testCommands).toEqual(['npm run test']);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
it('classifies font sizes and breakpoints and ignores CSS comments', () => {
  expect(
    extractCssCustomProperties(
      '/* --x: red; */ --font-size-small:1rem; --breakpoint-md:32em;',
      'x.css',
    ).map((t) => t.kind),
  ).toEqual(['font-size', 'breakpoint']);
});

it('applies the local name and framework and reports invalid config', async () => {
  const root = await fs.mkdtemp(join(tmpdir(), 'vk-config-'));
  try {
    const config = join(root, 'vibekit.config.json');
    await fs.writeFile(config, JSON.stringify({ name: 'My app', framework: 'vue' }));
    expect((await analyzeProject(root)).context).toMatchObject({
      name: 'My app',
      framework: 'Vue',
    });
    await fs.writeFile(config, '{');
    expect((await analyzeProject(root)).warnings.join(' ')).toContain('vibekit.config.json');
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
