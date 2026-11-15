import type { BuddyKnowledgeFact, BuddyKnowledgePack } from '../buddyKnowledge';

const revision = '2032cc40acdf712b9ecb691c4a2bf417ed7d1502';
const base = `https://github.com/azerothcore/azerothcore-wotlk/blob/${revision}`;
const ability = (id: number, className: string, minLevel: number, title: string, text: string, tags: string[], aliases: string[] = [], extraSources: string[] = []): BuddyKnowledgeFact => ({
  id: `wow-${id}`, title, text: `${text} Stock first training level: ${minLevel}.`,
  tags: [...tags, 'training'], aliases, sourceIds: ['ac-trainers', 'client-spells', ...extraSources],
  locator: `Spell.dbc id=${id}, name[136], description[170]; trainer_spell SpellId=${id}, ReqLevel=${minLevel}`,
  ability: { id: String(id), className, minLevel },
});

export const WOW_335_KNOWLEDGE: BuddyKnowledgePack = {
  manifest: {
    id: 'wow-3.3.5a', title: 'WoW 3.3.5a starter reference', gameTitle: 'World of Warcraft', version: '3.3.5a (build 12340)',
    revision: '2026-11-15.1', checkedAt: '2026-11-15', baselineRuleset: 'stock-wotlk-3.3.5a',
    coverage: 'Hunter escape/control, Druid movement/roots, Mage escape/interrupt and Rogue mobility/interrupt. Effects and first training levels only; not a complete spellbook.',
    limitations: 'Stock AzerothCore 3.3.5a baseline; custom-realm changes are unverified. Eligibility is not learned or currently usable. Missing records do not prove an ability absent.',
    sources: [
      { id: 'ac-trainers', title: 'AzerothCore trainer_spell, pinned 2032cc40', checkedAt: '2026-11-15', url: `${base}/data/sql/base/db_world/trainer_spell.sql` },
      { id: 'client-spells', title: 'Local extracted Spell.dbc descriptions; not live spellbook telemetry', checkedAt: '2026-11-15', url: 'local:Spell.dbc', artifactName: 'Spell.dbc (WDBC, 234 fields, 936-byte records; fields 136 and 170)', artifactSha256: 'd5cce1a83550dcfa9eb2f0251dbb11fd24c272534b2b1a9b230924a44d817ab3' },
      { id: 'ac-hunter', title: 'AzerothCore Disengage combat check, pinned 2032cc40', checkedAt: '2026-11-15', url: `${base}/src/server/scripts/Spells/spell_hunter.cpp#L982` },
      { id: 'ac-druid', title: 'AzerothCore Dash form check, pinned 2032cc40', checkedAt: '2026-11-15', url: `${base}/src/server/scripts/Spells/spell_druid.cpp#L454` },
    ],
  },
  facts: [
    ability(5116, 'Hunter', 8, 'Concussive Shot', 'Dazes and slows the target; a possible way to create distance if trained and legal against this target.', ['escape', 'control', 'combat'], ['tir de choc']),
    ability(2974, 'Hunter', 12, 'Wing Clip', 'Reduces the target\'s movement speed. Check range and whether the slow can affect this enemy.', ['escape', 'control', 'combat'], ['coupure d ailes', "coupure d'ailes"]),
    ability(781, 'Hunter', 20, 'Disengage', 'Leaps backward and requires being in combat. It is not an out-of-combat travel jump or proof of a safe landing.', ['escape', 'combat'], ['desengagement'], ['ac-hunter']),
    ability(1499, 'Hunter', 20, 'Freezing Trap', 'The first enemy triggering the trap is prevented from acting; damage breaks the freezing effect. Do not infer that a trap is currently placed.', ['escape', 'control', 'combat'], ['piege givrant']),
    ability(5118, 'Hunter', 16, 'Aspect of the Cheetah', 'Increases movement speed, but taking damage can daze the Hunter. Do not present it as a risk-free escape under attack.', ['escape'], ['aspect du guepard']),
    ability(13809, 'Hunter', 28, 'Frost Trap', 'Creates a slowing frost area when triggered. Its stock training gate differs from Freezing Trap; these are separate abilities.', ['escape', 'control', 'combat'], ['piege de givre']),
    ability(5384, 'Hunter', 30, 'Feign Death', 'May make enemies ignore the Hunter; it does not guarantee that a human opponent stops attacking or that an escape succeeds.', ['escape', 'defense'], ['feindre la mort']),
    ability(19263, 'Hunter', 60, 'Deterrence', 'Provides defensive avoidance/deflection and prevents attacking while active. Do not equate it with guaranteed immunity.', ['defense', 'combat'], ['dissuasion']),
    ability(56641, 'Hunter', 50, 'Steady Shot', 'Uses weapon/ammo-based damage and adds damage against Dazed targets. Do not import a later edition\'s unlock level.', ['combat'], ['steadyshot', 'tir assure']),
    ability(339, 'Druid', 8, 'Entangling Roots', 'Roots the target in place; damage may end the control. A root is not the same as silencing or incapacitating an enemy.', ['escape', 'control', 'combat'], ['sarments']),
    ability(783, 'Druid', 16, 'Travel Form', 'An outdoor movement form; shifting frees the caster from movement-impairing effects. Do not infer current form or outdoor legality.', ['escape'], ['forme de voyage']),
    ability(1850, 'Druid', 26, 'Dash', 'Increases movement speed in Cat Form and does not break prowling. Cat Form is a cast prerequisite.', ['escape', 'stealth'], ['celerite'], ['ac-druid']),
    ability(1953, 'Mage', 20, 'Blink', 'Moves the caster forward unless blocked and frees the caster from stuns and bonds. Terrain can obstruct the move.', ['escape', 'combat'], ['transfert']),
    ability(122, 'Mage', 10, 'Frost Nova', 'Roots nearby enemies; damage may break the root. It does not by itself prevent the target casting.', ['escape', 'control', 'combat'], ['nova de givre']),
    ability(2139, 'Mage', 24, 'Counterspell', 'Interrupts the enemy spellcast and locks that school of magic. Do not assume a cooldown is ready or the target cast is interruptible.', ['interrupt', 'combat'], ['contresort']),
    ability(2983, 'Rogue', 10, 'Sprint', 'Increases movement speed without breaking stealth. Current cooldown and movement restrictions remain unknown.', ['escape', 'stealth'], ['sprint']),
    ability(1766, 'Rogue', 12, 'Kick', 'Interrupts spellcasting and locks that school of magic. This reference does not prove current range or interruptibility.', ['interrupt', 'combat'], ['coup de pied']),
  ],
};
