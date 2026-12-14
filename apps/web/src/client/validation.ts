import type { ShieldPlan, Progress } from '@vibekit/vibeshield';
import type { ChangeSet, ShieldReport } from '@vibekit/shared-types';
import {
  api,
  el,
  esc,
  icon,
  heading,
  warning,
  date,
  duration,
  download,
  badge,
  input,
  busy,
  type ReportList,
} from './ui.js';
interface Status {
  running: boolean;
  progress?: Progress;
  latest?: string;
}
function changeSummary(set: ChangeSet) {
  if (!set.available) return '<p>Git unavailable. Selected checks can still run.</p>';
  const items = [
    ...set.modified.map((f) => ['Modified', f]),
    ...set.added.map((f) => ['Added', f]),
    ...set.deleted.map((f) => ['Deleted', f]),
    ...set.renamed.map((r) => ['Renamed', r.from + ' → ' + r.to]),
  ];
  return `<p>${items.length} changed ${items.length === 1 ? 'file' : 'files'}${set.dependencyChanges ? ' · Dependency changes' : ''}</p>
 <div class="changes">${items.map(([label, file]) => `<div class="line"><span>${label}</span><code>${esc(file)}</code></div>`).join('')}</div>`;
}

function displayReport(container: HTMLElement, report: ShieldReport, name: string, link = false) {
  const { checks, changeSet } = report;
  const passed = checks.filter((c) => c.status === 'passed').length;
  const failed = checks.filter((c) => ['error', 'failed'].includes(c.status)).length;
  const status = failed ? 'failed' : passed && passed === checks.length ? 'passed' : 'skipped';
  container.innerHTML = `<section class="panel">
 <div class="between wrap"><h2>${badge(status)} ${checks.length ? passed + ' of ' + checks.length + ' passed' : 'No checks ran'}</h2>
 <button id="export">${icon('download', 16)}Export JSON</button></div>
 <p>${date(report.createdAt)} · ${duration(checks.reduce((n, c) => n + c.durationMs, 0))}</p>
 ${report.potentialConcerns.map(warning).join('')}
 ${checks
   .map(
     (c) => `<details class="finding" ${['failed', 'error'].includes(c.status) ? 'open' : ''}>
 <summary>${badge(c.status)}<span>${esc(c.name)}</span><span class="small">${duration(c.durationMs)}</span>${icon('down', 16)}</summary>
 <div class="flex wrap"><code>${esc(c.command)}</code><span class="small">Exit code ${esc(c.exitCode ?? 'unavailable')}</span></div>
 ${c.notes ? warning(c.notes) : ''}<pre tabindex="0">${esc(c.outputPreview)}</pre></details>`,
   )
   .join('')}
 ${report.nextActions.map((text) => `<p>${esc(text)}</p>`).join('')}
 ${link ? `<a class="action" href="#reports/${esc(name)}">Open saved report ${icon('arrow', 16)}</a>` : `<details class="finding"><summary>${icon('branch')}Change snapshot ${icon('down', 16)}</summary>${changeSummary(changeSet)}</details>`}
 </section>`;
  el('export').onclick = () => download(name, JSON.stringify(report, null, 2));
}

