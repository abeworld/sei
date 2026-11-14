/** Deterministic routing: no extra classification request and no automatic-turn escalation. */
import {buddyQuickIntent} from './buddySession';

export function buddyNeedsReasoning(text: string, kind: string): boolean {

  if (kind !== 'user') return false;
  const quick=buddyQuickIntent(text);if(quick==='next'||quick==='compare')return true;

  const q = text.trim().toLowerCase();
  if (/\b(?:think (?:carefully|it through)|reason (?:carefully|through))\b/.test(q)) return true;
  if (/\b(?:trivia|jokes?|banter|favorite|favourite)\b/.test(q) || /\bbest game\b.{0,35}\b(?:played|ever)\b/.test(q)) return false;

  if (/^(?:ask me (?:a )?)?trivia(?: question)?[.!?]?$/.test(q) || /\b(?:tell me a joke|make me laugh|another trivia question)\b/.test(q)) return false;

  if (/\b(?:(?:can|could) (?:i|we)|(?:think|whether) (?:i|we) (?:can|could)) (?:kill|beat|defeat|win|survive)\b|\bam i doing (?:good|well|okay|ok)\b/.test(q)) return true;

  return /\b(?:think (?:carefully|it through)|reason (?:carefully|through)|best|better|recommend|compare|prioriti[sz]e|strategy|optimal|build|upgrade|should|worth|next quest|quest next)\b/.test(q)

    || /\bwhat\b.{0,65}\b(?:do|quest)\b.{0,35}\bnext\b/.test(q)

    || /\b(?:meilleur|conseille|comparer|devrais|quelle qu[eê]te|quoi faire ensuite)\b/.test(q);

}

