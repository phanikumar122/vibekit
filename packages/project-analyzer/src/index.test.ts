import { describe, it, expect } from 'vitest';
import { detectStack, extractCssCustomProperties, walkSourceFiles } from './index.js';

describe('detectStack', () => {
  it('detects framework, tooling, and test commands', () => {
    const result = detectStack({
      dependencies: { next: '15.0.0', react: '18.0.0' },
      devDependencies: { typescript: '5.0.0', vitest: '2.0.0', eslint: '8.0.0' },
      scripts: { test: 'vitest run', build: 'next build' },
    });
    expect(result.stack).toContain('Next.js');
    expect(result.stack).toContain('TypeScript');
    expect(result.stack).toContain('Vitest');
    expect(result.testCommands).toContain('npm run build');
  });

  it('returns empty stack for an empty manifest', () => {
    const result = detectStack({});
    expect(result.stack).toEqual([]);
    expect(result.testCommands).toEqual([]);
  });
});

describe('extractCssCustomProperties', () => {
  it('extracts custom properties with kinds', () => {
    const css = ':root { --color-primary: #336699; --space-2: 0.5rem; --font-sans: sans-serif; }';
    const tokens = extractCssCustomProperties(css, 'theme.css');
    expect(tokens.length).toBe(3);
    expect(tokens[0]).toMatchObject({ name: '--color-primary', kind: 'color' });
    expect(tokens[1]).toMatchObject({ name: '--space-2', kind: 'spacing' });
    expect(tokens[2]).toMatchObject({ name: '--font-sans', kind: 'font-family' });
  });
});

describe('walkSourceFiles', () => {
  it('returns an empty list for a non-existent directory', async () => {
    const files = await walkSourceFiles('/no/such/dir', 100);
    expect(files).toEqual([]);
  });
});
