# VibeKit 0.3 · Review changes

## Review & ship

Enter your original task to see which changed paths contain its keywords. Git supplies file statuses, including untracked files. Path matches are only hints. Read the diff and check which edits are staged before using the commit, pull request and changelog drafts. The last saved validation may predate your edits.

## Checkpoints

Name a checkpoint in the dashboard before editing. Use Compare to see modified and missing saved files. Preview the current and saved text, then confirm to replace one file. Existing content goes into a recovery checkpoint. Recreate missing parent directories before restoring. The index and newly added files stay untouched.

Checkpoints are local plaintext under `.vibekit/checkpoints/`. Keep that directory out of version control. The scanner covers up to 2,000 common web source files, at most 512 KiB each and 32 MiB combined. It skips hidden paths, binary files, links, lockfiles and Git-ignored untracked files when Git is available. Use Git for complete history and backups.

## Component Finder

Search by name or path and copy the source location. The finder recognizes named JavaScript and TypeScript declarations exported on one line, plus Vue and Svelte filenames. Uppercase names are component candidates.

## CLI

```sh
npm run cli -- review "Fix the cart total"
npm run cli -- ship "Fix the cart total"
npm run cli -- components Cart
npm run cli -- checkpoint "Before checkout changes"
npm run cli -- checkpoint
npm run cli -- compare <checkpoint-id>
npm run cli -- visual http://localhost:5173/cart --baseline
npm run cli -- visual http://localhost:5173/cart
```

Use Chrome or set `CHROME_PATH`. The visual command captures 390 × 844 and 1440 × 900 viewports for a trusted local URL. It stores screenshots by URL in `.vibekit/visual/`. Run with `--baseline` to create or replace the reference, then without it to write current images and pink pixel differences. Exit code 1 means a difference or a command error. Freeze dynamic content for repeatable comparisons.
