import { api, el, input, esc, icon, heading, copy, download, busy, notify, warning } from './ui.js';
import type { resume, buildContext, diagnose, Memory } from '@vibekit/workspace';
type Session = Awaited<ReturnType<typeof resume>>;
type Context = Awaited<ReturnType<typeof buildContext>>;
export function bindForm(main: HTMLElement, id: string, action: () => Promise<void>) {
  const form = el<HTMLFormElement>(id);
  form.onsubmit = async (event) => {
    event.preventDefault();
    const button = form.querySelector<HTMLButtonElement>('button[type=submit]')!;
    if (button.disabled) return;
    const done = busy(button, 'Working…');
    const error = form.querySelector<HTMLElement>('.errors')!;
    error.replaceChildren();
    try {
      await action();
    } catch (e) {
      error.innerHTML = warning(e);
    } finally {
      if (main.isConnected) done();
    }
  };
}
export function output(target: HTMLElement, title: string, text: string, file: string, info = '') {
  target.innerHTML = `<h2>${esc(title)}</h2>${info}<pre tabindex="0" class="preview">${esc(text)}</pre><div class="flex wrap"><button class="copyText">${icon('copy', 16)}Copy</button><button class="saveText">${icon('download', 16)}${esc(file)}</button></div>`;
  target.querySelector<HTMLButtonElement>('.copyText')!.onclick = () => copy(text);
  target.querySelector<HTMLButtonElement>('.saveText')!.onclick = () => download(file, text);
}
export async function daily(main: HTMLElement) {
  const s = await api<Session>('resume');
  if (!main.isConnected) return;
  const fields = [
    ['rules', 'Project rules', 'Reuse our existing design tokens'],
    ['decisions', 'Decisions', 'Why did you choose this approach?'],
    ['tasks', 'Next steps', 'One task per line'],
    ['notes', 'Session handoff', 'What worked? What is still blocked?'],
  ] as const;
  main.innerHTML =
    heading('Memory & resume', 'Save project conventions and pick up where you left off.') +
    `
 <div class="panel summary">${[
   ['Branch', s.branch || '—'],
   ['Changes', s.git ? s.changes : '—'],
   ['Failed checks', s.last ? s.failed.length : '—'],
   ['Next steps', s.memory.tasks.split('\n').filter(Boolean).length],
 ]
   .map(([k, v]) => `<div><span>${k}</span><strong>${esc(v)}</strong></div>`)
   .join('')}</div>
 ${s.stale ? warning('The detected stack changed. Review your saved rules.') : ''}
 <div class="split">
 <form class="panel editor" id="memory"><h2>${icon('daily')}Project memory</h2>
 <span class="small">Rules and decisions are included in locally generated prompts. Tasks and handoff notes stay in the session brief.</span>
 ${fields.map(([key, label, hint]) => `<label>${label}<textarea id="${key}" maxlength="8000" placeholder="${hint}">${esc(s.memory[key])}</textarea></label>`).join('')}
 <div class="errors"></div><button type="submit" class="primary">Save memory</button></form>
 <div class="editor"><section class="panel" id="brief"></section>
 <section class="panel editor"><h2>Agent instructions</h2><span class="small">Export your saved rules, decisions and project checks.</span><div class="flex wrap">${['AGENTS.md', 'CLAUDE.md', 'vibekit.mdc'].map((name) => `<button data-export="${name}">${name}</button>`).join('')}</div></section></div></div>`;
  output(el('brief'), 'Session brief', s.text, 'resume.md');
  main
    .querySelectorAll<HTMLButtonElement>('[data-export]')
    .forEach(
      (b) =>
        (b.onclick = () =>
          download(
            b.dataset.export!,
            b.dataset.export!.endsWith('.mdc')
              ? '---\nalwaysApply: true\n---\n' + s.guide
              : s.guide,
          )),
    );
  bindForm(main, 'memory', async () => {
    const updated = await api<Memory>('memory', {
      ...Object.fromEntries(fields.map(([k]) => [k, input(k).value])),
      revision: s.memory.revision,
    });
    s.memory = updated;
    if (main.isConnected) {
      await daily(main);
      notify('Project memory saved');
    }
  });
}
export async function context(main: HTMLElement) {
  main.innerHTML =
    heading('Context Builder', 'Choose the source excerpts your coding agent needs.') +
    `<div class="split">
 <form id="builder" class="panel editor"><h2>${icon('context')}Task & budget</h2>
 <label>What are you working on?<textarea required maxlength="4000" id="request" placeholder="Add a wishlist to the product card"></textarea></label>
 <label>Estimated token limit<input type="number" min="250" max="20000" id="budget" value="3000" required></label>
 <div id="choices"></div><div class="errors"></div><button type="submit" class="primary">Build context</button>
 </form><section id="packet" class="panel"><div class="empty">${icon('code', 28)}<h3>Preview your context</h3><p>Review excerpts before sharing. Token counts are estimates.</p></div></section></div>`;
  let files: string[] | undefined;
  input('request').oninput = () => {
    files = undefined;
    el('choices').replaceChildren();
  };
  bindForm(main, 'builder', async () => {
    const data = await api<Context>('context', {
      text: input('request').value,
      budget: Number(input('budget').value),
      files,
    });
    if (!main.isConnected) return;
    files = files ?? [...data.included, ...data.omitted];
    el('choices').innerHTML =
      `<input type="search" id="find" placeholder="Filter files…" aria-label="Filter files"><p class="small">Ranked by task terms and local imports. Rebuild after changing the selection.</p>
  <div class="choose">${data.files.map((f) => `<label class="line flex"><input type="checkbox" value="${esc(f.name)}" ${files!.includes(f.name) ? 'checked' : ''}><span><code>${esc(f.name)}</code>${f.imports.length ? '<br><span class="small">Uses ' + esc(f.imports.slice(0, 3).join(', ')) + '</span>' : ''}</span></label>`).join('') || '<p>No supported files.</p>'}</div>`;
    input('find').oninput = () =>
      main
        .querySelectorAll<HTMLElement>('.choose label')
        .forEach(
          (row) =>
            (row.style.display = row
              .textContent!.toLowerCase()
              .includes(input('find').value.toLowerCase())
              ? ''
              : 'none'),
        );
    el('choices').onchange = () =>
      (files = [...main.querySelectorAll<HTMLInputElement>('.choose input:checked')].map(
        (c) => c.value,
      ));
    output(
      el('packet'),
      'Context preview',
      data.text,
      'context.md',
      `<p>${data.included.length} files · About ${data.tokens} / ${data.budget} tokens</p>${data.omitted.length ? warning('Outside the budget or unavailable: ' + data.omitted.join(', ')) : ''}${data.skipped ? warning(data.skipped + ' files could not be included.') : ''}`,
    );
  });
}
export async function fix(main: HTMLElement) {
  const { failed } = await api<Session>('resume');
  if (!main.isConnected) return;
  main.innerHTML =
    heading(
      'Error to Fix',
      'Turn a stack trace or a failed check into a focused debugging request.',
    ) +
    `<div class="split"><form class="panel editor" id="diagnosis">
 <h2>${icon('terminal')}Error output</h2>
 ${failed.length ? `<label>Import from last validation<select id="failed"><option value="">Choose a failed check</option>${failed.map((c, i) => `<option value="${i}">${esc(c.name)}</option>`).join('')}</select></label>` : ''}
 <label>Paste an error<textarea required class="large" id="log" maxlength="20000" placeholder="TypeError: Cannot read properties of undefined"></textarea></label>
 <div class="errors"></div><button type="submit" class="primary">Analyze error</button>
 <a href="#shield" class="action">Open VibeShield to rerun checks ${icon('arrow')}</a></form>
 <section class="panel" id="diagnosed"><div class="empty">${icon('fix', 25)}<h3>Debugging prompt</h3><p>Look for likely causes and matching source paths locally.</p></div></section></div>`;
  if (failed.length)
    input('failed').onchange = () => {
      if (input('failed').value !== '')
        input('log').value = failed[Number(input('failed').value)]!.outputPreview;
    };
  bindForm(main, 'diagnosis', async () => {
    const d = await api<Awaited<ReturnType<typeof diagnose>>>('fix', { text: input('log').value });
    if (main.isConnected)
      output(
        el('diagnosed'),
        d.title,
        d.text,
        'debug.md',
        `<p class="small">${esc(d.confidence)}</p><p>${esc(d.hint)}</p>`,
      );
  });
}
