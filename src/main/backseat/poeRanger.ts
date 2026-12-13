import type { BuddyDiagnostics, BuddyProfile } from '../../shared/buddyPolicy';
import { matchesCampaign } from '../../shared/poeCampaign';
import type { PoeState } from '../../shared/poe2';

type Area = BuddyDiagnostics['poeArea'];
// GuyThatDies 0.5.5 strategy, independent of the 1.0 requirements below.
// Each entry is [support, target]. Repeated supports are separate copies.
const first = [
  ['Elemental Armament I','Lightning Arrow or Lightning Rod'],
  ['Rapid Attacks I','Lightning Arrow'],
  ['Concentrated Area','Lightning Rod'],
  ['Elemental Armament I','Lightning Rod'],
  ['Concentrated Area','Herald of Thunder'],
];
const second = [
  ['Chain II','Lightning Arrow'],
  ['Elemental Armament II','Lightning Rod'],
  ['Elemental Armament II','Lightning Arrow'],
  ['Elemental Armament II','Herald of Thunder'],
];
export const rangerReference=[
  'Use the pinned leveling guide directly when asked what the author recommends. Do not request its name, a screenshot or a menu for guide information. A question about equipped items is different. If a lookup fails, give the relevant saved plan with its version.',
  'Act 1: take Lightning Rod from Renly. Optional Frost Bomb for bosses or Contagion early. Raise Rod at gem 2. At gem 3 prioritize Lightning Arrow, Rod, then Escape Shot. At gem 5 catch up a main skill still at 3, otherwise take Barrage. Freythorn Spirit goes to Herald of Thunder.',
  'Support priority [support,target] by tier '+JSON.stringify({tier1:first,tier2:second})+'. First Armament can move to Rod for bosses until its own copy. Chain is for packs. Save a Lesser Jeweller’s Orb for Ice Shot or Snipe.',
  'Passives: compare the imported plan first. Before the swap cover attributes for the whole setup, then bow/projectile scaling and defenses. Reassess around the guide checkpoints 31 and 58. These are priorities, not a verified node path.',
].join('\n');

export const rangerRequirements='PoE2DB 1.0 minimums [tier, character level, Dex, Int, Spirit reserved]. Higher gem levels may require more. '+
  JSON.stringify({'Ice Shot':[5,14,28,0,0],Barrage:[5,14,28,0,0],Snipe:[3,6,14,0,0],'Freezing Salvo':[3,6,14,0,0],
    'Freezing Mark':[7,22,24,24,0],'Herald of Ice':[4,10,13,13,30],'Herald of Thunder':[4,10,21,0,30]})+
  '. For an attribute deficit check jewelry or a selectable attribute passive. Keep enough Dex for existing skills. Do not infer the size of the deficit or assume a swap is ready.';

