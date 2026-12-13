import type { PoeState } from './poe2';

// PoE 2 1.0, December 2026. Sources and coverage in docs/buddy-v1/POE2.md.
// Stable IDs are persisted per character. Never derive them from display text.
const points = '+2 weapon set passive points';
export type Reward = {
  act:number; id:string; zone:string; objective:string; reward:string;
  step:string; fr:string; choices?:string[]; aliases?:string[];
};
export const campaign: readonly Reward[] = [
  {act:1,id:'beira',zone:'Clearfell',objective:'Beira',reward:'+10% cold resistance',
    step:'Kill Beira and use the Head of the Winter Wolf.',fr:'Bats Beira puis utilise la tête du loup pour la résistance au froid.'},
  {act:1,id:'crowbell',zone:'Hunting Grounds',objective:'Crowbell',reward:points,
    step:'Defeat the Crowbell and read its book.',fr:'Bats le Crowbell et lis son livre pour les points de passif.'},
  {act:1,id:'mist',zone:'Freythorn',objective:'King in the Mists',reward:'+30 Spirit',
    step:'Finish the rituals, defeat the King in the Mists and use the Gembloom Skull.',fr:'Termine les rituels, bats le Roi des Brumes et utilise le crâne pour trente points d’esprit.',
    aliases:['king','roi des brumes','gembloom skull']},
  {act:1,id:'lute',zone:'Ogham Farmlands',objective:'Una’s lute',reward:points,
    step:'Find the lute in Una’s hut, return it to Una in town and read her book.',fr:'Cherche le luth dans la cabane d’Una, rapporte-le en ville et lis son livre.',
    aliases:['lute','luth','le luth','una','lost lute']},
  {act:1,id:'renly',zone:'Ogham Village',objective:'Renly’s tools',reward:'Salvage bench',
    step:'Take the smithing tools back to Renly in town.',fr:'Rapporte les outils à Renly pour débloquer le recyclage.',aliases:['renly','salvage bench']},
  {act:1,id:'candle',zone:'Ogham Manor',objective:'Candlemass',reward:'+20 maximum life',
    step:'Find the optional boss Candlemass and use the essence.',fr:'Cherche Candlemass et consomme son essence pour gagner de la vie.'},
  {act:2,id:'kabala',zone:'Keth',objective:'Kabala',reward:points,
    step:'Defeat Kabala and read her book before leaving Keth.',fr:'Bats Kabala et lis son livre avant de quitter Keth.'},
  {act:2,id:'relic',zone:'Valley of the Titans',objective:'Ancient Vows',reward:'+1 charm slot and one bonus',
    step:'Get the two relics in Keth and the Bone Pits. Place both at the altar and choose a bonus.',fr:'Réunis les reliques de Keth et des Bone Pits. Place-les sur l’autel et choisis ton bonus.',
    choices:['30% increased charm charges gained','30% increased charm effect duration'],aliases:['relics','reliques','medallion']},
  {act:2,id:'letter',zone:'Deshar',objective:'Final Letter',reward:points,
    step:'Loot the letter from the Fallen Dekhara, give it to Shambrin and read the book.',fr:'Récupère la lettre sur le Dekhara, donne-la à Shambrin et lis le livre.',aliases:['letter','lettre']},
  {act:2,id:'sisters',zone:'Spires of Deshar',objective:'Sisters of Garukhan',reward:'+10% lightning resistance',
    step:'Interact with the Sisters of Garukhan shrine in the Spires.',fr:'Active le sanctuaire des Sœurs de Garukhan pour la résistance à la foudre.',aliases:['garukhan']},
  {act:3,id:'silver',zone:'Jungle Ruins',objective:'Mighty Silverfist',reward:points,
    step:'Defeat Silverfist and use the book he drops.',fr:'Bats Silverfist et utilise son livre.',aliases:['silverfist']},
  {act:3,id:'venom',zone:'Venom Crypts',objective:'Venom draught',reward:'One permanent draught',
    step:'Collect venom from the corpse. Return to Servi and drink the chosen draught.',fr:'Prends le venin sur le cadavre, retourne voir Servi et bois la potion choisie.',
    choices:['25% increased stun threshold','30% increased elemental ailment threshold','25% increased mana regeneration'],aliases:['venom','draught','potion']},
  {act:3,id:'azak',zone:'Azak Bog',objective:'Ignagduk',reward:'+30 Spirit',
    step:'Enter from the Matlan Waterways. Defeat Ignagduk and use the Gemrot Skull.',fr:'Passe par les Matlan Waterways. Bats Ignagduk et utilise le crâne pour trente points d’esprit.',aliases:['gemrot skull']},
  {act:3,id:'blackjaw',zone:"Jiquani's Machinarium",objective:'Blackjaw',reward:'+10% fire resistance',
    step:'Defeat Blackjaw and consume the Flame Core.',fr:'Bats Blackjaw et utilise le cœur de flamme pour la résistance au feu.'},
  {act:3,id:'sacrifice',zone:'Aggorat',objective:'Sacrificial Heart',reward:points,
    step:'Bring the heart from Utzaal or Aggorat to the dais in Aggorat. Use the ceremonial dagger there.',fr:'Rapporte le cœur d’Utzaal ou d’Aggorat à l’autel et utilise la dague sur place.',aliases:['heart','sacrifice']},
  {act:4,id:'hartlin',zone:"Journey's End",objective:'Dark Mists',reward:points,
    step:'Free Freya Hartlin, defeat Omniphobia, then get the tome from Tujen in Kingsmarch and read it.',fr:'Libère Freya Hartlin, bats Omniphobia et lis le tome remis par Tujen.',aliases:['hartlin','omniphobia']},
  {act:4,id:'justice',zone:'Abandoned Prison',objective:'Goddess of Justice',reward:'One flask recovery bonus',
    step:'Look for the chapel key and check the statue in the prison complex. Choose one flask bonus.',fr:'Cherche la clé de la chapelle et choisis ton bonus de flacon à la statue.',
    choices:['30% increased life recovery from flasks','30% increased mana recovery from flasks'],aliases:['justice','flasks']},
  {act:4,id:'eye',zone:'Eye of Hinekora',objective:'Silent Hall',reward:'5% increased maximum mana',
    step:'After the tests, search near the last checkpoint for the Silent Hall and pay respects.',fr:'Après les épreuves, cherche la salle silencieuse près du dernier point de contrôle et rends hommage.'},
  ...[
    ['tawhoa','Tawhoa','Dexterity','lightning'],
    ['tasalio','Tasalio','Intelligence','cold'],
    ['ngamahu','Ngamahu','Strength','fire'],
  ].map(([id,name,stat,res])=>({act:4,id,zone:'Halls of the Dead',objective:name,reward:'Choose a tattoo',
    step:'Trade the blank '+name+' tattoo at a Totem of Hinekora. Apply your chosen tattoo.',
    fr:'Échange le tatouage vierge de '+name+' au totem, puis applique le tatouage choisi.',
    choices:['+5 '+stat,'+5% '+res+' resistance']})),
  {act:4,id:'yama',zone:'Halls of the Dead',objective:'Trial of the Ancestors',reward:points,
    step:'Take Yama’s Silver Coin to Navali in the trial. Use the Tattoo of Hinekora.',fr:'Rapporte la pièce de Yama à Navali dans l’épreuve puis applique le tatouage d’Hinekora.',aliases:['yama','navali']},
  {act:4,id:'shark',zone:'Whakapanu Island',objective:'Tribal Medicine',reward:'Choose a defensive lesson',
    step:'Hunt the Great White One. Deliver the fin to Kaimana and use your lesson.',fr:'Chasse le grand requin blanc, rapporte l’aileron à Kaimana et utilise ta leçon.',
    choices:['Kaom — 30% increased armour, evasion and energy shield','Rakiata — 15% of armour applies to elemental damage, 12% of evasion as deflection, 12% faster start of energy shield recharge'],aliases:['shark','shark fin']},
  {act:5,id:'supply',zone:'The Cisterns',objective:'Restoring the Supply',reward:'5% increased maximum life',
    step:'Ask Elwynian about the well, remove the nests blocking the wheel and return for the vial. Drink it.',fr:'Parle du puits à Elwynian, dégage les nids de la roue et retourne chercher la fiole à boire.',aliases:['supply','vial']},
  {act:5,id:'veronica',zone:'The Grand Arena',objective:'Dear Veronica',reward:points,
    step:'Speak with Cedrus, defeat Thrax and retrieve Veronica. Return to the Hideaway and use the book.',fr:'Parle à Cedrus, bats Thrax et récupère Veronica. Retourne au refuge et lis le livre.',aliases:['veronica','thrax']},
  {act:5,id:'blight',zone:'Blighted Crypt',objective:'Heart of the Blight',reward:'+40 Spirit',
    step:'Detour from the Hallowed Tombs into the crypt. Destroy the Heart and consume the Gemcrust Skull.',fr:'Depuis les Hallowed Tombs, entre dans la crypte, détruis le cœur et consomme le crâne pour quarante points d’esprit.',aliases:['blight','gemcrust skull']},
  {act:6,id:'oriana',zone:"Oriana's Dream",objective:'Oriana',reward:points,
    step:'Follow the Hooded One’s quest into the dream. Defeat Oriana and check for the skill book to use.',fr:'Suis la quête de l’Encapuchonné dans le rêve, bats Oriana et vérifie que tu as lu le livre.'},
  {act:6,id:'beast',zone:'Nexus of Nightmare',objective:'The Beast',reward:points,
    step:'Defeat the Beast and speak to Doryani. Check for the final book and read it.',fr:'Bats la Bête et parle à Doryani. Pense à lire le dernier livre.',aliases:['beast','bete','la bete']},
];

