import { detectChanges, summarizeReport } from '@vibekit/vibeshield';
import { latestReport } from './daily.js';
import { git, sourceFile, sourceNames, terms } from './sources.js';

export async function review(root: string, task = '') {
  const changes = await detectChanges(root);
  if (!changes.available) throw new Error('Open a Git working tree to review changes.');
  const keys = terms(task);
  const rows = [
    ...changes.modified.map((file) => ({ file, status: 'modified' })),
    ...changes.added.map((file) => ({ file, status: 'added' })),
    ...changes.deleted.map((file) => ({ file, status: 'deleted' })),
    ...changes.renamed.map((r) => ({ file: r.to, status: 'renamed from ' + r.from })),
  ].map((row) => {
    const matches = keys.filter((k) => row.file.toLowerCase().includes(k));
    const important = /(^|\/)(package(-lock)?\.json|.*\.lock|.*config\..+|pnpm-lock.yaml)$/.test(
      row.file,
    );
    const reason = important
      ? 'Check configuration or dependency changes'
      : matches.length
        ? 'Path matches ' + matches.join(', ')
        : keys.length
          ? 'No task terms in path. Verify scope.'
          : 'No task terms supplied';
    return {
      ...row,
      reason,
      attention: important || (!matches.length && keys.length > 0) || row.status === 'deleted',
    };
  });
  const report = await latestReport(root);
  const last = report ? summarizeReport(report) : null;
  const validation = last
    ? 'Last saved validation · ' +
      last.createdAt +
      ' · ' +
      last.passed +
      '/' +
      last.checks +
      ' passed · ' +
      last.status
    : 'No saved validation';
  const branch = (await git(root, 'branch', '--show-current')).trim();
  const summary =
    task.trim().split(/\r?\n/)[0]?.slice(0, 72) ||
    (rows.length
      ? 'Update ' +
        rows
          .slice(0, 2)
          .map((r) => r.file)
          .join(', ') +
        (rows.length > 2 ? ' and ' + (rows.length - 2) + ' more files' : '')
      : 'No local changes');
  const list = rows.map((r) => '- ' + r.status + ' · ' + r.file);
  const text = [
    '# Review request',
    task.trim(),
    validation,
    ...rows.map((r, i) => list[i] + ' — ' + r.reason),
    'Check each change against the request. Explain unexpected edits before proposing corrections. Preserve unrelated work and rerun affected tests.',
  ].join('\n');
  const ship = [
    '# Commit message',
    summary,
    '\n# Pull request',
    task.trim() || summary,
    ...list,
    '\n# Validation',
    validation,
    '\n# Changelog',
    ...['added', 'modified', 'deleted', 'renamed'].flatMap((status) => {
      const files = rows.filter((r) => r.status.startsWith(status));
      return files.length ? ['- ' + status + ' · ' + files.map((r) => r.file).join(', ')] : [];
    }),
    '\n# Before merging',
    '- [ ] Review the diff and staging area',
    ...(changes.dependencyChanges ? ['- [ ] Verify dependency and lockfile changes'] : []),
    '- [ ] Run checks on this revision',
    '- [ ] Confirm the changelog and rollback plan',
  ].join('\n');
  return { rows, validation, branch, text, ship, summary };
}

export async function components(root: string) {
  const found: { name: string; file: string; line: number; kind: string }[] = [];
  for (const file of await sourceNames(root)) {
    if (!/\.[cm]?[jt]sx?$|\.vue$|\.svelte$/.test(file)) continue;
    const text = await sourceFile(root, file).catch(() => '');
    if (!text) continue;
    if (/\.(vue|svelte)$/.test(file))
      found.push({ name: file.split('/').pop()!.split('.')[0]!, file, line: 1, kind: 'Component' });
    const lines = text.split('\n');
    lines.forEach((line, i) => {
      const m = line.match(
        /^\s*export\s+(?:default\s+)?(?:async\s+)?(?:function|class|const|let)\s+([A-Za-z_$][\w$]*)/,
      );
      if (m)
        found.push({
          name: m[1]!,
          file,
          line: i + 1,
          kind: /^[A-Z]/.test(m[1]!)
            ? 'Component candidate'
            : /^use[A-Z]/.test(m[1]!)
              ? 'Hook'
              : 'Export',
        });
    });
  }
  return found;
}
