// Browser-only entry. build-pages.mjs places the portable modules alongside this adapter.
import { CATEGORY_LABEL, improvePrompt, evaluatePrompt } from './core.js';
import { explain } from './explain.js';
import { analyzeDesign } from './doctor.js';
import sample from './sample.js';

const { context, sources, symbols } = sample;
const names = Object.keys(sources);
const storageKey = 'vibekit:pages:0.5';
const state = {
  memory: { rules: '', tasks: '', decisions: '', notes: '', revision: '' },
  history: [],
};
try {
  Object.assign(state, JSON.parse(sessionStorage.getItem(storageKey)));
} catch {
  /* storage may be disabled */
}
function save() {
  try {
    sessionStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    /* keep this page's in-memory copy */
  }
}
function brief() {
  const { rules, tasks, decisions, notes } = state.memory;
  const stack = context.stack.join(', ');
  const guide = ['# ' + context.name, stack, context.testCommands.join(', '), rules, decisions]
    .filter(Boolean)
    .join('\n\n');
  const text = [guide, state.history[0]?.original, notes, tasks].filter(Boolean).join('\n\n');
  return { memory: state.memory, guide, text, stack, failed: [], git: false };
}
function packet({ text: task, budget, files: selected }) {
  const words = task.toLowerCase().match(/\w{3,}/g) ?? [];
  const files = names
    .map((name) => ({
      name,
      imports: [],
      score: words.filter((w) => (name + sources[name]).toLowerCase().includes(w)).length,
    }))
    .sort((a, b) => b.score - a.score);
  const bytes = (s) => new TextEncoder().encode(s).length;
  let text = '# Task\n' + task + '\n';
  if (!task.trim() || bytes(text) > budget * 4)
    throw new Error('Enter a task within the selected budget.');
  const included = [],
    omitted = [];
  for (const { name } of files) {
    if (selected && !selected.includes(name)) continue;
    const prefix = '\n## ' + name + ' (excerpt)\n';
    const room = budget * 4 - bytes(text + prefix);
    if (room < 80) {
      omitted.push(name);
      continue;
    }
    let excerpt = sources[name].slice(0, room);
    while (bytes(excerpt) > room) excerpt = excerpt.slice(0, -1);
    text += prefix + excerpt;
    included.push(name);
  }
  return { text, files, included, omitted, budget, tokens: Math.ceil(bytes(text) / 4), skipped: 0 };
}
export async function sampleApi(path, body) {
  switch (path.split('?')[0]) {
    case 'projects':
      return { active: 0, projects: [{ id: 0, name: context.name, root: context.rootPath }] };
    case 'project':
      return { context: { ...context, detectedAt: new Date().toISOString() }, warnings: [] };
    case 'reports':
      return { reports: [], total: 0 };
    case 'components':
      return symbols;
    case 'github':
      return {
        url: 'https://github.com/phanikumar122/vibekit',
        branch: 'main',
        base: 'main',
        latest: '',
      };
    case 'context':
      return packet(body);
    case 'resume':
      return brief();
    case 'memory':
      state.memory = { ...body, revision: crypto.randomUUID() };
      save();
      return state.memory;
    case 'fix':
      return explain(body.text, names, context.testCommands);
    case 'design/scan': {
      const snapshots = names
        .filter((n) => n !== 'package.json')
        .map((path) => ({ path, content: sources[path] }));
      return { ...analyzeDesign(snapshots), filesScanned: snapshots.length, warnings: [] };
    }
    case 'prompt/options':
      return { categories: CATEGORY_LABEL, ai: { enabled: false } };
    case 'prompt/evaluate':
      return evaluatePrompt(body.original);
    case 'prompt/history':
      return { history: state.history };
    case 'prompt/improve': {
      const constraints = [...body.constraints, state.memory.rules, state.memory.decisions].filter(
        Boolean,
      );
      const result = improvePrompt({
        ...body,
        projectContext: { ...context, files: names },
        constraints,
      });
      state.history.unshift({
        ...body,
        improved: result.improved,
        score: result.evaluation.score,
        createdAt: result.generatedAt,
      });
      state.history = state.history.slice(0, 50);
      save();
      return result;
    }
    default:
      throw new Error('This action needs the local VibeKit server.');
  }
}
