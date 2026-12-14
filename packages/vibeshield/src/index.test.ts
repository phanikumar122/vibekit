import { describe, it, expect } from 'vitest';
import { selectTests, discoverChecks, formatReport } from './index.js';
import type { ChangeSet, ShieldReport } from '@vibekit/shared-types';

const EMPTY: ChangeSet = {
  modified: [],
  added: [],
  deleted: [],
  renamed: [],
  dependencyChanges: false,
  available: true,
  message: '',
};

describe('selectTests', () => {
  it('selects matching test files', () => {
    const changeSet: ChangeSet = {
      ...EMPTY,
      modified: ['src/components/Button.tsx'],
    };
    const selected = selectTests(changeSet, [
      'Button.test.tsx',
      'Header.test.tsx',
      'Card.test.tsx',
    ]);
    expect(selected).toEqual(['Button.test.tsx']);
  });

  it('falls back to the full suite when nothing matches', () => {
    const changeSet: ChangeSet = {
      ...EMPTY,
      modified: ['src/README.ts'],
    };
    const all = ['A.test.ts', 'B.test.ts'];
    expect(selectTests(changeSet, all)).toEqual(all);
  });

  it('ignores git changes when git is unavailable', () => {
    const changeSet: ChangeSet = {
      ...EMPTY,
      available: false,
    };
    expect(selectTests(changeSet, ['X.test.ts'])).toEqual(['X.test.ts']);
  });
});

describe('discoverChecks', () => {
  it('discovers known scripts in priority order', () => {
    const checks = discoverChecks({
      scripts: { test: 'vitest run', lint: 'eslint .', typecheck: 'tsc --noEmit' },
    });
    expect(checks.map((c) => c.name)).toEqual(['typecheck', 'lint', 'test']);
  });

  it('returns empty when no scripts exist', () => {
    expect(discoverChecks({})).toEqual([]);
  });
});

describe('formatReport', () => {
  it('renders check statuses', () => {
    const report: ShieldReport = {
      id: 'r1',
      changeSet: { ...EMPTY, modified: ['a.ts'] },
      checks: [
        {
          name: 'test',
          command: 'npm test',
          status: 'failed',
          exitCode: 1,
          durationMs: 5,
          outputPreview: 'boom',
        },
      ],
      createdAt: 'now',
      potentialConcerns: ['test failed'],
      nextActions: ['inspect'],
    };
    const out = formatReport(report);
    expect(out).toContain('VIBESHIELD REPORT');
    expect(out).toContain('test: FAILED');
    expect(out).toContain('Potential concerns');
  });
});
