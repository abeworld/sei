import type {BuddyConfig,BuddyDiagnostics} from '../../shared/buddyPolicy';
import {checkpoints,poeProfile} from '../../shared/poe2';

// Short route cues from the campaign guides in docs/buddy-v1/POE2.md.
// No inferred quest completion, player level or direction inside a random layout.
const routes:Record<string,[string,string]>={
  'Hunting Grounds':['The main route continues to Ogham Farmlands.','La suite de la campagne passe par Ogham Farmlands.'],
  'Freythorn':['When you’re done here, return to the Hunting Grounds for the route to Ogham Farmlands.','Après Freythorn, retourne aux Hunting Grounds pour rejoindre Ogham Farmlands.'],
  'Ogham Farmlands':['Ogham Village is the next stop.','Prochaine étape, Ogham Village.'],
  'Ogham Village':['After rescuing Leitis, speak to her before heading to the Manor Ramparts.','Après avoir sauvé Leitis, parle-lui avant de rejoindre les remparts.'],
  'Manor Ramparts':['Next is Ogham Manor. I’d check cold resistance before the act boss.','Prochaine étape, le manoir. Je vérifierais ta résistance au froid avant le boss de fin d’acte.'],
  'Lost City':['We’re heading for the Buried Shrines next.','On se dirige vers les sanctuaires enfouis.'],
  'Mastodon Badlands':['Look for the passage to the Bone Pits.','Cherche le passage vers les fosses aux ossements.'],
  'Keth':['The way to the Buried Shrines goes through the Lost City.','Pour rejoindre les sanctuaires enfouis, passe par la cité perdue.'],
  'Deshar':['The Spires of Deshar are ahead via the Path of Mourning.','Le chemin du deuil mène aux flèches de Deshar.'],
};
const rewards:Record<string,string>={
  'Cold resistance':'la résistance au froid','Passive points':'les points de passif','30 Spirit':'les trente points d’esprit',
  'Salvage bench':'l’établi de recyclage','Maximum life':'la vie maximale','Charm upgrade':'le bonus de charme',
  'Lightning resistance':'la résistance à la foudre','Fire resistance':'la résistance au feu',Spirit:'l’esprit',
};

export function nextPoeReminder(config:BuddyConfig,area:BuddyDiagnostics['poeArea'],used:Set<string>){
  const profile=poeProfile(config),state=profile?.poe2;
  if(!profile||!state||state.reminders==='off'||!config.enabled||config.focus||config.sociability==='quiet')return;
  const fr=state.reminders==='fr';
  const zone=area?.state==='tracking'?area.zone:undefined;
  const advice=config.advice!=='on-request';
  const goal=profile.currentGoal?.replace(/\s+/g,' ').trim();
  const goalCue=goal&&goal.length<=160&&!used.has('goal:'+goal)
    ? {key:'goal:'+goal,text:(fr?'On garde le cap. ':'Quick reminder of the plan. ')+goal}:undefined;
  if(advice&&zone&&area?.act&&!used.has('zone:'+zone)){
    const check=checkpoints({...state,act:area.act}).find(c=>c.zone===zone&&!c.confirmed);
    const route=routes[zone]?.[fr?1:0];
    let hint='';
    if(check?.id==='lute')hint=fr?'Si ce n’est pas déjà fait, rapporte son luth à Una pour les points de passif.':'If you haven’t yet, bring Una her lute for the passive points.';
    else if(check?.id==='renly')hint=fr?'Si besoin, rapporte ses outils à Renly pour débloquer le recyclage.':'If the salvage bench is still locked, look for Renly’s tools.';
    else if(check)hint=fr?`Pense à vérifier ${check.objective} pour ${rewards[check.reward]}.`:`Check ${check.objective} for ${check.reward.toLowerCase()} if you still need it.`;
    if(hint||route)return {key:'zone:'+zone,text:[zone+'.',hint,route].filter(Boolean).join(' ')};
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
  if(!used.has('spirit')&&!state.completed.includes('mist'))
    return {key:'spirit',text:fr?'Le savais-tu ? Le Roi des Brumes à Freythorn peut donner trente points d’esprit permanent.':'Did you know the King in the Mists in Freythorn can reward thirty permanent Spirit?'};
}
