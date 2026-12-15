import { daily, context, fix } from './daily.js';
import { hosted, heading, api, dialog, el, esc, icon, input, showDialog, warning } from './ui.js';
import { overview } from './overview.js';
import { promptPage } from './prompt.js';
import { design } from './design.js';
import { reports, shield } from './validation.js';

import { changes, checkpoints, components } from './changes.js';
import { playground, integrations } from './integrations.js';
const pages = {
  playground,
  integrations,
  changes,
  checkpoints,
  components,
  overview,
  daily,
  context,
  fix,
  reports,
  prompt: promptPage,
  design,
  shield,
};
const localFeatures: Record<string, string> = {
  shield: 'Run the checks defined in your project and inspect the output.',
  reports: 'Browse reports saved by VibeShield in your project folder.',
  changes: 'Review modified files and draft release notes from your Git working tree.',
  checkpoints: 'Save snapshots of your source files and restore individual edits.',
  playground: 'Discover local routes and send requests to a development server.',
};
const links = [...document.querySelectorAll<HTMLAnchorElement>('nav a')];
const shortcut = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl';
links.forEach((link) => link.insertAdjacentHTML('afterbegin', icon(link.hash.slice(1), 19)));
if (hosted)
  for (const link of links) {
    if (Object.hasOwn(localFeatures, link.hash.slice(1))) {
      link.classList.add('local-only');
      link.setAttribute('aria-description', 'Requires the local dashboard');
    }
  }
el('divider').innerHTML = icon('right', 14);
el('toggle').innerHTML = icon('panel', 19);
el('jump').innerHTML =
  `${icon('search', 17)}<span>Quick navigation</span> <kbd>${shortcut} K</kbd>`;

el('jump').setAttribute('aria-keyshortcuts', shortcut === '⌘' ? 'Meta+k' : 'Control+k');
el('help').insertAdjacentHTML('afterbegin', icon('keyboard'));
const themeButton = el('theme');
function theme(light: boolean) {
  document.documentElement.dataset.theme = light ? 'light' : 'dark';
  themeButton.innerHTML = icon(light ? 'moon' : 'sun', 20);
  themeButton.title = light ? 'Switch to dark mode' : 'Switch to light mode';
  themeButton.setAttribute('aria-label', themeButton.title);
}
try {
  theme(localStorage.getItem('vibekit-theme') === 'light');
} catch {
  theme(false);
}
themeButton.onclick = () => {
  theme(document.documentElement.dataset.theme !== 'light');
  try {
    localStorage.setItem('vibekit-theme', document.documentElement.dataset.theme!);
  } catch {
    /* Theme remains active for this tab. */
  }
};
const compact = matchMedia('(max-width: 860px)');
const sidebar = el('sidebar');
function collapse(hidden: boolean) {
  sidebar.inert = hidden;
  el('workspace').inert = compact.matches && !hidden;
  el('scrim').hidden = hidden || !compact.matches;
  el('toggle').setAttribute('aria-expanded', String(!hidden));
  document.body.classList.toggle('collapsed', hidden);
}
function resize() {
  collapse(compact.matches);
}
resize();
compact.onchange = resize;
el('toggle').onclick = () => {
  collapse(!sidebar.inert);
  if (compact.matches && !sidebar.inert) sidebar.querySelector('a')?.focus();
};
function closeDrawer() {
  collapse(true);
  el('toggle').focus();
}
el('dismiss').innerHTML = icon('x');
el('dismiss').onclick = closeDrawer;
el('scrim').onclick = closeDrawer;
sidebar.addEventListener('click', (e) => {
  if (compact.matches && (e.target as Element).closest('a')) collapse(true);
});
el('help').onclick = () =>
  showDialog(
    'Keyboard shortcuts',
    [
      ['Quick navigation', shortcut + ' K'],
      ['Generate prompt', shortcut + ' Enter'],
      ['Show shortcuts', '?'],
      ['Close menu', 'Esc'],
    ]
      .map(([label, key]) => `<div class="line between">${label}<kbd>${key}</kbd></div>`)
      .join(''),
  );
