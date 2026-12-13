import {z} from 'zod';
import type {PoeState} from './poe2';

export const gems=['Lightning Arrow','Lightning Rod','Herald of Thunder','Barrage','Ice Shot','Snipe','Freezing Mark','Freezing Salvo','Herald of Ice','Window of Opportunity','Concentrated Area','Rapid Attacks','Elemental Armament','Chain'] as const;
export const attributes=['Dex','Int','Str','Spirit','Life','ColdResist','FireResist','LightningResist','ChaosResist'] as const;
export const slots=['Bow','Quiver','Boots','Gloves','Helmet','Body Armour','Amulet','Ring','Belt'] as const;
export const mods=['life','int','dex','str','cold','fire','lightning','chaos','speed','attackSpeed','projectiles','flat','dps','evasion'] as const;
export const itemSchema=z.object({
  slot:z.enum(slots),rarity:z.enum(['Normal','Magic','Rare','Unique']),
  values:z.record(z.enum(mods),z.number().finite().min(-10000).max(100000)),
  level:z.number().int().positive().max(100).optional(),
  limited:z.boolean(),at:z.number().int().nonnegative(),
});
export type Gear=z.infer<typeof itemSchema>;
export const progressSchema=z.object({
  gems:z.record(z.enum(gems),z.boolean()).default({}),
  stats:z.record(z.enum(attributes),z.number().int().min(-200).max(99999)).default({}),
  gear:z.record(z.enum(slots),itemSchema).default({}),
});
export type Progress=z.infer<typeof progressSchema>;
export type Gem=typeof gems[number];
export type Attribute=typeof attributes[number];

export function gemStatus(s:PoeState,gem:Gem){
  const confirmed=s.progress?.gems[gem];
  if(confirmed!==undefined)return confirmed?'confirmed':'missing';
  if(s.current?.skills.some(line=>line.split(' + ').some(skill=>
    skill.toLowerCase()===gem.toLowerCase()||skill.toLowerCase().startsWith(gem.toLowerCase()+' '))))return 'import';
  return 'unknown';
}
export const swapGems=gems.slice(3,10);
export const swapMinimum={level:22,Dex:28,Int:24,Spirit:30};
export function swapChecks(s:PoeState){
  return Object.entries(swapMinimum).map(([key,min])=>{
    const value=key==='level'?s.level??s.current?.level:s.progress?.stats[key as Attribute]??s.current?.stats[key as Attribute];
    return {key,min,value,gap:value===undefined?undefined:Math.max(0,min-value)};
  });
}
export function swapAdvice(s:PoeState,fr:boolean){
  const checks=swapChecks(s);
  const old=s.current&&(s.level===undefined||checks.some(c=>c.key!=='level'&&s.progress?.stats[c.key as Attribute]===undefined)
    ||swapGems.some(g=>gemStatus(s,g)==='import'));
  const prefix=old?(fr?'D’après le dernier import et tes confirmations. ':'Based on the last import and your updates. '):'';
  const low=checks.filter(c=>c.gap).map(c=>c.gap+' '+(c.key==='level'?(fr?'niveaux':'levels'):c.key));
  if(low.length)return prefix+(fr?'Garde la foudre. Il manque au minimum ':'Stay on lightning. The full setup is short by at least ')+low.join(', ')+'.';
  const missing=swapGems.filter(g=>gemStatus(s,g)==='missing');
  if(missing.length)return prefix+(fr?'Prépare d’abord ':'Get these ready first. ')+missing.slice(0,3).join(', ')+'.';
  const unknown=[...checks.filter(c=>c.value===undefined).map(c=>c.key),...swapGems.filter(g=>gemStatus(s,g)==='unknown')];
  if(unknown.length)return prefix+(fr?'Avant de changer, confirme d’abord ':'Before switching, first confirm ')+unknown.slice(0,3).join(', ')+'.';
  return prefix+(fr?'Les minimums connus sont couverts. Vérifie les gemmes améliorées, les supports et la réservation d’esprit avant de tester.':
    'The listed minimums look covered. Check leveled gems, support capacity and Spirit reservation before testing. Keep your lightning setup handy.');
}

