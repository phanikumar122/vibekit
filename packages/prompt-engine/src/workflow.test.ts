import { describe, it, expect, vi, afterEach } from 'vitest';
import { improvePrompt, generatePrompt, type PromptInput } from './index.js';
const input: PromptInput = {
  category: 'bug-fix',
  detailLevel: 'balanced',
  original: 'Fix the checkout form.',
  constraints: ['Keep addresses intact.'],
};
describe('Prompt generation', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
  it('scales the response to the chosen detail level and keeps constraints', () => {
    const short = improvePrompt({ ...input, detailLevel: 'concise' }).improved;
    const normal = improvePrompt(input).improved;
    const full = improvePrompt({ ...input, detailLevel: 'detailed' }).improved;
    expect(short.length).toBeLessThan(normal.length);
    expect(normal.length).toBeLessThan(full.length);
    expect(short).toContain('Keep addresses intact.');
    expect(full).toContain('regression test');
  });
  it('keeps a code explanation read-only', () => {
    const prompt = improvePrompt({ ...input, category: 'code-explanation' });
    expect(prompt.improved).toContain('Do not change files');
    expect(prompt.improved).not.toContain('Design requirements');
  });
  it('requires two opt-ins before sending only the request for enrichment', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ choices: [{ message: { content: '- Check the total.' } }] }),
    });
    vi.stubGlobal('fetch', fetchMock);
    vi.stubEnv('VIBEKIT_AI_PROVIDER', 'openai');
    vi.stubEnv('VIBEKIT_AI_API_KEY', 'fixture');
    vi.stubEnv('VIBEKIT_ALLOW_REMOTE_AI', '0');
    await expect(generatePrompt(input, true)).rejects.toThrow('unavailable');
    vi.stubEnv('VIBEKIT_ALLOW_REMOTE_AI', '1');
    expect((await generatePrompt(input)).provider).toBe('none');
    expect(fetchMock).not.toHaveBeenCalled();
    const result = await generatePrompt(input, true);
    expect(result.improved).toContain('Check the total.');
    const payload = JSON.parse(fetchMock.mock.calls[0]![1].body);
    expect(payload.messages[1].content).toBe(input.original);
    expect(JSON.stringify(payload)).not.toContain('Keep addresses intact');
  });
  it('uses native Messages format for Anthropic', async () => {
    vi.stubEnv('VIBEKIT_AI_PROVIDER', 'anthropic');
    vi.stubEnv('VIBEKIT_AI_API_KEY', 'fixture');
    vi.stubEnv('VIBEKIT_ALLOW_REMOTE_AI', '1');
    vi.stubEnv('VIBEKIT_AI_BASE_URL', '');
    const mock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ content: [{ type: 'text', text: 'Check the receipt.' }] }),
    });
    vi.stubGlobal('fetch', mock);
    const result = await generatePrompt(input, true);
    expect(mock.mock.calls[0]![0]).toBe('https://api.anthropic.com/v1/messages');
    expect(result.improved).toContain('Check the receipt.');
  });
});
