# Contributing to VibeKit

Thank you for your interest in contributing. This document covers setup,
conventions, and how to extend VibeKit.

## Development setup

```bash
git clone https://github.com/phanikumar122/vibekit.git
cd vibekit
npm install
npm run build      # build all packages in dependency order
npm run typecheck  # typecheck all workspaces
npm test           # run the unit and integration suites
npm run lint
npm run test:browser # requires Chrome or CHROME_PATH
```

Note: build in dependency order if you change a leaf package — `shared-types`
must be built before anything that imports it.

## Repository conventions

- TypeScript throughout, strict mode, ESM.
- No runtime code execution to inspect projects — static analysis only.
- Every finding carries evidence (`confirmed` / `inference` / `suggestion`).
- Tests live next to source as `*.test.ts`.
- New modules go in `packages/` with a single, clear responsibility.

## Testing

- Write tests that exercise the real behavior, not mocks of everything.
- Report test failures honestly; do not weaken assertions to go green.
- Run the full suite before pushing: `npx vitest run`.
- A red test means the implementation is wrong — fix the code, not the test.

## How to add a framework analyzer

1. Add a detection rule to `detectStack()` in `packages/project-analyzer`.
2. Add matching checks to `analyzeProject()` if the analyzer needs per-file inspection.
3. Add unit tests for the new detection logic.

## How to add a validation check

1. Add the script name to `discoverChecks()`'s priority list in `packages/vibeshield`.
2. Or implement a richer check function alongside `runCheck`.
3. Keep commands discovered — never run arbitrary strings.
4. Add a unit test for the selection/discovery logic.

## How to add an AI provider

1. Implement the `AIProvider` interface (`complete(req)`) in `packages/ai-providers`.
2. Register it in `createProvider()`.
3. Keep `allowRemote` honored — never upload without it.
4. Add unit tests; the deterministic provider is the default.

## Pull request expectations

- Keep diffs focused. Explain the "why" in the PR description.
- Update the README or relevant documentation when a feature changes.
- Ensure `npm run typecheck` and `npm test` pass.
- Small, reviewable PRs beat big rewrites.

## Code of conduct

Be kind. See `CODE_OF_CONDUCT.md`.