// Leave uncertain gear comparisons to the model.
export function nextUpgrade(s:PoeState,fr:boolean,zone?:string){
  if((zone==='Ogham Manor'||zone==='Manor Ramparts')&&(s.progress?.stats.ColdResist??1)<=0)
    return fr?'Je corrigerais ta résistance au froid avant Geonor. Vérifie tes anneaux.':'I’d fix cold resistance before Geonor. Check your rings first.';
  const ice=s.phase==='ice';
  const missing=(ice?swapGems:gems.slice(0,4)).find(g=>gemStatus(s,g)==='missing');
  if(missing)return (fr?'Ma priorité, récupérer ':'My first pick is ')+missing+'.';
  if(ice)return;
  const gap=swapChecks(s).find(c=>c.key==='Int')?.gap;
  if(gap&&s.progress?.stats.Int!==undefined)return fr?
    'Cherche un anneau qui te donne au moins '+gap+' intelligence de plus pour Freezing Mark. Vérifie tes résistances avant de changer.':
    'Look for a ring that nets at least '+gap+' more Intelligence for Freezing Mark. Check your resistances before swapping.';
  if(s.phase==='lightning'&&s.level&&s.level>=22)return swapAdvice(s,fr);
}
const normalize=(q:string)=>q.toLowerCase().replace(/[’']/g,'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[.!]+$/,'').trim();
const names:Record<Attribute,string[]>={Dex:['dexterity','dexterite'],Int:['intelligence'],Str:['strength','force'],Life:['life','vie'],Spirit:['esprit'],
  FireResist:['fire resistance','resistance au feu'],ColdResist:['cold resistance','resistance au froid'],LightningResist:['lightning resistance','resistance a la foudre'],ChaosResist:['chaos resistance','resistance au chaos']};
export function recordProgress(s:PoeState,text:string):{patch:Partial<PoeState>;reply:string}|undefined{
  const q=normalize(text);
  const fr=/^(?:je |jai |mon |ma |note |enregistre |il me )/.test(q);
  const level=q.match(/^(?:im|i am|je suis|my level is|mon niveau est) (?:now |maintenant )?(?:level |niveau |lvl )(\d{1,3})$/);
  if(level&&+level[1]>0&&+level[1]<=100)return {patch:{level:+level[1]},reply:(fr?'Niveau enregistré, ':'Saved level ')+level[1]+'.'};
  const progress=s.progress??progressSchema.parse({});
  const stat=q.match(/^(?:i have|ive got|jai|note|save) (-?\d{1,5})(?:%| percent| pour cent)? (?:de |en |d(?=intelligence|esprit))?([a-z ]+)$/);
  if(stat){
    const key=attributes.find(k=>[k.toLowerCase(),...names[k]].includes(stat[2]));
    const value=+stat[1];
    if(key&&value>=(key.endsWith('Resist')?-200:0)&&value<=(key.endsWith('Resist')?999:99999))
      return {patch:{progress:{...progress,stats:{...progress.stats,[key]:value}}},reply:(fr?'Enregistré, ':'Saved ')+value+' '+key+'.'};
  }
  const skill=q.match(/^(i have|ive got|i use|im using|i dont have|im missing|jai|je joue|jutilise|je nai pas|il me manque) (.+)$/);
  if(!skill)return;
  const gem=gems.find(g=>normalize(g)===skill[2]);
  if(!gem)return;
  const owned=!/dont|missing|pas|manque/.test(skill[1]);
  return {patch:{progress:{...progress,gems:{...progress.gems,[gem]:owned}}},
    reply:gem+(owned?(fr?', confirmé.':', confirmed.'):(fr?', à obtenir.':', marked missing.'))};
}

export function wantsInspection(text:string){
  // Match a direct command at the start of this utterance. Do not search chat,
  // journal entries, quoted examples or a previous turn for a trigger.
  const q=normalize(text).replace(/[,.:;!?…\s–—]+/g,' ').trim()
    .replace(/^(?:(?:hey|hi|ok(?:ay)?|alright|all right|so|sei|buddy|please|salut|alors|sil te plait) )+/,'')
    .replace(/^(?:(?:can|could|would|will) you (?:please )?(?:just |quickly )?|(?:peux[- ]tu|tu peux|pourrais[- ]tu) )/,'')
    .replace(/ (?:please|sil te plait|buddy|sei)$/,'');
  if(/^(?:is this better|which one should i pick|where should i go from here|lequel je prends|cest mieux|ou je vais dici)$/.test(q))return true;
  if(/\b(?:(?:dont|do not)(?! know\b)|never|cancel|stop|ne pas|pas maintenant|annule|sans capture|never mind|nevermind|disabled|turned off|not now|later|tomorrow)\b/.test(q))return false;
  const command=/^(?:(?:look at|take a look at|check|inspect|read|scan) (?:my|the|our) (?:game )?screen|(?:take|grab) a screenshot|look at this item|screen check|(?:regarde[rz]?|inspecte[rz]?|verifie[rz]?) (?:mon ecran|lecran|cet objet)|(?:prends|prendre|fais|faire) une capture(?: decran)?)(?= |$)/.exec(q);
  if(!command)return false;
  const rest=q.slice(command[0].length).trim().replace(/^(?:please |sil te plait )/,'');
  if(/^is (?:(?:a|the) (?:command|phrase|trigger)|not working|broken|enabled|working|on$|off$)/.test(rest))return false;
  return !rest || /^(?:(?:right )?now|again|real quick|for me|and|then|tell me|can you|could you|is|am|are|do|does|should|which|what|whats|where|why|how|who|compare|check|look|i|ive|my|et|puis|dis[- ]moi|maintenant|encore|est[- ]ce|quel\w*|lequel|laquelle|ou|comment|je|tu|cest)\b/.test(rest);
}

// A visibility question or mention of a previous screenshot is not consent
// to take a new one. Give a local answer when no hotkey image is pending.
export function inspectionStatusRequest(text:string){
  const q=normalize(text).replace(/[,.!?]+/g,' ').replace(/\s+/g,' ').trim()
    .replace(/^(?:(?:hey|ok(?:ay)?|sei|buddy) )+/,'');
  return /^(?:(?:can you see|you can see|are you (?:seeing|looking at)) (?:my|our|the) screen(?: (?:now|yet))?|is it looking(?: or whats happening)?|(?:tu vois|est-ce que tu vois) mon ecran)$/.test(q)
    || /^i (?:just )?(?:made|took|sent) (?:a|the) screenshot\b/.test(q)
    || /\b(?:the|my) screenshot of\b.*\b(?:which|better|best|compare)\b/.test(q);
}
