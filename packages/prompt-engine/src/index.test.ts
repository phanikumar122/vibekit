import { describe, it, expect } from 'vitest';
import { evaluatePrompt, improvePrompt, buildPromptSections, EVALUATION_RULES } from './index.js';

const GOOD_PROMPT = `
Improve the visual hierarchy of the existing dashboard while preserving its current functionality.
Inspect the existing page structure, components, and design tokens before making changes.
Requirements: establish a consistent typography scale and standardize spacing.
Constraints: preserve existing routes, API integrations, and data behavior; do not change the stack.
Acceptance criteria: existing functionality remains operational; responsive layouts verified.
Testing: run the relevant tests and report real results.`;

describe('evaluatePrompt', () => {
  it('scores a vague prompt low', () => {
    const result = evaluatePrompt('make it look better');
    expect(result.score).toBeLessThan(50);
    expect(result.checks.length).toBe(EVALUATION_RULES.length);
  });

  it('scores a structured prompt high', () => {
    const result = evaluatePrompt(GOOD_PROMPT);
    expect(result.score).toBeGreaterThan(60);
  });

  it('labels the score as a heuristic', () => {
    const result = evaluatePrompt('make it look better');
    expect(result.notes.join(' ')).toMatch(/heuristic|not a scientifically/i);
  });
});

describe('improvePrompt', () => {
  it('produces a structured prompt with required sections', () => {
    const result = improvePrompt({
      original: 'Make my dashboard look better.',
      category: 'ui-redesign',
      detailLevel: 'balanced',
      targetAgent: 'auto',
    });
    const headings = result.sections.map((s) => s.heading);
    expect(headings).toContain('Objective');
    expect(headings).toContain('Implementation constraints');
    expect(headings).toContain('Acceptance criteria');
    expect(headings).toContain('Testing requirements');
    expect(result.evaluation).toBeDefined();
  });

  it('keeps the original text', () => {
    const result = improvePrompt({
      original: 'Fix the login bug.',
      category: 'bug-fix',
      detailLevel: 'concise',
    });
    expect(result.original).toBe('Fix the login bug.');
    expect(result.improved).toContain('Fix the login bug.');
  });

  it('does not require an AI provider', () => {
    const result = improvePrompt({
      original: 'Test the checkout flow.',
      category: 'testing',
      detailLevel: 'concise',
    });
    expect(result.provider).toBe('none');
  });
});

describe('buildPromptSections', () => {
  it('includes project context when provided', () => {
    const sections = buildPromptSections({
      original: 'Add a settings page.',
      category: 'feature',
      detailLevel: 'balanced',
      projectContext: {
        id: 'p1',
        rootPath: '/tmp/x',
        framework: 'Next.js',
        packageManager: 'npm',
        detectedAt: '',
        stack: ['Next.js', 'TypeScript'],
        files: ['src/app/page.tsx'],
        testCommands: ['npm test'],
        designTokens: [],
        requirements: [],
        decisions: [],
        knownIssues: [],
      },
    });
    expect(sections.map((s) => s.heading)).toContain('Existing project context');
  });
});
