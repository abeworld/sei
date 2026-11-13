import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const h = vi.hoisted(() => ({
  asr: vi.fn(async (_audio: Float32Array, _options?: unknown) => ({ text: 'Which weapon is equipped?' })),
  pipeline: vi.fn(),
  env: { backends: { onnx: { wasm: { numThreads: 1 } } }, remoteHost: '' },
}));
vi.mock('@huggingface/transformers', () => ({ pipeline: h.pipeline, env: h.env }));
let worker: { onmessage?: (e: { data: unknown }) => void; postMessage: ReturnType<typeof vi.fn> };
const flush = async () => { for (let n = 0; n < 6; n++) await Promise.resolve(); };
beforeEach(async () => {
  vi.resetModules(); h.pipeline.mockReset(); h.asr.mockClear();
  h.pipeline.mockResolvedValue(h.asr);
  worker = { postMessage: vi.fn() };
  vi.stubGlobal('self', worker);
  vi.stubGlobal('navigator', { hardwareConcurrency: 32 });
  await import('./whisperWorker');
});
afterEach(() => vi.unstubAllGlobals());
describe('Whisper worker model/init protocol', () => {
  it('screen init with no quality still loads tiny.en and omits language tokens', async () => {
    worker.onmessage?.({ data: { type: 'init', language: 'en' } }); await flush();
    expect(h.pipeline).toHaveBeenCalledWith('automatic-speech-recognition', 'onnx-community/whisper-tiny.en', expect.objectContaining({ device: 'wasm', dtype: 'q8' }));
    worker.onmessage?.({ data: { type: 'transcribe', id: 1, audio: new Float32Array(16000) } }); await flush();
    expect(h.asr.mock.calls[0][1]).toEqual({});
  });
  it('balanced microphone uses multilingual English transcription on CPU with bounded threads', async () => {
    worker.onmessage?.({ data: { type: 'init', language: 'en', quality: 'balanced' } }); await flush();
    expect(h.pipeline).toHaveBeenCalledWith('automatic-speech-recognition', 'onnx-community/whisper-base', expect.objectContaining({ device: 'wasm', dtype: 'q8' }));
    expect(h.env.backends.onnx.wasm.numThreads).toBeLessThanOrEqual(4);
    worker.onmessage?.({ data: { type: 'transcribe', id: 2, audio: new Float32Array(16000) } }); await flush();
    expect(h.asr.mock.calls[0][1]).toEqual({ language: 'en', task: 'transcribe' });
    expect(worker.postMessage).toHaveBeenCalledWith({ type: 'transcript', id: 2, text: 'Which weapon is equipped?' });
  });
  it('accurate microphone uses small with the chosen French decode language', async () => {
    worker.onmessage?.({ data: { type: 'init', language: 'fr', quality: 'accurate' } }); await flush();
    expect(h.pipeline).toHaveBeenCalledWith('automatic-speech-recognition', 'onnx-community/whisper-small', expect.objectContaining({ device: 'wasm', dtype: 'q8' }));
    worker.onmessage?.({ data: { type: 'transcribe', id: 3, audio: new Float32Array(16000) } }); await flush();
    expect(h.asr.mock.calls[0][1]).toEqual({ language: 'fr', task: 'transcribe' });
  });
});
