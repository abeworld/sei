import type {BuddyDiagnostics,BuddyProfile} from '../../shared/buddyPolicy';
import {matchesCampaign} from '../../shared/poeCampaign';

type Area=BuddyDiagnostics['poeArea'];
// A map transition indicates a possible encounter, never a pull or a kill.
// Sources and coverage are listed in docs/buddy-v1/POE2.md.
type Card=[name:string,en:string,fr:string];
const cards:Record<string,Card>={
  'Freythorn':['King in the Mists','On a red mark, hold still if safe. On purple, keep moving.','Marque rouge, reste immobile si possible. Marque violette, continue à bouger.'],
  'Ogham Village':['Executioner','Move sideways on the overhead slam. Leave the guillotine circle immediately.','Décale-toi sur la frappe verticale. Sors immédiatement du cercle de la guillotine.'],
  'Ogham Manor':['Geonor','Check cold resistance. Keep moving in fog and leave the red landing circle.','Vérifie ta résistance au froid. Bouge dans le brouillard et quitte le cercle rouge avant l’impact.'],
  'Vastiri Outskirts':['Rathbreaker','Stay away from the hillside. Dodge sideways past the last wave.','Évite le pied de la colline. Esquive la dernière vague sur le côté.'],
  'Keth':['Kabala','When she burrows, find the gap in the bone walls before the explosion.','Quand elle plonge, trouve le passage entre les murs d’os avant l’explosion.'],
  'Dreadnought':['Jamanra','Check lightning resistance. During the sandstorm, shelter behind Asala.','Vérifie ta résistance à la foudre. Pendant la tempête, abrite-toi derrière Asala.'],
  'Jungle Ruins':['Mighty Silverfist','Keep space to sidestep his roll. Wait for the landing before committing.','Garde de la place pour éviter sa roulade. Attends son atterrissage avant de t’engager.'],
  'Black Chambers':['Doryani','Watch the rotating beams. Move with the rotation instead of crossing them.','Suis la rotation des rayons pour rester dans l’ouverture.'],
  'Halls of the Dead':['Yama','Check chaos resistance. Move off each sigil before it leaves a pool.','Vérifie ta résistance au chaos. Quitte les sceaux avant que le sol devienne dangereux.'],
  'Square of the Saviour':['Lumerius','Check fire and lightning resistance. Leave room to move before committing.','Vérifie tes résistances au feu et à la foudre. Garde de la place pour te déplacer.'],
  'Nexus of Nightmare':['The Beast','Check your passive reward from Oriana first. Pace your flasks across the different forms.','Vérifie le bonus de passifs d’Oriana. Économise tes flacons pour les formes suivantes.'],
};
cards['Dreadnought Vanguard']=cards.Dreadnought;
const candle:Card=['Candlemass','Circle around the fire breath and move sideways as he lands.','Contourne le souffle de feu et décale-toi quand il atterrit.'];

function briefing(p:BuddyProfile,card:Card,fr:boolean){
  const phase=p.poe2?.guide?p.poe2.phase:'unknown';
  const tip=phase==='ice'?(fr?'Garde Snipe pour le gel.':'Save Snipe for a freeze.'):
    phase==='lightning'?(fr?'Déclenche tes Lightning Rods avec Lightning Arrow.':'Trigger your rods with Lightning Arrow.'):'';
  return [card[0]+'.',card[fr?2:1],tip].filter(Boolean).join(' ');
}
export function zoneBriefing(p:BuddyProfile,zone:string,fr:boolean){
  if(!matchesCampaign(p.version)||!Object.hasOwn(cards,zone))return;
  return {key:'boss:'+cards[zone][0],text:briefing(p,cards[zone],fr)};
}
export function bossReply(p:BuddyProfile,area:Area,text:string){
  if(!matchesCampaign(p.version))return;
  const q=text.trim().toLowerCase().replace(/[.?!]+$/,'').trim();
  const match=q.match(/^(boss briefing|brief me|how do i beat|how to beat|boss tips|prépare.moi|comment battre|conseils pour|briefing)(?: (?:for |sur |pour )?(?:the |le |la )?(.+))?$/);
  if(!match)return;
  const name=match[2];
  const zone=area?.state==='tracking'?area.zone:undefined;
  const card=name&&name!=='boss'?[...Object.values(cards),candle].find(c=>c[0].toLowerCase().replace(/^the /,'')===name.replace(/^count /,'')):
    zone&&Object.hasOwn(cards,zone)?cards[zone]:undefined;
  if(card)return briefing(p,card,/prépare|comment|conseils|pour| le | sur /.test(q));
}

