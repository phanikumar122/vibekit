# VibeKit

[Open the interactive dashboard](https://phanikumar122.github.io/vibekit/)

The GitHub Pages edition uses the bundled sample app. Try prompt generation, context selection, debugging, memory and design analysis in your browser. Session data stays in the current tab. Run the local dashboard for your own files, Git, validation scripts, checkpoints and local API requests.

> The AI-powered quality platform for vibe coding.

VibeKit is an open-source developer tool that helps you build applications with
AI coding agents, natural-language prompts, and rapid development workflows —
with _confidence_ in the quality of the result.

When you "vibe code" with an AI agent, three things tend to go wrong:

1. Vague prompts produce inconsistent or over-eager output.
2. AI-generated interfaces drift apart visually over time.
3. Changes silently break behavior you already had working.

VibeKit addresses all three inside one application with both a powerful CLI and a real-time web dashboard.

## The three modules

| Module              | What it does                                                                                                                                                  |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Prompt Engineer** | Turns a vague request into a structured, context-aware prompt a coding agent can execute reliably, with a transparent heuristic score and persistent history. |
| **Design Doctor**   | Analyzes your frontend statically and surfaces color, typography, spacing, and contrast inconsistencies, then proposes a cohesive design-token set.           |
| **VibeShield**      | Detects your Git working-tree changes, runs the project's own checks, and reports real pass/fail results before you accept or ship changes.                   |

All three share a common **Project Context Engine** — a single, factual
representation of your project (framework, stack, files, design tokens, test
commands) that every module reads from. Observations are always labeled
`confirmed` (read directly from source), `inference` (derived by analysis), or
`suggestion` (unverified). VibeKit never presents an inference as a fact.

## Daily tools

[Memory, resume, context, error help and project switching](docs/DAILY.md) are available in the dashboard and CLI.

[Review & ship, checkpoints, component search and screenshot comparisons](docs/CHANGES.md) help you check edits before merging.

[Connect VibeKit to VS Code, Chrome, MCP and GitHub, or try a local API](docs/INTEGRATIONS.md).

## Quick start

```bash
# Install dependencies
npm install

# Build all packages and apps (topological order)
npm run build

# Start the real-time Web Dashboard
npm run web
# Or start via CLI:
node apps/cli/dist/cli.js web --port 3000

# Analyze a project via CLI
node apps/cli/dist/cli.js scan --cwd /path/to/your/app

# Improve a vague prompt
node apps/cli/dist/cli.js prompt --file request.md --cwd /path/to/your/app

# View prompt history
node apps/cli/dist/cli.js prompt --history

# Scan design consistency
node apps/cli/dist/cli.js design scan --cwd /path/to/your/app

# Generate a proposed design-token file
node apps/cli/dist/cli.js design tokens --cwd /path/to/your/app

# Run validation checks
node apps/cli/dist/cli.js shield --cwd /path/to/your/app
```

No account, no API key, and no network are required for any of the above —
deterministic analysis works fully offline.

## GitHub Pages

Run `npm run build:pages` to generate the static dashboard in `apps/web/dist/pages/`.
Serve that folder over HTTP for a local preview. Run `npm run test:pages` after the build
to check the dashboard in Chrome under the repository path.

The CI workflow publishes this folder after verification on `main`. Set the Pages
source to **GitHub Actions** in the repository settings. The demo reads three files
from `examples/demo-app`. Prompt history and project memory use session storage
and clear when you close the tab. Theme preferences persist across visits.

## Web dashboard

Run `npm run web` from the repository root and open [http://127.0.0.1:3000](http://127.0.0.1:3000).
To inspect another project, run `npm run web -- --cwd /path/to/project --port 3001`.
The dashboard serves its fonts, styles and scripts locally. Use **Ctrl K** or
**Cmd K** to switch pages, **?** for shortcuts and **Esc** to close the menu.

- **Overview** shows the last scan, stack, project checks and newest validation.
  Select a count to inspect source paths, technologies or project tokens. Rescan after edits.
- **Prompt Engineer** scores a draft against seven rules without saving it. Choose
  a task, detail level and optional constraints, then press **Ctrl Enter** or
  **Cmd Enter**. Copy the Markdown or download it. Search the latest 50 local prompts
  and select a result to restore the request and its settings.
- **Design Doctor** reads styles and components on each scan. Filter findings,
  review the affected files and download proposed variables as `tokens.css`.
  A missing explicit background may produce a warning based on an assumed white
  background. Verify these estimates in a browser before changing styles.
- **VibeShield** shows the Git working tree and supported scripts before execution.
  Check only scripts you trust. The changes option skips a clean Git tree. If
  changes exist, the selected scripts run in full. Each server runs one validation
  at a time. Return to VibeShield to follow a run after navigating away.
- **Reports** displays saved runs in pages of 20 with per-check durations,
  exit codes, output previews and a Git snapshot. Export the saved JSON for
  a single run. Review the contents before sharing.

Prompt history and reports live under the target project's `.vibekit/` directory.
Include that directory in your project's `.gitignore`. No database is required.
The dashboard is intended for local use on a trusted machine.

## Project settings

Run `vibekit init` to create `vibekit.config.json`. The optional `name` sets
the dashboard heading. The `framework` option defaults to `auto` and also
accepts `next`, `react`, `angular`, `vue`, `svelte` and `unknown`.
Package-manager detection uses the root manifest's `packageManager` field
and root lockfiles. Validation uses `npm run` for the supported scripts.

## AI providers (optional)

Local generation is the default. To add suggested acceptance checks, configure
the server process with the environment variables in `.env.example`.
OpenAI, OpenAI-compatible Chat Completions and Anthropic Messages are supported.
Set the provider, API key, model and `VIBEKIT_ALLOW_REMOTE_AI=1`. Compatible
endpoints also require `VIBEKIT_AI_BASE_URL`, including any version prefix.

On Node 20.6 or later, a local `.env` file can be loaded explicitly.

```bash
node --env-file=.env apps/web/dist/server.js
node --env-file=.env apps/cli/dist/cli.js prompt --text "Add project search" --ai
```

Select the provider checkbox in the dashboard or pass `--ai` to the CLI for
each request you want to enrich. Only the original request and the instruction
to suggest checks are sent. Keep sensitive information out of the request.
Provider errors are reported so you can retry locally.

## CLI reference

```
vibekit init                 Initialize vibekit.config.json
vibekit scan                 Detect framework, stack, files, tokens, test commands
vibekit prompt               Generate an improved, structured prompt
vibekit prompt --file <path> Read the request from a file
vibekit prompt --text <text> Improve inline text
vibekit prompt --category <category> --detail concise|balanced|detailed
vibekit prompt --history     Display persistent prompt history
vibekit design scan          Detect design inconsistencies
vibekit design tokens        Emit a proposed design-token CSS file
vibekit shield               Run the project's discovered checks
vibekit shield --changed     Skip a clean Git working tree
vibekit shield --checks lint,test  Run a subset of discovered scripts
vibekit report               List recent local shield reports
vibekit web                  Start the real-time web dashboard
vibekit web --port <port>    Specify dashboard port (default: 3000)
vibekit config               Show current configuration
vibekit --help               Full usage help

Global flags: --json  --verbose  --quiet  --cwd <dir>
```

`vibekit shield` exits with code 1 if a check fails or cannot run. When Git
is unavailable, the CLI's `--changed` option runs the selected scripts and
records a warning. Use `--json` for machine-readable validation results.

`vibekit report` reads the reports stored under `.vibekit/` in the analyzed
project (which is why `.vibekit/` is in `.gitignore`).

## Architecture

```
vibekit/
  apps/
    cli/                  # the `vibekit` command-line executable
    web/                  # real-time web dashboard server and single-page UI
  packages/
    shared-types/         # shared types (Evidence, ProjectContext, ShieldReport, etc.)
    ai-providers/         # provider abstraction + deterministic fallback
    project-analyzer/     # static file/manifest scanner
    prompt-engine/        # prompt transformation + quality rules
    design-doctor/        # CSS/design consistency analysis + token proposal
    vibeshield/           # git change detection + check running + reports
  examples/               # demo-app (design scan) + shield-demo (validation)
  docs/                   # architecture, security, roadmap notes
```

The CLI and web dashboard are complementary interfaces over the **same core
logic**. See `docs/ARCHITECTURE.md`.

## Supported environments

- Node.js 20.19+ or 22.13+ recommended
- npm 9+ (workspaces)
- Windows, macOS, Linux

## Security

- Deterministic features never require a remote AI service or paid API.
- VibeShield only runs scripts it discovers in `package.json` — never arbitrary
  commands, and never executes project code to inspect it.
- No source code is uploaded to any AI provider unless you explicitly enable
  `VIBEKIT_ALLOW_REMOTE_AI=1`.
- VibeKit never discards, resets, or overwrites unrelated user changes.

See `SECURITY.md` for vulnerability reporting.

## Limitations

- Design analysis is static. Browser-only checks (real accessibility, real
  visual contrast in rendered pages) are labeled `verified: false` and require
  manual review.
- On Windows, project scripts are executed through a shell to resolve `.cmd`
  shims — this is documented in `vibeshield`.

## Verification

After `npm ci` and `npm run build`, run `npm run typecheck`, `npm run lint`,
`npm test` and `npm run test:browser`. The browser workflow uses an installed
Google Chrome or a Chromium executable specified by `CHROME_PATH`. Test runs
use temporary projects for persisted prompts and reports.

## Contributing

See `CONTRIBUTING.md`. The short version: write a test, write a feature,
run `npm run typecheck` and `npm test`, and open a PR.

## License

MIT — see `LICENSE`.
