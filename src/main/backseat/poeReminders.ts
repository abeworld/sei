import type {BuddyConfig,BuddyDiagnostics} from '../../shared/buddyPolicy';
import {matchesCampaign,rewardsHere,unconfirmed} from '../../shared/poeCampaign';
import {poeProfile,type PoeState} from '../../shared/poe2';
import {resumeRanger,type RangerNote} from './poeRanger';
import {zoneBriefing,routeHelp} from './poeEncounters';

type Cue={key:string;text:string;rewardId?:string};
// Event cues live alongside the slower social reminders. Only the current
// location is eligible, so rapid transitions cannot build up a speech backlog.
export function poeEvent(config:BuddyConfig,area:BuddyDiagnostics['poeArea'],used:Set<string>,
  previousZone?:string,resume?:RangerNote,level?:number,dwellMs=0):Cue|undefined {
  const profile=poeProfile(config),state=profile?.poe2;
  if(!config.enabled||!state||config.focus||config.sociability==='quiet'||config.advice==='on-request'||
     state.reminders==='off'||!matchesCampaign(profile.version))return;
  const fr=state.reminders==='fr';
  const zone=area?.state==='tracking'?area.zone:undefined;
  const boss=zone&&zoneBriefing(profile,zone,fr);
  if(boss&&!used.has(boss.key)&&dwellMs<180_000)return boss;
  if(zone&&dwellMs>=480_000&&!used.has('stuck:'+zone)){
    const help=routeHelp(profile,area,fr?'Je suis perdu':"I'm lost");
    if(help)return {key:'stuck:'+zone,text:(fr?'Si tu cherches ton chemin. ':'If you’re looking for the way forward. ')+help};
  }
  if(resume&&state.guide&&!used.has('resume')){
    const last=area?.lastField?.zone;
    const where=zone?zone+'. ':last?(fr?'Dernière zone explorée, ':'Last field, ')+last+'. ':'';
    const phase=state.phase==='lightning'?'Lightning Ranger. ':state.phase==='ice'?'Ice Shot. ':'';
    return {key:'resume',text:where+phase+resumeRanger(resume,fr)};
  }
  if((!zone||zone==='Clearfell Encampment'||zone==='Ardura Caravan')&&area?.lastField&&!used.has('last-field')&&!used.has('resume')){
    return {key:'last-field',text:(fr?'La dernière zone enregistrée est ':'Our last recorded field was ')+area.lastField.zone+'.'};
  }
  if(zone&&area?.act&&previousZone&&previousZone!==zone&&!used.has('exit:'+previousZone)){
    const reward=rewardsHere(previousZone,area.act).find(r=>!state.completed.includes(r.id));
    if(reward)return {key:'exit:'+previousZone,rewardId:reward.id,
      text:fr?`À vérifier à ${previousZone}, ${reward.objective}. ${reward.fr}`:
        `Quick check from ${previousZone}. ${reward.objective} is still unconfirmed for ${reward.reward}. Check before going back.`};
  }
  if(zone&&!used.has('zone:'+zone)){
    const cue=nextPoeReminder(config,area,used);
    if(cue?.key==='zone:'+zone)return cue;
  }
  if(state.guide&&state.phase==='lightning'&&level&&level>=14&&level<=32){
    const key=level>=31?'swap-ready':'ice-minimum';
    if(!used.has(key))return {key,text:level>=31?
      (fr?'Avant le changement, vérifie les attributs, Freezing Mark, Freezing Salvo et Herald of Ice.':'Before switching, check attributes, Freezing Mark, Freezing Salvo and Herald of Ice.'):
      (fr?'Ice Shot demande au minimum 28 en dextérité et une gemme de palier cinq. On peut rester en foudre.':'Ice Shot needs at least 28 Dexterity and a tier five gem. We can stay on lightning while preparing the switch.')};
  }
}

