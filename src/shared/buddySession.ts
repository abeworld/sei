import type {BuddyProfile} from './buddyPolicy';
export const BUDDY_PLAY_MODES:Record<NonNullable<BuddyProfile['playMode']>,string>={
  unspecified:'Mode not set','solo-leveling':'Solo leveling','group-pve':'Group PvE',pvp:'PvP',exploration:'Exploration / relaxed',mixed:'Mixed activities',
};
export type BuddyQuickHelp='next'|'compare'|'explain';
export const BUDDY_QUICK_QUESTIONS:Record<BuddyQuickHelp,string>={
  next:'What should I do next?',compare:'Compare these choices.',explain:'Explain this mechanic.',
};
/** Only the actual, complete user utterance selects a quick-help intent. */
export function buddyQuickIntent(text:string):BuddyQuickHelp|null {
  const q=text.trim().toLowerCase().replace(/[’‘]/g,"'")
    .replace(/^(?:(?:hint only|full solution|think it through|look this up online):\s*|inspect this view\.\s*)+/i,'')
    .replace(/^(?:hey\s+)?buddy(?:[,!:]\s*|\s+)/,'').replace(/[.!?]+$/,'').trim()
    .replace(/^please[, ]+\s*/,'').replace(/^(?:can|could) you (?:please )?/,'').replace(/(?:\s+(?:for me|please))+$/,'').trim();
  if(/^(?:what should i do next|what(?:'s| is) next|give me (?:a |the )?next step)$/.test(q))return 'next';
  if(/^(?:compare (?:these|those)(?: (?:choices|items|options))?|which of these should i choose)$/.test(q))return 'compare';
  if(/^(?:explain (?:this|that)(?: (?:mechanic|ability|spell|tooltip))?|what does this mechanic mean)$/.test(q))return 'explain';
  return null;
}
export function buddyQuickHelpNote(text:string):string {
  switch(buddyQuickIntent(text)){
    case 'next':return 'NEXT-STEP HELP: Resolve the question from the engaged conversation first. If it is unrelated to gameplay, continue that topic instead of forcing game advice. For game help, use the explicitly saved goal and play mode when relevant, plus current visible evidence. Suggest one immediately useful action and a short reason. Include a prerequisite if it matters. If essential quest progress, location or objective is missing, ask one specific question or request the relevant panel. Do not invent an optimal quest route, assume a goal is complete, or turn relaxed play into unsolicited optimization. Respect the requested hint depth.';
    case 'compare':return 'CHOICE COMPARISON: Resolve which choices the user means from their actual question/conversation; do not force an equipment comparison onto an unrelated topic. For on-screen game choices, identify their readable names and relevant stats. Give one recommendation for the saved goal/play mode, with the main trade-off and a short reason. Distinguish visible facts from checked edition-specific rules. If a second choice or essential stat is missing, ask to show it instead of inventing numbers, item IDs, bonuses or upgrades.';
    case 'explain':return 'MECHANIC HELP: Resolve what "this" refers to from the engaged conversation; it can refer to the previous answer rather than the screen. When the user means a selected/highlighted game mechanic, explain it in plain language, then give one practical use or next action. Read its label/tooltip before naming it. If the referent is ambiguous, ask which element the user means. Check edition-specific facts online when necessary, and never substitute a different edition or invent unreadable tooltip text.';
    default:return '';
  }
}
export function buddyBriefMissing(profile:BuddyProfile|undefined):string[] {
  const missing=[];
  if(!profile?.title.trim()||/^(?:generic\s*\/\s*unfamiliar game|new game|untitled game)$/i.test(profile.title.trim()))missing.push('game title');
  if(!profile?.version.trim())missing.push('edition / version');
  if(!profile?.playMode||profile.playMode==='unspecified')missing.push('play mode');
  return missing;
}
