import { mkdir, rm, readFile, writeFile, copyFile } from 'node:fs/promises';
import { analyzeProject } from '@vibekit/project-analyzer';
import { components } from '@vibekit/workspace';
import { renderPage } from './dist/page.js';

// Publish only browser code, licensed assets and the public sample. Never scan the checkout.
const out = 'apps/web/dist/pages/';
await rm(out, { recursive: true, force: true });
await mkdir(out + 'client', { recursive: true });
for (const asset of [
  'logo.svg',
  'dm-sans.woff2',
  'plex-mono.woff2',
  'dm-sans.LICENSE',
  'plex-mono.LICENSE',
]) {
  await copyFile('apps/web/public/' + asset, out + asset);
}
const css = await readFile('apps/web/public/dashboard.css', 'utf8');
await writeFile(out + 'dashboard.css', css.replaceAll("url('/", "url('./"));
await writeFile(
  out + 'index.html',
  renderPage(true).replaceAll('href="/', 'href="./').replaceAll('src="/', 'src="./'),
);
async function browserModule(file, name) {
  const js = await readFile(file, 'utf8');
  await writeFile(out + 'client/' + name + '.js', js.replace(/^\/\/# sourceMappingURL=.*$/gm, ''));
}
for (const name of [
  'app',
  'ui',
  'overview',
  'design',
  'validation',
  'prompt',
  'daily',
  'changes',
  'integrations',
]) {
  await browserModule('apps/web/dist/client/' + name + '.js', name);
}
await browserModule('apps/web/pages.mjs', 'pages');
await browserModule('packages/prompt-engine/dist/core.js', 'core');
await browserModule('packages/workspace/dist/explain.js', 'explain');
await browserModule('packages/design-doctor/dist/index.js', 'doctor');
const root = 'examples/demo-app';
const files = ['package.json', 'pages/index.tsx', 'styles/theme.css'];
const sources = Object.fromEntries(
  await Promise.all(files.map(async (file) => [file, await readFile(root + '/' + file, 'utf8')])),
);
const { context } = await analyzeProject(root);
const sample = {
  context: {
    name: context.name,
    rootPath: root,
    framework: context.framework,
    stack: context.stack,
    packageManager: context.packageManager,
    files: files.map((f) => root + '/' + f),
    testCommands: context.testCommands,
    designTokens: context.designTokens.map(({ name, kind, value }) => ({ name, kind, value })),
  },
  sources,
  symbols: (await components(root)).filter((s) => files.includes(s.file)),
};
await writeFile(out + 'client/sample.js', 'export default ' + JSON.stringify(sample) + ';\n');
