import { describe, it, expect } from 'vitest';
import { createProvider, DeterministicProvider } from './index.js';

describe('createProvider', () => {
  it('returns a deterministic provider for none', () => {
    const p = createProvider({ provider: 'none', allowRemote: false });
    expect(p).toBeInstanceOf(DeterministicProvider);
  });

  it('never throws for the none provider', () => {
    expect(() => createProvider({ provider: 'none', allowRemote: false })).not.toThrow();
    expect(() => createProvider({ provider: '', allowRemote: false })).not.toThrow();
  });

  it('throws for an unknown provider', () => {
    expect(() => createProvider({ provider: 'bogus', allowRemote: false })).toThrow(
      /Unsupported AI provider/,
    );
  });

  it('returns an OpenAI-compatible provider when configured', () => {
    const p = createProvider({ provider: 'openai', apiKey: 'x', allowRemote: true });
    expect(p.name).toBe('openai');
  });
});

describe('DeterministicProvider', () => {
  it('is deterministic and reports its provenance', async () => {
    const p = new DeterministicProvider();
    const res = await p.complete({ system: 's', user: 'hello' });
    expect(res.deterministic).toBe(true);
    expect(res.provider).toBe('none');
    expect(res.text).toContain('hello');
  });
});
