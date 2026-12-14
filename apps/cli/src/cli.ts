#!/usr/bin/env node
import {
  review,
  components,
  checkpoint,
  compare,
  checkpoints,
  resume,
  memory,
  saveMemory,
  instructions,
  diagnose,
  buildContext,
} from '@vibekit/workspace';
/**
 * VibeKit CLI — quality tooling for vibe coding.
 *
 * Deterministic local analysis requires no account, no AI key, and no network.
 * AI providers are optional enrichment only.
 */
import { promises as fs } from 'node:fs';
import * as path from 'node:path';
import { analyzeProject, designSnapshots } from '@vibekit/project-analyzer';
import {
  CATEGORY_LABEL,
  generatePrompt,
  getPromptHistory,
  appendPromptHistory,
  type PromptInput,
} from '@vibekit/prompt-engine';
import { analyzeDesign } from '@vibekit/design-doctor';
import { runShield, listReports, readReport, summarizeReport } from '@vibekit/vibeshield';

// --- Config -----------------------------------------------------------------
interface CliConfig {
  rootPath: string;
  json: boolean;
  verbose: boolean;
  quiet: boolean;
}

// --- Help -------------------------------------------------------------------
const HELP = `vibekit — quality tooling for vibe coding

Usage:
  vibekit mcp                    Start the read-only MCP server on stdio.
  vibekit review [task]          Group Git changes by relevance to a task.
  vibekit ship [task]            Draft commit, PR, changelog and release checklist.
  vibekit components [query]     Find reusable exports.
  vibekit checkpoint [name]      Save supported sources or list checkpoints.
  vibekit compare <id>           Show changes to saved files.
  vibekit visual <url>           Compare screenshots or capture with --baseline.
  vibekit resume                 Summarize the current session.
  vibekit memory [--file json]   Show memory or import project notes.
  vibekit context <request>      Suggest source excerpts within --budget tokens.
  vibekit fix --file <log>       Turn an error into a debugging prompt.
  vibekit init                   Initialize VibeKit config in the current project.
  vibekit scan                   Analyze the project and report detected tech and issues.
  vibekit prompt                 Generate a structured sample prompt.
  vibekit prompt --file <path>   Read a prompt from a file.
  vibekit prompt --text <text>   Improve a request. Options: --category <name>,
                                 --detail concise|balanced|detailed, --ai (opt-in).
  vibekit prompt --history       Display prompt history.
  vibekit design scan            Analyze the design system and report inconsistencies.
  vibekit design tokens          Generate a proposed design-token file.
  vibekit shield                 Run relevant validation checks.
  vibekit shield --changed       Skip validation if Git detects no changes.
  vibekit shield --checks <list> Select scripts, e.g. lint,test.
  vibekit report                 Display recent local reports.
  vibekit web                    Start the real-time web dashboard.
  vibekit web --port <port>      Specify dashboard port (default: 3000).
  vibekit config                 Display configuration.
  vibekit --help                 Show this help.

Global options:
  --json          Emit machine-readable JSON where appropriate.
  --verbose       Verbose output.
  --quiet         Minimal output.
  --cwd <dir>     Run as if started from <dir>.
`;

// --- Output helpers ---------------------------------------------------------
type Logger = { log: (msg: string) => void; error: (msg: string) => void };

function makeLogger(cfg: CliConfig): Logger {
  return {
    log: (m) => {
      if (!cfg.quiet) process.stdout.write(m + '\n');
    },
    error: (m) => {
      process.stderr.write(m + '\n');
    },
  };
}

function exit(code: number): never {
  process.exitCode = code;
  throw new Error(`exit:${code}`);
}

// --- Commands ---------------------------------------------------------------
async function cmdInit(cfg: CliConfig, logger: Logger): Promise<void> {
  const file = path.join(cfg.rootPath, 'vibekit.config.json');
  try {
    await fs.access(file);
    logger.log(`vibekit.config.json already exists at ${file}`);
    return;
  } catch {
    // does not exist — proceed
  }
  const config = {
    name: path.basename(cfg.rootPath),
    framework: 'auto',
  };
  await fs.writeFile(file, JSON.stringify(config, null, 2) + '\n', 'utf8');
  logger.log(`Initialized VibeKit config: ${file}`);
}

