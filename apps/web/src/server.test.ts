import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import * as path from 'node:path';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { startServer } from './server.js';

describe('VibeKit Web Dashboard Server', () => {
  let server: Server;
  let baseUrl: string;
  let demoRoot: string;

  beforeAll(async () => {
    demoRoot = await fs.mkdtemp(path.join(tmpdir(), 'vibekit-web-'));
    await fs.cp(path.resolve(__dirname, '../../../examples/demo-app'), demoRoot, {
      recursive: true,
      filter: (file) => path.basename(file) !== '.vibekit',
    });
    server = await startServer({ port: 0, host: '127.0.0.1', root: demoRoot });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await fs.rm(demoRoot, { recursive: true, force: true });
  });

  it('serves the full HTML dashboard at GET /', async () => {
    const res = await fetch(`${baseUrl}/`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/html');
    const html = await res.text();
    expect(html).toContain('<title>VibeKit</title>');
    expect(html).toContain('Prompt Engineer');
    expect(html).toContain('Design Doctor');
    expect(html).toContain('VibeShield');
  });

  it('serves the dashboard at GET /index.html', async () => {
    const res = await fetch(`${baseUrl}/index.html`);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('VibeKit');
  });

  it('responds to GET /api/health', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.root).toBe(demoRoot);
  });

  it('returns project context via GET /api/project', async () => {
    const res = await fetch(`${baseUrl}/api/project`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.context).toBeDefined();
    expect(data.context.framework).toBe('Next.js');
    expect(data.context.stack).toContain('Next.js');
    expect(data.context.stack).toContain('Tailwind CSS');
  });

  it('improves prompts via POST /api/prompt/improve', async () => {
    const res = await fetch(`${baseUrl}/api/prompt/improve`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        original: 'Add a dark mode toggle',
        category: 'feature',
        detailLevel: 'balanced',
      }),
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.improved).toContain('Add a dark mode toggle');
    expect(data.improved).toContain('## Objective');
    expect(data.evaluation.score).toBeGreaterThan(0);
  });

  it('returns 400 when POST /api/prompt/improve receives an empty prompt', async () => {
    const res = await fetch(`${baseUrl}/api/prompt/improve`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ original: '   ' }),
    });
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toContain('non-empty');
  });

  it('persists and retrieves prompt history', async () => {
    const entry = {
      original: 'Refactor navbar component',
      improved: '## Objective\nRefactor navbar component cleanly',
      score: 95,
      category: 'refactor',
      createdAt: new Date().toISOString(),
    };

    const postRes = await fetch(`${baseUrl}/api/prompt/history`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(entry),
    });
    expect(postRes.status).toBe(200);

    const getRes = await fetch(`${baseUrl}/api/prompt/history`);
    expect(getRes.status).toBe(200);
    const data = await getRes.json();
    expect(Array.isArray(data.history)).toBe(true);
    expect(data.history.length).toBeGreaterThan(0);
    expect(data.history[0].original).toBe('Refactor navbar component');
  });

  it('scans design via POST /api/design/scan', async () => {
    const res = await fetch(`${baseUrl}/api/design/scan`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(Array.isArray(data.issues)).toBe(true);
    expect(data.issues.length).toBeGreaterThan(0);
  });

  it('returns proposed tokens via GET /api/design/tokens', async () => {
    const res = await fetch(`${baseUrl}/api/design/tokens`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.tokens).toBeDefined();
    expect(data.tokens['--color-primary']).toBeDefined();
  });

  function post(route: string, data: unknown) {
    return fetch(baseUrl + '/api/' + route, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(data),
    });
  }
  it('detects new component files after the first project scan', async () => {
    const filename = path.join(demoRoot, 'later.vue');
    await fs.writeFile(filename, '<style>.label{color:#ddd;background:#eee}</style>');
    try {
      const scan = await (await post('design/scan', {})).json();
      expect(scan.issues).toContainEqual(
        expect.objectContaining({ files: ['later.vue'], verified: false }),
      );
    } finally {
      await fs.unlink(filename);
    }
  });
  it('scores drafts without persisting them and records concurrent improvements with their settings', async () => {
    const history = async () =>
      (await (await fetch(baseUrl + '/api/prompt/history')).json()).history;
    const before = (await history()).length;
    const score = await (await post('prompt/evaluate', { original: 'Hello' })).json();
    expect(score.score).toBe(0);
    expect((await history()).length).toBe(before);
    const results = await Promise.all(
      ['first', 'second', 'third'].map((original) =>
        post('prompt/improve', {
          original,
          detailLevel: 'detailed',
          category: 'refactor',
          constraints: ['Keep the API'],
          save: true,
        }),
      ),
    );
    for (const res of results) expect((await res.json()).warning).toBeUndefined();
    const rows = await history();
    expect(rows).toHaveLength(before + 3);
    expect(rows).toContainEqual(
      expect.objectContaining({
        original: 'second',
        detailLevel: 'detailed',
        constraints: ['Keep the API'],
      }),
    );
  });
  it('rejects invalid input before validation starts', async () => {
    const malformed = await fetch(baseUrl + '/api/shield/run', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{',
    });
    expect(malformed.status).toBe(400);
    expect((await post('shield/run', { checks: ['missing'] })).status).toBe(400);
    expect((await post('prompt/improve', { original: 'Hi', detailLevel: 'other' })).status).toBe(
      400,
    );
    expect((await post('prompt/improve', { original: 'x'.repeat(300000) })).status).toBe(413);
  });
  it('runs selected checks once, exposes progress and saves a readable report', async () => {
    await fs.writeFile(
      path.join(demoRoot, 'package.json'),
      JSON.stringify({
        scripts: {
          test: 'node -e "setTimeout(()=>console.log(1234),450)"',
          lint: 'node -e "process.exit(3)"',
        },
      }),
    );
    const run = post('shield/run', { checks: ['test'] });
    let active = false;
    for (let i = 0; i < 100; i++) {
      const state = await (await fetch(baseUrl + '/api/shield/status')).json();
      if (state.progress?.current === 'test') {
        active = true;
        break;
      }
      await new Promise((r) => setTimeout(r, 25));
    }
    expect(active).toBe(true);
    expect((await post('shield/run', {})).status).toBe(409);
    const response = await run;
    const { report, name } = await response.json();
    expect(report.checks).toHaveLength(1);
    expect(report.checks[0]).toMatchObject({ name: 'test', status: 'passed' });
    const index = await (await fetch(baseUrl + '/api/reports?limit=1')).json();
    expect(index.total).toBe(1);
    expect(index.reports[0]).toMatchObject({ name, checks: 1, passed: 1, status: 'passed' });
    const detail = await (await fetch(baseUrl + '/api/reports/detail?name=' + name)).json();
    expect(detail.report).toEqual(report);
    expect((await (await fetch(baseUrl + '/api/reports?offset=1')).json()).reports).toEqual([]);
  }, 20000);

  it('rejects path traversal in GET /api/reports/detail', async () => {
    const res = await fetch(`${baseUrl}/api/reports/detail?name=../package.json`);
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toContain('Invalid');
  });

  it('returns 404 for unknown endpoints', async () => {
    const res = await fetch(`${baseUrl}/api/unknown-route`);
    expect(res.status).toBe(404);
  });
});
