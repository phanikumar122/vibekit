import { api, el, input, heading, esc, copy, icon } from './ui.js';
import { bindForm, output } from './daily.js';
import type { Route, github } from '@vibekit/workspace';

export async function playground(main: HTMLElement) {
  const routes = await api<Route[]>('routes');
  if (!main.isConnected) return;
  main.innerHTML =
    heading('API Playground', 'Try a request against your running local app.') +
    `
 <div class="split">
 <form id="http" class="panel editor"><h2>${icon('terminal')}Request</h2>
 <label>Detected routes<select id="route"><option value="">Custom path</option>${routes.map((r, i) => `<option value="${i}">${esc(r.method + ' ' + r.path)}</option>`).join('')}</select></label>
 <span id="source" class="small">${routes.length} route hints from local source</span>
 <label>App origin<input required id="origin" type="url"></label>
 <label>Method<select id="verb">${['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((v) => '<option>' + v + '</option>').join('')}</select></label>
 <label>Path and query<input id="endpoint" required value="/api/health"></label>
 <label id="payload" hidden>JSON body<textarea id="body" placeholder="{}"></textarea></label>
 <span class="small">Requests run in this browser without credentials. Other ports must allow cross-origin requests.</span>
 <div class="errors"></div><button class="primary" type="submit">Send request</button></form>
 <section id="response" class="panel"><div class="empty">${icon('code', 30)}<h3>Response</h3><p>Inspect the status, duration and response body here.</p></div></section></div>`;
  input('origin').value = location.origin;
  input('endpoint').value = '/api/health' + location.search;
  const update = () => (el('payload').hidden = ['GET', 'DELETE'].includes(input('verb').value));
  input('verb').onchange = update;
  input('route').onchange = () => {
    if (input('route').value === '') {
      el('source').textContent = 'Custom request';
      input('endpoint').value = '/';
      input('verb').value = 'GET';
      update();
      return;
    }
    const r = routes[Number(input('route').value)]!;
    input('verb').value = r.method;
    input('endpoint').value = r.path;
    el('source').textContent = r.file + ':' + r.line;
    update();
  };
  bindForm(main, 'http', async () => {
    const base = new URL(input('origin').value);
    const url = new URL(input('endpoint').value, base);
    if (
      !['localhost', '127.0.0.1'].includes(base.hostname) ||
      !['http:', 'https:'].includes(base.protocol) ||
      url.origin !== base.origin ||
      url.username ||
      url.password
    )
      throw new Error('Enter a local HTTP origin and a path on that origin.');
    const method = input('verb').value;
    const body = el('payload').hidden ? undefined : input('body').value.trim() || undefined;
    if (body) JSON.parse(body);
    if (
      method !== 'GET' &&
      !confirm(method + ' ' + url.href + ' may change data. Send this request?')
    )
      return;
    const target = el('response');
    target.innerHTML = '<p role="status">Waiting for response…</p>';
    const start = performance.now();
    try {
      const response = await fetch(url, {
        method,
        body,
        headers: body ? { 'Content-Type': 'application/json' } : {},
        credentials: 'omit',
        redirect: 'error',
        signal: AbortSignal.timeout(12000),
      });
      const reader = response.body?.getReader(),
        decoder = new TextDecoder();
      let text = '',
        size = 0;
      while (reader) {
        const part = await reader.read();
        if (part.done) break;
        size += part.value.length;
        if (size > 1024 * 1024) {
          await reader.cancel();
          throw new Error('Response exceeds 1 MiB.');
        }
        text += decoder.decode(part.value, { stream: true });
      }
      text += decoder.decode();
      try {
        text = JSON.stringify(JSON.parse(text), null, 2);
      } catch {
        /* keep plain text */
      }
      output(
        target,
        response.status + ' ' + response.statusText,
        text || '(empty response)',
        'response.txt',
        '<p class="small">' +
          Math.round(performance.now() - start) +
          ' ms · ' +
          size +
          ' bytes</p>',
      );
    } catch (e) {
      target.innerHTML = '<p>Check the local server, route and cross-origin settings.</p>';
      throw e;
    }
  });
}

export async function integrations(main: HTMLElement) {
  const repo = await api<Awaited<ReturnType<typeof github>>>('github');
  if (!main.isConnected) return;
  main.innerHTML =
    heading('Integrations', 'Connect your editor, browser and coding agent to VibeKit.') +
    `<div class="split">
 <section class="panel editor"><h2>${icon('branch')}GitHub</h2>
 ${
   repo
     ? `<a href="${esc(repo.url)}" target="_blank" rel="noreferrer">${esc(repo.url)}</a>
 <label>Base branch<input id="base" value="${esc(repo.base || 'main')}"></label>
 <label>Compare branch<input id="head" value="${esc(repo.branch)}"></label>
 <label>Pull request title<input id="pr-title" value="${esc(repo.latest)}"></label>
 <label>Pull request description<textarea id="pr-body" maxlength="1200" placeholder="Summarize your pushed commits"></textarea></label>
 <p class="small">GitHub compares pushed branches. Opening this link sends the draft to GitHub in the URL. Review it there before submitting.</p>
 <a id="compare-link" class="action" target="_blank" rel="noreferrer">Open GitHub comparison ${icon('open')}</a><span class="small" id="branch-help"></span>`
     : '<p>Set a GitHub origin in this project to compare branches.</p>'
 }
 <a href="#changes">Review local changes and draft release notes →</a></section>
 <section class="panel editor"><h2>${icon('terminal')}MCP server</h2><p>From your VibeKit checkout, start a read-only stdio server for a trusted project.</p><code id="mcp">node apps/cli/dist/cli.js mcp --cwd "/path/to/project"</code>
 <button id="copy-command">Copy command</button>
 <h2>${icon('code')}VS Code</h2><p>Launch the extension in <code>extensions/vscode</code>. Search the Command Palette for VibeKit to resume a session, prepare a prompt or review changes.</p>
 <h2>${icon('design')}Chrome Visual Inspector</h2><p>Load <code>extensions/chrome</code> as an unpacked extension. Click the toolbar icon, then select an element to generate an editable UI prompt.</p>
 <a href="#playground">Open API Playground →</a></section></div>`;
  el('copy-command').onclick = () => copy(el('mcp').textContent!);
  if (!repo) return;
  function update() {
    const base = input('base').value.trim(),
      head = input('head').value.trim();
    const link = el<HTMLAnchorElement>('compare-link');
    link.hidden = !base || !head || base === head;
    el('branch-help').textContent = link.hidden ? 'Choose two different branches.' : '';
    const url = new URL(
      repo!.url + '/compare/' + encodeURIComponent(base) + '...' + encodeURIComponent(head),
    );
    url.search = new URLSearchParams({
      expand: '1',
      title: input('pr-title').value,
      body: input('pr-body').value,
    }).toString();
    link.href = url.href;
  }
  main.oninput = update;
  update();
}
