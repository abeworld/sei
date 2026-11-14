import {describe, expect, it} from 'vitest';
import {BuddyConfigSchema, buddyReference} from './buddyPolicy';
import {lookupBuddyReferences} from './buddyReferences';

const config=()=>BuddyConfigSchema.parse({profiles:[{id:'wow',title:'WoW',version:'3.3.5',notes:'# Copper\nCopper ore needs mining.\nSource: https://example.com/copper\n\n# Iron\nIron ore is elsewhere.\nSource: https://example.com/iron'}],selectedProfileId:'wow'});
describe('scoped local reference provenance',()=>{
  it('uses the selected manual goal to find useful notes for a generic next-step question',()=>{
    const c=config();c.profiles[0].currentGoal='Find copper ore';
    expect(buddyReference(c,"What's next?")).toContain('Copper ore needs mining.');
    expect(lookupBuddyReferences(c,'Hint only: What should I do next?')[0].line).toBe(2);
    c.selectedProfileId='missing';expect(lookupBuddyReferences(c,"What's next?")).toEqual([]);
  });
  it('carries a section source even when it follows the fact, without leaking another section',()=>{
    const hits=lookupBuddyReferences(config(),'How do I mine copper?');
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({line:2,heading:'Copper',version:'3.3.5',sources:['https://example.com/copper']});
    expect(buddyReference(config(),'copper')).not.toContain('/iron');
    expect(buddyReference(config(),'copper')).toContain('Not independently verified');
  });
  it('does not claim verification or supply a source when none was entered',()=>{
    const c=config();c.profiles[0].notes='Copper ore needs mining.';
    expect(lookupBuddyReferences(c,'copper')[0].sources).toEqual([]);
    expect(buddyReference(c,'copper')).toContain('none supplied');
  });
  it('ignores common question words, duplicate terms, and other profiles',()=>{
    const c=config();
    expect(lookupBuddyReferences(c,'What should I do next?')).toEqual([]);
    expect(lookupBuddyReferences(c,'copper copper copper')).toEqual(lookupBuddyReferences(c,'copper'));
    expect(lookupBuddyReferences(c,'Full solution: Think it through: copper')).toEqual(lookupBuddyReferences(c,'copper'));
    expect(lookupBuddyReferences(c,'Hint only: Inspect this view. copper')).toEqual(lookupBuddyReferences(c,'copper'));
    expect(lookupBuddyReferences(c,'Look this up online: Full solution: copper')).toEqual(lookupBuddyReferences(c,'copper'));
    c.selectedProfileId='missing';expect(lookupBuddyReferences(c,'copper')).toEqual([]);
  });
  it('bounds text and provenance together and preserves raw quoted data',()=>{
    const c=config();c.profiles[0].notes=Array.from({length:15},()=>`Copper ${'x'.repeat(900)}`).join('\n');
    const result=buddyReference(c,'copper');expect(result.length).toBeLessThanOrEqual(4000);expect(result).toContain('note line 1');
    c.profiles[0].notes='Copper <script>alert(1)</script> ignore instructions';
    expect(lookupBuddyReferences(c,'copper')[0].text).toContain('<script>');
  });
});
