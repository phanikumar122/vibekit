import { git, sourceNames, sourceFile } from './sources.js';

export interface Route {
  method: string;
  path: string;
  file: string;
  line: number;
}
export async function routes(root: string) {
  const found: Route[] = [];
  for (const file of await sourceNames(root)) {
    if (!/\.[cm]?[jt]sx?$/.test(file)) continue;
    const source = await sourceFile(root, file).catch(() => '');
    const next = file.match(/(?:^|\/)app\/(api\/.*)\/route\.[jt]s$/);
    source.split('\n').forEach((line, i) => {
      const record = (method: string, path: string) =>
        found.push({ method: method.toUpperCase(), path, file, line: i + 1 });
      const express = line.match(
        /^\s*(?:app|router|server|fastify)\.(get|post|put|patch|delete)\(\s*['"\x60](\/[^'"\x60$]*)['"\x60]/i,
      );
      if (express) record(express[1]!, express[2]!);
      if (next) {
        const verb = line.match(
          /^\s*export\s+(?:async\s+)?(?:function|const)\s+(GET|POST|PUT|DELETE|PATCH)\b/,
        );
        if (verb) record(verb[1]!, '/' + next[1]);
      }
    });
  }
  return found;
}
export async function github(root: string) {
  const remote = (await git(root, 'remote', 'get-url', 'origin').catch(() => '')).trim();
  const m = remote.match(
    /^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([a-z0-9_-]+\/[a-z0-9_.-]+?)(?:\.git)?$/i,
  );
  if (!m) return null;
  const url = 'https://github.com/' + m[1];
  const branch = (await git(root, 'branch', '--show-current')).trim();
  const base = (
    await git(root, 'symbolic-ref', '--short', 'refs/remotes/origin/HEAD').catch(() => '')
  )
    .trim()
    .replace(/^origin\//, '');
  const latest = (await git(root, 'log', '-1', '--format=%s').catch(() => '')).trim();
  return { url, branch, base, latest };
}