async function cmdScan(cfg: CliConfig, logger: Logger): Promise<void> {
  const { context, warnings } = await analyzeProject(cfg.rootPath);
  if (cfg.json) {
    logger.log(JSON.stringify({ context, warnings }, null, 2));
    return;
  }
  logger.log(`VibeKit scan: ${context.rootPath}`);
  logger.log(`  Framework: ${context.framework}`);
  logger.log(`  Stack: ${context.stack.join(', ') || 'unknown'}`);
  logger.log(`  Package manager: ${context.packageManager}`);
  logger.log(`  Source files: ${context.files.length}`);
  logger.log(`  Test commands: ${context.testCommands.join('; ') || 'none detected'}`);
  logger.log(`  Design tokens found: ${context.designTokens.length}`);
  for (const w of warnings) logger.log(`  warning: ${w}`);
}

async function cmdPrompt(cfg: CliConfig, logger: Logger, opts: ParsedArgs['opts']): Promise<void> {
  const history = opts.history === true;
  if (history) {
    const list = await getPromptHistory(cfg.rootPath);
    if (!list.length && !cfg.json) {
      logger.log('No prompt history found.');
      return;
    }
    if (cfg.json) {
      logger.log(JSON.stringify(list, null, 2));
      return;
    }
    logger.log('Prompt history:');
    for (const h of list.slice(0, 10)) {
      logger.log(`  [Score: ${h.score}/100] ${h.original.slice(0, 80)}`);
    }
    return;
  }

  const category = opts.category ?? 'feature';
  const detailLevel = opts.detail ?? 'balanced';
  if (typeof category !== 'string' || !Object.hasOwn(CATEGORY_LABEL, category))
    throw new Error('Invalid category. Choose ' + Object.keys(CATEGORY_LABEL).join(', '));
  if (detailLevel !== 'concise' && detailLevel !== 'balanced' && detailLevel !== 'detailed')
    throw new Error('Choose concise, balanced or detailed.');
  if (opts.file && opts.text) throw new Error('Use either --text or --file.');
  if (opts.file === true || opts.text === true)
    throw new Error('Supply a request with --text or a path with --file.');
  const original =
    typeof opts.file === 'string'
      ? await fs.readFile(path.resolve(cfg.rootPath, opts.file), 'utf8')
      : typeof opts.text === 'string'
        ? opts.text
        : 'Improve the visual hierarchy of the existing dashboard while preserving its current functionality.';
  if (!original.trim()) throw new Error('The prompt is empty.');
  if (!opts.file && !opts.text && !cfg.json)
    logger.log('Using a sample prompt. Provide --text or --file for your request.');
  const { context } = await analyzeProject(cfg.rootPath);
  const result = await generatePrompt(
    {
      original,
      category: category as PromptInput['category'],
      detailLevel,
      constraints: [instructions(await memory(cfg.rootPath))].filter(Boolean),
      projectContext: context,
    },
    opts.ai === true,
  );
  try {
    await appendPromptHistory(cfg.rootPath, {
      original,
      category,
      detailLevel,
      improved: result.improved,
      provider: result.provider,
      score: result.evaluation.score,
      createdAt: result.generatedAt,
    });
  } catch (err) {
    logger.error('Prompt was generated but history could not be saved. ' + String(err));
  }

  if (cfg.json) {
    logger.log(JSON.stringify(result, null, 2));
    return;
  }
  logger.log('--- Improved prompt ---');
  logger.log(result.improved);
  logger.log('');
  logger.log(`Quality score: ${result.evaluation.score}/100 (heuristic)`);
  for (const c of result.evaluation.checks) {
    logger.log(`  ${c.passed ? 'PASS' : 'FAIL'}  ${c.label}`);
  }
}

async function cmdDesign(cfg: CliConfig, logger: Logger, sub: 'scan' | 'tokens'): Promise<void> {
  const { snapshots, warnings } = await designSnapshots(cfg.rootPath);
  for (const warning of warnings) logger.error(warning);
  const result = analyzeDesign(snapshots);

  if (result.truncated) logger.error('Showing the first 200 similar color pairs.');
  if (sub === 'tokens') {
    const tokens: Record<string, string> = {};
    for (const t of result.proposedTokens) tokens[t.name] = t.value;
    const css =
      ':root {\n' +
      Object.entries(tokens)
        .map(([k, v]) => `  ${k}: ${v};`)
        .join('\n') +
      '\n}';
    if (cfg.json) logger.log(JSON.stringify(tokens, null, 2));
    else logger.log(css);
    return;
  }

  if (cfg.json) {
    logger.log(JSON.stringify(result.issues, null, 2));
    return;
  }
  logger.log(`Design scan: ${result.issues.length} issue(s) found.`);
  for (const issue of result.issues) {
    logger.log(`  [${issue.severity.toUpperCase()}] ${issue.title}`);
    logger.log(`      ${issue.description}`);
    logger.log(
      `      verified: ${issue.verified ? 'confirmed by static inspection' : 'requires manual/browser review'}`,
    );
    if (issue.recommendation) {
      logger.log(`      fix: ${issue.recommendation}`);
    }
  }
}

