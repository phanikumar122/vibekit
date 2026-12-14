import * as path from 'node:path';
import { createProvider } from '@vibekit/ai-providers';
export * from './history.js';
import type {
  GeneratedPrompt,
  ProjectContext,
  PromptEvaluation,
  PromptSection,
} from '@vibekit/shared-types';

/**
 * Prompt Engineer — deterministic prompt transformation + rule-based quality
 * evaluation. No AI provider is required for the core behavior; an optional
 * provider can be used to enrich wording, but the structure below is produced
 * from rules alone so it is always available and testable.
 */

export type TaskCategory =
  | 'feature'
  | 'bug-fix'
  | 'ui-redesign'
  | 'refactor'
  | 'testing'
  | 'performance'
  | 'accessibility'
  | 'code-explanation'
  | 'documentation'
  | 'security-review';

export interface PromptInput {
  original: string;
  category: TaskCategory;
  targetAgent?: string;
  detailLevel: 'concise' | 'balanced' | 'detailed';
  projectContext?: ProjectContext;
  constraints?: string[];
}

export const CATEGORY_LABEL: Record<TaskCategory, string> = {
  feature: 'Feature development',
  'bug-fix': 'Bug fixing',
  'ui-redesign': 'UI redesign',
  refactor: 'Refactoring',
  testing: 'Testing',
  performance: 'Performance optimization',
  accessibility: 'Accessibility improvements',
  'code-explanation': 'Code explanation',
  documentation: 'Documentation',
  'security-review': 'Security review',
};

const CATEGORY_GOAL: Record<TaskCategory, string> = {
  feature: 'Implement a new capability while preserving existing behavior, routes, and data flow.',
  'bug-fix': 'Diagnose and fix the reported problem without regressing adjacent functionality.',
  'ui-redesign':
    'Improve the visual hierarchy and consistency of the interface while preserving its functionality.',
  refactor:
    'Restructure the code for clarity and maintainability without changing observable behavior.',
  testing: 'Add or improve automated tests that meaningfully protect existing behavior.',
  performance: 'Improve runtime or build performance without changing observable behavior.',
  accessibility: 'Make the interface more accessible while preserving appearance and behavior.',
  'code-explanation': 'Explain the relevant code precisely and without speculation.',
  documentation: 'Create or improve documentation that matches the actual code.',
  'security-review': 'Review the code for security issues and report evidence-backed findings.',
};

/** Rules used for prompt-quality evaluation. Each maps to a transparent check. */
export const EVALUATION_RULES: Array<{
  key: string;
  label: string;
  test: (text: string) => boolean;
  points: number;
}> = [
  { key: 'objective', label: 'Clear objective statement', test: (t) => t.length > 20, points: 15 },
  {
    key: 'context',
    label: 'Project/technology context present',
    test: (t) => /\b(react|next|typescript|tailwind|framework|stack|component|app)\b/i.test(t),
    points: 15,
  },
  {
    key: 'requirements',
    label: 'Specific requirements',
    test: (t) => /(should|must|require|acceptance|accepts)\b/i.test(t) && t.length > 80,
    points: 20,
  },
  {
    key: 'constraints',
    label: 'Explicit constraints / non-goals',
    test: (t) => /(do not|must not|preserve|remain|unchanged|without)\b/i.test(t),
    points: 15,
  },
  {
    key: 'acceptance',
    label: 'Acceptance criteria',
    test: (t) => /(acceptance|criteria|definition of done|verify)\b/i.test(t),
    points: 15,
  },
  {
    key: 'testing',
    label: 'Testing expectations',
    test: (t) => /\b(tests?|testing|run the tests)\b/i.test(t),
    points: 10,
  },
  {
    key: 'editing',
    label: 'Explicit edit/unchanged instructions',
    test: (t) => /(modif|change|edit|reuse existing|identify the files)\b/i.test(t),
    points: 10,
  },
];

