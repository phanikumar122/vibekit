import type { AIProviderConfig } from '@vibekit/shared-types';

/**
 * AI provider abstraction for VibeKit.
 *
 * VibeKit treats AI as an optional enrichment layer on top of deterministic
 * analysis. The `none` provider is the default: it never contacts a remote
 * service and never uploads source code. Real providers can be enabled by
 * configuration; they are used only for prompt generation, contextual
 * explanations, and design recommendations — never for blind code mutation.
 */

export interface ProviderRequest {
  /** System instruction describing the task. */
  system: string;
  /** The user message. */
  user: string;
  /** Optional structured-output schema description. */
  responseSchema?: string;
  /** Max tokens to request. */
  maxTokens?: number;
}

export interface ProviderResponse {
  text: string;
  provider: string;
  model?: string;
  /** True when the result was produced deterministically (no network). */
  deterministic: boolean;
}

export interface AIProvider {
  readonly name: string;
  /** Complete a single chat-style request. */
  complete(req: ProviderRequest): Promise<ProviderResponse>;
}

/** Deterministic fallback used when no real provider is configured. */
export class DeterministicProvider implements AIProvider {
  readonly name = 'none';

  async complete(req: ProviderRequest): Promise<ProviderResponse> {
    // Deterministic, offline "enrichment": we emit a clear note rather than
    // fabricate AI prose. Callers must handle missing provider gracefully.
    return {
      text: [
        '[No AI provider configured. VibeKit produced this result using deterministic',
        'rules only. To enable AI-generated enrichment, configure VIBEKIT_AI_PROVIDER',
        'and VIBEKIT_AI_API_KEY in your environment.]',
        '',
        req.user,
      ].join('\n'),
      provider: 'none',
      deterministic: true,
    };
  }
}

/**
 * Minimal OpenAI-compatible chat completions client over fetch.
 * Works with OpenAI, and with any compatible endpoint (Anthropic, Ollama,
 * local proxies) via `baseUrl`. Model output is validated by callers.
 */
export class OpenAICompatibleProvider implements AIProvider {
  readonly name: string;
  private readonly config: AIProviderConfig;

  constructor(config: AIProviderConfig) {
    this.name = config.provider;
    this.config = config;
  }

  async complete(req: ProviderRequest): Promise<ProviderResponse> {
    if (!this.config.apiKey) {
      throw new Error(
        `Provider "${this.config.provider}" requires an API key. ` +
          'Set VIBEKIT_AI_API_KEY or choose provider "none".',
      );
    }
    if (!this.config.allowRemote) {
      throw new Error(
        `Remote AI upload is disabled. Set VIBEKIT_ALLOW_REMOTE_AI=1 to ` +
          'allow sending selected context to this provider.',
      );
    }

    const anthropic = this.name === 'anthropic';
    const model = this.config.model || (anthropic ? 'claude-sonnet-4-5' : 'gpt-4o-mini');
    const baseUrl = (
      this.config.baseUrl ??
      (anthropic ? 'https://api.anthropic.com/v1' : 'https://api.openai.com/v1')
    ).replace(/\/$/, '');
    const controller = new AbortController();
    const timeoutMs = this.config.timeoutMs ?? 60000;
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const messages = [{ role: 'user', content: req.user }];
      const res = await fetch(baseUrl + (anthropic ? '/messages' : '/chat/completions'), {
        method: 'POST',
        redirect: 'error',
        headers: {
          'content-type': 'application/json',
          ...(anthropic
            ? { 'x-api-key': this.config.apiKey, 'anthropic-version': '2023-06-01' }
            : { authorization: 'Bearer ' + this.config.apiKey }),
        },
        body: JSON.stringify({
          model,
          max_tokens: req.maxTokens ?? 800,
          ...(anthropic
            ? { system: req.system, messages }
            : { messages: [{ role: 'system', content: req.system }, ...messages] }),
        }),
        signal: controller.signal,
      });
      if (!res.ok) throw new Error('AI provider returned status ' + res.status);
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        content?: Array<{ type: string; text: string }>;
      };
      const value = anthropic
        ? data.content?.find((c) => c.type === 'text')?.text
        : data.choices?.[0]?.message?.content;
      const text = typeof value === 'string' ? value.trim() : '';
      if (!text) {
        throw new Error('AI provider returned an empty response.');
      }
      return {
        text,
        provider: this.config.provider,
        model,
        deterministic: false,
      };
    } finally {
      clearTimeout(timer);
    }
  }
}

/** Build a provider from configuration. Never throws for the `none` provider. */
export function createProvider(config: AIProviderConfig): AIProvider {
  const provider = (config.provider ?? 'none').toLowerCase();
  if (provider === 'none' || provider === '' || provider === 'deterministic') {
    return new DeterministicProvider();
  }
  if (provider === 'openai' || provider === 'openai-compatible' || provider === 'anthropic') {
    return new OpenAICompatibleProvider(config);
  }
  throw new Error(
    `Unsupported AI provider "${config.provider}". Supported: "none", "openai", ` +
      '"openai-compatible", "anthropic".',
  );
}

export type { AIProviderConfig };
