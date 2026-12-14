/**
 * VibeKit shared types.
 *
 * These types are the common vocabulary shared by the Prompt Engineer,
 * Design Doctor, VibeShield, and Project Context Engine modules.
 */

/** The source of an observation. The system must never present an inference
 * as a confirmed fact. */
export type EvidenceStatus = 'confirmed' | 'inference' | 'suggestion';

export interface Evidence {
  /** Where the observation came from (file path, command output, etc.). */
  source: string;
  /** Whether this is directly observed, inferred, or merely suggested. */
  status: EvidenceStatus;
  /** Optional excerpt / line reference supporting the observation. */
  excerpt?: string;
}

/** A finding produced by the Design Doctor. */
export interface DesignIssue {
  /** Stable identifier, e.g. "color-fragment". */
  category: string;
  title: string;
  severity: 'info' | 'warning' | 'error';
  description: string;
  /** Files involved in the evidence. */
  files: string[];
  /** Evidence chain backing this finding. */
  evidence: Evidence[];
  /** Confidence that the issue is real. */
  confidence: 'low' | 'medium' | 'high';
  /** Whether it is confirmed by static inspection or needs browser execution. */
  verified: boolean;
  /** Whether VibeKit can safely automate a fix. */
  automatable: boolean;
  /** Recommended fix, if known. */
  recommendation?: string;
}

/** A proposed design-token value. */
export interface DesignTokenValue {
  name: string;
  value: string;
  /** Tailwind- or CSS-custom-property style token, etc. */
  kind:
    | 'color'
    | 'font-family'
    | 'font-size'
    | 'font-weight'
    | 'spacing'
    | 'radius'
    | 'border'
    | 'shadow'
    | 'breakpoint';
  /** Where this token value came from. */
  evidence: Evidence;
}

/** The Project Context Engine's representation of a project. */
export interface ProjectContext {
  id: string;
  rootPath: string;
  name?: string;
  framework: string;
  packageManager: 'npm' | 'pnpm' | 'yarn' | 'bun' | 'unknown';
  detectedAt: string;
  /** Short summary of detected stack. */
  stack: string[];
  files: string[];
  /** Known test commands discovered in the project. */
  testCommands: string[];
  designTokens: DesignTokenValue[];
  /** Small, keyed context records for prompt generation. */
  requirements: ContextEntry[];
  decisions: ContextEntry[];
  knownIssues: ContextEntry[];
}

export interface ContextEntry {
  key: string;
  value: string;
  evidence: Evidence;
}

/** A structured, generated prompt. */
export interface GeneratedPrompt {
  original: string;
  improved: string;
  sections: PromptSection[];
  evaluation: PromptEvaluation;
  provider: string;
  model?: string;
  generatedAt: string;
}

export interface PromptSection {
  heading: string;
  body: string;
}

/** Rule-based heuristic quality evaluation. */
export interface PromptEvaluation {
  /** Overall heuristic score 0-100. See scoring rules. */
  score: number;
  checks: PromptCheck[];
  /** Notes explaining the score. This is a heuristic, not a benchmark. */
  notes: string[];
}

export interface PromptCheck {
  key: string;
  label: string;
  passed: boolean;
  reason: string;
}

/** Change detection result (VibeShield). */
export interface ChangeSet {
  modified: string[];
  added: string[];
  deleted: string[];
  renamed: Array<{ from: string; to: string }>;
  dependencyChanges: boolean;
  available: boolean;
  message: string;
}

/** A single check result produced by a validation runner. */
export interface CheckResult {
  name: string;
  command: string;
  status: 'passed' | 'failed' | 'skipped' | 'error';
  exitCode: number | null;
  durationMs: number;
  outputPreview: string;
  notes?: string;
}

/** A full VibeShield report. */
export interface ShieldReport {
  id: string;
  changeSet: ChangeSet;
  checks: CheckResult[];
  createdAt: string;
  potentialConcerns: string[];
  nextActions: string[];
}

/** Configuration for an AI provider. */
export interface AIProviderConfig {
  provider: string;
  model?: string;
  apiKey?: string;
  baseUrl?: string;
  timeoutMs?: number;
  /** If true, allow sending selected project context to a remote provider. */
  allowRemote: boolean;
}
