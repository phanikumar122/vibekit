# Security

VibeKit treats security as a core product requirement.

## Reporting a vulnerability

If you find a security issue, **do not** open a public issue. Please report it
privately to the repository maintainer. Include the following information.

- A description of the issue and affected component.
- Steps to reproduce or a minimal PoC.
- What data or systems could be impacted.

## Threat model & hardening

- **Deterministic by default.** No AI provider, account, or network is required.
- **Remote upload opt-in.** `VIBEKIT_ALLOW_REMOTE_AI=1` must be explicitly set
  before any project context is sent to a provider.
- **No arbitrary code execution for analysis.** VibeKit inspects files and
  manifests statically; it never runs project code to analyze it.
- **Shield runs trusted scripts only.** It discovers checks in `package.json`
  and never executes strings from untrusted AI output.
- **No destructive git ops.** VibeKit never runs `git reset --hard`,
  `git clean -fd`, or other destructive commands without explicit authorization.
- **Secrets stay local.** API keys never appear in bundles, Git, logs, or reports.

## Known limitations

- `vibekit shield` executes `package.json` scripts through a shell on Windows.
  Only run shield on repositories you trust.
- Design analysis is static; accessibility findings require manual review.
- `.vibekit/` reports may contain project file paths — treat as local data.
