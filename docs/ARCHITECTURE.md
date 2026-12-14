# Architecture

VibeKit is a modular monorepo. Each package has a single responsibility, and
the CLI and web dashboard are thin interfaces over the same core
logic.

## Package map

```
apps/cli                 The `vibekit` executable. Parses commands, reads
                         config, and wires the core packages together.

apps/web                 Local Node HTTP API, TypeScript browser modules and
                         static assets. The server serves the compiled client
                         from dist/client and fonts and CSS from public.

packages/shared-types    The common vocabulary: Evidence, ProjectContext,
                         DesignIssue, DesignTokenValue, ChangeSet,
                         ShieldReport, AIProviderConfig, etc.

packages/ai-providers    A provider abstraction plus a DeterministicProvider
                         fallback. AI is optional enrichment only — never
                         required and never used for blind code mutation.

packages/project-analyzer
                         Static project scanning. Walks source files, reads
                         package.json, detects framework/stack/package-manager/
                         test commands, and extracts CSS custom properties.
                         Never executes project code to inspect it.

packages/prompt-engine   Turns a vague request into a structured, sectioned
                         prompt. Includes a transparent, rule-based quality
                         evaluation whose score is a documented heuristic.
                         Saves 50 entries with a shared writer lock and atomic
                         replacement. Optional AI suggestions require a second
                         opt-in per request.

packages/design-doctor   Static design consistency analysis: colors, contrast,
                         typography, spacing. Proposes a design-token set.

packages/vibeshield      Git change detection, check discovery from
                         package.json, conservative test selection, real
                         subprocess execution, progress events, JSON persistence
                         and report formatting. The CLI and web API call the
                         same runShield function.
```

## Data flow

```
                +--------------------+
                |  Project Context   |
                |  Engine (shared)   |
                +---------+----------+
                          |
        +-----------------+-----------------+
        |                 |                 |
        v                 v                 v
  +-----------+    +------------+    +-------------+
  |  Prompt   |    |  Design    |    |  VibeShield |
  |  Engineer |    |  Doctor    |    |             |
  +-----------+    +------------+    +-------------+
        |                 |                 |
        +-----------------+-----------------+
                          |
                    +-----+-----+
                    |   CLI /   |
                    |   Web     |
                    +-----------+
```

## Evidence discipline

Every observation in `ProjectContext` and every `DesignIssue` carries an
`Evidence` object with a `status`: `confirmed`, `inference`, or `suggestion`.
Static analysis only marks findings `confirmed`; anything requiring a browser
is explicitly labeled `verified: false` or `inference`.

## Safety model

- Deterministic features work offline with no API key.
- Remote AI upload is opt-in (`VIBEKIT_ALLOW_REMOTE_AI=1`).
- VibeKit never runs arbitrary commands from AI output — only scripts it
  discovers in `package.json`.
- VibeKit never discards or overwrites user changes.