/** Evaluate a prompt's quality using transparent rules. Heuristic, not a benchmark. */
export function evaluatePrompt(text: string): PromptEvaluation {
  const checks = EVALUATION_RULES.map((rule) => {
    const passed = rule.test(text);
    return {
      key: rule.key,
      label: rule.label,
      passed,
      reason: passed ? 'Rule satisfied.' : 'Rule not satisfied.',
    };
  });

  const passedChecks = checks.filter((c) => c.passed);
  const earned = passedChecks.reduce((sum, c) => {
    const rule = EVALUATION_RULES.find((r) => r.key === c.key);
    return sum + (rule ? rule.points : 0);
  }, 0);
  const score = Math.round(earned);
  const notes = [
    'Heuristic quality score based on rule coverage. It is not a scientifically ' +
      'validated measurement and should not be treated as one.',
    `${passedChecks.length}/${checks.length} quality rules satisfied.`,
    passedChecks.length === checks.length
      ? 'All quality rules satisfied.'
      : 'Cover the failing rules to raise the score.',
  ];
  return { score, checks, notes };
}
/** Build the structured sections that make up an improved prompt. */
export function buildPromptSections(input: PromptInput): PromptSection[] {
  const sections: PromptSection[] = [];
  const ctx = input.projectContext;

  const concise = input.detailLevel === 'concise';
  const detailed = input.detailLevel === 'detailed';
  const goal = CATEGORY_GOAL[input.category];
  const readOnly = ['code-explanation', 'security-review'].includes(input.category);
  sections.push({ heading: 'Objective', body: input.original.trim() + '\n\n' + goal });
  if (ctx) {
    const details = ['Stack: ' + ctx.stack.join(', ') + '.'];
    if (ctx.framework !== 'unknown' && !ctx.stack.includes(ctx.framework))
      details.push('Framework: ' + ctx.framework + '.');
    if (ctx.packageManager !== 'unknown')
      details.push('Package manager: ' + ctx.packageManager + '.');
    if (!concise) {
      const terms = new Set(input.original.toLowerCase().match(/[a-z0-9]{3,}/g));
      const files = ctx.files
        .map((file) => {
          const name = (
            path.isAbsolute(file) ? path.relative(ctx.rootPath, file) : file
          ).replaceAll('\\', '/');
          const rank = name
            .toLowerCase()
            .split(/[^\w]+/)
            .filter((t) => terms.has(t)).length;
          return { name, rank };
        })
        .sort((a, b) => b.rank - a.rank)
        .slice(0, detailed ? 18 : 6);
      if (files.length)
        details.push('Files to inspect first:\n' + files.map((f) => '- ' + f.name).join('\n'));
      if (
        detailed &&
        ctx.designTokens.length &&
        ['feature', 'ui-redesign', 'accessibility'].includes(input.category)
      ) {
        details.push(
          'Available design tokens: ' +
            ctx.designTokens
              .slice(0, 10)
              .map((t) => t.name)
              .join(', ') +
            '.',
        );
      }
    }
    if (ctx.testCommands.length)
      details.push('Available checks: ' + ctx.testCommands.join(', ') + '.');
    sections.push({ heading: 'Existing project context', body: details.join('\n') });
  }
  const constraints = input.constraints?.map((c) => '- ' + c).join('\n') ?? '';
  if (readOnly) {
    sections.push({
      heading: 'Implementation constraints',
      body: (
        'Inspect the relevant code. Do not change files or project state.\n' + constraints
      ).trim(),
    });
    if (!concise)
      sections.push({
        heading: 'Evidence',
        body: 'Cite relevant file paths and symbols. Separate verified behavior from assumptions.',
      });
    if (detailed)
      sections.push({
        heading: 'Scope',
        body: 'Trace the relevant data flow and list dependencies, boundary conditions and unknowns.',
      });
    sections.push({
      heading: 'Acceptance criteria',
      body: 'Answer the request directly. List the evidence, tests reviewed and any questions left open.',
    });
    return sections;
  }
  if (concise) {
    sections.push({
      heading: 'Implementation constraints',
      body: ('Preserve unrelated behavior and reuse existing patterns.\n' + constraints).trim(),
    });
    sections.push({
      heading: 'Acceptance criteria',
      body: 'Verify the requested change and check existing behavior.',
    });
    sections.push({
      heading: 'Testing requirements',
      body: 'Run relevant tests and report failures.',
    });
    return sections;
  }
  if (detailed) {
    const steps: Record<TaskCategory, string> = {
      'bug-fix':
        'Reproduce the failure and isolate its cause. Write a failing regression test, then make the smallest correction.',
      feature:
        'Trace the affected entry points, state transitions and data contracts. Implement the smallest complete user flow.',
      'ui-redesign':
        'Map the visual hierarchy and reusable components. Check interaction states, narrow screens and keyboard focus.',
      refactor:
        'Record public contracts and cover them with characterization tests before reorganizing internals.',
      testing:
        'Map happy paths and failure paths. Build independent fixtures with deterministic assertions.',
      performance:
        'Establish a repeatable baseline and profile the slow path. Compare before and after using the same inputs.',
      accessibility:
        'Check semantics, accessible names, keyboard order and focus recovery. Test zoom and reduced motion.',
      documentation:
        'Verify commands and examples against current entry points. Include prerequisites and expected results.',
      'code-explanation': '',
      'security-review': '',
    };
    sections.push({ heading: 'Implementation plan', body: steps[input.category] });
    sections.push({
      heading: 'Delivery notes',
      body: 'Summarize changed files, validation results, remaining risks and any migration or rollout steps.',
    });
  }
  sections.push({
    heading: 'Implementation constraints',
    body:
      'Preserve existing routes, API integrations, data behavior, and the current ' +
      'technology stack. Reuse existing components and design tokens wherever practical. ' +
      'Do not introduce new dependencies without a clear reason.' +
      (input.constraints?.length
        ? `\nAdditional constraints:\n${input.constraints.map((c) => `- ${c}`).join('\n')}`
        : ''),
  });

  const visual = ['ui-redesign', 'accessibility', 'feature'].includes(input.category);
  if (visual)
    sections.push({
      heading: 'Design requirements',
      body:
        'Follow the project\u2019s existing design system and typography scale. Maintain ' +
        'responsive layouts and accessible contrast. Verify at representative viewport sizes.',
    });

  sections.push({
    heading: 'Edge cases',
    body:
      'Consider missing data, errors, boundary conditions and ' +
      'unexpected or malformed input. Do not silently swallow errors.',
  });

  sections.push({
    heading: 'Acceptance criteria',
    body:
      'Existing functionality remains operational.\n' +
      'The change meets the stated requirements.\n' +
      (visual ? 'Responsive layouts are verified at representative viewport sizes.\n' : '') +
      'The final report distinguishes verified results from untested assumptions.',
  });

  sections.push({
    heading: 'Testing requirements',
    body:
      'Identify and run the relevant existing tests. Report real results, including ' +
      'any failures. Add tests for new behavior where practical. Never invent test results.',
  });

  sections.push({
    heading: 'Must remain unchanged',
    body:
      'Routes, public APIs, authentication, and existing component contracts must not ' +
      'change unless explicitly required by the objective above.',
  });

  return sections;
}

