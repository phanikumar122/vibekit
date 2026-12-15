const paths: Record<string, string> = {
  playground: 'M3 5h18v14H3zM7 9l3 3-3 3M13 15h4',
  integrations: 'M7 3v5m10-5v5M5 8h14v4a7 7 0 0 1-14 0zM12 19v3',
  changes: 'M6 3v12M9 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0M21 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0M18 9q0 7-9 8',
  checkpoints: 'M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v6l3 2',
  components: 'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  daily: 'M3 4h7l2 2 2-2h7v16h-7l-2 2-2-2H3zM12 6v16',
  context: 'M5 3h14v18H5zM9 8h6M9 12h6M9 16h3',
  fix: 'M14 7a5 5 0 0 1 6-5l-3 4 2 2 3-2a5 5 0 0 1-7 6L6 21a2 2 0 0 1-3-3l9-9z',
  overview: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  reports: 'M14 2H6a2 2 0 0 0-2 2v16q0 2 2 2h12q2 0 2-2V8z M14 2v6h6M8 12h8M8 16h5',
  prompt: 'M10 3Q11 11 19 12Q11 13 10 21Q9 13 1 12Q9 11 10 3ZM19 2v6m-3-3h6M20 17v4m-2-2h4',
  design:
    'M12 2a10 10 0 1 0 0 20c5 0-1-7 4-7h2c6 0 5-13-6-13ZM6.5 11h.4M9 7h.4M14 6.7h.4M17.5 10h.4',
  shield: 'M12 2l9 4v5q0 7-9 11-9-4-9-11V6zM8 12l3 3 5-6',
  panel: 'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2zM9 3v18',
  folder: 'M2 7V6q0-2 2-2h5l3 3h8q2 0 2 2v9q0 2-2 2H4q-2 0-2-2z',
  copy: 'M11 9h8q2 0 2 2v8q0 2-2 2h-8q-2 0-2-2v-8q0-2 2-2zM5 15q-2 0-2-2V5q0-2 2-2h8q2 0 2 2',
  right: 'm9 6 6 6-6 6',
  down: 'm6 9 6 6 6-6',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  open: 'M6 18L18 6M6 6h12v12',
  refresh: 'M21 4v6h-6M3 20v-6h6M21 10A9 9 0 0 0 5 6M3 14a9 9 0 0 0 16 4',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0zm-2 5 6 6',
  stack: 'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  terminal: 'M4 5l7 7-7 7M13 19h8',
  x: 'M6 6l12 12M18 6 6 18',
  check: 'M4 12l5 5L20 6',
  sun: 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1M17 12a5 5 0 1 0-10 0 5 5 0 1 0 10 0',
  moon: 'M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z',
  keyboard:
    'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2zM6 9h.3M10 9h.3M14 9h.3M18 9h.3M6 12h.3M10 12h.3M14 12h.3M18 12h.3M8 15h8',
  history: 'M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v6l3 2',
  branch: 'M6 3v12M9 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0M21 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0M18 9q0 7-9 8',
  code: 'M8 6l-6 6 6 6M16 6l6 6-6 6M14 3l-4 18',
  tokens: 'M12 2l10 5v10l-10 5-10-5V7zM2 7l10 5 10-5M12 12v10M7 4.5l10 5',
  play: 'M6 4l14 8-14 8z',
  download: 'M12 3v12m-5-5 5 5 5-5M3 15v4q0 2 2 2h14q2 0 2-2v-4',
  alert: 'M12 3 2 21h20zM12 9v5m0 3v.1',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 6v6l4 2',
};
export function icon(key: string, size = 18) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.75"><path d="${paths[key] ?? ''}"/></svg>`;
}
export function esc(value: unknown) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
export function el<T extends HTMLElement = HTMLElement>(id: string) {
  return document.getElementById(id) as T;
}
export function input(id: string) {
  return el<HTMLInputElement>(id);
}
export const hosted = document.documentElement.hasAttribute('data-pages');
export const projectId = new URLSearchParams(location.search).get('project') ?? '0';
export async function api<T>(path: string, body?: unknown): Promise<T> {
  if (hosted) return (await import('./pages.js')).sampleApi(path, body) as Promise<T>;
  const req = await fetch(
    '/api/' + path + (path.includes('?') ? '&' : '?') + 'project=' + encodeURIComponent(projectId),
    body === undefined
      ? {}
      : {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
  ).catch(() => {
    throw new Error('Cannot reach the local server. Check the connection and try again.');
  });
  const data = await req.json();
  if (!req.ok) throw new Error(data.error || 'Request failed.');
  return data;
}
export const date = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
export function duration(ms: number) {
  return ms >= 1000 ? (ms / 1000).toFixed(1) + ' s' : ms + ' ms';
}
export const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
export function warning(value: unknown) {
  return `<p role="alert" class="notice">${icon('alert')}${esc(message(value))}</p>`;
}
let timer = 0;
export function notify(text: string) {
  el('toast').textContent = text;
  window.clearTimeout(timer);
  timer = window.setTimeout(() => (el('toast').textContent = ''), 3200);
}
export async function copy(value: string) {
  try {
    await navigator.clipboard.writeText(value);
    notify('Copied to clipboard');
  } catch {
    showDialog(
      'Copy text',
      `<textarea aria-label="Text to copy" readonly>${esc(value)}</textarea>`,
    );
    el('modal').querySelector('textarea')?.select();
  }
}
export function download(filename: string, text: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
export const dialog = () => el<HTMLDialogElement>('modal');
export function showDialog(title: string, content: string) {
  const d = dialog();
  d.innerHTML = `<div class="between"><h2 id="dialog-title">${esc(title)}</h2><button class="square" id="close" aria-label="Close dialog">${icon('x')}</button></div>${content}`;
  el('close').onclick = () => d.close();
  if (!d.open) d.showModal();
  d.querySelector('input')?.focus();
}
export function heading(title: string, desc: string, actions = '') {
  return `<div class="heading between"><div><h1>${esc(title)}</h1><p>${esc(desc)}</p></div>${actions}</div>`;
}
export function busy(button: HTMLButtonElement, label: string) {
  const original = button.innerHTML;
  button.disabled = true;
  button.innerHTML = `<span class="spinner"></span>${esc(label)}`;
  return () => {
    button.disabled = false;
    button.innerHTML = original;
  };
}
export function badge(status: string) {
  const tone = ['passed', 'confirmed'].includes(status)
    ? 'good'
    : ['failed', 'error'].includes(status)
      ? 'bad'
      : ['warning', 'review'].includes(status)
        ? 'warn'
        : 'neutral';
  return `<span class="badge ${tone}">${esc(status)}</span>`;
}
export interface ReportSummary {
  name: string;
  checks: number;
  passed: number;
  failed: number;
  durationMs: number;
  createdAt: string;
  status: string;
}
export interface ReportList {
  reports: ReportSummary[];
  total: number;
}
