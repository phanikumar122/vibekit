import {
  api,
  el,
  input,
  esc,
  heading,
  badge,
  icon,
  copy,
  warning,
  date,
  notify,
  showDialog,
  dialog,
} from './ui.js';
import { bindForm, output } from './daily.js';
import type * as tools from '@vibekit/workspace';
type Result<F extends (...args: never[]) => unknown> = Awaited<ReturnType<F>>;

export async function changes(main: HTMLElement) {
  main.innerHTML =
    heading(
      'Review & ship',
      'Compare the request with local Git changes and prepare a release draft.',
    ) +
    `
 <form class="panel editor" id="review"><label>Original request<input id="task" maxlength="2000" placeholder="Fix the mobile navigation dropdown"></label>
 <div class="errors"></div><div class="between wrap"><span class="small">Scope hints use filenames. Verify them in your Git diff.</span><button type="submit" class="primary">Review changes</button></div></form>
 <div class="split tool-results"><section id="scope" class="panel"></section><section class="panel" id="draft"></section></div>`;
  bindForm(main, 'review', async () => {
    const data = await api<Result<typeof tools.review>>('review', { task: input('task').value });
    if (!main.isConnected) return;
    el('scope').innerHTML =
      `<h2>${icon('branch')}${esc(data.branch || 'Detached HEAD')} · ${data.rows.length} files</h2><p class="small">${esc(data.validation)}</p>` +
      (data.rows
        .map(
          (r) =>
            `<div class="line"><div><code>${esc(r.file)}</code><br><span class="small">${esc(r.status)} · ${esc(r.reason)}</span></div>${badge(r.attention ? 'review' : r.reason.startsWith('Path matches') ? 'matched' : 'unrated')}</div>`,
        )
        .join('') || '<p>Your working tree is clean.</p>');
    if (!data.rows.length) {
      el('draft').innerHTML =
        '<h2>Ship Assistant</h2><p>Make a change to start a release draft.</p>';
      return;
    }
    output(el('draft'), 'Ship Assistant', data.ship, 'release.md');
    el('scope').insertAdjacentHTML(
      'beforeend',
      '<button id="correction">Copy review prompt</button>',
    );
    el('correction').onclick = () => copy(data.text);
  });
  el<HTMLFormElement>('review').requestSubmit();
}
export async function components(main: HTMLElement) {
  const data = await api<Result<typeof tools.components>>('components');
  if (!main.isConnected) return;
  main.innerHTML =
    heading(
      'Component Finder',
      'Search exported symbols, hooks and component candidates by name or file.',
    ) +
    `<section class="panel editor"><input id="symbol" type="search" placeholder="Search by name or path…" aria-label="Search exports"><div id="symbols"></div></section>`;
  function filter() {
    const matches = data.filter((r) =>
      (r.name + ' ' + r.file).toLowerCase().includes(input('symbol').value.toLowerCase()),
    );
    el('symbols').innerHTML =
      `<span class="eyebrow">${matches.length} results</span>` +
      matches
        .map(
          (r, i) =>
            `<div class="line between"><div><strong>${esc(r.name)}</strong> <span class="small">${esc(r.kind)}</span><br><code>${esc(r.file)}:${r.line}</code></div><button class="square" aria-label="Copy location of ${esc(r.name)}" data-index="${i}">${icon('copy')}</button></div>`,
        )
        .join('');
    el('symbols')
      .querySelectorAll<HTMLButtonElement>('button')
      .forEach(
        (b) =>
          (b.onclick = () => {
            const r = matches[Number(b.dataset.index)]!;
            return copy(r.file + ':' + r.line);
          }),
      );
  }
  input('symbol').oninput = filter;
  filter();
}
export async function checkpoints(main: HTMLElement) {
  const list = await api<Result<typeof tools.checkpoints>>('checkpoints');
  if (!main.isConnected) return;
  main.innerHTML =
    heading(
      'Checkpoints',
      'Save a local copy of supported source files. Restore one file at a time.',
    ) +
    `<div class="split"><div class="editor"><form class="panel editor" id="snapshot"><label>Checkpoint name<input id="label" maxlength="100" required placeholder="Before the navigation refactor"></label>
 <span class="small">Up to 2,000 source files · 512 KiB per file · 32 MiB total. Excludes hidden, linked and binary files.</span>
 <div class="errors"></div><button type="submit" class="primary">Save checkpoint</button></form>
 <section class="panel"><h2>Saved locally</h2>${list.map((s, i) => `<div class="line between"><div><strong>${esc(s.label)}</strong><br><span class="small">${esc(date(s.createdAt))} · ${s.count} saved · ${s.skipped} skipped</span></div><button data-compare="${i}">Compare</button></div>`).join('') || '<p>No checkpoints yet.</p>'}</section></div>
 <section class="panel" id="comparison"><div class="empty">${icon('history', 30)}<h3>Compare saved files</h3><p>New files stay untouched. Preview each replacement before restoring.</p></div></section></div>`;
  bindForm(main, 'snapshot', async () => {
    await api('checkpoint', { name: input('label').value });
    if (main.isConnected) {
      await checkpoints(main);
      notify('Checkpoint saved');
    }
  });
  const target = el('comparison');
  main.querySelectorAll<HTMLButtonElement>('[data-compare]').forEach(
    (b) =>
      (b.onclick = async () => {
        const id = list[Number(b.dataset.compare)]!.id;
        try {
          const s = await api<Result<typeof tools.compare>>('compare', { id });
          target.innerHTML =
            `<h2>${esc(s.label)}</h2>` +
            (s.changes
              .map(
                (r, i) =>
                  `<div class="line between"><div><code>${esc(r.name)}</code><br>${badge(r.status)}</div><button data-preview="${i}" ${r.status === 'unavailable' ? 'disabled' : ''}>Preview</button></div>`,
              )
              .join('') || '<p>All saved files match.</p>');
          target.querySelectorAll<HTMLButtonElement>('[data-preview]').forEach(
            (btn) =>
              (btn.onclick = async () => {
                try {
                  const name = s.changes[Number(btn.dataset.preview)]!.name;
                  const p = await api<Result<typeof tools.preview>>('preview', { id, name });
                  if (!main.isConnected) return;
                  showDialog(
                    'Restore ' + name + '?',
                    `<h3>Current file</h3><pre tabindex="0">${esc(p.before ?? 'File missing')}</pre><h3>Saved version</h3><pre tabindex="0">${esc(p.after)}</pre><p>Existing content will be saved in a recovery checkpoint.</p><div id="restore-error"></div><button id="restore" class="primary">Confirm restore</button>`,
                  );
                  el('restore').onclick = async () => {
                    try {
                      await api('restore', { id, name, revision: p.revision, confirmed: true });
                      if (main.isConnected) {
                        dialog().close();
                        await checkpoints(main);
                        notify('Restored ' + name);
                      }
                    } catch (e) {
                      if (el('restore-error')) el('restore-error').innerHTML = warning(e);
                    }
                  };
                } catch (e) {
                  target.innerHTML = warning(e);
                }
              }),
          );
        } catch (e) {
          target.innerHTML = warning(e);
        }
      }),
  );
}
