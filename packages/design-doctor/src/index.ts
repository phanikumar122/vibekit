import type { DesignIssue, DesignTokenValue, Evidence } from '@vibekit/shared-types';

/**
 * Design Doctor — static analysis of frontend design consistency.
 *
 * These analyzers inspect source text only. Findings confirmed by static
 * inspection are labeled `verified: true`. Findings that would require a
 * browser or manual review are labeled `verified: false`. VibeKit never
 * claims a page is accessible merely because automated checks pass.
 */

/** Parse a hex color (3/4/6/8 digit) to RGBA [0-255]. Null if invalid. */
export function parseHex(color: string): { r: number; g: number; b: number; a: number } | null {
  let hex = color.trim().replace(/^#/, '');
  if (!/^[a-f0-9]+$/i.test(hex)) return null;
  if (hex.length === 3 || hex.length === 4) {
    hex = hex
      .split('')
      .map((c) => c + c)
      .join('');
  }
  if (hex.length !== 6 && hex.length !== 8) return null;
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  const a = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
  if ([r, g, b].some((n) => Number.isNaN(n))) return null;
  return { r, g, b, a };
}

/** Relative luminance per WCAG 2.1. Returns 0-1. */
export function luminance({ r, g, b }: { r: number; g: number; b: number }): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** WCAG contrast ratio between two colors (1-21). */
export function contrastRatio(a: string, b: string): number | null {
  const ca = parseHex(a);
  const cb = parseHex(b);
  if (!ca || !cb) return null;
  if (cb.a !== 1) return null;
  const blend = (channel: 'r' | 'g' | 'b') => ca.a * ca[channel] + (1 - ca.a) * cb[channel];
  const la = luminance({ r: blend('r'), g: blend('g'), b: blend('b') });
  const lb = luminance(cb);
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
}

/** Approximate perceptual distance between two hex colors (0-~441). */
export function colorDistance(a: string, b: string): number | null {
  const ca = parseHex(a);
  const cb = parseHex(b);
  if (!ca || !cb) return null;
  return Math.sqrt((ca.r - cb.r) ** 2 + (ca.g - cb.g) ** 2 + (ca.b - cb.b) ** 2);
}

/** Extract all hex color literals from a text snippet. */
export function extractHexColors(text: string): string[] {
  const re = /#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/g;
  const out: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m[0]) out.push(m[0]);
  }
  return out;
}

/** Extract all font-family declarations from a text snippet. */
export function extractFontFamilies(text: string): string[] {
  const re = /font-family\s*:\s*([^;{}]+);/g;
  const out: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m[1]) out.push(m[1].trim());
  }
  return out;
}

/** Extract all spacing-like length values from a text snippet. */
export function extractSpacings(text: string): string[] {
  const re = /\b\d+(?:\.\d+)?(?:px|rem|em|vh|vw)\b/g;
  const out: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m[0]) out.push(m[0]);
  }
  return out;
}

export interface FileSnapshot {
  /** Relative path used as an identifier. */
  path: string;
  content: string;
}
export interface DesignAnalysisOptions {
  /** Two colors closer than this distance are "similar but different". */
  colorThreshold?: number;
  /** Contrast ratio below this for text is flagged. */
  minContrast?: number;
}

export interface DesignAnalysisResult {
  issues: DesignIssue[];
  proposedTokens: DesignTokenValue[];
  truncated: boolean;
}

type IssueInput = Omit<DesignIssue, 'evidence' | 'verified'> & {
  evidence?: Evidence[];
  verified?: boolean;
};

function makeIssue(partial: IssueInput): DesignIssue {
  return { verified: true, evidence: [], ...partial };
}

