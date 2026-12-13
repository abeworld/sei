import type { BuddyDiagnostics, BuddyProfile } from '../../shared/buddyPolicy';
import type { PoeState } from '../../shared/poe2';
import { campaign, matchesCampaign, rangerChoice, rewardsHere, unconfirmed, type Reward } from '../../shared/poeCampaign';
import { poeRoute, priorReview } from './poeReminders';

type Area = BuddyDiagnostics['poeArea'];
export type CampaignReply = {text:string; rewardId?:string; change?:{id:string; claimed:boolean}};
const normalize=(text:string)=>text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
  .replace(/[’']/g,'').replace(/[-,]/g,' ').replace(/\s+/g,' ').trim().replace(/[.!]+$/,'');

function directStep(c:Reward,state:PoeState,fr:boolean,route?:string):CampaignReply {
  const tip=state.guide?rangerChoice(c.id,fr):undefined;
  const hint=fr?c.fr:c.step+(c.choices?'':` That’s ${c.reward}.`);
  return {rewardId:c.id,text:[fr?'À vérifier.':'Still unconfirmed.',hint,tip||route].filter(Boolean).join(' ')};
}

// A short acknowledgement is valid only after one specific reward was heard.
// Questions, uncertain statements, generic yes/no, and boss kills never commit progress.
export function campaignReply(profile:BuddyProfile,area:Area,input:string,lastReward?:string):CampaignReply|undefined {
  const state=profile.poe2;
  if(!state)return;
  const q=normalize(input).replace(/^(?:hey )?sei /,'');
  const current=area?.state==='tracking'&&area.zone&&area.act?area:undefined;
  const act=current?.act??area?.lastField?.act??state.act;
  const french=/^(?:ou |on |je |jai |qu|et |la |confirme|marque|annule|deja|guide moi|il |bilan|prochaine|montre|oui )/.test(q);
  const statement=q.match(/^(?:mark (.+?) (?:as )?(done|claimed|unconfirmed|incomplete)|(?:confirm|uncheck|undo|confirme|annule|marque) (.+))$/);
  const short=/^(?:(?:yeah|yes|oui) )?(?:(?:i|ive) (?:already (?:got|claimed) (?:it|that|that one)|claimed (?:it|that|that one)|got that one)|je lai (?:deja )?(?:eu|pris|recupere)|je lai deja|deja fait|jai deja pris ca)$/.test(q);
  if((short||statement)&&!input.includes('?')){
    const name=statement?.[1]??statement?.[3];
    const found=name?campaign.filter(c=>[c.objective,c.zone,...(c.aliases??[])].some(a=>normalize(a)===name))
      :campaign.filter(c=>c.id===lastReward);
    if(found.length!==1){
      if(name&&!found.length&&/^(?:confirm|confirme) /.test(q))return;
      return {text:french?'De quelle récompense s’agit-il ? Dis par exemple, confirme Crowbell.':'Which reward? Say the name, for example, mark Crowbell done.'};
    }
    const c=found[0];
    const claimed=!/^(?:uncheck|undo|annule) /.test(q)&&!['unconfirmed','incomplete'].includes(statement?.[2]??'');
    const text=claimed?(french?`Récompense confirmée, ${c.objective}.`:`Reward confirmed, ${c.objective}.`)
      :(french?`À revérifier, ${c.objective}.`:`Back on your checklist, ${c.objective}.`);
    const route=claimed&&matchesCampaign(profile.version)&&current?.zone===c.zone?poeRoute(c.zone,french,[...state.completed,c.id]):undefined;
    return {text:route?text+' '+route:text, change:state.completed.includes(c.id)===claimed?undefined:{id:c.id,claimed}};
  }
  if(!matchesCampaign(profile.version))return;
  let ask=q.replace(/\s*\?+$/,'');
  // An explicit player correction wins over the tracker. Only collapse a
  // location preamble when it agrees with the current live zone.
  if(current?.zone){
    const preamble=ask.match(/^(?:i said (?:that )?)?(?:im|i am|were|we are) (?:now )?(?:in|at) (?:the )?(.+?) (what .+|where .+)$/);
    if(preamble&&preamble[1]===normalize(current.zone))ask=preamble[2];
  }
  if(/^(?:what (?:did i miss|have i missed|am i missing)|missed rewards|check my rewards|campaign progress|what rewards did i miss|qu est ce que jai rate|quest ce que jai rate|jai rate quoi|bilan|il me manque quoi|quelles recompenses me manquent)$/.test(ask)){
    const prior=priorReview(state,act,french);
    if(prior)return prior;
    const pending=unconfirmed(state,act);
    if(!pending.length)return {text:french?'Tout est confirmé sur ma liste jusqu’ici.':'My tracked rewards are all confirmed through this act.'};
    const c=pending.find(c=>c.zone===current?.zone)??pending[0];
    return {rewardId:c.id,text:french?`À vérifier dans l’acte ${act}, ${c.objective} à ${c.zone}. ${c.fr}`:
      `Act ${act} has ${pending.length} unconfirmed. Check ${c.objective} in ${c.zone} for ${c.reward}. You might not have reached it yet.`};
  }
  if(!/^(?:what(?:s| is)? next|where are we headed|what now|what (?:should|do) (?:i|we) do(?: next| now| here)?|where (?:do|should) (?:i|we) go(?: next| now)?|where next|guide me|next step|where do i go next and which permanent reward matters most|et maintenant|on fait quoi(?: maintenant| ici)?|on va ou(?: maintenant)?|ou (?:je vais|aller|va t on|est ce que je vais)|je fais quoi(?: maintenant| ici)?|prochaine etape|guide moi|quelle est la prochaine etape)$/.test(ask))return;
  const zone=current?.zone;
  if(!zone)return; // Let the model use explicit context, never route from stale tracking.
  const route=poeRoute(zone,french,state.completed);
  const available=rewardsHere(zone,act).filter(c=>!state.completed.includes(c.id));
  const first=available[0];
  if(first)return directStep(first,state,french,zone==='Hunting Grounds'?undefined:route);
  if(route)return {text:zone+'. '+route};
  // In a hub, distinguish the previous field from live position.
  const last=area?.lastField;
  if(zone==='Clearfell Encampment'&&last?.zone==='Riverbank'&&!state.completed.length){
    return {text:french?'Pour commencer, quitte la ville vers Clearfell. Cherche Beira avant de rejoindre Grelwood.':'To start out, leave town for Clearfell. Look for Beira before moving on to the Grelwood.',rewardId:'beira'};
  }
  if(last&&last.act===act&&last.zone!==zone){
    const c=rewardsHere(last.zone,act).find(c=>!state.completed.includes(c.id));
    if(c)return {rewardId:c.id,text:french?`Dernière zone explorée, ${last.zone}. À vérifier. ${c.fr}`:
      `Last explored, ${last.zone}. Still unconfirmed, ${c.objective}. ${c.step}`};
    const onward=poeRoute(last.zone,french,state.completed);
    if(onward&&last.zone!=='Riverbank')return {text:french?`Dernière zone explorée, ${last.zone}. ${onward}`:
      `Last explored, ${last.zone}. From there, ${onward}`};
  }
}
