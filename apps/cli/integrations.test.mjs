import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile, readFile } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

async function fixture(t) {
  const root = await mkdtemp(path.join(tmpdir(), 'vibekit-integrations-'));
  t.after(() => rm(root, { recursive: true, force: true, maxRetries: 3 }));
  await writeFile(path.join(root, 'Checkout.ts'), 'export const total=42;');
  execFileSync('git', ['init', '-q'], { cwd: root, windowsHide: true });
  return root;
}
test('MCP serves all four read-only tools over stdio', async (t) => {
  const root = await fixture(t);
  const client = new Client({ name: 'vibekit-test', version: '1.0.0' });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [path.resolve('apps/cli/dist/cli.js'), 'mcp', '--cwd', root],
    }),
  );
  t.after(() => client.close());
  const { tools } = await client.listTools();
  assert.equal(tools.length, 4);
  for (const tool of tools) {
    assert.equal(tool.annotations.readOnlyHint, true);
    const result = await client.callTool({
      name: tool.name,
      arguments: ['context', 'review'].includes(tool.name) ? { task: 'checkout' } : {},
    });
    assert.ok(!result.isError, JSON.stringify(result));
    assert.match(
      result.content[0].text,
      tool.name === 'validation' ? /No saved report/ : /Checkout.ts/,
    );
  }
});
test('VS Code commands render the actual CLI results in a simulated editor', async (t) => {
  const root = await fixture(t);
  const folder = { uri: { fsPath: root } };
  const commands = new Map();
  const docs = [];
  const vscode = {
    commands: { registerCommand: (name, fn) => commands.set(name, fn) },
    workspace: {
      isTrusted: true,
      getWorkspaceFolder: () => folder,
      getConfiguration: () => ({ get: () => '' }),
      openTextDocument: async (d) => d,
    },
    window: {
      activeTextEditor: { document: { getText: () => 'Error TS2322 in Checkout.ts' } },
      showInputBox: async () => 'Fix checkout',
      showTextDocument: async (d) => docs.push(d.content),
      showErrorMessage: assert.fail,
    },
  };
  const dir = path.resolve('extensions/vscode');
  const mod = {};
  const require = createRequire(import.meta.url);
  runInNewContext(await readFile(path.join(dir, 'extension.cjs'), 'utf8'), {
    exports: mod,
    __dirname: dir,
    require: (k) => (k === 'vscode' ? vscode : require(k)),
  });
  mod.activate({ subscriptions: [] });
  assert.equal(commands.size, 5);
  for (const command of commands.values()) await command();
  assert.equal(docs.length, 5);
  for (const doc of docs) assert.match(doc, /Checkout.ts/);
});