export async function shield(main: HTMLElement) {
  const [{ checks, changeSet }, status] = await Promise.all([
    api<ShieldPlan>('shield/plan'),
    api<Status>('shield/status'),
  ]);
  if (!main.isConnected) return;
  main.innerHTML =
    heading(
      'VibeShield',
      'Run trusted project scripts and inspect the results.',
      `<a class="button" href="#reports">${icon('history')}Reports</a>`,
    ) +
    `
 <div class="split">
 <section class="panel">
 <h2>${icon('terminal')}Project checks</h2><p class="small">Selected scripts run locally in the order below.</p>
 <form id="checks">${checks.map((c) => `<label class="line between"><span class="flex"><input type="checkbox" name="check" value="${esc(c.name)}" checked>${esc(c.name)}</span><code>${esc(c.command)}</code></label>`).join('') || '<p>Add a test, lint, typecheck or build script to package.json to get started.</p>'}
 <label class="line flex"><input id="changed" type="checkbox" ${changeSet.available ? '' : 'disabled'}>Only run if Git detects changes</label>
 <button id="run" class="primary">${icon('play', 16)}Run validation</button>
 </form>
 </section>
 <section class="panel"><h2>${icon('branch')}Working tree</h2>${changeSummary(changeSet)}</section>
 </div><div id="run-result" role="status"></div>`;
  const form = el<HTMLFormElement>('checks');
  const button = el<HTMLButtonElement>('run');
  const result = el('run-result');
  const selected = () => new FormData(form).getAll('check');
  const sync = () => (button.disabled = !selected().length);
  sync();
  form.onchange = sync;
  function progress(p?: Progress) {
    if (p && status.running) {
      form
        .querySelectorAll<HTMLInputElement>('[name=check]')
        .forEach((field) => (field.checked = p.plan.checks.some((c) => c.name === field.value)));
    }
    result.innerHTML = `<section class="panel"><h2><span class="spinner"></span>${p?.current ? 'Running ' + esc(p.current) : 'Preparing validation…'}</h2>
  ${p ? p.plan.checks.map((c, i) => `<div class="line between">${esc(c.command)} ${badge(p.completed[i]?.status ?? (p.current === c.name ? 'running' : 'queued'))}</div>`).join('') : ''}</section>`;
  }
  async function viewResult(name: string) {
    const { report } = await api<{ report: ShieldReport }>(
      'reports/detail?name=' + encodeURIComponent(name),
    );
    if (main.isConnected) displayReport(result, report, name, true);
  }
  async function run(resume: boolean) {
    const options = { changedOnly: input('changed').checked, checks: selected() };
    const done = busy(button, 'Validating…');
    const fields = [...form.querySelectorAll<HTMLInputElement>('input:not(:disabled)')];
    fields.forEach((f) => (f.disabled = true));
    progress(status.running ? status.progress : undefined);
    let finished = false;
    async function poll() {
      while (!finished && main.isConnected) {
        await new Promise((r) => setTimeout(r, 500));
        if (finished || !main.isConnected) return;
        const current = await api<Status>('shield/status');
        if (finished || !main.isConnected) return;
        if (!current.running) {
          if (resume) {
            if (current.latest) await viewResult(current.latest);
            else result.innerHTML = warning('Validation stopped without saving a report.');
          }
          return;
        }
        progress(current.progress);
      }
    }
    try {
      if (resume) await poll();
      else {
        poll().catch(() => {
          /* POST remains authoritative. */
        });
        const { report, name } = await api<{ report: ShieldReport; name: string }>(
          'shield/run',
          options,
        );
        if (main.isConnected) {
          displayReport(result, report, name, true);
          result.scrollIntoView({ block: 'nearest' });
        }
      }
    } catch (e) {
      result.innerHTML = warning(e);
    } finally {
      finished = true;
      done();
      fields.forEach((f) => (f.disabled = false));
      sync();
    }
  }
  form.onsubmit = (e) => {
    e.preventDefault();
    if (!button.disabled) run(false);
  };
  if (status.running) await run(true);
  else if (status.latest) await viewResult(status.latest);
}

export async function reports(main: HTMLElement) {
  const name = location.hash.split('/')[1];
  const back = `<a class="button" href="#reports">${icon('reports')}All reports</a>`;
  if (name) {
    main.innerHTML =
      heading('Validation report', 'Saved VibeShield results for this project.', back) +
      '<div id="detail"></div>';
    const detail = el('detail');
    try {
      const { report } = await api<{ report: ShieldReport }>(
        'reports/detail?name=' + encodeURIComponent(name),
      );
      if (main.isConnected) displayReport(detail, report, name);
    } catch (e) {
      detail.innerHTML = warning(e);
    }
    return;
  }
  main.innerHTML =
    heading(
      'Reports',
      'Browse validation runs saved in this project.',
      `<a class="button primary" href="#shield">${icon('shield')}Open VibeShield</a>`,
    ) +
    `
 <section class="panel"><div class="between"><h2>${icon('history')}Run history</h2><span class="small" id="count"></span></div>
 <div id="runs"></div><div id="more"></div></section>`;
  const list = el('runs'),
    more = el('more');
  let offset = 0;
  async function load() {
    more.innerHTML = '<p role="status">Loading reports…</p>';
    try {
      const data = await api<ReportList>('reports?limit=20&offset=' + offset);
      if (!main.isConnected) return;
      el('count').textContent = data.total + ' saved';
      if (!data.total)
        list.innerHTML = `<div class="empty"><span class="tile">${icon('reports', 24)}</span><h3>No reports yet</h3><p>Run validation in VibeShield to save your first report.</p></div>`;
      for (const r of data.reports) {
        const label = r.createdAt ? date(r.createdAt) : 'Unreadable report';
        list.insertAdjacentHTML(
          'beforeend',
          `<a class="line run" href="#reports/${esc(r.name)}">${badge(r.status)}<strong>${label}</strong><span>${r.passed} of ${r.checks} passed</span><span class="flex">${icon('clock', 15)}${duration(r.durationMs)}</span>${icon('right')}</a>`,
        );
      }
      offset += data.reports.length;
      more.innerHTML = offset < data.total ? '<button>Load more</button>' : '';
    } catch (e) {
      more.innerHTML = warning(e) + '<button>Try again</button>';
    }
    const button = more.querySelector('button');
    if (button) button.onclick = load;
  }
  await load();
}
