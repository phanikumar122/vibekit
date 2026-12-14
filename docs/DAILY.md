# VibeKit 0.2 · Daily workflows

Launch with `npm run web -- --cwd ./examples/demo-app`. Supply additional trusted folders through `VIBEKIT_PROJECTS`, separated by semicolons on Windows or colons on Unix. Click the folder in the header to switch. Each tab addresses a project by its startup index. Each folder has its own local `.vibekit/` directory.

**Memory & resume** stores project rules, decisions, open tasks and a handoff. Review the session brief before sharing it. Rules and decisions are included in generated prompts. Provider suggestions still receive only your explicit request. Agent instruction downloads use the last saved version. For Cursor, place the exported file in `.cursor/rules/`.

**Context Builder** uses filename terms, the first 24,000 characters of text and relative imports to rank supported sources. Review the selections and rebuild after editing. The budget uses roughly four UTF-8 bytes per token. Excerpts are limited to 5,000 characters per file. The scanner considers 2,000 files and excludes hidden paths, links, binary data, files over 512 KiB and Git-ignored untracked files where Git is available. Review any code or log before sharing.

**Error to Fix** checks pasted output or a failure in the last saved report against common error patterns. Suggestions are hypotheses. Rerun the affected script in VibeShield to verify a correction.

```sh
npm run cli -- resume
npm run cli -- memory
npm run cli -- memory --file notes.json
npm run cli -- context "Fix cart totals" --budget 2000
npm run cli -- fix --file build.log
```

The optional JSON import accepts string fields `rules`, `decisions`, `tasks` and `notes`. Use `--cwd` to target another project and `--json` for structured output.
