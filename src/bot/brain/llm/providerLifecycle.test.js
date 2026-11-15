import { describe, it, expect, vi, afterEach } from 'vitest'
import { createOpenAICompatProvider } from './openaiCompatProvider.js'
import { createGeminiProvider } from './geminiProvider.js'
import { createOllamaProvider, LOCAL_TIMEOUT_FLOOR_MS } from './ollamaProvider.js'

afterEach(() => { vi.useRealTimers() })

const config = { anthropic: { timeout_ms: 100 }, llm: { providers: {
  openai: { api_key: 'fixture', model: 'fixture' },
  gemini: { api_key: 'fixture', model: 'fixture' },
  ollama: { model: 'fixture' },
} } }
const factories = [
  ['openai', fetchImpl => createOpenAICompatProvider(config, { kind: 'openai', defaultBaseURL: 'https://fixture.invalid', fetchImpl }), 100],
  ['gemini', fetchImpl => createGeminiProvider(config, { fetchImpl }), 100],
  ['ollama', fetchImpl => createOllamaProvider(config, { fetchImpl }), LOCAL_TIMEOUT_FLOOR_MS],
]
const input = { systemBlocks: [], tools: [], messages: [] }

// Headers arrive immediately; the response body only ends when aborted. This
// matches fetch's split lifetime, which an immediate json() stub cannot test.
function stalledBody() {
  let signal
  let started
  const bodyStarted = new Promise(resolve => { started = resolve })
  const fetchImpl = async (url, options) => {
    if (url.endsWith('/api/show') || url.endsWith('/api/ps')) {
      return { ok: true, json: async () => ({ capabilities: [], models: [] }) }
    }
    signal = options.signal
    return { ok: true, json: () => {
      started()
      return new Promise((resolve, reject) => {
        const abort = () => reject(Object.assign(new Error('body aborted'), { name: 'AbortError' }))
        if (signal.aborted) abort()
        else signal.addEventListener('abort', abort, { once: true })
      })
    } }
  }
  return { fetchImpl, bodyStarted, get signal() { return signal } }
}

describe.each(factories)('%s provider body lifetime', (kind, create, timeout) => {
  it('keeps the caller cancellation connected while reading the body', async () => {
    const body = stalledBody()
    const provider = create(body.fetchImpl)
    const parent = new AbortController()
    const outcome = provider.call({ ...input, signal: parent.signal }).catch(error => error)
    await body.bodyStarted
    parent.abort()
    expect(body.signal.aborted).toBe(true)
    expect(await outcome).toMatchObject({ name: 'AbortError' })
  })

  it('keeps its deadline armed after response headers', async () => {
    vi.useFakeTimers()
    const body = stalledBody()
    const provider = create(body.fetchImpl)
    const outcome = provider.call(input).catch(error => error)
    await body.bodyStarted
    await vi.advanceTimersByTimeAsync(timeout + 1)
    expect(body.signal.aborted).toBe(true)
    expect(await outcome).toMatchObject({ name: 'AbortError' })
  })
})
