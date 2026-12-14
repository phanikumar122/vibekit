#!/usr/bin/env node
/**
 * VibeKit web dashboard — thin HTTP interface over the same core packages the
 * CLI uses. No web framework: Node's built-in `http` server keeps the app
 * dependency-free and deterministic.
 *
 * The server analyzes a single target project (defaults to cwd, override with
 * VIBEKIT_PROJECT_ROOT or --cwd) and exposes the dashboard page plus the JSON
 * endpoints the page calls.
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { promises as fs } from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyzeProject, designSnapshots } from '@vibekit/project-analyzer';
import {
  generatePrompt,
  evaluatePrompt,
  CATEGORY_LABEL,
  getPromptHistory,
  appendPromptHistory,
  providerSettings,
  type PromptHistoryEntry,
  type PromptInput,
} from '@vibekit/prompt-engine';
import { analyzeDesign } from '@vibekit/design-doctor';
import {
  runShield,
  inspectShield,
  InvalidSelection,
  listReports,
  readReport,
  isReportName,
  summarizeReport,
  type Progress,
} from '@vibekit/vibeshield';
import type { ProjectContext } from '@vibekit/shared-types';
import {
  github,
  routes,
  review,
  checkpoint,
  checkpoints,
  compare,
  preview,
  restore,
  components,
  resume,
  saveMemory,
  instructions,
  memory,
  buildContext,
  diagnose,
  type Memory,
} from '@vibekit/workspace';
import { renderPage } from './page.js';
export type { PromptHistoryEntry };

const MAX_BODY_BYTES = 256 * 1024;
export interface AppState {
  root: string;
  context: ProjectContext | null;
  running?: boolean;
  progress?: Progress;
  latest?: string;
}

class RequestError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

function send(res: ServerResponse, status: number, body: string, type: string): void {
  res.writeHead(status, {
    'content-type': type,
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'content-security-policy':
      "default-src 'self'; connect-src 'self' http://localhost:* http://127.0.0.1:* https://localhost:* https://127.0.0.1:*; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; style-src 'self' 'unsafe-inline'",
  });
  res.end(body);
}

function sendJson(res: ServerResponse, status: number, data: unknown): void {
  send(res, status, JSON.stringify(data), 'application/json; charset=utf-8');
}

function sendError(res: ServerResponse, status: number, message: string): void {
  sendJson(res, status, { error: message });
}

async function readBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buf = chunk as Buffer;
    size += buf.length;
    if (size > MAX_BODY_BYTES) throw new RequestError('Request body too large.', 413);
    chunks.push(buf);
  }
  if (chunks.length === 0) return {};
  const text = Buffer.concat(chunks).toString('utf8');
  if (!text.trim()) return {};
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new RequestError('Request body is not valid JSON.');
  }
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export async function handleApi(
  state: AppState,
  pathname: string,
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  const root = state.root;
  if (req.method === 'GET' && pathname === '/api/routes')
    return sendJson(res, 200, await routes(root));
  if (req.method === 'GET' && pathname === '/api/github')
    return sendJson(res, 200, await github(root));
  if (req.method === 'GET' && pathname === '/api/components')
    return sendJson(res, 200, await components(root));
  if (req.method === 'GET' && pathname === '/api/checkpoints')
    return sendJson(res, 200, await checkpoints(root));
  if (
    req.method === 'POST' &&
    ['/api/review', '/api/checkpoint', '/api/compare', '/api/preview', '/api/restore'].includes(
      pathname,
    )
  ) {
    const body = await readBody(req);
    if (!isRecord(body)) throw new RequestError('Expected an object.');
    const id = String(body.id ?? ''),
      name = String(body.name ?? '');
    try {
      switch (pathname) {
        case '/api/review':
          return sendJson(res, 200, await review(root, String(body.task ?? '')));
        case '/api/checkpoint':
          return sendJson(res, 200, await checkpoint(root, name));
        case '/api/compare':
          return sendJson(res, 200, await compare(root, id));
        case '/api/preview':
          return sendJson(res, 200, await preview(root, id, name));
        case '/api/restore':
          return sendJson(
            res,
            200,
            await restore(root, id, name, String(body.revision ?? ''), body.confirmed === true),
          );
      }
    } catch (e) {
      throw new RequestError((e as Error).message);
    }
  }
  if (pathname === '/api/resume' && req.method === 'GET') {
    sendJson(res, 200, await resume(state.root));
    return;
  }
  if (req.method === 'POST' && ['/api/memory', '/api/context', '/api/fix'].includes(pathname)) {
    const data = await readBody(req);
    if (!isRecord(data)) throw new RequestError('Expected a JSON object.');
    try {
      const root = state.root;
      if (pathname === '/api/memory')
        sendJson(res, 200, await saveMemory(root, data as unknown as Memory));
      else if (pathname === '/api/context')
        sendJson(
          res,
          200,
          await buildContext(
            root,
            String(data.text ?? ''),
            Number(data.budget ?? 3000),
            data.files as string[] | undefined,
          ),
        );
      else sendJson(res, 200, await diagnose(root, String(data.text ?? '')));
    } catch (err) {
      throw new RequestError((err as Error).message);
    }
    return;
  }
  if (pathname === '/api/health' && req.method === 'GET') {
    sendJson(res, 200, { ok: true, root: state.root, timestamp: new Date().toISOString() });
    return;
  }

  if (pathname === '/api/project' && req.method === 'GET') {
    const { context, warnings } = await analyzeProject(state.root);
    state.context = context;
    sendJson(res, 200, { context, warnings });
    return;
  }

  if (pathname === '/api/prompt/options' && req.method === 'GET') {
    sendJson(res, 200, { categories: CATEGORY_LABEL, ai: providerSettings() });
    return;
  }
  if (
    (pathname === '/api/prompt/improve' ||
      pathname === '/api/prompt/evaluate' ||
      pathname === '/api/prompt/history') &&
    req.method === 'POST'
  ) {
    const body = await readBody(req);
    if (!isRecord(body) || typeof body.original !== 'string' || !body.original.trim())
      throw new RequestError('Enter a non-empty prompt.');
    if (body.original.length > 16000)
      throw new RequestError('Limit your request to 16,000 characters.');
    if (pathname === '/api/prompt/evaluate') {
      sendJson(res, 200, evaluatePrompt(body.original));
      return;
    }
    const category = body.category ?? 'feature';
    const detailLevel = body.detailLevel ?? 'balanced';
    if (typeof category !== 'string' || !Object.hasOwn(CATEGORY_LABEL, category))
      throw new RequestError('Unknown task category.');
    if (detailLevel !== 'concise' && detailLevel !== 'balanced' && detailLevel !== 'detailed')
      throw new RequestError('Unknown detail level.');
    const constraints = body.constraints ?? [];
    if (
      !Array.isArray(constraints) ||
      constraints.length > 20 ||
      constraints.some((c) => typeof c !== 'string' || c.length > 500)
    )
      throw new RequestError('Use up to 20 constraints of 500 characters each.');
    const { original } = body;
    if (pathname === '/api/prompt/history') {
      if (
        typeof body.improved !== 'string' ||
        !body.improved.trim() ||
        typeof body.score !== 'number' ||
        body.score < 0 ||
        body.score > 100
      )
        throw new RequestError('Invalid prompt history entry.');
      await appendPromptHistory(state.root, {
        original,
        category,
        detailLevel,
        constraints,
        improved: body.improved,
        score: body.score,
        createdAt: new Date().toISOString(),
      });
      sendJson(res, 200, { success: true });
      return;
    }
    const { context } = await analyzeProject(state.root);
    state.context = context;
    const guide = instructions(await memory(state.root));
    const input: PromptInput = {
      original,
      category: category as PromptInput['category'],
      detailLevel,
      constraints: guide ? [...constraints, guide] : constraints,
      projectContext: context,
    };
    const result = await generatePrompt(input, body.enrich === true).catch((e) => {
      throw new RequestError(e.message, 502);
    });
    let warning;
    if (body.save === true) {
      try {
        await appendPromptHistory(state.root, {
          original,
          category,
          detailLevel,
          constraints,
          improved: result.improved,
          provider: result.provider,
          score: result.evaluation.score,
          createdAt: result.generatedAt,
        });
      } catch {
        warning = 'Prompt ready, but local history could not be saved.';
      }
    }
    sendJson(res, 200, { ...result, warning });
    return;
  }
  if (pathname === '/api/prompt/history' && req.method === 'GET') {
    sendJson(res, 200, { history: await getPromptHistory(state.root) });
    return;
  }

  if (
    (pathname === '/api/design/scan' && req.method === 'POST') ||
    (pathname === '/api/design/tokens' && req.method === 'GET')
  ) {
    if (req.method === 'POST') await readBody(req);
    const { snapshots, warnings } = await designSnapshots(state.root);
    const result = analyzeDesign(snapshots);
    if (result.truncated) warnings.push('Showing at most 200 similar color pairs.');
    if (pathname.endsWith('/scan'))
      sendJson(res, 200, { ...result, filesScanned: snapshots.length, warnings });
    else
      sendJson(res, 200, {
        tokens: Object.fromEntries(result.proposedTokens.map((t) => [t.name, t.value])),
      });
    return;
  }

  if (pathname === '/api/shield/status' && req.method === 'GET') {
    sendJson(res, 200, {
      running: Boolean(state.running),
      progress: state.progress,
      latest: state.latest,
    });
    return;
  }
  if (pathname === '/api/shield/plan' && req.method === 'GET') {
    sendJson(res, 200, await inspectShield(state.root));
    return;
  }
  if (pathname === '/api/shield/run' && req.method === 'POST') {
    const body = await readBody(req);
    if (
      !isRecord(body) ||
      (body.changedOnly !== undefined && typeof body.changedOnly !== 'boolean') ||
      (body.checks !== undefined &&
        (!Array.isArray(body.checks) || body.checks.some((c) => typeof c !== 'string')))
    )
      throw new RequestError('Invalid validation options.');
    if (state.running) throw new RequestError('Validation is already running.', 409);
    state.running = true;
    state.progress = undefined;
    state.latest = undefined;
    try {
      const { report, name, text } = await runShield({
        cwd: state.root,
        allowExecution: true,
        changedOnly: body.changedOnly === true,
        selected: body.checks as string[] | undefined,
        onProgress: (p) => (state.progress = p),
      });
      state.latest = name;
      sendJson(res, 200, { report, name, text });
    } finally {
      state.running = false;
      state.progress = undefined;
    }
    return;
  }

  if (pathname === '/api/reports' && req.method === 'GET') {
    const files = await listReports(state.root);
    const query = new URL(req.url ?? '/', 'http://localhost').searchParams;
    const offset = Number(query.get('offset') || 0);
    const limit = Number(query.get('limit') || 20);
    if (
      !Number.isSafeInteger(offset) ||
      offset < 0 ||
      !Number.isSafeInteger(limit) ||
      limit < 1 ||
      limit > 50
    )
      throw new RequestError('Invalid report range.');
    const reports = await Promise.all(
      files.slice(offset, offset + limit).map(async (name) => {
        try {
          return { name, ...summarizeReport(await readReport(state.root, name)) };
        } catch {
          return {
            name,
            status: 'unreadable',
            checks: 0,
            failed: 0,
            passed: 0,
            durationMs: 0,
            createdAt: null,
          };
        }
      }),
    );
    sendJson(res, 200, { reports, total: files.length });
    return;
  }
  if (pathname === '/api/reports/detail' && req.method === 'GET') {
    const name = new URL(req.url ?? '/', 'http://localhost').searchParams.get('name');
    if (!name || !isReportName(name)) throw new RequestError('Invalid report name.');
    try {
      sendJson(res, 200, { report: await readReport(state.root, name) });
    } catch {
      sendError(res, 404, 'Report not found or unreadable.');
    }
    return;
  }

  sendError(res, 404, 'Unknown API endpoint.');
}

/** Create the HTTP server instance for VibeKit dashboard */
export function createVibekitServer(root: string = process.cwd(), projects: string[] = []): Server {
  const states: AppState[] = [...new Set([root, ...projects].map((p) => path.resolve(p)))].map(
    (root) => ({ root, context: null }),
  );
  const server = createServer(async (req, res) => {
    try {
      const host = req.headers.host;
      const loopback = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(
        req.socket.localAddress ?? '',
      );
      if (
        !host ||
        (loopback && !/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host)) ||
        (req.headers.origin && req.headers.origin !== 'http://' + host) ||
        (req.headers['sec-fetch-site'] === 'cross-site' &&
          req.headers['sec-fetch-mode'] !== 'navigate')
      ) {
        throw new RequestError('Open VibeKit directly on its local address.', 403);
      }
      if (
        req.method === 'POST' &&
        req.headers['content-type']?.split(';')[0]?.trim() !== 'application/json'
      )
        throw new RequestError('Use application/json for requests.', 415);
      const { pathname } = new URL(req.url ?? '/', 'http://localhost');
      if (
        req.method === 'GET' &&
        /^\/(dashboard\.css|dm-sans\.woff2|plex-mono\.woff2|logo\.svg)$/.test(pathname)
      ) {
        const data = await fs.readFile(new URL('../public' + pathname, import.meta.url));
        const type = pathname.endsWith('.css')
          ? 'text/css'
          : pathname.endsWith('.svg')
            ? 'image/svg+xml'
            : 'font/woff2';
        res.writeHead(200, { 'content-type': type, 'cache-control': 'no-cache' });
        res.end(data);
        return;
      }
      if (
        req.method === 'GET' &&
        /^\/client\/(app|ui|overview|prompt|design|validation|daily|changes|integrations)\.js$/.test(
          pathname,
        )
      ) {
        const js = await fs.readFile(new URL('../dist' + pathname, import.meta.url), 'utf8');
        send(res, 200, js, 'text/javascript; charset=utf-8');
        return;
      }
      if ((pathname === '/' || pathname === '/index.html') && req.method === 'GET') {
        send(res, 200, renderPage(), 'text/html; charset=utf-8');
        return;
      }

      if (pathname.startsWith('/api/')) {
        const id = Number(
          new URL(req.url ?? '/', 'http://localhost').searchParams.get('project') ?? 0,
        );
        const state = states[id];
        if (!state) throw new RequestError('Unknown workspace.');
        if (pathname === '/api/projects' && req.method === 'GET') {
          sendJson(res, 200, {
            active: id,
            projects: states.map(({ root }, index) => ({
              id: index,
              root,
              name: path.basename(root),
            })),
          });
          return;
        }
        await handleApi(state, pathname, req, res);
        return;
      }

      sendError(res, 404, 'Not found');
    } catch (err) {
      if (err instanceof RequestError) sendError(res, err.status, err.message);
      else if (err instanceof InvalidSelection) sendError(res, 400, err.message);
      else sendError(res, 500, err instanceof Error ? err.message : 'Internal server error');
    }
  });

  return server;
}

