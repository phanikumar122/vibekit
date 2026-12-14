import type { GeneratedPrompt, PromptEvaluation } from '@vibekit/shared-types';
import type { PromptHistoryEntry } from '@vibekit/prompt-engine';
import { api, el, esc, input, icon, heading, warning, copy, busy, date, download } from './ui.js';

interface Options {
  categories: Record<string, string>;
  ai: { provider: string; enabled: boolean };
}
const draft = { original: '', category: 'feature', detailLevel: 'balanced', constraints: '' };
let output: PromptHistoryEntry | undefined;
export async function promptPage(main: HTMLElement) {
  const { categories, ai } = await api<Options>('prompt/options');
  if (!main.isConnected) return;
  main.innerHTML =
    heading('Prompt Engineer', 'Write your request and turn it into a project-specific brief.') +
    `
 <div class="split prompt-grid">
  <form class="panel" id="composer">
   <div class="between"><h2>${icon('prompt', 21)}Your request</h2><button type="button" class="plain action" id="clear">Clear</button></div>
   <label class="sr-only" for="original">Original prompt</label>
   <textarea name="original" id="original" maxlength="16000" required placeholder="Add a dark mode toggle to the settings page and remember my choice.">${esc(draft.original)}</textarea>
   <details id="quality"><summary>Draft score <span id="score" role="status">—</span></summary>
    <p class="small">A heuristic based on seven writing rules.</p><div id="rules"></div></details>
   <div class="fields">
    <label>Category<select id="category">${Object.entries(categories)
      .map(([key, name]) => `<option value="${esc(key)}">${esc(name)}</option>`)
      .join('')}</select></label>
    <label>Detail level<select id="detailLevel"><option value="concise">Concise</option><option value="balanced">Balanced</option><option value="detailed">Detailed</option></select></label>
   </div>
   <label>Constraints <span class="muted">· Optional</span>
    <textarea id="constraints" rows="2" maxlength="10000" placeholder="One per line, e.g. Keep existing keyboard shortcuts">${esc(draft.constraints)}</textarea>
   </label>
   ${ai.enabled ? `<label class="flex"><input id="ai" type="checkbox">Send only my request to ${esc(ai.provider)} for additional checks</label>` : ''}
   <div id="prompt-error"></div>
   <div class="between wrap"><span class="small" id="mode">Local generation</span><button class="primary" id="generate">${icon('prompt')}Improve prompt</button></div>
  </form>
  <section class="panel output"><div class="between"><h2>${icon('reports', 20)}Improved prompt</h2><span id="result-score"></span></div>
   <div id="result"></div>
  </section>
 </div>
 <section class="panel"><div class="between wrap"><h2>${icon('history', 20)}Prompt history</h2><input id="search" type="search" aria-label="Search prompt history" placeholder="Search history…"></div><div id="history"></div></section>`;
  const form = el<HTMLFormElement>('composer');
  const original = input('original');
  const generate = el<HTMLButtonElement>('generate');
  function fill() {
    for (const [key, value] of Object.entries(draft)) input(key).value = value;
  }
  fill();
  const aiToggle = input('ai');
  if (aiToggle)
    aiToggle.onchange = () =>
      (el('mode').textContent = aiToggle.checked ? 'AI enrichment' : 'Local generation');
  function renderOutput() {
    const item = output;
    el('result-score').textContent = item ? item.score + '/100' : '';
    if (!item) {
      el('result').innerHTML =
        `<div class="empty"><span class="tile">${icon('prompt', 25)}</span><h3>Ready for your idea</h3><p>Your brief will include project context, constraints and acceptance criteria.</p></div>`;
      return;
    }
    el('result').innerHTML =
      `<p class="small">Heuristic score · ${item.provider && item.provider !== 'none' ? esc(item.provider) : 'Local generation'}</p>
   <pre tabindex="0">${esc(item.improved)}</pre>
   <div class="flex wrap"><button id="copy">${icon('copy', 16)}Copy prompt</button><button id="download">${icon('download', 16)}Markdown</button></div>`;
    el('copy').onclick = () => copy(item.improved);
    el('download').onclick = () => download('prompt.md', item.improved);
  }
  renderOutput();
  let timer = 0,
    revision = 0;
  function evaluate() {
    const text = original.value.trim();
    clearTimeout(timer);
    const rev = ++revision;
    el('score').textContent = text ? '…' : '0/100';
    el('rules').textContent = text ? 'Checking…' : 'Write a request to see which rules it meets.';
    if (!text) return;
    timer = window.setTimeout(async () => {
      try {
        const data = await api<PromptEvaluation>('prompt/evaluate', { original: text });
        if (!main.isConnected || revision !== rev) return;
        el('score').textContent = data.score + '/100';
        el('rules').innerHTML = data.checks
          .map(
            (c) =>
              `<div class="flex small"><span class="${c.passed ? 'good' : 'muted'}">${icon(c.passed ? 'check' : 'x', 14)}<span class="sr-only">${c.passed ? 'Met' : 'Missing'}</span></span>${esc(c.label)}</div>`,
          )
          .join('');
      } catch {
        if (main.isConnected && revision === rev) {
          el('score').textContent = 'Unavailable';
          el('rules').textContent = 'Try editing your request again.';
        }
      }
    }, 240);
  }
  evaluate();
  form.oninput = (e) => {
    for (const key of Object.keys(draft) as Array<keyof typeof draft>)
      draft[key] = input(key).value;
    if (e.target === original) evaluate();
    if (output && e.target !== aiToggle) {
      output = undefined;
      renderOutput();
    }
    el('prompt-error').replaceChildren();
  };
  el('clear').onclick = () => {
    original.value = '';
    input('constraints').value = '';
    original.dispatchEvent(new Event('input', { bubbles: true }));
    output = undefined;
    renderOutput();
    original.focus();
  };
  let historyRevision = 0;
  async function history() {
    const h = ++historyRevision;
    try {
      const data = await api<{ history: PromptHistoryEntry[] }>('prompt/history');
      if (!main.isConnected || h !== historyRevision) return;
      const search = input('search');
      const render = () => {
        const entries = data.history.filter((row) =>
          row.original.toLowerCase().includes(search.value.toLowerCase()),
        );
        const list = el('history');
        list.innerHTML =
          entries
            .map(
              (row) =>
                `<button class="plain line between entry"><span>${esc(row.original)}</span><span class="small">${date(row.createdAt)} · ${row.score}/100</span>${icon('right', 16)}</button>`,
            )
            .join('') ||
          `<p>${data.history.length ? 'No matching prompts.' : 'Your last 50 prompts will appear here.'}</p>`;
        list.querySelectorAll('button').forEach(
          (button, i) =>
            (button.onclick = () => {
              if (generate.disabled) return;
              const row = entries[i]!;
              Object.assign(draft, {
                original: row.original,
                category:
                  row.category && Object.hasOwn(categories, row.category)
                    ? row.category
                    : 'feature',
                detailLevel: row.detailLevel ?? 'balanced',
                constraints: row.constraints?.join('\n') ?? '',
              });
              output = row;
              fill();
              evaluate();
              renderOutput();
              el('prompt-error').replaceChildren();
              original.focus({ preventScroll: true });
              window.scrollTo(0, 0);
            }),
        );
      };
      search.oninput = render;
      render();
    } catch (e) {
      if (main.isConnected) el('history').innerHTML = warning(e);
    }
  }
  history();
  form.onkeydown = (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      form.requestSubmit();
    }
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (generate.disabled) return;
    const data = {
      original: original.value.trim(),
      category: input('category').value,
      detailLevel: input('detailLevel').value as PromptHistoryEntry['detailLevel'],
      constraints: input('constraints')
        .value.split('\n')
        .map((c) => c.trim())
        .filter(Boolean),
      save: true,
      enrich: Boolean(aiToggle?.checked),
    };
    const done = busy(generate, 'Generating…');
    const fields = [...form.querySelectorAll<HTMLInputElement>('textarea,input,select,#clear')];
    fields.forEach((f) => (f.disabled = true));
    el('prompt-error').replaceChildren();
    try {
      const result = await api<GeneratedPrompt & { warning?: string }>('prompt/improve', data);
      if (!main.isConnected) return;
      output = {
        ...data,
        improved: result.improved,
        score: result.evaluation.score,
        createdAt: result.generatedAt,
        provider: result.provider,
      };
      renderOutput();
      history();
      if (result.warning) el('prompt-error').innerHTML = warning(result.warning);
      if (matchMedia('(max-width:760px)').matches) el('result').scrollIntoView({ block: 'center' });
    } catch (e) {
      if (main.isConnected) el('prompt-error').innerHTML = warning(e);
    } finally {
      done();
      fields.forEach((f) => (f.disabled = false));
    }
  };
}
