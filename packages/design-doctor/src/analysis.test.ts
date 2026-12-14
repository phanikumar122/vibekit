import { it, expect } from 'vitest';
import { analyzeDesign, parseHex, contrastRatio } from './index.js';
it('uses explicit same-rule backgrounds and only lists relevant files', () => {
  const { issues } = analyzeDesign([
    { path: 'safe.css', content: '.ok{color:#fff;background-color:#000;} /* color:#ccc */' },
    { path: 'dim.css', content: '.dim{color:#222; background:#333;}' },
    { path: 'unknown.css', content: '.maybe{color:#fff;background:var(--dark)}' },
  ]);
  const contrast = issues.filter((i) => i.category === 'contrast');
  expect(contrast).toHaveLength(1);
  expect(contrast[0]?.files).toEqual(['dim.css']);
  expect(contrast[0]?.verified).toBe(false);
});
it('prefers declared color tokens over frequent neutrals', () => {
  const { proposedTokens } = analyzeDesign([
    { path: 'a.css', content: ':root{--color-primary:#287abb;} a{color:#fff} b{color:#fff}' },
  ]);
  expect(proposedTokens[0]).toMatchObject({ value: '#287abb', evidence: { status: 'confirmed' } });
});
it('validates individual hex digits and accounts for alpha', () => {
  expect(parseHex('#1z2233')).toBeNull();
  expect(contrastRatio('#0000', '#fff')).toBe(1);
  expect(contrastRatio('#fff', '#0000')).toBeNull();
});
