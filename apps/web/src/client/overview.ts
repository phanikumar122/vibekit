import type { ProjectContext } from '@vibekit/shared-types';
import {
  hosted,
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

// Each circuit board is another way to open the corresponding project metric.
function boards() {
  const top =
    'M-136 -6L-14 -63Q0 -70 14 -63L136 -6Q149 0 136 6L14 63Q0 70 -14 63L-136 6Q-149 0 -136 -6Z';
  const edge =
    'M-142.5 0Q-142.5 3 -136 6L-14 63Q0 70 14 63L136 6Q142.5 3 142.5 0V11Q142.5 14 136 17L14 74Q0 81 -14 74L-136 17Q-142.5 14 -142.5 11Z';
  const labels = ['Files', 'Stack', 'Tokens', 'Checks'];
  const plates = labels.map(
    (label, i) => `
 <g transform="translate(206 ${83 + i * 43})" class="board" data-layer="${i}">
 <path d="${top}" transform="translate(0 11)" fill="transparent"/>
 <g class="slab">
 <path d="${edge}" fill="url(#${i ? 'metal' : 'rim'})" stroke="${i ? '#868686' : '#dfff59'}" stroke-width=".9"/>
 <path d="${top}" fill="url(#${i ? 'carbon' : 'acid'})" stroke="${i ? '#ccc' : '#efff9e'}" stroke-width="1.4"/>
 <path d="${top}" fill="none" stroke="${i ? '#c7ef00' : '#000'}" stroke-opacity=".48" stroke-dasharray="3 3" transform="scale(.90 .87)"/>
 ${
   i
     ? ''
     : `<g transform="matrix(2.35 1.1 -2.35 1.1 -5 -42)">
 <path d="M0 4h9l8 17L27 1h9L19 35h-5z M25 35l11-22 4 8-7 14z" fill="#000"/></g>
 <path d="M-125 0h6m119 -57v4m119 53h6M0 53v4" stroke="#000" opacity=".6" stroke-width="2"/>`
 }
 <g transform="matrix(1 .467 0 1 -127 15.5)" fill="${i ? '#c7ef00' : '#000'}">
 <rect width="17" height="3" rx="1.5"/><rect x="22" width="4" height="3" rx="1"/><rect x="30" width="4" height="3" rx="1"/>
 </g>
 <path d="M42 51l33 -15m5 -2 5 -2.3" stroke="${i ? '#eaeaea' : '#000'}" opacity=".52" stroke-width="2"/>
 </g>
 <g class="callout">
 <path d="M137 3H162l16 -12h13" fill="none" stroke="currentColor" opacity=".72"/>
 <circle cx="137" cy="3" r="3" fill="currentColor" stroke="#000"/>
 <rect x="162" y="-29" width="104" height="41" fill="transparent"/>
 <text x="198" y="-5" fill="currentColor">${label}</text>
 </g></g>`,
  );
  return `<svg class="boards" viewBox="0 0 480 304" aria-hidden="true">
 <defs>
 <linearGradient id="acid" x2=".35" y2="1"><stop stop-color="#eaff84"/><stop offset=".48" stop-color="#c7ef00"/><stop offset="1" stop-color="#b4d800"/></linearGradient>
 <linearGradient id="carbon" x2="0" y2="1"><stop stop-color="#111"/><stop offset=".6" stop-color="#080808"/><stop offset="1" stop-color="#363636"/></linearGradient>
 <linearGradient id="metal"><stop stop-color="#777"/><stop offset=".03" stop-color="#252525"/><stop offset=".48" stop-color="#111"/><stop offset=".5" stop-color="#696969"/><stop offset=".53" stop-color="#444"/><stop offset=".98" stop-color="#111"/><stop offset="1" stop-color="#777"/></linearGradient>
 <linearGradient id="rim"><stop stop-color="#dfff41"/><stop offset=".05" stop-color="#849e00"/><stop offset=".48" stop-color="#94b100"/><stop offset=".5" stop-color="#eaff7d"/><stop offset=".53" stop-color="#c7ef00"/><stop offset="1" stop-color="#9dbd00"/></linearGradient>
 <pattern id="grid" width="120" height="56" patternUnits="userSpaceOnUse"><path d="M0 0L120 56M0 56L120 0" stroke="#eaeaea" stroke-width=".7" opacity=".18"/></pattern>
 </defs>
 <g pointer-events="none">
 <rect x="-170" y="-50" width="770" height="430" fill="url(#grid)"/>
 <g stroke="#c7ef00" stroke-width="1" fill="none" opacity=".65">
 <path d="M-84 257L25 206V178L105 140M-20 48L26 69V95L99 129M243 250L391 319M296 77L410 24H447L530 -15M260 61L335 26V-5M320 232L368 254H405L500 298"/>
 <g fill="#c7ef00"><circle cx="25" cy="178" r="2.4"/><circle cx="26" cy="95" r="2.4"/><circle cx="405" cy="254" r="2.4"/><circle cx="410" cy="24" r="2.4"/></g>
 </g>
 <path d="M8 36h10m-5 -5v10M53 262h10m-5 -5v10M440 265h10m-5 -5v10" stroke="#eaeaea" opacity=".65"/>
 </g>
 ${plates.reverse().join('')}
 </svg>`;
}

function linkBoards(main: HTMLElement) {
  const hero = el('hero');
  const metrics = main.querySelectorAll<HTMLButtonElement>('.metric');
  const layers = main.querySelectorAll<SVGGElement>('.board');
  for (const layer of layers) {
    const index = Number(layer.dataset.layer);
    const metric = metrics[index]!;
    layer.onclick = () => metric.click();
    const highlight = () => {
      layer.classList.add('highlight');
      metric.classList.add('highlight');
    };
    const clear = () => {
      layer.classList.remove('highlight');
      metric.classList.remove('highlight');
    };
    for (const element of [layer, metric]) {
      element.onpointerenter = highlight;
      element.onpointerleave = clear;
    }
    metric.onfocus = highlight;
    metric.onblur = clear;
  }
  const scene = hero.querySelector<HTMLElement>('.scene')!;
  scene.onpointermove = (event) => {
    if (event.pointerType !== 'mouse' || matchMedia('(prefers-reduced-motion: reduce)').matches)
      return;
    const box = scene.getBoundingClientRect();
    scene.style.setProperty('--dx', ((event.clientX - box.left) / box.width - 0.5) * 15 + 'px');
    scene.style.setProperty('--dy', ((event.clientY - box.top) / box.height - 0.5) * 10 + 'px');
  };
  scene.onpointerleave = () => {
    scene.style.removeProperty('--dx');
    scene.style.removeProperty('--dy');
  };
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
  const icons: Record<string, string> = {
    TypeScript: 'TS',
    'Next.js': 'N',
    React: '⚛',
    ESLint: 'E',
    Vitest: 'V',
    Vue: 'V',
    Jest: 'J',
    'Tailwind CSS': '≈',
    Express: 'Ex',
  };
  return `<span class="stack-tag"><b aria-hidden="true">${esc(icons[name] ?? name.charAt(0))}</b>${esc(name)}</span>`;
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
  main.innerHTML = `<section class="hero" id="hero">
    <div class="scene">${boards()}
      <div class="intro"><div class="eyebrow">${icon('branch', 15)}Project overview</div>
        <h1>${esc(name)}<span aria-hidden="true">.</span></h1>
        <button id="path" title="Copy project path" class="plain path">${icon('folder', 16)}<code>${esc(t.rootPath)}</code>${icon('copy', 14)}</button>
        <div class="flex wrap">${
          hosted
            ? `<button id="browse" class="primary">${icon('folder', 16)}Explore files</button>
        <a class="action" href="#prompt">Try a prompt ${icon('arrow', 15)}</a>`
            : `<button id="scan" class="primary">${icon('refresh', 16)}Rescan project</button>
        <span class="stamp">${icon('clock', 14)} Scanned at ${new Date(t.detectedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>`
        }</div>
      </div>
    </div>
    <div class="metrics">${metrics.map(([key, label, n], idx) => `<button class="plain metric" data-idx="${idx}"><span>${icon(key, 17)}${label}</span><strong>${n.toLocaleString()}</strong>${icon('open', 15)}</button>`).join('')}</div>
  </section>
  ${warnings.map(warning).join('')}
  <div class="between wrap section-name"><h2>Developer tools</h2><div class="flex wrap quick"><a class="action" href="#daily">${icon('history', 15)} Resume session</a><a class="action" href="#context">${icon('context', 15)} Build context</a><a class="action" href="#fix">${icon('fix', 15)} Debug error</a></div></div>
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
    ${!reports ? warning('Unable to read reports.') : latest ? `<a href="#reports/${esc(latest.name)}" class="between line">${latest.createdAt ? date(latest.createdAt) : 'Unreadable report'} · ${latest.passed} of ${latest.checks} passed ${badge(latest.status)}</a>` : `<p>${hosted ? 'Run VibeShield locally to save validation reports.' : 'No reports yet. Run VibeShield to record your first validation.'}</p>`}
  </section>`;
  linkBoards(main);
  if (hosted)
    el('browse').onclick = () => main.querySelector<HTMLButtonElement>('.metric')!.click();
  else
    el('scan').onclick = async () => {
      el('hero').classList.add('scanning');
      const done = busy(el<HTMLButtonElement>('scan'), 'Scanning…');
      try {
        await overview(main);
        if (main.isConnected) {
          el('scan').focus({ preventScroll: true });
          notify('Project refreshed');
        }
      } catch (e) {
        main.querySelector('.hero')?.classList.remove('scanning');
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
