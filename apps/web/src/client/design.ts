import type { DesignAnalysisResult } from '@vibekit/design-doctor';
import { api, el, esc, icon, heading, warning, copy, download, badge, input } from './ui.js';

type Scan = DesignAnalysisResult & { warnings: string[]; filesScanned: number };
export async function design(main: HTMLElement) {
  main.innerHTML =
    heading(
      'Design Doctor',
      'Check styling consistency and review suggested CSS variables.',
      `<button id="rescan" class="primary">${icon('refresh', 16)}Rescan design</button>`,
    ) + `<div id="scan-result"></div>`;
  const result = el('scan-result');
  const button = el<HTMLButtonElement>('rescan');
  async function scan() {
    result.innerHTML =
      '<p role="status" class="flex"><span class="spinner"></span>Scanning styles…</p>';
    button.disabled = true;
    try {
      const { issues, proposedTokens, warnings, filesScanned } = await api<Scan>('design/scan', {});
      if (!main.isConnected) return;
      const css =
        ':root {\n' + proposedTokens.map((t) => `  ${t.name}: ${t.value};`).join('\n') + '\n}';
      const errors = issues.filter((i) => i.severity === 'error').length;
      const review = issues.filter((i) => !i.verified).length;
      result.innerHTML =
        warnings.map(warning).join('') +
        `<div class="summary panel">
   ${[
     ['Files scanned', filesScanned],
     ['Errors', errors],
     ['Warnings', issues.filter((i) => i.severity === 'warning').length],
     ['Need review', review],
   ]
     .map(([label, n]) => `<div><span>${label}</span><strong>${n}</strong></div>`)
     .join('')}</div>
   <div class="split inspector">
    <section class="panel">
     <div class="between wrap"><h2>Findings (${issues.length})</h2>
      <select aria-label="Filter findings" id="severity"><option value="all">All findings</option><option value="error">Errors</option><option value="warning">Warnings</option><option value="review">Needs review</option></select>
     </div><p class="small">Static analysis only. Verify contrast in the rendered page.</p>
     <div id="findings"></div>
    </section>
    <section class="panel">
     <h2>${icon('tokens', 20)}Proposed tokens</h2><p class="small">Preview the suggestions before adding them to your CSS.</p>
     <div class="flex wrap">${proposedTokens
       .filter((t) => t.kind === 'color' && /^#[0-9a-f]+$/i.test(t.value))
       .map(
         (t) =>
           `<span class="swatch" style="background:${esc(t.value)}" title="${esc(t.value)}"></span>`,
       )
       .join('')}</div>
     <pre tabindex="0">${esc(css)}</pre>
     <div class="flex wrap"><button id="copy">${icon('copy', 16)}Copy CSS</button><button id="download">${icon('download', 16)}tokens.css</button></div>
    </section>
   </div>`;
      const filter = input('severity');
      function render() {
        const matches = issues
          .filter(
            (i) =>
              filter.value === 'all' ||
              filter.value === i.severity ||
              (filter.value === 'review' && !i.verified),
          )
          .sort((a, b) => Number(b.severity === 'error') - Number(a.severity === 'error'));
        el('findings').innerHTML =
          matches
            .map(
              (issue, i) => `<details class="finding" ${i === 0 ? 'open' : ''}>
      <summary>${badge(issue.severity)}<span>${esc(issue.title)}</span>${icon('down', 16)}</summary>
      <p>${esc(issue.description)}</p><p class="recommend">${esc(issue.recommendation ?? '')}</p>
      <div class="flex wrap small">${badge(issue.verified ? 'confirmed' : 'review')}${esc(issue.confidence)} confidence</div>
      <div class="sources">${issue.files.map((file) => `<code>${esc(file)}</code>`).join('')}</div>
    </details>`,
            )
            .join('') ||
          `<div class="empty">${icon(filesScanned ? 'check' : 'folder', 24)}<h3>${!filesScanned ? 'No supported style files' : issues.length ? 'No matching findings' : 'No issues detected'}</h3>
    <p>${!filesScanned ? 'Add stylesheets or components to scan this project.' : issues.length ? 'Try a different filter.' : 'Rendered layouts still need a visual check.'}</p></div>`;
      }
      filter.onchange = render;
      render();
      el('copy').onclick = () => copy(css);
      el('download').onclick = () => download('tokens.css', css);
    } catch (e) {
      result.innerHTML = warning(e);
    } finally {
      button.disabled = false;
    }
  }
  button.onclick = scan;
  await scan();
}
