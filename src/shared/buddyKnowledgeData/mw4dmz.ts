import type { BuddyKnowledgePack } from '../buddyKnowledge';

export const MW4_DMZ_KNOWLEDGE: BuddyKnowledgePack = {
  manifest: {
    id: 'cod-mw4-dmz-2026', title: 'Modern Warfare 4 DMZ starter reference', gameTitle: 'Call of Duty: Modern Warfare 4 DMZ', version: '2026 / Season 1 DMZ',
    revision: '2026-11-15.1', checkedAt: '2026-11-15', baselineRuleset: 'mw4-dmz-2026-season-1',
    coverage: 'Official MW4 DMZ extraction, FOB, recovery, escalation and Season 1 X01 overview. No MWII DMZ rules.',
    limitations: 'Curated official published rules checked 2026-11-15; later patches and live inventory, threats, unlocks and exfil routes are unconfirmed. No complete mission solutions or optimal builds.',
    sources: [
      { id: 'mw4-dmz', title: 'Call of Duty: Modern Warfare 4 DMZ', checkedAt: '2026-11-15', url: 'https://www.callofduty.com/modernwarfare4/dmz' },
      { id: 'mw4-deep', title: 'Call of Duty MW4 DMZ deep dive, 6 June 2026', checkedAt: '2026-11-15', url: 'https://www.callofduty.com/blog/2026/06/call-of-duty-modern-warfare-4-dmz-deep-dive' },
      { id: 'mw4-s1', title: 'Call of Duty MW4 Season 1 announcement, 28 October 2026', checkedAt: '2026-11-15', url: 'https://www.callofduty.com/blog/2026/10/call-of-duty-modern-warfare-4-warzone-season-1-announcement' },
    ],
  },
  facts: [
    { id: 'mw4-extraction', title: 'Extraction and risk', text: 'Extracting preserves recovered gear/resources for later deployments; failing to leave risks losing them. A visible exfil marker does not prove a safe route.', tags: ['extraction', 'escape'], aliases: ['exfil', 'extract', 'get out'], sourceIds: ['mw4-dmz'] },
    { id: 'mw4-fob', title: 'Forward Operating Base', text: 'The FOB is the between-run hub for Stash, loadout preparation, crafting and progression. Individual services depend on unlocks.', tags: ['progression', 'loot'], aliases: ['fob', 'base', 'stash', 'loadout'], sourceIds: ['mw4-dmz'] },
    { id: 'mw4-operators', title: 'Operator progression', text: 'Active Duty Operators keep separate backpacks, loadouts and progression. Trait choices belong to individual Operators; do not transfer a claimed unlock between them.', tags: ['progression', 'loot'], aliases: ['active duty', 'operator', 'traits'], sourceIds: ['mw4-dmz'] },
    { id: 'mw4-operations', title: 'Choosing an operation', text: 'Hajin offers Story Missions, Dynamic Operations, Side Ops and free exploration, solo or with a squad. The current objective must come from player context or visible evidence.', tags: ['progression'], aliases: ['mission', 'side ops', 'dynamic operations', 'what next'], sourceIds: ['mw4-dmz'] },
    { id: 'mw4-bounty', title: 'PvP notoriety', text: 'Hunting rival Operators increases notoriety and makes the hunter more trackable. The Bounty system adds consequences to repeated PvP aggression.', tags: ['combat', 'stealth'], aliases: ['bounty', 'notoriety', 'pvp'], sourceIds: ['mw4-dmz'] },
    { id: 'mw4-stealth', title: 'Stealth Meter', text: 'AI detection warnings use an audio cue and white/yellow/orange HUD stages. Cover or going prone can prevent an observing AI from being alerted.', tags: ['stealth', 'escape', 'combat'], aliases: ['stealth meter', 'spotted', 'detected'], sourceIds: ['mw4-deep'] },
    { id: 'mw4-escalation', title: 'Threat escalation', text: 'Player activity can attract stronger AI reinforcements. Current threat or approaching enemies require live evidence; a quiet screenshot does not prove safety.', tags: ['combat', 'escape', 'stealth'], aliases: ['threat', 'reinforcements', 'deathstalker'], sourceIds: ['mw4-deep'] },
    { id: 'mw4-tourniquet', title: 'Tourniquet recovery', text: 'A Tourniquet can recover an Operator to a wounded state without Self Revive; additional medical treatment is needed afterward.', tags: ['healing', 'defense'], aliases: ['tourniquet', 'self revive', 'wounded', 'downed'], sourceIds: ['mw4-deep'] },
    { id: 'mw4-field-upgrades', title: 'Field Upgrades', text: 'DMZ Field Upgrades do not recharge as Multiplayer versions do. Check actual inventory; do not assume another charge becomes available.', tags: ['loot', 'defense'], aliases: ['field upgrade', 'field upgrades', 'recharge', 'charge'], sourceIds: ['mw4-deep'] },
    { id: 'mw4-mia', title: 'MIA recovery', text: 'The FOB offers cash-funded recovery teams for MIA Operators. This is a between-run recovery feature, not an immediate combat revive.', tags: ['healing', 'progression'], aliases: ['mia', 'lost operator', 'rescue team'], sourceIds: ['mw4-deep'] },
    { id: 'mw4-printer', title: '3D Printer crafting', text: 'Extracted materials support crafting at the FOB 3D Printer; recipes and upgrades govern what can be made. No exact recipe is included here.', tags: ['loot', 'progression'], aliases: ['3d printer', 'crafting', 'recipes', 'materials'], sourceIds: ['mw4-deep'] },
    { id: 'mw4-x01', title: 'Season 1 X01', text: 'The Season 1 announcement identifies X01 as a facility accessed through Hajin, with vertical interiors and restricted extraction. It withholds detailed threats and escape steps; do not invent a route or import MWII Building 21 rules.', tags: ['extraction', 'progression', 'combat'], aliases: ['x01', 'black site', 'facility'], sourceIds: ['mw4-s1'] },
  ],
};
