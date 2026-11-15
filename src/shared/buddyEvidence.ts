import type { BuddyConfig } from './buddyPolicy';

/** A profile edit with the same id still invalidates queued visual advice. */
export function buddyContextKey(config: BuddyConfig | undefined): string {
  return JSON.stringify(config ? {
    enabled: config.enabled,
    webLookup: config.webLookup,
    selectedProfileId: config.selectedProfileId,
    profile: config.profiles.find(profile => profile.id === config.selectedProfileId),
  } : null);
}

/** A current still cannot answer a question about a sequence of events. */
export function buddyNeedsTemporalEvidence(text: string): boolean {
  return /\b(?:what (?:just )?happened|did you (?:see|notice)|how (?:did|was) (?:i|my|that|the)|review (?:that |this |my |the )?(?:fight|combat|round|match|attempt|play)|why did (?:i|we)|what (?:should|could) (?:i|we) have done|how (?:could|should) (?:i|we) have|what went wrong|how am i doing)\b/i.test(text)
    || /\b(?:que s'est.il pass[eé]|qu'est.ce qui s'est pass[eé]|revois (?:le|ce) combat)\b/i.test(text);
}

/** Sharing state and image availability are different facts. */
export function buddyEvidenceNote(imageCount:number, conversationOnly:boolean): string {
  const sharing='The app has an active screen-sharing session. Do not claim the user is not sharing or that this call cannot share screens.';
  if(conversationOnly)return `${sharing} This is an explicit text-only follow-up: no new images or game audio were attached. Use conversation context; you cannot re-read earlier images from text history. If you need visual evidence, ask for an inspection, not for the user to start sharing again.`;
  if(imageCount)return `${sharing} This request contains ${imageCount} image(s). Use them when relevant to the actual question; a social exchange or personal preference does not call for a HUD readout. These are sampled screenshots, not continuous live vision. For "now" or a moving opponent, base the answer on the CURRENT view; something visible only in a REFERRED-TO view is an earlier observation, not proof it is still there. State that distinction before offering a judgment. Do not invent exact distance or hidden opponent stats. If text is illegible, say which label you cannot read, without denying the sharing session. Earlier assistant claims can be wrong; do not use them as proof of current screen facts.`;
  return `${sharing} No image was attached to this particular request. That does not mean sharing stopped. Answer ordinary conversation normally; for a visual question, explain that a frame is missing for this turn and ask the user to inspect again. Do not invent screen contents from earlier answers.`;
}