async function cmdShield(
  cfg: CliConfig,
  logger: Logger,
  opts: ParsedArgs['opts'],
): Promise<number> {
  if (opts.checks === true) throw new Error('Supply a comma-separated list of check names.');
  const { report, text, file } = await runShield({
    cwd: cfg.rootPath,
    allowExecution: true,
    changedOnly: opts.changed === true,
    selected:
      typeof opts.checks === 'string' ? opts.checks.split(',').map((c) => c.trim()) : undefined,
    onProgress: ({ current, plan }) => {
      if (cfg.json || !current) return;
      if (cfg.verbose) logger.log(plan.changeSet.message);
      logger.log('Running ' + current + '…');
    },
  });
  if (cfg.json) logger.log(JSON.stringify(report, null, 2));
  else {
    logger.log(text);
    logger.log('Report saved to ' + file);
  }
  return summarizeReport(report).failed ? 1 : 0;
}

async function cmdReport(cfg: CliConfig, logger: Logger): Promise<void> {
  const files = await listReports(cfg.rootPath);
  const reports = [];
  for (const name of files.slice(0, 10)) {
    try {
      const report = await readReport(cfg.rootPath, name);
      const { checks, passed, failed } = summarizeReport(report);
      if (!cfg.json)
        logger.log(
          name + ': ' + checks + ' check(s), ' + failed + ' failed, ' + passed + ' passed',
        );
      reports.push(report);
    } catch {
      logger.error('Unable to read ' + name);
    }
  }
  if (cfg.json) logger.log(JSON.stringify(reports, null, 2));
  else if (!files.length) logger.log('No reports found. Run vibekit shield first.');
}

async function cmdWeb(cfg: CliConfig, logger: Logger, port: number): Promise<void> {
  logger.log(`Starting VibeKit Web Dashboard on port ${port}...`);
  try {
    const { startServer } = await import('@vibekit/web');
    const server = await startServer({ port, root: cfg.rootPath });
    const addr = server.address();
    const actualPort = typeof addr === 'object' && addr ? addr.port : port;
    logger.log(`VibeKit Dashboard running at http://localhost:${actualPort}`);
    logger.log(`Target project: ${cfg.rootPath}`);
    logger.log(`Press Ctrl+C to stop.`);
  } catch (err) {
    logger.error(`Failed to start web server: ${err instanceof Error ? err.message : String(err)}`);
    exit(1);
  }
}

async function cmdConfig(cfg: CliConfig, logger: Logger): Promise<void> {
  const { context } = await analyzeProject(cfg.rootPath);
  const config = {
    name: context.name,
    framework: context.framework,
    provider: process.env.VIBEKIT_AI_PROVIDER ?? 'none',
    model: process.env.VIBEKIT_AI_MODEL ?? undefined,
    allowRemote: (process.env.VIBEKIT_ALLOW_REMOTE_AI ?? '0') === '1',
    rootPath: cfg.rootPath,
  };
  if (cfg.json) logger.log(JSON.stringify(config, null, 2));
  else {
    logger.log('  Project: ' + config.name + ' (' + config.framework + ')');
    logger.log(`  AI provider:  ${config.provider}`);
    logger.log(`  AI model:     ${config.model ?? '(default)'}`);
    logger.log(`  Allow remote: ${config.allowRemote}`);
    logger.log(`  Root:         ${config.rootPath}`);
  }
}

// --- Argument parsing and dispatch -----------------------------------------
interface ParsedArgs {
  command: string[];
  opts: Record<string, string | boolean>;
}

function parseArgs(argv: string[]): ParsedArgs {
  const command: string[] = [];
  const opts: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a) continue;
    if (a.startsWith('--')) {
      if (a === '--') {
        command.push(...argv.slice(i + 1));
        break;
      }
      const key = a.slice(2);
      const next = argv[i + 1];
      if (
        ['budget', 'text', 'category', 'detail', 'checks', 'cwd', 'file', 'port'].includes(key) &&
        next &&
        !next.startsWith('--')
      ) {
        opts[key] = next;
        i++;
      } else {
        opts[key] = true;
      }
    } else {
      command.push(a);
    }
  }
  return { command, opts };
}

