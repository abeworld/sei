import { describe, expect, it } from 'vitest';
import { whisperModel } from './whisperModel';

describe('local Whisper quality policy', () => {
  it('keeps omitted quality stock-fast for screen audio and ordinary Sei calls', () => {
    expect(whisperModel('en')).toEqual({ model: 'onnx-community/whisper-tiny.en', language: 'en', quality: 'fast', multilingual: false });
    expect(whisperModel('fr')).toMatchObject({ model: 'onnx-community/whisper-base', language: 'fr', quality: 'fast', multilingual: true });
  });
  it('uses multilingual base for balanced accented-English microphone input', () => {
    expect(whisperModel('en', 'balanced')).toMatchObject({ model: 'onnx-community/whisper-base', language: 'en', multilingual: true });
  });
  it('offers bounded small for accurate, preserving language rather than translating', () => {
    expect(whisperModel('fr', 'accurate')).toMatchObject({ model: 'onnx-community/whisper-small', language: 'fr', multilingual: true });
    expect(whisperModel('en', 'accurate')).toMatchObject({ model: 'onnx-community/whisper-small', language: 'en' });
  });
  it('does not turn untrusted model URLs or unsupported language values into arbitrary downloads', () => {
    expect(whisperModel('bad-language', 'https://example.invalid/model')).toEqual(whisperModel('en', 'fast'));
  });
});
