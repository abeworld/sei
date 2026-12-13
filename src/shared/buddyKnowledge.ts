import { WOW_335_KNOWLEDGE } from './buddyKnowledgeData/wow335';
import { MW4_DMZ_KNOWLEDGE } from './buddyKnowledgeData/mw4dmz';

export interface BuddyKnowledgeSource {
  readonly id: string;
  readonly title: string;
  readonly url: string;
  readonly checkedAt: string;
  readonly artifactName?: string;
  readonly artifactSha256?: string;
}
export interface BuddyKnowledgeManifest {
  readonly id: string;
  readonly title: string;
  readonly gameTitle: string;
  readonly version: string;
  readonly revision: string;
  readonly checkedAt: string;
  readonly baselineRuleset: string;
  readonly coverage: string;
  readonly limitations: string;
  readonly sources: readonly BuddyKnowledgeSource[];
}
export interface BuddyKnowledgeFact {
  readonly id: string;
  readonly title: string;
  readonly text: string;
  readonly tags: readonly string[];
  readonly aliases: readonly string[];
  readonly sourceIds: readonly string[];
  readonly locator?: string;
  readonly ability?: { readonly id: string; readonly className: string; readonly minLevel: number; readonly requirements?: readonly string[] };
}
export interface BuddyKnowledgePack {
  readonly manifest: BuddyKnowledgeManifest;
  readonly facts: readonly BuddyKnowledgeFact[];
}
export interface BuddyKnowledgeContext {
  gameTitle: string;
  version: string;
  ruleset?: string;
  packId?: string;
  /** Only confirmed player data, never an inference from assistant history. */
  playerClass?: string;
  playerLevel?: number;
  knownAbilityIds?: readonly (string | number)[];
  unavailableAbilityIds?: readonly (string | number)[];
  /** Explicit choice to consult stock references for a custom realm. */
  allowBaselineRuleset?: boolean;
}
export type BuddyKnowledgeStatus = 'reference' | 'eligibility-unknown' | 'eligible-to-learn' | 'learned-usability-unknown' | 'ineligible-warning' | 'unavailable-warning';
export interface BuddyKnowledgeHit {
  readonly id: string;
  readonly title: string;
  readonly text: string;
  readonly status: BuddyKnowledgeStatus;
  readonly abilityId?: string;
  readonly sources: readonly BuddyKnowledgeSource[];
}
export interface BuddyKnowledgeResult {
  readonly pack: BuddyKnowledgeManifest | null;
  readonly hits: readonly BuddyKnowledgeHit[];
  readonly text: string;
}

const PACKS: readonly BuddyKnowledgePack[] = [WOW_335_KNOWLEDGE, MW4_DMZ_KNOWLEDGE];
export const BUDDY_KNOWLEDGE_PACKS: readonly BuddyKnowledgeManifest[] = Object.freeze(PACKS.map(pack => pack.manifest));
const normalize = (text: string): string => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’‘]/g, "'");

export function matchBuddyKnowledgePack(context: BuddyKnowledgeContext): BuddyKnowledgeManifest | null {
  const title = normalize(context.gameTitle), version = normalize(context.version), all = `${title} ${version}`;
  let id: string | null = null;
  if (/\b(?:world of warcraft|wow|wotlk)\b/.test(title) && /\b(?:3\.3\.5a?|12340)\b/.test(version)
    && !/\b(?:retail|classic era|wrath classic|tbc|burning crusade|3\.4)\b/.test(all)) id = 'wow-3.3.5a';
  if (/\b(?:modern warfare\s*(?:4|iv)|mw4|mwiv)\b/.test(title) && /\bdmz\b/.test(all) && /\b2026\b/.test(version)
    && !/\b(?:modern warfare\s*(?:ii|iii|2|3)|mwii|mwiii|mw2|mw3|2022|2023|2027|beta)\b/.test(all)
    && ![...all.matchAll(/\bseason\s*(\d+)\b/g)].some(match => Number(match[1]) !== 1)) id = 'cod-mw4-dmz-2026';
  if (!id || (context.packId && context.packId !== id)) return null;
  const manifest = BUDDY_KNOWLEDGE_PACKS.find(pack => pack.id === id)!;
  const ruleset = normalize(context.ruleset ?? '').trim();
  if (ruleset && ruleset !== normalize(manifest.baselineRuleset) && ruleset !== 'stock' && !context.allowBaselineRuleset) return null;
  return manifest;
}