async function main(): Promise<number> {
  const argv = process.argv.slice(2);
  const { command, opts } = parseArgs(argv);

  const cfg: CliConfig = {
    rootPath: typeof opts['cwd'] === 'string' ? path.resolve(opts['cwd']) : process.cwd(),
    json: opts['json'] === true,
    verbose: opts['verbose'] === true,
    quiet: opts['quiet'] === true,
  };
  const logger = makeLogger(cfg);

  if (opts.cwd === true) {
    logger.error('Supply a project path with --cwd.');
    return 1;
  }
  const c0 = command[0];

  if (opts.help || !c0 || c0 === '--help' || c0 === '-h' || c0 === 'help') {
    logger.log(HELP);
    return 0;
  }

  try {
    switch (c0) {
      case 'mcp': {
        const { startMcp } = await import('./mcp.js');
        await startMcp(cfg.rootPath);
        return 0;
      }
      case 'review':
      case 'ship': {
        const r = await review(cfg.rootPath, command.slice(1).join(' '));
        logger.log(cfg.json ? JSON.stringify(r, null, 2) : c0 === 'review' ? r.text : r.ship);
        return 0;
      }
      case 'visual': {
        const { visual } = await import('./visual.js');
        const data = await visual(cfg.rootPath, command[1] ?? '', opts.baseline === true);
        logger.log(JSON.stringify(data, null, 2));
        return data.results.some((row) => row.changed > 0) ? 1 : 0;
      }
      case 'compare':
      case 'checkpoint':
      case 'components': {
        const query = command.slice(1).join(' ');
        const value =
          c0 === 'compare'
            ? await compare(cfg.rootPath, query)
            : c0 === 'components'
              ? (await components(cfg.rootPath)).filter((r) =>
                  (r.name + ' ' + r.file).toLowerCase().includes(query.toLowerCase()),
                )
              : query
                ? await checkpoint(cfg.rootPath, query)
                : await checkpoints(cfg.rootPath);
        logger.log(JSON.stringify(value, null, 2));
        return 0;
      }
      case 'resume':
      case 'memory':
      case 'context':
      case 'fix': {
        const root = cfg.rootPath;
        const text =
          typeof opts.file === 'string'
            ? await fs.readFile(path.resolve(root, opts.file), 'utf8')
            : String(opts.text ?? command.slice(1).join(' '));
        if (c0 === 'memory') {
          const current = await memory(root);
          const data = opts.file
            ? await saveMemory(root, {
                ...current,
                ...JSON.parse(text),
                revision: current.revision,
              })
            : current;
          logger.log(JSON.stringify(data, null, 2));
        } else {
          const result =
            c0 === 'resume'
              ? await resume(root)
              : c0 === 'context'
                ? await buildContext(root, text, Number(opts.budget ?? 3000))
                : await diagnose(root, text);
          logger.log(cfg.json ? JSON.stringify(result, null, 2) : result.text);
        }
        return 0;
      }
      case 'init':
        await cmdInit(cfg, logger);
        return 0;
      case 'scan':
        await cmdScan(cfg, logger);
        return 0;
      case 'prompt': {
        await cmdPrompt(cfg, logger, opts);
        return 0;
      }
      case 'design': {
        const sub = command[1];
        if (sub === 'scan') {
          await cmdDesign(cfg, logger, 'scan');
          return 0;
        }
        if (sub === 'tokens') {
          await cmdDesign(cfg, logger, 'tokens');
          return 0;
        }
        logger.error('usage: vibekit design <scan|tokens>');
        return 1;
      }
      case 'shield': {
        return await cmdShield(cfg, logger, opts);
      }
      case 'report':
        await cmdReport(cfg, logger);
        return 0;
      case 'web': {
        const portStr = typeof opts['port'] === 'string' ? opts['port'] : undefined;
        const port = portStr ? parseInt(portStr, 10) : 3000;
        await cmdWeb(cfg, logger, isNaN(port) ? 3000 : port);
        return 0;
      }
      case 'config':
        await cmdConfig(cfg, logger);
        return 0;
      default:
        logger.error(`Unknown command: ${c0}`);
        logger.log(HELP);
        return 1;
    }
  } catch (err) {
    const e = err as { code?: number; message?: string };
    if (typeof e.code === 'number') return e.code;
    logger.error(`error: ${e.message ?? String(err)}`);
    return 1;
  }
}

main().then((code) => {
  process.exitCode = code;
});
