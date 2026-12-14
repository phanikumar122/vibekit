import type { ProjectContext } from '@vibekit/shared-types';
import {
  api,
  el,
  esc,
  icon,
  input,
  showDialog,
  warning,
  notify,
  copy,
  busy,
  date,
  badge,
  type ReportList,
} from './ui.js';

// A projected height field. Each line is a slice through the same two peaks.
function terrain() {
  const rows = [];
  for (let j = 0; j < 60; j++) {
    const v = j / 59;
    const points = [];
    for (let i = 0; i <= 160; i++) {
      const u = i / 160;
      const ridge = (x: number, y: number, width: number, depth: number) =>
        Math.exp(-(((u - x) / width) ** 2 + ((v - y) / depth) ** 2));
      const z =
        122 * ridge(0.68, 0.37, 0.16, 0.49) +
        58 * ridge(0.37, 0.62, 0.17, 0.37) +
        48 * ridge(0.94, 0.16, 0.13, 0.38) +
        10 * Math.sin(u * 17 + v * 5) +
        8 * Math.cos(u * 9 - v * 4);
      const x = u * 820 - 90 + v * 115;
      const y = 133 + v * 115 - z;
      points.push(x.toFixed(1) + ',' + y.toFixed(1));
    }
    rows.push(
      `<polyline points="${points.join(' ')}" stroke-width="${j % 5 === 0 ? 1.5 : 0.95}" opacity="${0.44 + 0.53 * Math.sin(Math.PI * v)}" ${j % 5 ? 'stroke-dasharray="0.6 2.2"' : ''}/>`,
    );
  }
  return `<svg class="terrain" aria-hidden="true" viewBox="0 0 760 240" preserveAspectRatio="none" fill="none"><defs><linearGradient id="ocean"><stop stop-color="#22caa7" stop-opacity="0"/><stop offset=".32" stop-color="#24ebbf"/><stop offset=".72" stop-color="#7affdc"/><stop offset="1" stop-color="#11b59a"/></linearGradient></defs><g stroke="url(#ocean)" stroke-linecap="round">${rows.join('')}</g></svg>`;
}
const tools = [
  ['prompt', 'Prompt Engineer', 'Turn rough ideas into structured coding prompts.'],
  ['design', 'Design Doctor', 'Find color, type and spacing issues in your UI.'],
  ['shield', 'VibeShield', 'Run project checks and review changes before shipping.'],
] as const;
function explorer(label: string, values: [string, string][]) {
  showDialog(
    label,
    `<input type="search" id="filter" placeholder="Filter ${label.toLowerCase()}…" aria-label="Filter ${label.toLowerCase()}"><div id="results"></div>`,
  );
  const filter = input('filter');
  const results = el('results');
  const render = () => {
    const matches = values.filter((v) =>
      v.join(' ').toLowerCase().includes(filter.value.toLowerCase()),
    );
    results.innerHTML =
      matches
        .map(
          ([key, value]) =>
            `<div class="line between"><code>${esc(key)}</code><span>${esc(value)}</span></div>`,
        )
        .join('') || '<p>No results found.</p>';
  };
  filter.oninput = render;
  render();
}
function stackLabel(name: string) {
  const icons: Record<string, [string, string]> = {
    TypeScript: ['TS', '#2767b4'],
    'Next.js': ['N', '#202326'],
    React: ['⚛', '#187895'],
    ESLint: ['E', '#6551c8'],
    Vitest: ['V', '#467119'],
    Vue: ['V', '#237757'],
    Jest: ['J', '#9a3854'],
    'Tailwind CSS': ['≈', '#05789c'],
    Express: ['Ex', '#616c7b'],
  };
  const [letter, color] = icons[name] ?? [name.charAt(0), '#465b74'];
  return `<span class="stack-tag"><b aria-hidden="true" style="background:${color}">${esc(letter)}</b>${esc(name)}</span>`;
}
export async function overview(main: HTMLElement) {
  const [{ context: t, warnings }, reports] = await Promise.all([
    api<{ context: ProjectContext; warnings: string[] }>('project'),
    api<ReportList>('reports?limit=1').catch(() => null),
  ]);
  if (!main.isConnected) return;
  const name = t.name || t.rootPath.split(/[\\/]/).pop() || t.rootPath;
  const stack = t.stack.filter((s) => s !== 'unknown');
  const metrics = [
    ['folder', 'Source files', t.files.length],
    ['stack', 'Technologies', stack.length],
    ['tokens', 'Design tokens', t.designTokens.length],
    ['terminal', 'Project checks', t.testCommands.length],
  ] as const;
  const latest = reports?.reports[0];
  main.innerHTML = `<section class="hero">
    <div class="scene">${terrain()}
      <div class="intro"><div class="eyebrow"><i></i>Project overview</div>
        <h1>${esc(name)}</h1>
        <button id="path" title="Copy project path" class="plain path">${icon('folder', 16)}<code>${esc(t.rootPath)}</code>${icon('copy', 14)}</button>
        <div class="flex wrap"><button id="scan" class="primary">${icon('refresh', 16)}Rescan project</button>
        <span class="stamp">Scanned at ${new Date(t.detectedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span></div>
      </div>
    </div>
    <div class="metrics">${metrics.map(([key, label, n], idx) => `<button class="plain metric" data-idx="${idx}"><span>${icon(key, 17)}${label}</span><strong>${n.toLocaleString()}</strong></button>`).join('')}</div>
  </section>
  ${warnings.map(warning).join('')}
  <div class="between wrap section-name"><h2>Developer tools</h2><div class="flex wrap quick"><a class="action" href="#daily">Resume session</a><a class="action" href="#context">Build context</a><a class="action" href="#fix">Debug error</a></div></div>
  <div class="tools">${tools
    .map(
      ([key, label, desc]) => `<a class="panel tool ${key}" href="#${key}">
    <div class="between"><span class="tile">${icon(key, 24)}</span>${icon('open', 19)}</div>
    <h3>${label}</h3><p>${desc}</p>
  </a>`,
    )
    .join('')}</div>
  <div class="split overview">
    <section class="panel"><h2>${icon('stack', 20)}Detected stack</h2>
      <div class="tags">${stack.map(stackLabel).join('') || 'No recognized dependencies.'}</div>
      <div class="between line">Framework<strong>${esc(t.framework === 'unknown' ? 'None detected' : t.framework)}</strong></div>
      <div class="between line">Package manager<strong>${esc(t.packageManager)}</strong></div>
    </section>
    <section class="panel"><div class="between"><h2>${icon('terminal', 20)}Project checks</h2>
     <a href="#shield" class="action">VibeShield ${icon('arrow', 15)}</a></div>
     <div class="commands">${t.testCommands.map((cmd) => `<button class="plain between line" title="Copy command"><code>${esc(cmd)}</code>${icon('copy', 16)}</button>`).join('') || '<p>No supported scripts in package.json.</p>'}</div>
    </section>
  </div>
  <section class="panel latest"><div class="between"><h2>${icon('history')}Latest validation</h2><a href="#reports" class="action">Reports ${icon('arrow', 15)}</a></div>
    ${!reports ? warning('Unable to read reports.') : latest ? `<a href="#reports/${esc(latest.name)}" class="between line">${latest.createdAt ? date(latest.createdAt) : 'Unreadable report'} · ${latest.passed} of ${latest.checks} passed ${badge(latest.status)}</a>` : '<p>No reports yet. Run VibeShield to record your first validation.</p>'}
  </section>`;
  el('scan').onclick = async () => {
    const done = busy(el<HTMLButtonElement>('scan'), 'Scanning…');
    try {
      await overview(main);
      if (main.isConnected) {
        el('scan').focus({ preventScroll: true });
        notify('Project refreshed');
      }
    } catch (e) {
      done();
      notify(String(e));
    }
  };
  el('path').onclick = () => copy(t.rootPath);
  main.querySelectorAll<HTMLButtonElement>('.metric').forEach(
    (b, i) =>
      (b.onclick = () => {
        if (i === 3) {
          location.hash = 'shield';
          return;
        }
        const values: [string, string][] =
          i === 0
            ? t.files.map((f) => [f.slice(t.rootPath.length + 1), ''])
            : i === 1
              ? stack.map((name) => [name, 'Detected'])
              : t.designTokens.map((t) => [t.name, t.value]);
        explorer(metrics[i]![1], values);
      }),
  );
  main
    .querySelectorAll<HTMLButtonElement>('.commands button')
    .forEach((b) => (b.onclick = () => copy(b.textContent!)));
}
