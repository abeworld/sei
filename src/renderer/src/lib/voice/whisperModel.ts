/** Bounded, local microphone model choices. No cloud inference or arbitrary model URLs.
 * The screen-audio worker omits quality and keeps the stock fast model.
 * Multilingual base/small also support accented English; quality/latency requires a local comparison.
 */
export type LocalWhisperQuality = 'fast' | 'balanced' | 'accurate';
export const WHISPER_LANGUAGES = new Set(['en', 'zh', 'ja', 'ko', 'fr', 'es']);
export function whisperModel(language: unknown, quality: unknown = 'fast'): {
  model: string; language: string; quality: LocalWhisperQuality; multilingual: boolean;
} {
  const pin = typeof language === 'string' && WHISPER_LANGUAGES.has(language) ? language : 'en';
  const selected: LocalWhisperQuality = quality === 'balanced' || quality === 'accurate' ? quality : 'fast';
  const multilingual = selected !== 'fast' || pin !== 'en';
  const model = selected === 'accurate' ? 'onnx-community/whisper-small'
    : multilingual ? 'onnx-community/whisper-base' : 'onnx-community/whisper-tiny.en';
  return { model, language: pin, quality: selected, multilingual };
}