/** Render sections back to a plain Markdown prompt. */
export function renderPrompt(sections: PromptSection[]): string {
  return sections.map((s) => `## ${s.heading}\n\n${s.body}`).join('\n\n');
}

/**
 * Produce an improved, structured prompt from a vague request.
 * Deterministic; does not require an AI provider. The returned provider name
 * reports whether AI enrichment was used.
 */
export function improvePrompt(input: PromptInput): GeneratedPrompt {
  const sections = buildPromptSections(input);
  const improved = renderPrompt(sections);
  const evaluation = evaluatePrompt(improved);
  return {
    original: input.original,
    improved,
    sections,
    evaluation,
    provider: 'none',
    generatedAt: new Date().toISOString(),
  };
}

export function providerSettings() {
  const provider = process.env.VIBEKIT_AI_PROVIDER?.toLowerCase() || 'none';
  const enabled =
    process.env.VIBEKIT_ALLOW_REMOTE_AI === '1' &&
    ['openai', 'openai-compatible', 'anthropic'].includes(provider) &&
    Boolean(process.env.VIBEKIT_AI_API_KEY) &&
    (provider !== 'openai-compatible' || Boolean(process.env.VIBEKIT_AI_BASE_URL));
  return { provider, enabled, model: process.env.VIBEKIT_AI_MODEL || undefined };
}

/** Remote enrichment requires a server opt-in and an explicit request. */
export async function generatePrompt(input: PromptInput, enrich = false) {
  const result = improvePrompt(input);
  if (!enrich) return result;
  const { provider, enabled, model } = providerSettings();
  if (!enabled)
    throw new Error(
      'AI enrichment is unavailable. Check the provider settings or use local generation.',
    );
  try {
    const client = createProvider({
      provider,
      model,
      allowRemote: true,
      apiKey: process.env.VIBEKIT_AI_API_KEY,
      baseUrl: process.env.VIBEKIT_AI_BASE_URL || undefined,
      timeoutMs: Number(process.env.VIBEKIT_AI_TIMEOUT_MS) || 60000,
    });
    const response = await client.complete({
      system:
        'Suggest a short list of concrete acceptance checks for the user request. Return only Markdown bullets. Do not claim knowledge of the project or completed work.',
      user: input.original,
      maxTokens: 500,
    });
    result.sections.push({ heading: 'Suggested checks (AI)', body: response.text });
    result.improved = renderPrompt(result.sections);
    result.evaluation = evaluatePrompt(result.improved);
    result.provider = response.provider;
    result.model = response.model;
    return result;
  } catch {
    throw new Error(
      'AI enrichment failed. Check the provider settings or retry with local generation.',
    );
  }
}
