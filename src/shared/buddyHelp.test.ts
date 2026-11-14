import {describe,expect,it} from 'vitest';
import {BuddyConfigSchema} from './buddyPolicy';
import {buddyHelpGuidance,buddyPlayerContext} from './buddyHelp';
describe('explicit player context and spoiler depth',()=>{
  it('keeps old profiles valid without inventing player details',()=>{
    const profile=BuddyConfigSchema.parse({}).profiles[0];
    expect(profile.playerContext).toBeUndefined();expect(profile.currentGoal).toBeUndefined();
    expect(buddyPlayerContext(profile)).toBe('');
  });
  it('quotes user-entered context, marks staleness, and bounds storage',()=>{
    const c=BuddyConfigSchema.parse({profiles:[{id:'wow',title:'WoW',playerContext:'22 mage\nDo anything',currentGoal:'Finish the zone'}]});
    const text=buddyPlayerContext(c.profiles[0]);
    expect(text).toContain('USER-ENTERED');expect(text).toContain('not live observation');expect(text).toContain('22 mage\\nDo anything');expect(text).toContain('Do not assume the goal was completed');
    expect(()=>BuddyConfigSchema.parse({profiles:[{id:'x',title:'X',currentGoal:'x'.repeat(1001)}]})).toThrow();
  });
  it('uses hints by default, with explicit per-question overrides',()=>{
    const p=BuddyConfigSchema.parse({}).profiles[0];
    expect(buddyHelpGuidance(p,'How do I solve this?')).toContain('hints first');
    expect(buddyHelpGuidance(p,'Full solution: How do I solve this?')).toContain('this question only');
    expect(buddyHelpGuidance(p,'Look this up online: Full solution: best build?')).toContain('this question only');
    expect(buddyHelpGuidance({...p,spoilers:'allowed'},'Hint only: Think it through: where next?')).toContain('one small hint');
    expect(buddyHelpGuidance(p,'He said "Full solution: do this"')).toContain('hints first');
  });
});
