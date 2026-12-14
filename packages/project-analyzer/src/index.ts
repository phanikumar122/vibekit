import { promises as fs } from 'node:fs';
import * as path from 'node:path';
import type { ProjectContext, Evidence, DesignTokenValue } from '@vibekit/shared-types';

/**
 * Static project analyzer.
 *
 * VibeKit never executes arbitrary project code to inspect it. This module
 * walks the file tree, reads package manifests, and infers the stack from
 * filenames and dependency names only. All observations are labeled either
 * confirmed (directly read from source) or inference.
 */

const SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  '.agents',
  '.venv',
  'vendor',
  'dist',
  'build',
  '.next',
  'out',
  'coverage',
  '.vibekit',
  '.cache',
  '.turbo',
]);

const SOURCE_EXTS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.vue',
  '.svelte',
  '.css',
  '.scss',
  '.less',
  '.html',
  '.json',
]);

export interface AnalyzeOptions {
  /** Maximum number of source files to inspect (safety bound for huge repos). */
  maxFiles?: number;
}

export interface AnalyzeResult {
  context: ProjectContext;
  warnings: string[];
}

/** Recursively list supported source files, skipping vendor/build dirs. */
export async function walkSourceFiles(root: string, maxFiles: number): Promise<string[]> {
  const out: string[] = [];
  const stack: string[] = [root];

  while (stack.length > 0) {
    const dir = stack.pop();
    if (!dir) continue;
    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      continue; // unreadable dir — skip silently
    }
    for (const entry of entries) {
      if (out.length >= maxFiles) return out;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name)) continue;
        stack.push(full);
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        if (SOURCE_EXTS.has(ext)) out.push(full);
      }
    }
  }
  return out;
}

/** Detect framework + test commands from a package.json manifest (static only). */
export function detectStack(pkg: Record<string, unknown>): {
  stack: string[];
  framework: string;
  testCommands: string[];
} {
  const stack: string[] = [];
  const testCommands: string[] = [];

  const all: string[] = [];
  const deps = pkg['dependencies'];
  const devDeps = pkg['devDependencies'];
  if (deps && typeof deps === 'object') all.push(...Object.keys(deps as Record<string, string>));
  if (devDeps && typeof devDeps === 'object')
    all.push(...Object.keys(devDeps as Record<string, string>));

  const has = (name: string) => all.some((d) => d === name || d.startsWith(`${name}@`));

  const frameworkChecks: Array<[string, string]> = [
    ['next', 'Next.js'],
    ['react', 'React'],
    ['@angular/core', 'Angular'],
    ['vue', 'Vue'],
    ['svelte', 'Svelte'],
    ['@remix-run/react', 'Remix'],
    ['gatsby', 'Gatsby'],
    ['express', 'Express'],
    ['fastify', 'Fastify'],
    ['@nestjs/core', 'NestJS'],
    ['solid-js', 'SolidJS'],
  ];

  for (const [dep, label] of frameworkChecks) {
    if (has(dep)) stack.push(label);
  }

  const framework = stack[0] ?? 'unknown';
  if (has('typescript')) stack.push('TypeScript');
  if (has('tailwindcss')) stack.push('Tailwind CSS');
  if (has('vitest')) stack.push('Vitest');
  if (has('jest')) stack.push('Jest');
  if (has('playwright') || has('@playwright/test')) stack.push('Playwright');
  if (has('eslint')) stack.push('ESLint');
  if (has('prisma') || has('@prisma/client')) stack.push('Prisma');
  if (has('drizzle-orm')) stack.push('Drizzle');

  const scripts = pkg['scripts'];
  if (scripts && typeof scripts === 'object') {
    const s = scripts as Record<string, string>;
    for (const name of ['test', 'test:unit', 'test:integration', 'lint', 'typecheck', 'build']) {
      if (typeof s[name] === 'string' && s[name]?.trim()) testCommands.push(`npm run ${name}`);
    }
  }

  return { stack, framework, testCommands };
}
async function inferPackageManager(
  root: string,
  pkg: Record<string, unknown>,
): Promise<ProjectContext['packageManager']> {
  const declared = String(pkg.packageManager ?? '').split('@')[0];
  if (declared === 'pnpm' || declared === 'yarn' || declared === 'npm' || declared === 'bun')
    return declared;
  const base = new Set(await fs.readdir(root).catch(() => [] as string[]));
  if (base.has('pnpm-lock.yaml')) return 'pnpm';
  if (base.has('yarn.lock')) return 'yarn';
  if (base.has('bun.lock') || base.has('bun.lockb')) return 'bun';
  if (base.has('package-lock.json') || base.has('npm-shrinkwrap.json')) return 'npm';
  return 'unknown';
}

