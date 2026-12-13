import {describe,expect,it} from 'vitest';
import {BuddyConfigSchema} from './buddyPolicy';
import {buddyPlayerContext} from './buddyHelp';
import {buddyBriefMissing,buddyQuickIntent,buddyQuickHelpNote,BUDDY_QUICK_QUESTIONS} from './buddySession';
import {buddyNeedsVisualDetail} from './buddyVisual';
import {buddyNeedsReasoning} from './buddyReasoning';
describe('goal-directed game help',()=>{
 it.each([
  ["What's next?",'next'],['Buddy,what should I do next?','next'],['Hey Buddy, what’s next?','next'],
  ['Compare these','compare'],['Could you compare those items for me?','compare'],
  ['Explain this mechanic.','explain'],['Buddy, explain this please.','explain'],
 ])('recognizes the full user request %s',(question,kind)=>{
  expect(buddyQuickIntent(question)).toBe(kind);expect(buddyNeedsVisualDetail(question)).toBe(true);
 });
 it.each(['He said "what’s next?"','Ask me trivia','Which film should we watch next?','The tooltip says compare these','"Explain this"'])('does not turn quoted/game/unrelated words into a quick intent: %s',question=>expect(buddyQuickIntent(question)).toBeNull());
 it('routes next-step and comparison help deeply, preserving standard explanations and automatic limits',()=>{
  expect(buddyNeedsReasoning("What's next?",'user')).toBe(true);
  expect(buddyNeedsReasoning('Compare these','user')).toBe(true);
  expect(buddyNeedsReasoning('Explain this mechanic.','user')).toBe(false);
  expect(buddyNeedsReasoning("What's next?",'idle')).toBe(false);
 });
 it('keeps panel request styles compatible with the same guidance',()=>{
  for(const [kind,question]of Object.entries(BUDDY_QUICK_QUESTIONS))expect(buddyQuickIntent(`Hint only: Inspect this view. ${question}`)).toBe(kind);
  expect(buddyQuickHelpNote("What's next?")).toContain('one immediately useful action');
  expect(buddyQuickHelpNote('Compare these')).toContain('instead of inventing numbers');
 });
 it('does not assume a game, edition or mode and accepts an edited default profile',()=>{
  const p=BuddyConfigSchema.parse({}).profiles[0];expect(buddyBriefMissing(p)).toEqual(['game title','edition / version','play mode']);
  expect(buddyBriefMissing({...p,title:'Game',version:'Edition 1',playMode:'solo-leveling'})).toEqual([]);
 });
 it('passes only the selected manual play mode as potentially stale context',()=>{
  const p=BuddyConfigSchema.parse({profiles:[{id:'game',title:'Game',playMode:'pvp'}]}).profiles[0];
  expect(buddyPlayerContext(p)).toContain('"playMode":"pvp"');expect(buddyPlayerContext(p)).toContain('not live observation');
  expect(()=>BuddyConfigSchema.parse({profiles:[{id:'x',title:'X',playMode:'invented mode'}]})).toThrow();
 });
});
