/** Deterministic routing: no extra classification request and no automatic-turn escalation. */
import {buddyQuickIntent} from './buddySession';
import {buddyIntent,type BuddyIntent} from './buddyConversation';

export function buddyNeedsReasoning(text: string, kind: string, intent:BuddyIntent=buddyIntent(text)): boolean {

  if (kind !== 'user') return false;
  if(/\b(?:think (?:carefully|it through)|reason (?:carefully|through))\b/i.test(text))return true;
  if(/\b(?:trivia|jokes?|banter|favorite|favourite)\b|\bbest game\b.{0,35}\b(?:played|ever)\b/i.test(text))return false;
  if(/\b(?:meilleur|conseille|comparer|devrais|quelle qu[eê]te|quoi faire ensuite)\b/i.test(text))return true;
  if(['opinion','social','correction'].includes(intent))return false;
  if(['advice','review','observation'].includes(intent))return true;
  const quick=buddyQuickIntent(text);if(quick==='next'||quick==='compare')return true;

  const q = text.trim().toLowerCase();
  if (/^(?:ask me (?:a )?)?trivia(?: question)?[.!?]?$/.test(q) || /\b(?:tell me a joke|make me laugh|another trivia question)\b/.test(q)) return false;

  if (/\b(?:(?:can|could) (?:i|we)|(?:think|whether) (?:i|we) (?:can|could)) (?:kill|beat|defeat|win|survive)\b|\bam i doing (?:good|well|okay|ok)\b/.test(q)) return true;

  return /\b(?:think (?:carefully|it through)|reason (?:carefully|through)|best|better|recommend|compare|prioriti[sz]e|strategy|optimal|build|upgrade|should|worth|next quest|quest next)\b/.test(q)

    || /\bwhat\b.{0,65}\b(?:do|quest)\b.{0,35}\bnext\b/.test(q)

    || /\b(?:meilleur|conseille|comparer|devrais|quelle qu[eê]te|quoi faire ensuite)\b/.test(q);

}