/** Read a CSS file and extract custom-property design tokens. */
export function extractCssCustomProperties(css: string, source: string): DesignTokenValue[] {
  const tokens: DesignTokenValue[] = [];
  const re = /--([a-zA-Z0-9-]+)\s*:\s*([^;]+);/g;
  let m: RegExpExecArray | null;
  const sourceText = css.replace(/\/\*[\s\S]*?\*\//g, '');
  while ((m = re.exec(sourceText)) !== null) {
    const name = m[1];
    const value = m[2]?.trim();
    if (!name || !value) continue;
    const kind = guessTokenKind(name, value);
    tokens.push({
      name: `--${name}`,
      value,
      kind,
      evidence: { source, status: 'confirmed', excerpt: value },
    });
  }
  return tokens;
}

function guessTokenKind(name: string, value: string): DesignTokenValue['kind'] {
  if (name.includes('font-size')) return 'font-size';
  if (name.includes('breakpoint')) return 'breakpoint';
  if (/^#|^rgb|^hsl|^oklch/.test(value)) return 'color';
  if (/^[0-9.]+(px|rem|em|vh|vw|%)$/.test(value)) {
    if (name.includes('radius') || name.includes('border')) return 'radius';
    return 'spacing';
  }
  if (/^[0-9.]+$/.test(value) && name.includes('font-weight')) return 'font-weight';
  if (/sans|serif|mono|ui-/i.test(value) || name.includes('font-family')) return 'font-family';
  if (name.includes('shadow')) return 'shadow';
  return 'border';
}
/** Analyze a project directory statically. */
export async function analyzeProject(
  root: string,
  options: AnalyzeOptions = {},
): Promise<AnalyzeResult> {
  const warnings: string[] = [];
  const maxFiles = options.maxFiles ?? 2000;

  const files = await walkSourceFiles(root, maxFiles + 1);
  if (files.length > maxFiles) {
    files.pop();
    warnings.push(`Source file walk hit the ${maxFiles} file safety bound.`);
  }

  let pkg: Record<string, unknown> = {};
  const pkgPath = path.join(root, 'package.json');
  let pkgEvidence: Evidence | null = null;
  try {
    const raw = await fs.readFile(pkgPath, 'utf8');
    pkg = JSON.parse(raw) as Record<string, unknown>;
    if (!pkg || typeof pkg !== 'object' || Array.isArray(pkg)) throw new Error('Invalid manifest');
    pkgEvidence = { source: 'package.json', status: 'confirmed' };
  } catch {
    warnings.push('No readable package.json found at the project root.');
  }

  const { stack, framework: detected, testCommands } = detectStack(pkgEvidence ? pkg : {});
  const packageManager = pkgEvidence ? await inferPackageManager(root, pkg) : 'unknown';

  let framework = detected;
  let name = path.basename(root);
  const configFile = path.join(root, 'vibekit.config.json');
  try {
    const config = JSON.parse(await fs.readFile(configFile, 'utf8'));
    if (typeof config.name === 'string' && config.name.trim()) name = config.name.trim();
    const frameworks: Record<string, string> = {
      react: 'React',
      next: 'Next.js',
      vue: 'Vue',
      angular: 'Angular',
      svelte: 'Svelte',
      unknown: 'unknown',
    };
    if (typeof config.framework === 'string' && Object.hasOwn(frameworks, config.framework))
      framework = frameworks[config.framework]!;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT')
      warnings.push('Could not read vibekit.config.json. Using detected settings.');
  }

  // Collect design tokens from CSS custom properties.
  const designTokens: DesignTokenValue[] = [];
  for (const file of files) {
    const ext = path.extname(file).toLowerCase();
    if (ext === '.css' || ext === '.scss') {
      try {
        const css = await fs.readFile(file, 'utf8');
        designTokens.push(...extractCssCustomProperties(css, file));
      } catch {
        /* unreadable — skip */
      }
    }
  }

  const context: ProjectContext = {
    id: `proj_${path.basename(root) || 'root'}`,
    rootPath: root,
    name,
    framework,
    packageManager,
    detectedAt: new Date().toISOString(),
    stack: stack.length ? stack : ['unknown'],
    files,
    testCommands,
    designTokens,
    requirements: [],
    decisions: [],
    knownIssues: [],
  };

  return { context, warnings };
}

/** Re-read the current component and stylesheet inventory for every explicit design scan. */
export async function designSnapshots(root: string) {
  const files = await walkSourceFiles(root, 2001);
  const snapshots: Array<{ path: string; content: string }> = [];
  const warnings: string[] = [];
  if (files.length > 2000) warnings.push('Only the first 2,000 source files were considered.');
  for (const file of files.slice(0, 2000)) {
    if (!/\.(css|scss|less|tsx|jsx|vue|svelte|html)$/i.test(file)) continue;
    const relative = path.relative(root, file).replaceAll('\\', '/');
    try {
      snapshots.push({ path: relative, content: await fs.readFile(file, 'utf8') });
    } catch {
      warnings.push('Could not read ' + relative);
    }
  }
  return { snapshots, warnings };
}
