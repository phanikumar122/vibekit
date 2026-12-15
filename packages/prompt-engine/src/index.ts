import * as path from 'node:path';
import { createProvider } from '@vibekit/ai-providers';
export * from './history.js';
import {
  improvePrompt as improve,
  buildPromptSections as sections,
  renderPrompt,
  evaluatePrompt,
  type PromptInput,
} from './core.js';
export * from './core.js';

function relativeInput(input: PromptInput): PromptInput {
  const ctx = input.projectContext;
  if (!ctx) return input;
  return {
    ...input,
    projectContext: {
      ...ctx,
      files: ctx.files.map((file) =>
        path.isAbsolute(file) ? path.relative(ctx.rootPath, file) : file,
      ),
    },
  };
}
export function buildPromptSections(input: PromptInput) {
  return sections(relativeInput(input));
}
export function improvePrompt(input: PromptInput) {
  return improve(relativeInput(input));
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