export function analyzeDesign(
  files: FileSnapshot[],
  options: DesignAnalysisOptions = {},
): DesignAnalysisResult {
  const issues: DesignIssue[] = [];
  const threshold = options.colorThreshold ?? 12;
  const minContrast = options.minContrast ?? 4.5;

  files = files.map((file) => ({
    ...file,
    content: file.content.replace(/\/\*[\s\S]*?\*\//g, ''),
  }));
  const allText = files.map((f) => f.content).join('\n');

  // --- Colors ---
  const hexColors = extractHexColors(allText).map((c) => c.toLowerCase());
  const sources = new Map<string, Set<string>>();
  for (const file of files)
    for (const color of extractHexColors(file.content)) {
      const key = color.toLowerCase();
      if (!sources.has(key)) sources.set(key, new Set());
      sources.get(key)?.add(file.path);
    }
  const counts = new Map<string, number>();
  for (const c of hexColors) {
    counts.set(c, (counts.get(c) ?? 0) + 1);
  }
  const colorKeys = [...counts.keys()].sort((a, b) => counts.get(b)! - counts.get(a)!);
  const candidates = colorKeys
    .map((c) => ({ color: c, ...parseHex(c)! }))
    .sort((a, b) => a.r - b.r);

  for (let i = 0; i < candidates.length && issues.length < 200; i++) {
    for (let j = i + 1; j < candidates.length && issues.length < 200; j++) {
      const first = candidates[i]!,
        second = candidates[j]!;
      if (second.r - first.r >= threshold) break;
      if (first.a !== second.a) continue;
      const a = first.color,
        b = second.color;
      const dist = Math.hypot(second.r - first.r, second.g - first.g, second.b - first.b);
      if (!dist) continue;
      if (dist < threshold) {
        issues.push(
          makeIssue({
            category: 'color',
            title: `Near-identical colors used together: ${a} and ${b}`,
            severity: 'warning',
            description:
              `Two colors (${a}, ${b}) are visually close (distance ${dist.toFixed(1)}) ` +
              'but written differently. This is a common source of inconsistent shades.',
            files: [...new Set([...sources.get(a)!, ...sources.get(b)!])],
            confidence: 'high',
            verified: true,
            automatable: true,
            recommendation:
              'Use a single design token for both occurrences (e.g. --color-primary).',
          }),
        );
      }
    }
  }

  const truncated = issues.length === 200;
  const unique = colorKeys.length;
  if (unique > 12 && unique / Math.max(hexColors.length, 1) > 0.6) {
    issues.push(
      makeIssue({
        category: 'color-fragment',
        title: 'Heavily fragmented color palette',
        severity: 'warning',
        description:
          `${unique} unique hex colors were found with low repetition. This suggests ` +
          'hardcoded colors scattered across files instead of a shared token set.',
        files: [...new Set([...sources.values()].flatMap((set) => [...set]))],
        confidence: 'medium',
        verified: true,
        automatable: true,
        recommendation: 'Introduce a shared set of color design tokens and map literals to them.',
      }),
    );
  }

  // Compare declarations in the same rule. A missing background is only a hypothesis.
  const seen = new Set<string>();
  for (const file of files) {
    for (const block of file.content.matchAll(/(?:^|{)([^{}]+)(?=}|$)/g)) {
      const body = block[1]!;
      const foreground = body.match(/(?:^|;)\s*color\s*:\s*(#[\da-f]{3,8})\b/i)?.[1];
      if (!foreground) continue;
      const declaration = body.match(/(?:^|;)\s*background(?:-color)?\s*:\s*([^;]+)/i)?.[1];
      const background = declaration?.trim().match(/^(#[\da-f]{3,8})(?:\s*!important)?$/i)?.[1];
      if (declaration && !background) continue;
      const key = [file.path, foreground, background].join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      const ratio = contrastRatio(foreground, background ?? '#fff');
      if (ratio === null || ratio >= minContrast) continue;
      issues.push(
        makeIssue({
          category: 'contrast',
          severity: 'error',
          title: 'Low contrast for ' + foreground + ' on ' + (background ?? 'assumed white'),
          description:
            'Estimated contrast is ' +
            ratio.toFixed(2) +
            ':1. WCAG AA calls for ' +
            minContrast +
            ':1 for normal text.' +
            (background ? '' : ' No background was specified in the same rule.'),
          files: [file.path],
          confidence: background ? 'medium' : 'low',
          verified: false,
          automatable: false,
          evidence: [{ source: file.path, status: 'inference', excerpt: 'color: ' + foreground }],
          recommendation:
            'Check the rendered background and adjust the text or background color until the pair meets AA.',
        }),
      );
    }
  }
  // --- Typography ---
  const fontFamilies = extractFontFamilies(allText);
  const uniqueFonts = [...new Set(fontFamilies.map((f) => f.replace(/\s+/g, ' ')))];
  if (uniqueFonts.length > 2) {
    issues.push(
      makeIssue({
        category: 'typography',
        title: `Unnecessary font-family variation (${uniqueFonts.length} families)`,
        severity: 'warning',
        description:
          'Multiple distinct font-family declarations were found. This fragments the ' +
          'typography system and makes headings/inline text inconsistent.',
        files: files.filter((f) => extractFontFamilies(f.content).length).map((f) => f.path),
        confidence: 'high',
        verified: true,
        automatable: true,
        recommendation:
          'Consolidate to a single font stack plus a dedicated heading/display family.',
      }),
    );
  }

  // --- Spacing ---
  const spacings = extractSpacings(allText);
  const spacingCounts = new Map<string, number>();
  for (const s of spacings) spacingCounts.set(s, (spacingCounts.get(s) ?? 0) + 1);
  const commonSpacings = [...spacingCounts.entries()].filter(([, n]) => n >= 2).map(([v]) => v);
  if (commonSpacings.length > 5) {
    issues.push(
      makeIssue({
        category: 'spacing',
        title: 'Repeated but fragmented spacing values',
        severity: 'warning',
        description:
          `Found ${commonSpacings.length} spacing values used repeatedly (e.g. ` +
          `${commonSpacings.slice(0, 4).join(', ')}). This fragments the spacing scale ` +
          'and causes misalignment.',
        files: files
          .filter((f) => extractSpacings(f.content).some((v) => commonSpacings.includes(v)))
          .map((f) => f.path),
        confidence: 'medium',
        verified: true,
        automatable: true,
        recommendation: 'Normalize spacing to a small token scale (e.g. 4/8/12/16/24).',
      }),
    );
  }

  const proposedTokens = buildProposedTokens(files, colorKeys, commonSpacings, uniqueFonts);

  return { issues, proposedTokens, truncated };
}

/** Derive a proposed design-token set from observed values. */
export function buildProposedTokens(
  files: FileSnapshot[],
  colors: string[],
  spacings: string[],
  fonts: string[],
): DesignTokenValue[] {
  const tokens: DesignTokenValue[] = [];
  const source = files.map((f) => f.path).join(', ') || '(aggregate)';
  const ev: Evidence = { source, status: 'inference' };

  // Prefer existing project declarations, then frequent non-neutral shades.
  const primary =
    colors.find((value) => {
      const c = parseHex(value);
      return c && Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b) > 30;
    }) ?? colors[0];
  if (primary) {
    tokens.push({ name: '--color-primary', value: primary, kind: 'color', evidence: ev });
    tokens.push({ name: '--color-surface', value: '#ffffff', kind: 'color', evidence: ev });
    tokens.push({ name: '--color-text', value: '#1a1a1a', kind: 'color', evidence: ev });
    tokens.push({ name: '--color-muted', value: '#6b7280', kind: 'color', evidence: ev });
  }

  const realFont =
    fonts.find((f) => !/^var\(/.test(f) && !/var\(/.test(f)) ?? 'system-ui, sans-serif';
  tokens.push({
    name: '--font-sans',
    value: realFont,
    kind: 'font-family',
    evidence: ev,
  });
  tokens.push({ name: '--font-size-base', value: '1rem', kind: 'font-size', evidence: ev });
  tokens.push({ name: '--font-size-sm', value: '0.875rem', kind: 'font-size', evidence: ev });
  tokens.push({ name: '--font-weight-normal', value: '400', kind: 'font-weight', evidence: ev });
  tokens.push({ name: '--font-weight-semibold', value: '600', kind: 'font-weight', evidence: ev });

  tokens.push({ name: '--space-1', value: '0.25rem', kind: 'spacing', evidence: ev });
  tokens.push({ name: '--space-2', value: '0.5rem', kind: 'spacing', evidence: ev });
  tokens.push({ name: '--space-3', value: '0.75rem', kind: 'spacing', evidence: ev });
  tokens.push({ name: '--space-4', value: '1rem', kind: 'spacing', evidence: ev });
  tokens.push({ name: '--radius-md', value: '0.5rem', kind: 'radius', evidence: ev });
  tokens.push({ name: '--radius-lg', value: '0.75rem', kind: 'radius', evidence: ev });
  tokens.push({
    name: '--shadow-sm',
    value: '0 1px 2px rgba(0,0,0,0.06)',
    kind: 'shadow',
    evidence: ev,
  });
  tokens.push({ name: '--breakpoint-md', value: '48rem', kind: 'breakpoint', evidence: ev });

  const existing = new Map<string, { value: string; source: string }>();
  for (const file of files) {
    for (const declaration of file.content.matchAll(/(--[\w-]+)\s*:\s*([^;{}]+);/g)) {
      const [, name, value] = declaration;
      if (!name || !value || existing.has(name) || /var\(/i.test(value)) continue;
      existing.set(name, { value: value.trim(), source: file.path });
    }
  }
  for (const token of tokens) {
    const declared = existing.get(token.name);
    if (!declared) continue;
    token.value = declared.value;
    token.evidence = { source: declared.source, status: 'confirmed', excerpt: declared.value };
  }
  void spacings; // Fallback scale is normalized, not an exact copy of repeated values.
  return tokens;
}
