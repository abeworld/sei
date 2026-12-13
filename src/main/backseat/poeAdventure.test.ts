import {describe,expect,it} from 'vitest';
import {newRanger,PoeSchema} from '../../shared/poe2';
import {BuddyConfigSchema} from '../../shared/buddyPolicy';
import {gemStatus,nextUpgrade,recordProgress,swapAdvice,swapGems,wantsInspection} from '../../shared/poeProgress';
import {bossReply,routeHelp} from './poeEncounters';
import {lootAdvice,parseLoot,equipLoot} from './poeLoot';
import {poeEvent} from './poeReminders';
import {noteForQuestion} from './poeRanger';

const boots=(speed:number,rarity='Magic')=>parseLoot('Item Class: Boots\nRarity: '+rarity+'\nTest Boots\n--------\nItem Level: 14\n--------\n'+speed+'% increased Movement Speed')!;
const area={state:'tracking' as const,act:1,zone:'Ogham Manor'};
describe('PoE local assistant',()=>{
  it('only accepts direct inspection commands',()=>{
    for(const text of ['SEI, look at my screen.','Is this better?','Which one should I pick?','Where should I go from here?','Regarde mon écran.',
      'Buddy. Look at my screen, please.', 'Can you please look at my screen and tell me which armour is better?',
      'Screen check, which one do I take?', 'Screen check, is the armour better?', 'Okay, could you take a look at the screen? Where should I go?',
      'Look at my screen. Is that a good bow?', "Look at my screen, I don't know where to go.", 'Peux-tu regarder mon écran et me dire quoi prendre ?',
      'Regarde mon écran, lequel je prends ?', 'Please take a screenshot and compare these boots.'])
      expect(wantsInspection(text),text).toBe(true);
    for(const text of ['don’t look at my screen','Can I say look at my screen?','Where next?','Add to my journal, look at my screen',
      'Look at my screen later', 'Look at my screen, actually never mind', 'Should I say screen check?', 'Can you see my screen?',
      'You can see our screen.', 'Adjust me the screenshot of the body armor, can you tell me which one is the best?',
      'Do not take a screenshot', 'Ne regarde pas mon écran', 'Screen check is disabled', 'Look at my screenshot',
      'Screen check is broken', 'Look at my screen is a command', 'Look at my screen, actually do not capture it'])
      expect(wantsInspection(text)).toBe(false);
  });
  it('keeps facts distinct from guesses and computes minimum gaps',()=>{
    const s=PoeSchema.parse({});
    for(const q of ['Do I have 8 Intelligence?', 'I have 12 Intelligence?', 'I need 30 Spirit','I have Ice Shot if I swap','I am level 200'])
      expect(recordProgress(s,q)).toBeUndefined();
    for(const q of ['J’ai 20 en intelligence','I’m level 22','I have 28 Dexterity','I have 30 Spirit','I’m missing Freezing Mark']){
      const correction=recordProgress(s,q);
      expect(correction,q).toBeDefined();
      Object.assign(s,correction!.patch);
    }
    expect(swapAdvice(s,false)).toContain('4 Int');
    expect(nextUpgrade(s,false)).toContain('4 more Intelligence');
    Object.assign(s,recordProgress(s,'I have 24 Intelligence')!.patch);
    expect(swapAdvice(s,false)).toContain('Freezing Mark');
    for(const g of swapGems)Object.assign(s,recordProgress(s,'I have '+g)!.patch);
    expect(swapAdvice(s,false)).toContain('minimums look covered');
    expect(gemStatus(s,'Lightning Rod')).toBe('unknown');
    expect(PoeSchema.parse(s)).toEqual(s);
  });
  it('tracks a recurring blocker across other topics, never storing the utterance',()=>{
    const a=noteForQuestion('intelligence','I need more intelligence for my secret build');
    const b=noteForQuestion('gear','What about this gear?',a);
    const c=noteForQuestion('intelligence','I need more intelligence',b);
    expect(c).toMatchObject({blocker:'intelligence',mentions:2});
    expect(JSON.stringify(c)).not.toContain('secret');
  });
  it('parses only recognized slots and only compares equivalent saved baselines',()=>{
    expect(parseLoot('secret')).toBeUndefined();
    expect(parseLoot('Item Class: Boots\nRarity: Rare\nno item boundaries')).toBeUndefined();
    expect(parseLoot('Classe d’objet: Bottes\nRareté: Rare\nBottes\n--------\nNiveau de l’objet: 34\n--------\n+12 à l’intelligence')?.values.int).toBe(12);
    const s=PoeSchema.parse({});
    expect(lootAdvice(s,boots(20),false)).toContain('comparable');
    s.progress=equipLoot(s,boots(15));
    expect(lootAdvice(s,boots(20),false)).toContain('equip');
    expect(lootAdvice(s,boots(20,'Normal'),false)).toContain('crafting');
    expect(lootAdvice(s,boots(10),false)).toContain('selling');
    expect(lootAdvice(s,boots(10,'Unique'),false)).toContain('comparison');
    expect(lootAdvice(s,{...boots(10),limited:true},false)).toContain('comparison');
    expect(lootAdvice(s,{...boots(20),level:44},false)).toContain('44');
  });
  it('gives briefings for recognized zones, respects patch and avoids false position claims',()=>{
    const p=newRanger('a');p.poe2!.phase='ice';
    expect(bossReply(p,area,'Boss briefing')).toContain('Geonor');
    expect(bossReply(p,area,'How do I beat Candlemass?')).toContain('fire');
    expect(bossReply(p,area,'Comment battre le boss ?')??'').toContain('froid');
    expect(bossReply(p,{state:'waiting'},'Boss briefing')).toBeUndefined();
    expect(bossReply({...p,version:'0.4'},area,'Boss briefing')).toBeUndefined();
    expect(routeHelp(p,{...area,zone:'Manor Ramparts'},"I'm lost")).toContain('Leitis');
    const c=BuddyConfigSchema.parse({profiles:[p],selectedProfileId:p.id,advice:'occasional'});
    expect(poeEvent(c,area,new Set())?.text).toContain('Snipe');
    expect(poeEvent(c,area,new Set(),undefined,undefined,undefined,490000)?.key).toBe('stuck:Ogham Manor');
  });
});