const ROLE_TERMS: ReadonlyArray<readonly [string, RegExp]> = [
  ['escape', /\b(?:escape|retreat|kite|kiting|run away|get away|distance|chased|survive|survival|fuir|fuite|echapper)\b/],
  ['control', /\b(?:slow|snare|root|stun|crowd control|stop them|ralentir|immobiliser)\b/],
  ['interrupt', /\b(?:interrupt|casting|cast bar|interrompre|incantation)\b/],
  ['healing', /\b(?:heal|healing|health|medical|revive|tourniquet|soin|soigner)\b/],
  ['defense', /\b(?:defense|defensive|shield|armor|armour|damage|survive|survival)\b/],
  ['training', /\b(?:train|trainer|learn|unlock|level|rank|apprendre|niveau|sort)\b/],
  ['extraction', /\b(?:extract|extraction|exfil|escape|leave|get out|sortir)\b/],
  ['loot', /\b(?:loot|looting|stash|backpack|inventory|craft|crafting|print|printer|recipe|butin|inventaire)\b/],
  ['stealth', /\b(?:stealth|undetected|noticed|spotted|quiet|covert|aggro|detection|discret)\b/],
  ['progression', /\b(?:progression|mission|missions|objective|objectives|next|goal|xp|trait|fob|next step|ensuite)\b/],
  ['combat', /\b(?:fight|fighting|combat|kill|win|pvp|enemy|opponent|battre)\b/],
];
const CLASS_ALIASES: Readonly<Record<string, readonly string[]>> = {
  Hunter: ['hunter', 'chasseur'], Druid: ['druid', 'druide'], Mage: ['mage'], Rogue: ['rogue', 'voleur'],
  Warrior: ['warrior', 'guerrier'], Paladin: ['paladin'], Priest: ['priest', 'pretre'], Shaman: ['shaman', 'chaman'],
  Warlock: ['warlock', 'demoniste'], 'Death Knight': ['death knight', 'chevalier de la mort'],
};
const canonicalClass = (value: string | undefined): string | undefined => Object.entries(CLASS_ALIASES).find(([, aliases]) => aliases.includes(normalize(value ?? '').trim()))?.[0];
const contains = (text: string, phrase: string): boolean => {
  for (let at = text.indexOf(phrase); at >= 0; at = text.indexOf(phrase, at + 1)) {
    if ((at === 0 || !/[\p{L}\p{N}]/u.test(text[at - 1])) && (at + phrase.length === text.length || !/[\p{L}\p{N}]/u.test(text[at + phrase.length]))) return true;
  }
  return false;
};
// Build only source-data indexes once. Never cache player facts or a query result.
const INDEXES = PACKS.map(pack => ({ pack, entries: pack.facts.map(fact => ({
  fact, names: [fact.title, ...fact.aliases].map(normalize), terms: normalize(`${fact.title} ${fact.text} ${fact.aliases.join(' ')}`),
})) }));

function format(manifest: BuddyKnowledgeManifest, hits: readonly BuddyKnowledgeHit[]): string {
  if (!hits.length) return '';
  const sources = [...new Map(hits.flatMap(hit => hit.sources).map(source => [source.id, source])).values()];
  return `LOCAL KNOWLEDGE: ${manifest.title}; ${manifest.version}; revision ${manifest.revision}; source-checked ${manifest.checkedAt}. ${manifest.limitations}\n`
    + hits.map(hit => `[${hit.id}; ${hit.status}] ${hit.title}: ${hit.text} [sources:${hit.sources.map(source => source.id).join(',')}]`).join('\n')
    + '\n' + sources.map(source => `[${source.id}] ${source.title}; checked ${source.checkedAt}; ${source.url}`).join('\n');
}

