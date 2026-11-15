import { describe, it, expect, vi, afterEach } from 'vitest';
import { createGeminiProvider } from './gemini';

afterEach(() => { vi.useRealTimers(); });

describe('Gemini response body lifetime', () => {
  it.each(['caller', 'deadline'])('keeps %s cancellation active after headers', async (source) => {
    vi.useFakeTimers();
    let requestSignal!: AbortSignal;
    let bodyStarted!: () => void;
    const started = new Promise<void>((resolve) => { bodyStarted = resolve; });
    const fetchImpl = (async (_url, options) => {
      requestSignal = options!.signal as AbortSignal;
      return {
        ok: true,
        json: () => {
          bodyStarted();
          return new Promise((_resolve, reject) => {
            requestSignal.addEventListener('abort', () => reject(Object.assign(new Error('body aborted'), { name: 'AbortError' })), { once: true });
          });
        },
      } as Response;
    }) as typeof fetch;
    const parent = new AbortController();
    const provider = createGeminiProvider({ apiKey: 'fixture', model: 'fixture', fetchImpl });
    const result = provider.call({ system: '', messages: [], maxTokens: 10, timeoutMs: 100, signal: parent.signal }).catch(error => error);
    await started;
    if (source === 'caller') parent.abort();
    else await vi.advanceTimersByTimeAsync(101);
    expect(requestSignal.aborted).toBe(true);
    expect(await result).toMatchObject({ name: source === 'caller' ? 'AbortError' : 'LlmTimeoutError' });
  });
});
