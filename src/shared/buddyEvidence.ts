/** Sharing state and image availability are different facts. */
export function buddyEvidenceNote(imageCount:number, conversationOnly:boolean): string {
  const sharing='The app has an active screen-sharing session. Do not claim the user is not sharing or that this call cannot share screens.';
  if(conversationOnly)return `${sharing} This is an explicit text-only follow-up: no new images or game audio were attached. Use conversation context; you cannot re-read earlier images from text history. If you need visual evidence, ask for an inspection, not for the user to start sharing again.`;
  if(imageCount)return `${sharing} This request contains ${imageCount} image(s). Inspect that supplied evidence. If text is illegible, say which label you cannot read, without denying the sharing session. Earlier assistant claims can be wrong; do not use them as proof of current screen facts.`;
  return `${sharing} No image was attached to this particular request. That does not mean sharing stopped. Answer ordinary conversation normally; for a visual question, explain that a frame is missing for this turn and ask the user to inspect again. Do not invent screen contents from earlier answers.`;
}