// Short route cues from the campaign guides in docs/buddy-v1/POE2.md.
// No inferred quest completion, player level or direction inside a random layout.
const routes:Record<string,[string,string]>={
  'Ogham Manor':['Check cold resistance before Count Geonor. After the fight, follow the quest back to town.','Vérifie ta résistance au froid avant le comte Geonor, puis suis la quête vers la ville.'],
  'All That Remains':['Speak to the Hooded One and follow the quest into the Corrupted Expanse.','Parle à l’Encapuchonné et suis la quête vers Corrupted Expanse.'],
  'Freythorn':['When you’re done here, return to the Hunting Grounds for the route to Ogham Farmlands.','Après Freythorn, retourne aux Hunting Grounds pour rejoindre Ogham Farmlands.'],
  'Ogham Farmlands':['Ogham Village is the next stop.','Prochaine étape, Ogham Village.'],
  'Ogham Village':['After rescuing Leitis, speak to her before heading to the Manor Ramparts.','Après avoir sauvé Leitis, parle-lui avant de rejoindre les remparts.'],
  'Manor Ramparts':['Next is Ogham Manor. I’d check cold resistance before the act boss.','Prochaine étape, le manoir. Je vérifierais ta résistance au froid avant le boss de fin d’acte.'],
  'Lost City':['We’re heading for the Buried Shrines next.','On se dirige vers les sanctuaires enfouis.'],
  'Mastodon Badlands':['Look for the passage to the Bone Pits.','Cherche le passage vers les fosses aux ossements.'],
  'Keth':['The way to the Buried Shrines goes through the Lost City.','Pour rejoindre les sanctuaires enfouis, passe par la cité perdue.'],
  'Deshar':['The Spires of Deshar are ahead via the Path of Mourning.','Le chemin du deuil mène aux flèches de Deshar.'],
};
// These are connections, never compass directions or proof a gate is open.
const next:Record<string,string>={
  Riverbank:'Clearfell Encampment',Clearfell:'Grelwood','Red Vale':'Grelwood','Mud Burrow':'Clearfell',
  'Grim Tangle':'Cemetery of the Eternals','Mausoleum of the Praetor':'Cemetery of the Eternals',
  'Tomb of the Consort':'Cemetery of the Eternals','Vastiri Outskirts':'Ardura Caravan',
  "Traitor's Passage":'Halani Gates','Buried Shrines':'Lost City','Bone Pits':'Mastodon Badlands',
  'Valley of the Titans':'Titan Grotto','Path of Mourning':'Spires of Deshar','Spires of Deshar':'Path of Mourning',
  'Sandswept Marsh':'Ziggurat Encampment','Venom Crypts':'Jungle Ruins','Infested Barrens':'Chimeral Wetlands',
  'Chimeral Wetlands':"Jiquani's Machinarium","Jiquani's Machinarium":"Jiquani's Sanctum",
  'Azak Bog':'Matlan Waterways',Utzaal:'Aggorat',Aggorat:'Black Chambers',
  "Journey's End":'Kedge Bay','Oriath Harbour':'The Hideaway','Slums of Theopolis':'The Cisterns',
  'The Cisterns':'Plaza of Patrons','The Grand Arena':'Plaza of Patrons','Eternal Pantheon':'The Hallowed Tombs',
  'Blighted Crypt':'The Hallowed Tombs','Gardens of Cecilia':'Fallen Estates','Fallen Estates':'Estate of the High Templar',
  'Estate of the High Templar':'The Undercroft','The Undercroft':'Cradle of the Nine','Cradle of the Nine':'The Procession Hall',
  'The Procession Hall':'Noble Terraces','Noble Terraces':'Square of the Saviour','Square of the Saviour':'All That Remains',
  "Asala's Dream":'Corrupted Expanse',"Doryani's Dream":'Corrupted Expanse',"Tavakai's Dream":'Corrupted Expanse',
  "Oriana's Dream":'Domain of the Beast','Domain of the Beast':'Nexus of Nightmare',
};
export function poeRoute(zone:string,french=false,completed:string[]=[]){
  const detours:Record<string,[string,string,string]>={
    'Hunting Grounds':['mist','Freythorn','Ogham Farmlands'],
    'Matlan Waterways':['azak','Azak Bog','Jungle Ruins'],
    'Plaza of Patrons':['veronica','The Grand Arena','Eternal Pantheon'],
    'The Hallowed Tombs':['blight','Blighted Crypt','Gardens of Cecilia'],
  };
  const detour=detours[zone];
  if(detour){
    const [id,side,main]=detour;
    if(!completed.includes(id))return french?`Si le bonus te manque, passe par ${side} avant ${main}.`:`If you need its reward, visit ${side} before continuing to ${main}.`;
    return french?'Prochaine étape, '+main+'.':'Continue to '+main+'.';
  }
  if(zone==='Grelwood')return french?'Vérifie le Val rouge avant de chercher Grim Tangle.':'Check your Red Vale objective before heading to the Grim Tangle.';
  if(zone==='Cemetery of the Eternals')return french?'Vérifie les deux tombeaux avant de rejoindre les Hunting Grounds.':'Check both tombs before continuing to the Hunting Grounds.';
  if(zone==='Jungle Ruins')return french?'Les cryptes sont un détour. Vérifie ton objectif avant de choisir entre Matlan Waterways et Infested Barrens.':'The Venom Crypts are a side trip. Check the quest tracker for the Waterways or Infested Barrens.';
  if(zone==='Corrupted Expanse')return french?'Suis les rêves indiqués par la quête et retrouve l’Encapuchonné pour accéder au rêve d’Oriana.':'Follow the marked dreams and return to the Hooded One to open Oriana’s Dream.';
  return routes[zone]?.[french?1:0]??(next[zone]?(french?'Étape suivante si elle est accessible, ':'When ready, head to ')+next[zone]+'.':undefined);
}
export function priorReview(state:PoeState,act:number,fr:boolean){
  const prior=unconfirmed(state,act-1);
  if(!prior.length)return;
  const first=prior[0];
  return {rewardId:first.id,text:fr?
    'Bonus des actes passés à vérifier, '+prior.length+'. Ma priorité, '+first.objective+' à '+first.zone+'. '+first.fr:
    'Earlier rewards to verify, '+prior.length+'. First check '+first.objective+' in '+first.zone+' for '+first.reward+'. Check in game before going back.'};
}

