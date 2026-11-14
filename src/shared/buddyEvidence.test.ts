import {describe,expect,it} from 'vitest';
import {buddyEvidenceNote} from './buddyEvidence';
describe('authoritative share/evidence context',()=>{
 it.each([0,1,5])('keeps sharing state distinct from %s attached images',count=>{
  const text=buddyEvidenceNote(count,false);expect(text).toContain('active screen-sharing session');expect(text).toContain('Do not claim the user is not sharing');
  expect(text).toContain(count?`${count} image(s)`:'No image was attached');
 });
 it('distinguishes deliberate text follow-ups from a capture failure',()=>{
  expect(buddyEvidenceNote(0,true)).toContain('explicit text-only follow-up');expect(buddyEvidenceNote(0,true)).toContain('cannot re-read earlier images');
 });
});
