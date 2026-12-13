import {z} from 'zod';
import type {BuddyConfig,BuddyProfile} from './buddyPolicy';
import type {BuddyIntent} from './buddyConversation';

export const POE_SOURCE = 'buddy:poe2:manual';
export const RANGER_GUIDE = 'https://mobalytics.gg/poe-2/builds/ice-shot-snipe-ranger-leveling';
export const ICE_PATCH = 'https://poe2db.tw/us/Ice_Shot';
export const POE_STATS = ['Life','EnergyShield','Mana','ManaRegen','Spirit','Armour','Evasion','FireResist','ColdResist','LightningResist','ChaosResist','Str','Dex','Int','CombinedDPS','FullDPS','TotalDPS','TotalEHP'] as const;
export const PoeSnapshotSchema = z.object({
  at:z.number().int().positive().max(8640000000000000),
  level:z.number().int().min(1).max(100),
  className:z.string().min(1).max(60), ascendancy:z.string().max(60),
  stats:z.record(z.enum(POE_STATS),z.number().finite()),
  skills:z.array(z.string().max(500)).max(32),
  items:z.array(z.object({slot:z.string().max(80),text:z.string().max(1600)})).max(40),
  nodes:z.array(z.number().int().nonnegative()).max(300),
  tree:z.string().max(40), main:z.string().max(160),
});
export type PoeSnapshot=z.infer<typeof PoeSnapshotSchema>;
export const PoeSchema=z.object({
  guide:z.boolean().default(true),
  autoArea:z.boolean().default(true),
  reminders:z.enum(['off','en','fr']).default('en'),
  name:z.string().max(64).default(''), league:z.string().max(64).default(''),
  level:z.number().int().min(1).max(100).optional(),
  zone:z.string().max(100).default(''), act:z.number().int().min(1).max(7).default(1),
  phase:z.enum(['unknown','lightning','ice']).default('unknown'),
  completed:z.array(z.string().max(40)).max(100).default([]),
  journal:z.string().max(3000).default(''),
  current:PoeSnapshotSchema.optional(), candidate:PoeSnapshotSchema.optional(),
  plan:z.object({name:z.string().max(120),skills:z.array(z.string().max(400)).max(40),nodes:z.array(z.string().max(100)).max(300)}).optional(),
  deeperSearch:z.boolean().default(false),
  updated:z.number().int().nonnegative().max(8640000000000000).default(0),
});
export type PoeState=z.infer<typeof PoeSchema>;
export function poeProfile(config?:BuddyConfig) {
  const p=config?.profiles.find(x=>x.id===config.selectedProfileId);
  return p?.poe2 ? p : undefined;
}
export function newRanger(id:string):BuddyProfile {
  return {id,title:'Path of Exile 2',version:'1.0',spoilers:'hints-first',notes:'',playMode:'solo-leveling',poe2:PoeSchema.parse({})};
}
export function poeIntent(text:string, generic:BuddyIntent):BuddyIntent {
  if(generic==='research'||generic==='correction')return generic;
  if(/\b(build|support|passives?|ascendan\w*|respec|nodes?|gems?|quiver|ring|boots|spirit|mana|skill|boss|died?|death|gear|upgrade|craft\w*|trade|map|atlas|waystones?|act|quests?|tooltip|ice shot|snipe|swap|lightning (?:rod|arrow)|barrage|freeze|where|go next|where were we|ranger|bow|damage|dps|resists?|resistances?|deadeye|pathfinder|tier|currency|orb|jeweller|carquois|gemmes?|niveau|fl[eè]che|arc|comp[eé]tence|mourir|mort|aller|qu[eê]te|passifs?|[ée]quipement|jouer|prochaine?)[s]?\b/i.test(text)||/^(?:et maintenant|o[uù] |what now|and now|what next)/i.test(text.trim()))return 'advice';
  return generic==='question'||generic==='review'||generic==='observation'?'advice':generic;
}
/** Explicit dictation command. Never extract persistent facts from model output or screenshots. */
export function poeJournalEntry(text:string){
  const match=text.trim().match(/^(?:add to (?:my |the )?journal|journal entry|note dans (?:mon |le )?journal|ajoute au journal)[\s,:-]+(.{1,600})$/iu);
  return match?.[1].trim();
}
export function poeDeltas(a:PoeSnapshot,b:PoeSnapshot){
  return POE_STATS.flatMap(stat=>{
    const from=a.stats[stat],to=b.stats[stat];
    if(from==null||to==null||from===to)return [];
    return [{stat,from,to,change:Math.round((to-from)*100)/100}];
  });
}
export const campaign = [
  [1,'beira','Clearfell','Beira','Cold resistance'],
  [1,'crowbell','Hunting Grounds','Crowbell','Passive points'],
  [1,'mist','Freythorn','King in the Mists','30 Spirit'],
  [1,'lute','Ogham Farmlands','Return the lute to Una','Passive points'],
  [1,'renly','Ogham Village','Bring Renly his tools','Salvage bench'],
  [1,'candle','Ogham Manor','Candlemass','Maximum life'],
  [2,'kabala','Keth','Kabala','Passive points'],
  [2,'relic','Valley of the Titans','Medallion at the pedestal','Charm upgrade'],
  [2,'letter','Deshar','Final Letter','Passive points'],
  [2,'sisters','Spires of Deshar','Sisters of Garukhan','Lightning resistance'],
  [3,'silver','Jungle Ruins','Mighty Silverfist','Passive points'],
  [3,'blackjaw',"Jiquani's Machinarium",'Blackjaw','Fire resistance'],
  [3,'azak','Azak Bog','Ignagduk','Spirit'],
  [3,'sacrifice','Aggorat','Blood Sacrifice','Passive points'],
  [4,'hartlin',"Journey's End",'Hartlin','Passive points'],
  [4,'yama','Halls of the Dead','Yama','Passive points'],
] as const;
export function checkpoints(state:PoeState){
  return campaign.filter(([act])=>act===state.act).map(([,id,zone,objective,reward])=>({
    id,zone,objective,reward,confirmed:state.completed.includes(id)
  }));
}
export function rangerAdvice(state:PoeState,version:string,level=state.level??state.current?.level){
  const patch=/^1\.0(?:\.\d+[a-z]?)?$/.test(version.trim());
  const stage=state.phase==='ice'?'Ice Shot confirmed by player':state.phase==='lightning'?'Lightning confirmed by player':
    !level?'Stage unknown':level<31?'Early campaign, check actual gems':level<58?'Swap checkpoint, verify before switching':'Late guide checkpoint. Verify campaign progress separately';
  return {stage,patch:patch?'1.0 lists Ice Shot at tier 5. Level 31 is the older guide checkpoint, never a hard unlock. Check the gemcutting panel.':'Different or unknown patch. Verify availability and mechanics online.',
    next:state.phase==='ice'?'Check mark, freeze reliability and Snipe timing before spending on damage.':
    level&&level<16?'Prioritize a bow upgrade. Save scarce crafting currency for a promising base.':
    'Prepare Mark, Salvo, Herald of Ice, Snipe, supports and attributes. Keep the lightning setup until the new one works.'};
}