export interface StartServerOptions {
  port?: number;
  host?: string;
  projects?: string[];
  root?: string;
}

/** Start the VibeKit web dashboard server */
export async function startServer(options: StartServerOptions = {}): Promise<Server> {
  const port = options.port ?? (process.env.PORT ? parseInt(process.env.PORT, 10) : 3000);
  const host = options.host ?? (process.env.HOST || '127.0.0.1');
  const root = options.root ?? (process.env.VIBEKIT_PROJECT_ROOT || process.cwd());

  const projects =
    options.projects ?? (process.env.VIBEKIT_PROJECTS ?? '').split(path.delimiter).filter(Boolean);
  for (const dir of [root, ...projects])
    if (!(await fs.stat(dir)).isDirectory()) throw new Error('Invalid project directory.');
  const server = createVibekitServer(root, projects);

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      resolve(server);
    });
  });
}

function parseServerArgs(argv: string[]): { port: number; root: string } {
  let port = Number(process.env.PORT) || 3000;
  let root = process.env.VIBEKIT_PROJECT_ROOT || process.cwd();

  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--port' || arg === '-p') {
      const p = Number(argv[++i]);
      if (!isNaN(p)) port = p;
    } else if (arg === '--cwd' || arg === '--root') {
      const r = argv[++i];
      if (r) root = r;
    }
  }
  return { port, root };
}

// Auto-run if executed directly as script
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { port, root } = parseServerArgs(process.argv);
  startServer({ port, root })
    .then((server) => {
      const addr = server.address();
      const actualPort = typeof addr === 'object' && addr ? addr.port : port;
      console.log(`VibeKit Dashboard running at http://localhost:${actualPort}`);
      console.log(`Target project: ${path.resolve(root)}`);
    })
    .catch((err) => {
      console.error('Failed to start VibeKit server:', err);
      process.exit(1);
    });
}
