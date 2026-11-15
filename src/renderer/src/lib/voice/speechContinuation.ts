/** Context for an immediately submitted screen question, never queued speech. */
export interface SpeechContinuationScope {
  call: number;
  characterId: string;
  capture: object;
  profile: string;
}

const MAX_AGE_MS = 12_000;
const MAX_FRAGMENTS = 3;
const MAX_CHARS = 2800;

function unfinished(text: string): boolean {
  // STT sometimes adds a period to a fragment. A question mark, however, is
  // evidence of a completed question; do not attach the next topic to it.
  return !/[?!]\s*$/.test(text) && /\b(?:to|with|for|from|at|of|if|whether|because|and|or|the|a|an|my|your|pour|avec|de|du|des|au|aux|si|le|la|les|un|une|mon|ma|mes)[.,…\s]*$/iu.test(text);
}

function independent(text: string): boolean {
  return /^(?:what|which|where|when|why|who|how|can|could|would|should|do|does|did|is|are|was|were|have|has|tell\s+me|show\s+me|let['’]s|anyway|by\s+the\s+way|hey|hi|hello|thanks?|thank\s+you|okay|ok|yeah|yes|no|never\s+mind|forget\s+(?:it|that)|stop|that(?:['’]s|\s+was|\s+is)\s+(?:funny|great|cool|nice)|i\s+(?:like|love|hate)|merci|bonjour|salut|oui|non|comment|pourquoi|quel(?:le)?s?|est-ce)\b/iu.test(text);
}

function join(previous: string, next: string): string {
  const before = previous.trim().replace(/[.,…]+$/, '');
  const left = before.split(/\s+/), right = next.trim().split(/\s+/);
  const word = (s: string) => s.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').toLowerCase();
  // VAD/STT boundaries can repeat the bridge word: "use to" / "to slow".
  let overlap = Math.min(3, left.length, right.length - 1);
  while (overlap && !left.slice(-overlap).every((w, i) => word(w) === word(right[i]))) overlap--;
  return `${before} ${right.slice(overlap).join(' ')}`;
}

/**
 * Submit every utterance immediately. Only an unanswered, unfinished one may
 * be carried into a nearby continuation; no timer can submit stale speech.
 */
export function createSpeechContinuation() {
  let pending: { text: string; scope: SpeechContinuationScope; at: number; fragments: number } | null = null;
  const clear = () => { pending = null; };
  return {
    clear,
    answered(characterId: string) {
      if (pending?.scope.characterId === characterId) clear();
    },
    admit(text: string, scope: SpeechContinuationScope, now: number): string {
      const prior = pending;
      clear();
      let result = text, at = now, fragments = 1;
      if (prior && prior.scope.call === scope.call && prior.scope.characterId === scope.characterId &&
          prior.scope.capture === scope.capture && prior.scope.profile === scope.profile &&
          now >= prior.at && now - prior.at <= MAX_AGE_MS && prior.fragments < MAX_FRAGMENTS && !independent(text.trim())) {
        const combined = join(prior.text, text);
        if (combined.length <= MAX_CHARS) {
          result = combined;
          at = prior.at;
          fragments = prior.fragments + 1;
        }
      }
      if (result.length <= MAX_CHARS && unfinished(result)) pending = { text: result, scope, at, fragments };
      return result;
    },
  };
}