// Only a small controlled vocabulary survives the call. A topic never asserts
// gear ownership, character progress or a completed objective.
export const topics={
  intelligence:['finding more Intelligence','trouver de l’intelligence'],
  herald:['Herald of Thunder supports','les supports de Herald of Thunder'],
  supports:['support gem order','l’ordre des gemmes de soutien'],
  spirit:['Spirit gem choices','le choix des gemmes d’esprit'],
  ice:['the Ice Shot transition','le passage à Ice Shot'],
  lightning:['Lightning Arrow and Lightning Rod','Lightning Arrow et Lightning Rod'],
  passives:['passive points','les points de passif'],
  gear:['equipment upgrades','les améliorations d’équipement'],
};
export type Topic=keyof typeof topics;
export type RangerNote={topic:Topic;previous?:Topic;at:number;unanswered:boolean;blocker?:Topic;mentions?:number};
export function noteForQuestion(topic:Topic,text:string,last?:RangerNote):RangerNote{
  const repeat=/\b(?:need more|missing|not enough|i lack|short on|i keep|il me manque|pas assez|besoin de|besoin d['’])/i.test(text);
  const blocker=repeat?topic:last?.blocker;
  const mentions=repeat?(topic===last?.blocker?Math.min(9,(last.mentions??1)+1):1):last?.mentions;
  return {topic,previous:last?.topic===topic?last.previous:last?.topic,at:Date.now(),unanswered:true,blocker,mentions};
}
export function rangerTopic(text:string):Topic|undefined {
  if(/\b(intelligence|more int|plus d.int)\b/i.test(text))return 'intelligence';
  if(/\bherald of thunder\b/i.test(text))return 'herald';
  if(/\b(ice shot|herald of ice|freezing mark|freezing salvo|snipe)\b/i.test(text))return 'ice';
  if(/\b(supports?|soutien|concentrated area)\b/i.test(text))return 'supports';
  if(/\b(spirit gem|gemme d.esprit)/i.test(text))return 'spirit';
  if(/\blightning (arrow|rod)\b/i.test(text))return 'lightning';
  if(/\b(passives?|passifs?|skill tree)\b/i.test(text))return 'passives';
  if(/\b(gear|equipment|quiver|équipement)\b/i.test(text))return 'gear';
}

export function resumeRanger(note:RangerNote,fr:boolean){
  const subject=topics[note.topic][fr?1:0];
  const previous=note.previous?' '+(fr?'Contexte précédent, ':'Before that, ')+topics[note.previous][fr?1:0]+'.':'';
  return (fr?(note.unanswered?'Question restée en suspens, ':'Dernier sujet, '):(note.unanswered?'Still open, ':'Last topic, '))+subject+'.'+previous;
}

// Correct high-confidence speech confusions only in this game. Never rewrite a
// journal entry, a reward command, a typed correction or an ambiguous single word.
export function rangerSpeech(raw:string,state:PoeState,area:Area,prior?:Topic){
  if(/^(?:add to|note|ajoute|journal|remember|mark|undo|confirm|uncheck|annule|marque|confirme)\b/i.test(raw.trim()))return raw;
  let text=raw;
  const live=area?.state==='tracking'?area.zone:undefined;
  if(live==='Ogham Village'||live==='Ogham Farmlands'||live==='Ogham Manor'||(!live&&state.act===1))
    text=text.replace(/\b(?:organ|ogam) (village|farmlands|manor)\b/gi,'Ogham $1');
  if(!state.guide)return text;
  const lightning=state.phase==='lightning'||state.current?.skills.some(g=>/Lightning (Arrow|Rod)/i.test(g));
  if(lightning||/\b(gem|skill|support|level|arrow)\b/i.test(text))
    text=text.replace(/\blight(?:n)?ing rodent\b/gi,'Lightning Rod').replace(/\blighting (arrow|rod)\b/gi,'Lightning $1');
  if(prior==='herald'||/\b(concentrated area|support|spirit gem)\b/i.test(text))
    text=text.replace(/\b(?:air[- ]out of the door|herald of the door|harold of thunder)\b/gi,'Herald of Thunder');
  return text.replace(/\bspirit (?:jim|gym)\b/gi,'Spirit Gem').replace(/\b(?:sporgem|support jim)\b/gi,'Support Gem');
}

export function rangerReply(profile:BuddyProfile,area:Area,text:string,prior?:Topic){
  const state=profile.poe2;
  if(!state?.guide||!matchesCampaign(profile.version)||/^(?:note|journal|add to|ajoute|remember)\b/i.test(text.trim()))return;
  const q=text.trim().toLowerCase().replace(/[,.!?]+$/,'');
  if(/\b(online|web|patch|price|trade|compare|my gear|my tree|screenshot|screen|look up|search|instead of|why|pourquoi)\b/.test(q))return;
  const fr=/\b(je|mon|ma|mes|du|des|comment|quoi|quel|quelle|sur|dans|niveau|besoin|vérifie|gemme|soutien)\b/.test(q);
  const act=area?.state==='tracking'?area.act:state.act;
  const retry=/^(?:please )?(?:double[- ]check|check again|check the guide|vérifie encore|revérifie)(?: please)?$/.test(q);
  const topic=rangerTopic(q)??(retry||/\b(?:the guide|le guide)\b/.test(q)?prior:undefined);
  if(topic==='intelligence' && (retry||/\b(?:how (?:can|do) i (?:get|gain|increase|raise)|need more|more int|manque|besoin|comment avoir)\b/.test(q))&&!/\d|and (?:more )?(?:dex|str)|\b(?:which|what) (?:item|passive|node)/.test(q))
    return fr?'Regarde d’abord si tu as un anneau avec de l’intelligence. Sinon, choisis intelligence sur un passif d’attribut de ton trajet. Garde assez de dextérité pour tes gemmes.':
      'First check your rings for extra Intelligence. Otherwise take Intelligence on an attribute node along your path. Keep enough Dexterity for your current gems.';
  if(topic==='ice'&&/\bice shot\b/.test(q)&&/unlock|what level|which level|quel niveau|débloqu/.test(q)&&!/\b(and|et|snipe|herald)\b/.test(q))
    return fr?'Ice Shot est de palier cinq. Il faut au minimum le niveau 14 et 28 en dextérité. Le niveau 31 est le moment du changement dans l’ancien guide.':
      'Ice Shot is tier five. The minimum is level 14 and 28 Dexterity. Level 31 is the older guide’s planned switch.';
  if(state.phase==='ice'||!act||act>2)return;
  const guide=retry||/\b(guide|order|ordre|priority|priorité)\b/.test(q);
  const tier2=/\b(?:tier|act|acte|palier) (?:2|two|deux)\b/.test(q)||
    (act===2&&!/\b(?:tier|act|acte|palier) (?:1|one|un)\b/.test(q));
  if((topic==='herald'||/concentrated area/.test(q))&&!tier2&&/\b(concentrated area|support|guide)\b/.test(q)&&
    (guide||/air[- ]out|herald of thunder|where (?:do i|to) (?:put|use)|what (?:do i|should i) (?:put|use)/.test(q))&&!/can i|better|replace|already|instead|cost|require|does|damage|work|why/.test(q))
    return fr?'Dans ton guide, Concentrated Area va sur Lightning Rod en troisième soutien, puis sur Herald of Thunder en cinquième.':
      'Your guide puts Concentrated Area on Lightning Rod third, then a second copy on Herald of Thunder fifth.';
  if(!guide||!topic||!['supports','spirit','herald'].includes(topic))return;
  if(!retry&&!/support|spirit|soutien|gemme|what to put|check (?:in )?the guide|vérifie/.test(q))return;
  const order=tier2?second:first;
  const entries=order.map(([gem,target])=>gem+(fr?' sur ':' on ')+(fr?target.replace(' or ',' ou '):target));
  const lead=tier2?(fr?'Palier deux du guide. ':'Guide tier two. '):(fr?'Palier un du guide. ':'Guide tier one. ');
  const spirit=topic==='spirit'||/spirit|esprit/.test(q);
  return (spirit?(fr?'Pour la foudre, Herald of Thunder. Garde une gemme d’esprit pour Herald of Ice ensuite. ':
    'For lightning, take Herald of Thunder. Save a Spirit Gem for Herald of Ice later. '):'')+
    (topic==='spirit'&&!/support|soutien/.test(q)?'':lead+entries.join(', ')+'.');
}