export const matchesCampaign = (version:string) => /^1\.0(?:\.\d+[a-z]?)?$/.test(version.trim());

export function checkpoints(state:PoeState){
  return campaign.filter(c=>c.act===state.act).map(c=>({...c, confirmed:state.completed.includes(c.id)}));
}

export function rewardsHere(zone:string, act:number) {
  return campaign.filter(c=>c.act===act && (c.zone===zone ||
    (zone==='Trial of the Ancestors' && c.id==='yama') ||
    (zone==='Solitary Confinement' && c.id==='justice')));
}

// A Ranger's first Spirit unlock and passive books are usually worth a detour.
export function unconfirmed(state:PoeState, throughAct:number) {
  const priority=(c:Reward)=>c.reward.includes('Spirit')&&state.guide ? 0 :
    c.reward===points ? 1 : /resistance|maximum life|Spirit/.test(c.reward) ? 2 : 3;
  return campaign.filter(c=>c.act<=throughAct&&!state.completed.includes(c.id))
    .sort((a,b)=>priority(a)-priority(b));
}

export function setReward(state:PoeState,id:string,claimed:boolean,choice?:number|null):PoeState {
  const rewardChoices={...state.rewardChoices};
  const completed=state.completed.filter(key=>key!==id);
  if(claimed){
    completed.push(id);
    if(choice===null)delete rewardChoices[id];
    else if(choice!==undefined)rewardChoices[id]=choice;
  }else delete rewardChoices[id];
  return {...state,completed,rewardChoices,updated:Date.now()};
}

export function rangerChoice(id:string,fr=false) {
  switch(id) {
    case 'venom': return fr?'Si le mana limite tes tirs, je prendrais la régénération. Sinon, regarde le seuil des altérations.':'If mana stalls your shots, I’d take regeneration. Otherwise consider the ailment threshold.';
    case 'justice': return fr?'Je privilégie la vie, sauf si le manque de mana bloque tes tirs.':'I’d take life recovery unless mana keeps interrupting your attacks.';
    case 'shark': return fr?'Pour une Ranger axée sur l’esquive, Kaom est le choix simple. Compare la déviation avant de choisir.':'For an evasion Ranger I’d lean Kaom. Compare the deflection option before committing.';
    case 'tawhoa': case 'tasalio': case 'ngamahu':
      return fr?'Vérifie les prérequis des gemmes et la résistance correspondante avant de choisir.':'Check your gem requirements first. If you meet them, consider the resistance while it’s below cap.';
    case 'relic': return fr?'Si tes charmes sont souvent vides, privilégie les charges.':'If your charms keep running dry, I’d pick charge gain.';
  }
}