// Landmarks and turn-ins, never a compass bearing on a generated layout.
const steps:Record<string,[string,string]>={
  'Riverbank':['Defeat the Miller, enter Clearfell Encampment and speak to Renly for your gem.','Bats le meunier, rejoins le camp de Clearfell et parle à Renly pour ta gemme.'],
  'Cemetery of the Eternals':['Check both tombs for their key pieces. Return to the memorial gate, then look for the Hunting Grounds.','Cherche les deux fragments de clé dans les tombeaux. Retourne à la grille puis cherche les Hunting Grounds.'],
  'Hunting Grounds':['Look for the Crowbell side fight. Take the Freythorn branch for Spirit before continuing to Ogham Farmlands.','Cherche le Crowbell. Le détour par Freythorn donne de l’esprit avant Ogham Farmlands.'],
  'Freythorn':['Finish the smaller rituals before the big altar. Check the Spirit reward, then return to Hunting Grounds.','Termine les petits rituels avant le grand autel. Vérifie le bonus d’esprit puis retourne aux Hunting Grounds.'],
  'Ogham Farmlands':['Check the box in Una’s hut. Return the lute to Una in town when convenient, then continue to Ogham Village.','Vérifie la boîte dans la cabane d’Una. Rapporte-lui le luth au camp puis poursuis vers Ogham Village.'],
  'Ogham Village':['Check the forge for Renly’s tools. After the Executioner, free Leitis above the platform. Get the Manor Ramparts waypoint before returning to town.','Cherche les outils de Renly à la forge. Après le bourreau, libère Leitis au-dessus de l’estrade. Active le relais des remparts avant de rentrer.'],
  'Manor Ramparts':['Activate the waypoint. Check with Leitis in town for the gem after the rescue, then return here and look for Ogham Manor.','Active le relais. Après le sauvetage, parle à Leitis au camp pour la gemme puis reviens ici chercher Ogham Manor.'],
  'Ogham Manor':['Check for Candlemass before descending to Geonor. After Geonor, follow the return quest to town.','Cherche Candlemass avant de descendre vers Geonor. Après le combat, suis la quête de retour au camp.'],
  'Noble Terraces':['Look for the Sea Gate. After Magnus, open it to reach the Square of the Saviour.','Cherche la porte maritime. Après Magnus, ouvre-la pour rejoindre Square of the Saviour.'],
  'Domain of the Beast':['Check your dream rewards before entering the Nexus of Nightmare.','Vérifie les récompenses des rêves avant Nexus of Nightmare.'],
};
export function routeHelp(p:BuddyProfile,area:Area,text:string){
  if(!matchesCampaign(p.version)||area?.state!=='tracking'||!area.zone||!Object.hasOwn(steps,area.zone))return;
  const q=text.toLowerCase().trim().replace(/[.?!]+$/,'').trim();
  if(!/^(?:(?:i['’]?m|i am) (?:lost|stuck)|help me find the exit|walk me through this zone|where should i go from here|route details|je suis (?:perdu|bloqué)|guide-moi ici|aide-moi à sortir|détaille le trajet)$/.test(q))return;
  if(area.zone==='Hunting Grounds'&&p.poe2?.completed.includes('mist'))
    return /^je |^guide|^aide|^détaille/.test(q)?'Bonus de Freythorn confirmé. Cherche le passage vers Ogham Farmlands.':'Freythorn reward confirmed. Look for the Ogham Farmlands exit.';
  return steps[area.zone][/^je |^guide|^aide|^détaille/.test(q)?1:0];
}
