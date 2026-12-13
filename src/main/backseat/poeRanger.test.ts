import {describe,expect,it} from 'vitest';
import {BuddyConfigSchema} from '../../shared/buddyPolicy';
import {newRanger} from '../../shared/poe2';
import {campaignReply} from './poeGuide';
import {poeEvent} from './poeReminders';
import {rangerReply,rangerSpeech} from './poeRanger';

const village={state:'tracking' as const,act:1,zone:'Ogham Village'};
const ramparts={...village,zone:'Manor Ramparts'};
describe('PoE voice playtest',()=>{
  it('uses the pinned support order and remembers which guide to double check',()=>{
    const p=newRanger('r');
    const order=rangerReply(p,village,'Make a check in the guide and tell me what to put','supports');
    expect(order).toContain('Rapid Attacks I on Lightning Arrow');
    expect(order).toContain('Concentrated Area on Herald of Thunder');
    expect(rangerReply(p,village,'Double check.','supports')).toBe(order);
    expect(rangerReply(p,village,'Act 2 support order')).toContain('Chain II');
    expect(rangerReply(p,village,'What level unlocks Ice Shot?')).toContain('14 and 28');
    expect(rangerReply(p,village,'Comment avoir plus d’intelligence ?')).toContain('anneau');
    expect(rangerReply(p,village,'Search online for Ice Shot unlock')).toBeUndefined();
    expect(rangerReply({...p,version:'1.1'},village,'What level unlocks Ice Shot?')).toBeUndefined();
    p.poe2!.guide=false;
    expect(rangerReply(p,village,'Double check','supports')).toBeUndefined();
  });
  it('corrects game terms with context while preserving unrelated text, commands and corrections',()=>{
    const p=newRanger('r'),s=p.poe2!;
    s.phase='lightning';
    const raw="I said that I'm in the Ogam village, what should I do?";
    const corrected=rangerSpeech(raw,s,village);
    expect(campaignReply(p,village,corrected)?.text).toContain('Renly');
    expect(campaignReply(p,ramparts,corrected)).toBeUndefined();
    expect(rangerSpeech('organ village, lighting rodent, lighting arrow',s,village)).toBe('Ogham village, Lightning Rod, Lightning arrow');
    for(const text of ['Jim and there','air-out of the door','mark organ village done','add to my journal lighting rodent'])
      expect(rangerSpeech(text,s,village)).toBe(text);
  });
  it('offers short, paced opportunities without inferring completion or speaking in focus',()=>{
    const p=newRanger('r');p.poe2!.phase='lightning';
    const c=BuddyConfigSchema.parse({enabled:true,selectedProfileId:p.id,profiles:[p],advice:'occasional'});
    const used=new Set<string>();
    expect(poeEvent(c,village,used)?.key).toBe('boss:Executioner');
    used.add('boss:Executioner');
    expect(poeEvent(c,village,used)?.key).toBe('zone:Ogham Village');
    used.add('zone:Ogham Village');
    expect(poeEvent(c,village,used)).toBeUndefined();
    expect(poeEvent(c,ramparts,used,village.zone)?.key).toBe('exit:Ogham Village');
    expect(c.profiles[0].poe2!.completed).toEqual([]);
    c.profiles[0].poe2!.completed=['renly'];
    expect(poeEvent(c,ramparts,used,village.zone)?.text).toContain('Ogham Manor');
    expect(poeEvent(c,undefined,used,undefined,undefined,31)?.key).toBe('swap-ready');
    expect(poeEvent({...c,focus:true},village,new Set())).toBeUndefined();
    expect(poeEvent({...c,advice:'on-request'},village,new Set())).toBeUndefined();
  });
});
