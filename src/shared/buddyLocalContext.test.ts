import {describe, expect, it} from 'vitest';
import {BuddyConfigSchema} from './buddyPolicy';
import {newBuddyConversation, updateBuddyFacts} from './buddyConversation';
import {buildBuddyLocalContext, buddyKnowledgeContext} from './buddyLocalContext';

const wow = (playerContext='level 22 hunter') => BuddyConfigSchema.parse({selectedProfileId:'wow',profiles:[
  {id:'wow',title:'World of Warcraft',version:'3.3.5a (build 12340)',playerContext,notes:''},
]});
describe('bounded knowledge and manual-reference prompt context',()=>{
  it('retrieves escape facts using the manual player brief without claiming learned or ready spells',()=>{
    const result=buildBuddyLocalContext(wow(),'What should I use to slow an enemy and escape?','advice');
    expect(result.pack?.id).toBe('wow-3.3.5a');
    expect(result.hits.some(hit=>/Concussive Shot/i.test(hit.title))).toBe(true);
    expect(result.hits.some(hit=>/Steady Shot|Feign Death/i.test(hit.title))).toBe(false);
    expect(result.text).toContain('eligible-to-learn');
    expect(result.text).toContain('UNKNOWN');
  });
  it('uses current explicit player corrections before the saved brief, and ignores target descriptions',()=>{
    const conversation=newBuddyConversation();updateBuddyFacts(conversation,"I'm a Mage. I'm level 30.",Date.now());
    expect(buddyKnowledgeContext(wow(),conversation)).toMatchObject({playerClass:'Mage',playerLevel:30});
    expect(buddyKnowledgeContext(wow('My target is a level 28 Mage.'))).toMatchObject({playerClass:undefined,playerLevel:undefined});
  });
  it('does not resurrect a saved class or level after a character switch, partial correction or explicit denial',()=>{
    const conversation=newBuddyConversation();
    updateBuddyFacts(conversation,"I'm a Mage.",Date.now());
    expect(buddyKnowledgeContext(wow(),conversation)).toMatchObject({playerClass:'Mage',playerLevel:undefined});
    updateBuddyFacts(conversation,"I've switched characters.",Date.now());
    expect(buddyKnowledgeContext(wow(),conversation)).toMatchObject({playerClass:undefined,playerLevel:undefined});
    const denial=newBuddyConversation();updateBuddyFacts(denial,"I'm not level 22.",Date.now());
    expect(buddyKnowledgeContext(wow(),denial)).toMatchObject({playerClass:undefined,playerLevel:undefined});
  });
  it('keeps a pinned exact Wrath patch after a broad edition confirmation, and rejects a contradicted edition',()=>{
    const conversation=newBuddyConversation();updateBuddyFacts(conversation,"I'm playing Wrath of the Lich King.",Date.now());
    expect(buddyKnowledgeContext(wow(),conversation).version).toBe('3.3.5a (build 12340)');
    updateBuddyFacts(conversation,"I'm playing World of Warcraft Retail.",Date.now());
    expect(buildBuddyLocalContext(wow(),'How should I escape?','advice',conversation).pack).toBeNull();
  });
  it('does not restore a pinned edition after its explicit denial, but keeps a different pinned edition',()=>{
    const conversation=newBuddyConversation();updateBuddyFacts(conversation,"I'm not playing 3.3.5a.",Date.now());
    expect(buildBuddyLocalContext(wow(),'How should I escape?','advice',conversation).pack).toBeNull();
    updateBuddyFacts(conversation,"I'm playing World of Warcraft 3.3.5a.",Date.now());
    expect(buildBuddyLocalContext(wow(),'How should I escape?','advice',conversation).pack?.id).toBe('wow-3.3.5a');
    const other=newBuddyConversation();updateBuddyFacts(other,"I'm not playing TBC.",Date.now());
    expect(buildBuddyLocalContext(wow(),'How should I escape?','advice',other).pack?.id).toBe('wow-3.3.5a');
  });
  it('combines provenance, curated facts and notes within the existing 4000-character budget',()=>{
    const config=wow();config.profiles[0].notes=Array.from({length:18},()=>`Slow enemy escape: ${'x'.repeat(600)}`).join('\n');
    const result=buildBuddyLocalContext(config,'What should I use to slow an enemy and escape?','advice');
    expect(result.hits.length).toBeGreaterThan(0);expect(result.notes.length).toBeGreaterThan(0);
    expect(result.text.length).toBeLessThanOrEqual(4000);
    expect(result.text).toContain('USER-SUPPLIED NOTES (not independently verified)');
    expect(result.text).toContain('https://');
  });
  it('adds no reference text to ordinary social exchanges, preferences or acknowledgments',()=>{
    const config=wow();config.profiles[0].notes='Escape is fun.';
    for(const intent of ['social','opinion','correction'] as const){
      expect(buildBuddyLocalContext(config,'I like escape spells.',intent).text).toBe('');
    }
  });
  it('keeps generic notes useful without importing another game pack',()=>{
    const config=BuddyConfigSchema.parse({});config.profiles[0].notes='Copper ore needs mining.';
    const result=buildBuddyLocalContext(config,'How do I mine copper?','question');
    expect(result.pack).toBeNull();expect(result.text).toContain('Copper ore needs mining');
  });
});