el('jump').onclick = () => {
  showDialog(
    'Quick navigation',
    `<input type="search" id="filter" placeholder="Search tools and pages…" aria-label="Search pages" autocomplete="off"><div id="results"></div>`,
  );
  const results = el('results');
  const filter = input('filter');
  function search() {
    results.innerHTML =
      links
        .filter((a) => a.textContent!.toLowerCase().includes(filter.value.toLowerCase()))
        .map((a) => `<a class="line" href="${a.hash}">${a.innerHTML}${icon('arrow')}</a>`)
        .join('') || '<p>No matching pages.</p>';
  }
  results.onclick = (e) => {
    if ((e.target as Element).closest('a')) dialog().close();
  };
  filter.oninput = search;
  search();
  filter.onkeydown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      results.querySelector('a')?.click();
    }
    if (e.key === 'ArrowDown') results.querySelector('a')?.focus();
  };
  results.onkeydown = (e) => {
    const item = e.target as HTMLElement;
    if (e.key === 'ArrowDown') (item.nextElementSibling as HTMLElement)?.focus();
    if (e.key === 'ArrowUp') ((item.previousElementSibling as HTMLElement) ?? filter).focus();
  };
};
addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    el('jump').click();
  }
  if (dialog().open) {
    if (e.key === 'Escape') {
      e.preventDefault();
      dialog().close();
    }
    return;
  }
  if (e.key === 'Escape' && compact.matches && !sidebar.inert) {
    closeDrawer();
  }
  if (e.key === '?' && !(e.target as HTMLElement).matches('input,textarea,select'))
    el('help').click();
});
dialog().onclick = (e) => {
  const r = dialog().getBoundingClientRect();
  if (
    e.target === dialog() &&
    (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
  )
    dialog().close();
};
const project = el('project');
api<{ active: number; projects: { id: number; name: string; root: string }[] }>('projects')
  .then(({ active, projects }) => {
    const selected = projects[active]!;
    project.innerHTML =
      icon('folder', 17) + '<span>' + esc(selected.name) + '</span>' + icon('down', 15);
    project.setAttribute('aria-label', 'Switch project, current project ' + selected.name);
    project.title = selected.root;
    project.onclick = () =>
      showDialog(
        'Switch project',
        projects
          .map(
            (p) =>
              '<a class="line" href="?project=' +
              p.id +
              '#overview">' +
              icon(p.id === active ? 'check' : 'folder') +
              esc(p.root) +
              '</a>',
          )
          .join('') +
          (hosted
            ? '<p class="small">Run the local dashboard to open your own project.</p>'
            : '<p class="small">Set VIBEKIT_PROJECTS before starting the server to add more folders.</p>'),
      );
  })
  .catch(() => (project.textContent = 'Disconnected'));
document.querySelector<HTMLAnchorElement>('.skip')!.onclick = (e) => {
  e.preventDefault();
  el('content').focus();
};
async function navigate() {
  const route = location.hash.slice(1).split('/')[0] || 'overview';
  const key = (Object.hasOwn(pages, route) ? route : 'overview') as keyof typeof pages;
  if (dialog().open) dialog().close();
  if (compact.matches) collapse(true);
  links.forEach((a) => {
    if (a.hash === '#' + key) {
      a.setAttribute('aria-current', 'page');
      el('view').textContent = a.textContent;
      document.title = a.textContent + ' · VibeKit';
    } else a.removeAttribute('aria-current');
  });
  const old = el('content');
  const main = old.cloneNode(false) as HTMLElement;
  old.replaceWith(main);
  main.innerHTML = '<p role="status" class="flex"><span class="spinner"></span>Loading…</p>';
  main.focus({ preventScroll: true });
  window.scrollTo(0, 0);
  try {
    if (hosted && Object.hasOwn(localFeatures, key)) {
      const title = el('view').textContent!;
      const checks =
        key === 'shield'
          ? (await api<{ context: { testCommands: string[] } }>('project')).context.testCommands
          : [];
      main.innerHTML =
        heading(title, localFeatures[key]!) +
        `<section class="panel editor">
 <h2>${icon(key)}Available in the local dashboard</h2>
 <p>The web demo keeps your computer private. Run VibeKit locally to use ${esc(title)} with your own project.</p>
 ${checks.length ? '<div><h3>Sample project scripts</h3><pre>' + esc(checks.join('\n')) + '</pre></div>' : ''}
 <div><h3>Get started</h3><pre>git clone https://github.com/phanikumar122/vibekit.git
cd vibekit
npm ci
npm run build
npm run web -- --cwd /path/to/project</pre></div>
 <div class="flex wrap"><a class="button primary" href="https://github.com/phanikumar122/vibekit#quick-start">Setup guide ${icon('open')}</a><a class="button" href="#overview">Back to demo</a></div></section>`;
      return;
    }
    await pages[key](main);
  } catch (e) {
    if (!main.isConnected) return;
    main.innerHTML = warning(e) + '<button id="retry">Try again</button>';
    el('retry').onclick = navigate;
  }
}
addEventListener('hashchange', navigate);
navigate();
