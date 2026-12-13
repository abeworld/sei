import {describe,expect,it} from 'vitest';
import {BuddyConfigSchema} from '../../shared/buddyPolicy';
import {newRanger} from '../../shared/poe2';
import {campaign,rewardsHere,setReward,unconfirmed} from '../../shared/poeCampaign';
import {newBuddyConversation} from '../../shared/buddyConversation';
import {poeContext} from './poe2Context';
import {campaignReply} from './poeGuide';
import {nextPoeReminder,poeRoute} from './poeReminders';
import {isFieldArea,parsePoeArea} from './poeArea';

const here=(act:number,zone:string)=>({state:'tracking' as const,act,zone});
const farm=here(1,'Ogham Farmlands');
describe('PoE campaign guide',()=>{
  it('resolves all 28 rewards, including the 1.0 dream and the Cisterns',()=>{
    expect(new Set(campaign.map(c=>c.id)).size).toBe(28);
    expect([1,2,3,4,5,6].map(n=>campaign.filter(c=>c.act===n).length)).toEqual([6,4,5,8,3,2]);
    for(const c of campaign)expect(isFieldArea(c),c.zone).toBe(true);
    for(const [code,id] of [['G5_3_1','supply'],['G5_6','veronica'],['G5_8_2','blight'],['G6_5','oriana'],['G6_6_2','beast']]){
      const area=parsePoeArea('2026/12/13 09:00:00 12345 abc123 [DEBUG Client 100] Generating level 61 area "'+code+'" with seed 123456')!;
      expect(rewardsHere(area.zone,area.act)[0].id).toBe(id);
    }
    expect(isFieldArea(here(6,'All That Remains'))).toBe(false);
    expect(poeRoute('The Cisterns')).toContain('Plaza of Patrons');
  });
  it('deduplicates claims, keeps choice and character scope, and clears choices on undo',()=>{
    const a=newRanger('a'),b=newRanger('b');
    const chosen=setReward(a.poe2!,'tawhoa',true,1);
    a.poe2=setReward(chosen,'tawhoa',true);
    const config=BuddyConfigSchema.parse({profiles:[a,b],conquerorsChallenges:4});
    expect(config.profiles[0].poe2?.completed).toEqual(['tawhoa']);
    expect(config.profiles[1].poe2?.completed).toEqual([]);
    expect(config.profiles[0].poe2?.rewardChoices?.tawhoa).toBe(1);
    expect(setReward(chosen,'tawhoa',false).rewardChoices).toEqual({});
    expect(BuddyConfigSchema.safeParse({...config,conquerorsChallenges:9}).success).toBe(false);
    expect(poeContext(a,'What was my reward?',newBuddyConversation(),farm)).toContain('+5% lightning resistance');
  });
  it('routes around claimed side rewards and fails back to the model on unknown positions or patch drift',()=>{
    const p=newRanger('ice');
    expect(campaignReply(p,farm,'What should I do next?')?.text).toContain('lute');
    expect(campaignReply(p,farm,'On fait quoi ?')?.text).toContain('luth');
    p.poe2!.completed=['lute','mist'];
    expect(campaignReply(p,farm,'Guide me')?.text).toContain('Ogham Village');
    expect(campaignReply(p,farm,'Next step')?.text).not.toContain('lute');
    expect(poeRoute('Hunting Grounds',false,p.poe2!.completed)).not.toContain('Freythorn');
    expect(campaignReply(p,{state:'reconnecting'},'Guide me')).toBeUndefined();
    expect(campaignReply(p,farm,'What should I do with this bow?')).toBeUndefined();
    expect(campaignReply({...p,version:'1.1'},farm,'Guide me')).toBeUndefined();
  });
  it('uses the last field for resuming in town and answers cross-act Spirit questions from local facts',()=>{
    const p=newRanger('ice');
    const area={...here(1,'Clearfell Encampment'),lastField:{zone:farm.zone,act:1,seenAt:1}};
    expect(campaignReply(p,area,'Guide me')?.rewardId).toBe('lute');
    p.poe2!.completed=['lute'];
    expect(campaignReply(p,area,'Guide me')?.text).toContain('Ogham Village');
    const prompt=poeContext(p,'Where do I get more Spirit?',newBuddyConversation(),area);
    expect(prompt).toContain('Blighted Crypt');
    expect(prompt).toContain('Gemrot Skull');
  });
  it('requires a single exact objective or a live cue and never checks off a kill or question',()=>{
    const p=newRanger('ice');
    for(const q of ['Yes','I got it','I killed Crowbell','I already got that one','Mark Halls of the Dead done','Mark Crowbell done?','Do I have the lute?','I think I got it','I did not get it']){
      expect(campaignReply(p,farm,q)?.change,q).toBeUndefined();
    }
    expect(campaignReply(p,farm,'Yeah, I already got that one.','lute')?.change).toEqual({id:'lute',claimed:true});
    expect(campaignReply(p,farm,'Je l’ai déjà.','lute')?.change?.id).toBe('lute');
    expect(campaignReply(p,farm,'Mark Crowbell as done')?.change?.id).toBe('crowbell');
    expect(campaignReply(p,farm,'Confirme le luth')?.change?.id).toBe('lute');
    p.poe2!.completed=['lute'];
    expect(campaignReply(p,farm,'Undo lute')?.change).toEqual({id:'lute',claimed:false});
  });
  it('prioritizes earlier Spirit and gives one conditional review on an act change',()=>{
    const p=newRanger('r'),area=here(2,'Ardura Caravan');
    const cfg=BuddyConfigSchema.parse({profiles:[p],selectedProfileId:p.id,advice:'occasional',trivia:false});
    expect(unconfirmed(p.poe2!,1)[0].id).toBe('mist');
    expect(campaignReply(p,area,'What did I miss?')?.text).toContain('Freythorn');
    expect(campaignReply(p,area,'J’ai raté quoi ?')?.text).toContain('Freythorn');
    expect(nextPoeReminder(cfg,area,new Set(),2)?.rewardId).toBe('mist');
    expect(nextPoeReminder(cfg,area,new Set(['review:2']),2)).toBeUndefined();
    expect(nextPoeReminder({...cfg,focus:true},area,new Set(),2)).toBeUndefined();
    expect(nextPoeReminder({...cfg,advice:'on-request'},area,new Set(),2)).toBeUndefined();
    expect(nextPoeReminder(cfg,area,new Set())).toBeUndefined();
  });
});