/** In-memory, bounded retrieval: no IO, network, model calls or player-state cache. */
export function lookupBuddyKnowledge(query: string, context: BuddyKnowledgeContext, options: { maxHits?: number; maxChars?: number } = {}): BuddyKnowledgeResult {
  const manifest = matchBuddyKnowledgePack(context);
  if (!manifest) return { pack: null, hits: [], text: '' };
  const index = INDEXES.find(entry => entry.pack.manifest.id === manifest.id)!;
  const question = normalize(query).slice(0, 4000);
  const roles = ROLE_TERMS.filter(([, pattern]) => pattern.test(question)).map(([role]) => role);
  const terms = [...new Set(question.match(/[\p{L}\p{N}]{3,}/gu) ?? [])].filter(term => !/^(?:what|which|when|where|how|can|could|should|would|you|your|this|that|the|and|for|with|have|does|please|tell|help|about)$/.test(term));
  const playerClass = canonicalClass(context.playerClass);
  const level = typeof context.playerLevel === 'number' && Number.isInteger(context.playerLevel) && context.playerLevel >= 1 && context.playerLevel <= 80 ? context.playerLevel : undefined;
  const known = new Set(context.knownAbilityIds?.map(String)), unavailable = new Set(context.unavailableAbilityIds?.map(String));
  const candidates = index.entries.flatMap(({ fact, names, terms: text }) => {
    const explicit = names.some(name => contains(question, name)) || (!!fact.ability && contains(question, fact.ability.id));
    const score = (explicit ? 100 : 0) + roles.filter(role => fact.tags.includes(role)).length * 8 + terms.filter(term => contains(text, term)).length;
    if (!score) return [];
    let status: BuddyKnowledgeStatus = 'reference', eligibility = '';
    if (fact.ability) {
      const ability = fact.ability;
      const subjectClass = Object.entries(CLASS_ALIASES).find(([, aliases]) => aliases.some(alias => contains(question, alias)))?.[0];
      if (playerClass && playerClass !== ability.className) return [];
      if (!playerClass && !explicit && subjectClass !== ability.className) return [];
      if (unavailable.has(ability.id)) {
        if (!explicit) return [];
        status = 'unavailable-warning';eligibility = 'The player explicitly reports this unavailable; do not recommend using it. ';
      } else if (level !== undefined && level < ability.minLevel) {
        if (!explicit) return [];
        status = 'ineligible-warning';eligibility = `Stock unlock is level ${ability.minLevel}, above the confirmed level ${level}; do not recommend using it now. `;
      } else if (known.has(ability.id)) {
        status = 'learned-usability-unknown';eligibility = 'Explicitly confirmed learned; current cooldown, resources, form and target legality are unconfirmed. ';
      } else if (playerClass && level !== undefined) {
        status = 'eligible-to-learn';eligibility = 'Meets stock class/level prerequisites only; learned and usable now are UNKNOWN. ';
      } else {
        status = 'eligibility-unknown';eligibility = 'Player class/level or training is unconfirmed: this is conditional reference information, not an available action. ';
      }
    }
    const sources = fact.sourceIds.flatMap(id => manifest.sources.filter(source => source.id === id));
    return [{ score, hit: { id: fact.id, title: fact.title, text: eligibility + fact.text, status, ...(fact.ability ? { abilityId: fact.ability.id } : {}), sources } satisfies BuddyKnowledgeHit }];
  }).sort((a, b) => b.score - a.score || a.hit.id.localeCompare(b.hit.id));
  const bounded = (value: number | undefined, fallback: number, maximum: number) => Number.isFinite(value ?? fallback) ? Math.max(0, Math.min(maximum, Math.floor(value ?? fallback))) : fallback;
  const maxHits = bounded(options.maxHits, 6, 6);
  const maxChars = bounded(options.maxChars, 2800, 4000);
  const hits: BuddyKnowledgeHit[] = [];
  for (const candidate of candidates) {
    if (hits.length >= maxHits) break;
    if (format(manifest, [...hits, candidate.hit]).length <= maxChars) hits.push(candidate.hit);
  }
  return { pack: manifest, hits, text: format(manifest, hits) };
}