export function nextPoeReminder(config:BuddyConfig,area:BuddyDiagnostics['poeArea'],used:Set<string>,reviewAct?:number):{key:string;text:string;rewardId?:string}|undefined{
  const profile=poeProfile(config),state=profile?.poe2;
  if(!profile||!state||state.reminders==='off'||!config.enabled||config.focus||config.sociability==='quiet')return;
  const fr=state.reminders==='fr';
  const zone=area?.state==='tracking'?area.zone:undefined;
  const advice=config.advice!=='on-request';
  const goal=profile.currentGoal?.replace(/\s+/g,' ').trim();
  const goalCue=goal&&goal.length<=160&&!used.has('goal:'+goal)
    ? {key:'goal:'+goal,text:(fr?'On garde le cap. ':'Quick reminder of the plan. ')+goal}:undefined;
  if(advice&&zone&&area?.act&&matchesCampaign(profile.version)){
    const check=rewardsHere(zone,area.act).find(c=>!state.completed.includes(c.id));
    const route=poeRoute(zone,fr,state.completed);
    if(!used.has('zone:'+zone)&&(check||route)){
      const hint=check?(fr?'À vérifier. '+check.fr:'Still unconfirmed, '+check.objective+'. '+check.step+(check.choices?'':' Worth '+check.reward+'.')):'';
      return {key:'zone:'+zone,text:[zone+'.',hint,check&&zone==='Hunting Grounds'?undefined:route].filter(Boolean).join(' '),rewardId:check?.id};
    }
    if(reviewAct===area.act&&!used.has('review:'+reviewAct)){
      const review=priorReview(state,reviewAct,fr);
      if(review)return {key:'review:'+reviewAct,...review};
    }
  }
  if(goalCue)return goalCue;
  if(advice&&state.guide&&state.phase!=='unknown'&&!used.has('build:'+state.phase)){
    const ice=state.phase==='ice';
    return {key:'build:'+state.phase,text:ice
      ? fr?'Sur les boss, prépare le gel avant de synchroniser Barrage et Snipe.':'For bosses, set up the freeze before timing Barrage into Snipe.'
      : fr?'Avant de passer à Ice Shot, vérifie tes prérequis et garde tes gemmes de foudre sous la main.':'Before switching to Ice Shot, check your attributes and keep your lightning gems handy.'};
  }
  if(!config.trivia)return;
  if(state.guide&&/^1\.0(?:\.|$)/.test(profile.version)&&!used.has('ice-tier'))
    return {key:'ice-tier',text:fr?'Le savais-tu ? Depuis la version 1.0, Ice Shot est une gemme de palier cinq.':'Did you know Ice Shot moved to gem tier five in version one point zero?'};
  if(state.guide&&/^1\.0(?:\.|$)/.test(profile.version)&&!used.has('ice-shards'))
    return {key:'ice-shards',text:fr?'Ice Shot libère sept éclats. Les projectiles supplémentaires ne changent plus ce nombre.':'Ice Shot releases seven shards. Extra projectiles no longer change that shard count.'};
  if(matchesCampaign(profile.version)&&!used.has('spirit')&&!state.completed.includes('mist'))
    return {key:'spirit',text:fr?'Le savais-tu ? Le Roi des Brumes à Freythorn peut donner trente points d’esprit permanent.':'Did you know the King in the Mists in Freythorn can reward thirty permanent Spirit?'};
}
