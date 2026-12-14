import { describe, it, expect } from 'vitest';
import {
  parseHex,
  contrastRatio,
  colorDistance,
  extractHexColors,
  analyzeDesign,
} from './index.js';

describe('parseHex', () => {
  it('parses 6-digit hex', () => {
    expect(parseHex('#ffffff')).toEqual({ r: 255, g: 255, b: 255, a: 1 });
  });
  it('parses 3-digit hex', () => {
    expect(parseHex('#fff')?.r).toBe(255);
  });
  it('returns null for invalid', () => {
    expect(parseHex('#xyz')).toBeNull();
  });
});

describe('contrastRatio', () => {
  it('black on white is high', () => {
    const ratio = contrastRatio('#000000', '#ffffff');
    expect(ratio).not.toBeNull();
    expect(ratio!).toBeGreaterThan(10);
  });
  it('same color ratio is 1', () => {
    expect(contrastRatio('#808080', '#808080')).toBeCloseTo(1, 1);
  });
});

describe('colorDistance', () => {
  it('identical colors are zero distance', () => {
    expect(colorDistance('#112233', '#112233')).toBe(0);
  });
  it('near-identical colors are close', () => {
    const d = colorDistance('#111111', '#121212');
    expect(d!).toBeLessThan(5);
  });
});

describe('extractHexColors', () => {
  it('finds hex literals', () => {
    expect(extractHexColors('color:#ff0000; background: #fff;')).toEqual(['#ff0000', '#fff']);
  });
});

describe('analyzeDesign', () => {
  it('detects near-identical colors', () => {
    const issues = analyzeDesign(
      [
        { path: 'a.css', content: '.a { color: #111111; }' },
        { path: 'b.css', content: '.b { color: #121212; }' },
      ],
      { colorThreshold: 6 },
    ).issues;
    const colorIssue = issues.find((i) => i.category === 'color');
    expect(colorIssue).toBeDefined();
  });

  it('flags low contrast text on white', () => {
    const issues = analyzeDesign([{ path: 'x.css', content: '.t { color: #cccccc; }' }], {
      minContrast: 4.5,
    }).issues;
    expect(issues.some((i) => i.category === 'contrast')).toBe(true);
  });

  it('proposes design tokens', () => {
    const result = analyzeDesign([{ path: 'x.css', content: '.t { color: #336699; }' }]);
    expect(result.proposedTokens.some((t) => t.name === '--color-primary')).toBe(true);
  });

  it('marks contrast findings as requiring manual/browser review', () => {
    const issues = analyzeDesign([{ path: 'x.css', content: '.t { color: #999999; }' }], {
      minContrast: 4.5,
    }).issues;
    const contrast = issues.find((i) => i.category === 'contrast');
    expect(contrast?.verified).toBe(false);
  });
});
