import type {BuddyConfig} from './buddyPolicy';
import {newBuddyConversation, updateBuddyFacts, type BuddyConversation, type BuddyIntent} from './buddyConversation';
import {lookupBuddyKnowledge, type BuddyKnowledgeContext} from './buddyKnowledge';
import {lookupBuddyReferences, formatBuddyReferences} from './buddyReferences';

export const BUDDY_LOCAL_CONTEXT_MAX_CHARS = 4000;

/** Manual player context is quoted data. Parse only explicit player assertions
 * or the short, player-specific form shown in the editor, never target stats. */
export function buddyKnowledgeContext(config: BuddyConfig, conversation?: BuddyConversation): BuddyKnowledgeContext {
  const profile = config.profiles.find(p => p.id === config.selectedProfileId);
  const manual = newBuddyConversation();
  updateBuddyFacts(manual, profile?.playerContext ?? '', Date.now());
  const brief = profile?.playerContext?.trim().match(/^(?:level|lvl)\s+(\d{1,2}|[1-9]\d{2})\s+(death knight|druid|hunter|mage|paladin|priest|rogue|shaman|warlock|warrior)\b/i);
  const facts = conversation?.facts ?? {};
  const sessionPlayer = conversation?.playerContextInvalidated || !!(facts.playerName || facts.playerClass || facts.playerLevel);
  const level = sessionPlayer ? facts.playerLevel?.value : manual.facts.playerLevel?.value ?? brief?.[1];
  // A broad "Wrath" statement does not replace an explicitly pinned patch.
  // A contradictory edition still wins and disables the mismatched pack.
  const edition = facts.edition?.value;
  const editionFamily = (value:string) => /wrath|wotlk|\b3\.3\.5a?\b/i.test(value) ? 'wrath' : /burning crusade|\btbc\b/i.test(value) ? 'tbc' : /retail/i.test(value) ? 'retail' : /classic era/i.test(value) ? 'era' : value.toLowerCase().trim();
  const deniedPinned = conversation?.deniedEdition && editionFamily(conversation.deniedEdition) === editionFamily(profile?.version ?? '');
  const pinnedVersion = deniedPinned ? '' : profile?.version ?? '';
  const version = edition && !(/^(?:wrath of the lich king|wotlk)$/i.test(edition) && /\b3\.3\.5a?\b/i.test(pinnedVersion)) ? edition : pinnedVersion;
  const game = facts.game?.value;
  const gameTitle = game && /^(?:wrath of the lich king|wotlk|3\.3\.5a?)$/i.test(game) && /\b(?:world of warcraft|wow)\b/i.test(profile?.title ?? '') ? profile!.title : game ?? profile?.title ?? '';
  return {
    gameTitle,
    version,
    playerClass: sessionPlayer ? facts.playerClass?.value : manual.facts.playerClass?.value ?? brief?.[2],
    playerLevel: level ? Number(level) : undefined,
  };
}

/** Synchronous, preloaded facts and user notes share ONE bounded prompt budget.
 * No network, embeddings, classifier or model round trip is added here. */
export function buildBuddyLocalContext(config: BuddyConfig, query: string, intent: BuddyIntent, conversation?: BuddyConversation) {
  const relevant = !['social', 'opinion', 'correction'].includes(intent);
  const knowledge = lookupBuddyKnowledge(relevant ? query : '', buddyKnowledgeContext(config, conversation), {maxHits: 6, maxChars: 2800});
  const packText = relevant ? knowledge.text : '';
  const noteLabel = 'USER-SUPPLIED NOTES (not independently verified):\n';
  const noteBudget = Math.max(0, BUDDY_LOCAL_CONTEXT_MAX_CHARS - packText.length - noteLabel.length - 2);
  const notes = relevant ? lookupBuddyReferences(config, query, noteBudget) : [];
  const noteText = formatBuddyReferences(notes);
  const text = [packText, noteText ? noteLabel + noteText : ''].filter(Boolean).join('\n\n');
  return {...knowledge, notes, text};
}
