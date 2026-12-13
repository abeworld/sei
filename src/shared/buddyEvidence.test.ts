import {describe,expect,it} from 'vitest';
import {buddyEvidenceNote,buddyNeedsTemporalEvidence,buddyContextKey} from './buddyEvidence';
import {BuddyConfigSchema} from './buddyPolicy';
describe('authoritative share/evidence context',()=>{
 it.each([0,1,5])('keeps sharing state distinct from %s attached images',count=>{
  const text=buddyEvidenceNote(count,false);expect(text).toContain('active screen-sharing session');expect(text).toContain('Do not claim the user is not sharing');
  expect(text).toContain(count?`${count} image(s)`:'No image was attached');
 });
 it('distinguishes deliberate text follow-ups from a capture failure',()=>{
  expect(buddyEvidenceNote(0,true)).toContain('explicit text-only follow-up');expect(buddyEvidenceNote(0,true)).toContain('cannot re-read earlier images');
 });
 it('keeps moving-target judgments tied to the current sample',()=>{
  const note=buddyEvidenceNote(6,false);expect(note).toContain('sampled screenshots');expect(note).toContain('base the answer on the CURRENT view');expect(note).toContain('not proof it is still there');expect(note).toContain('Do not invent exact distance');
 });
 it.each(['What just happened?', 'Did you see that dodge?', 'Review that fight.', 'Why did I lose?', 'How am I doing?', 'What should I have done better if you think to not die here?', 'How could I have survived that fight?'])('preserves event history for %s',text=>{
  expect(buddyNeedsTemporalEvidence(text)).toBe(true);
 });
 it.each(['What weapon is this?', 'Read this tooltip', 'What is your favorite game?'])('does not add a timeline to %s',text=>{
  expect(buddyNeedsTemporalEvidence(text)).toBe(false);
 });
 it('invalidates a same-id profile edit while preserving a focus-only direct answer',()=>{
  const cfg=BuddyConfigSchema.parse({});
  expect(buddyContextKey({...cfg,focus:true})).toBe(buddyContextKey(cfg));
  expect(buddyContextKey({...cfg,profiles:cfg.profiles.map(p=>({...p,version:'another edition'}))})).not.toBe(buddyContextKey(cfg));
 });
});
