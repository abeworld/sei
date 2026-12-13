import {itemSchema,mods,progressSchema,type Gear,type Progress} from '../../shared/poeProgress';
import type {PoeState} from '../../shared/poe2';

const classes:Record<string,Gear['slot']>={
  bows:'Bow',arcs:'Bow',quivers:'Quiver',carquois:'Quiver',boots:'Boots',bottes:'Boots',gloves:'Gloves',gants:'Gloves',
  helmets:'Helmet',casques:'Helmet','body armours':'Body Armour','armures de torse':'Body Armour',
  amulets:'Amulet',amulettes:'Amulet',rings:'Ring',anneaux:'Ring',belts:'Belt',ceintures:'Belt',
};
const rarities:Record<string,Gear['rarity']>={normal:'Normal',normale:'Normal',magic:'Magic',magique:'Magic',rare:'Rare',unique:'Unique'};
const normalize=(q:string)=>q.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[’']/g,'').trim();
const rules=[
  ['life',/^\+(\d+) (?:to maximum life|de vie maximale|au maximum de vie)$/],
  ['int',/^\+(\d+) (?:to intelligence|a lintelligence|en intelligence)$/],
  ['dex',/^\+(\d+) (?:to dexterity|a la dexterite|en dexterite)$/],
  ['str',/^\+(\d+) (?:to strength|a la force|en force)$/],
  ['cold',/^\+(\d+)% (?:to cold resistance|de resistance au froid)$/],
  ['fire',/^\+(\d+)% (?:to fire resistance|de resistance au feu)$/],
  ['lightning',/^\+(\d+)% (?:to lightning resistance|de resistance a la foudre)$/],
  ['chaos',/^\+(\d+)% (?:to chaos resistance|de resistance au chaos)$/],
  ['speed',/^(\d+)% (?:increased movement speed|daugmentation de la vitesse de deplacement)$/],
  ['attackSpeed',/^(\d+)% (?:increased attack speed|daugmentation de la vitesse dattaque)$/],
  ['projectiles',/^\+(\d+) to level of all projectile skills$/],
  ['evasion',/^(?:evasion rating|score devasion): (\d+)$/],
] as const;

// Allow-list numerical properties only. Never return clipboard lines or item names.
export function parseLoot(raw:string,importSlot?:Gear['slot']):Gear|undefined{
  if(!raw||raw.length>12_000||raw.includes('\0'))return;
  const lines=normalize(raw).split(/\r?\n/).map(x=>x.trim());
  const group=lines[0]?.match(/^(?:item class|classe dobjet|classe dobjets): (.+)$/)?.[1];
  const slot=group?classes[group]:importSlot;
  const rarity=rarities[lines[group?1:0]?.match(/^(?:rarity|rarete): (\w+)$/)?.[1]??''];
  if(!slot||!rarity||(!importSlot&&(!lines.includes('--------')||!lines.some(l=>/^(?:item level|niveau de lobjet): \d+$/.test(l)))))return;
  const values:Gear['values']={};
  let level:number|undefined,aps=0,base=0,limited=false;
  for(const entry of lines.slice(group?3:2)){
    const line=entry.replace(/ \((?:implicit|augmented|enchant|implicite|augmente)\)$/,'');
    if(/^(?:corrupted|unidentified|non identifie|corrompu|mirrored|sanctified)/.test(line))limited=true;
    const req=line.match(/^(?:level|niveau|requires level|prerequis: niveau):? (\d+)/);
    if(req)level=+req[1];
    const hit=rules.find(([,pattern])=>pattern.test(line));
    if(hit){
      const [key,re]=hit;
      values[key]=(values[key]??0)+Number(line.match(re)![1]);
      continue;
    }
    const speed=line.match(/^(?:attacks per second|attaques par seconde): ([\d.,]+)/);
    if(speed){aps=Number(speed[1].replace(',','.'));continue;}
    if(/^(?:physical damage|elemental damage|chaos damage|degats physiques|degats elementaires): /.test(line)){
      for(const range of line.matchAll(/(\d+)\s*-\s*(\d+)/g))base+=(+range[1]+ +range[2])/2;
      continue;
    }
    const flat=line.match(/^adds (\d+) to (\d+) (?:cold|lightning|physical|fire|chaos) damage(?: to attacks)?$/);
    if(flat&&slot!=='Bow'){values.flat=(values.flat??0)+(+flat[1]+ +flat[2])/2;continue;}
    // An unpriced modifier or restriction prevents confident equip or sell calls.
    if(/[0-9]/.test(line)&&! /^(?:item level|niveau de lobjet|quality|qualite|level|niveau|requires|prerequis|physical damage|elemental damage|critical hit chance|critical strike chance|sockets|armour|energy shield|desecrated|implicit|prefix|suffix|item id|unique id|quality):/.test(line))limited=true;
  }
  if(slot==='Bow'&&aps&&base)values.dps=Math.round(aps*base);
  const result=itemSchema.safeParse({slot,rarity,level,values,limited,at:Date.now()});
  return result.success?result.data:undefined;
}

const pobSlot:Record<string,string>={Bow:'Weapon 1',Quiver:'Weapon 2',Ring:'Ring 1'};
function baseline(s:PoeState,slot:Gear['slot']){
  const saved=s.progress?.gear[slot];
  if(saved)return saved;
  const item=s.current?.items.find(i=>i.slot===slot||i.slot===pobSlot[slot]);
  if(!item||slot==='Bow'&&!/bow\b/i.test(item.text)||slot==='Quiver'&&!/quiver\b/i.test(item.text))return;
  return parseLoot(item.text,slot);
}
export function lootAdvice(s:PoeState,item:Gear,fr:boolean){
  const old=baseline(s,item.slot);
  const v=item.values;
  const parts=mods.map(k=>({key:k,n:v[k]??0,delta:(v[k]??0)-(old?.values[k]??0)})).filter(m=>m.delta!==0);
  const gains=parts.filter(m=>m.delta>0),losses=parts.filter(m=>m.delta<0);
  const best=gains.find(m=>m.key==='int')??gains.find(m=>m.key==='dps')??gains[0];
  const detail=[best,losses[0]].filter(Boolean).map(m=>' '+(old&&m.delta>0?'+':'')+m.delta+' '+m.key+'.').join('');
  const keep=fr?'Garde-le pour comparaison.':'Keep for comparison.';
  const source=old&&!s.progress?.gear[item.slot]?(fr?' Par rapport au dernier import.':' Versus the last import.'):'';
  const level=s.level??s.current?.level;
  if(item.level&&(!level||level<item.level))return (fr?'Garde-le. Niveau requis, ':'Hold it. Required level ')+item.level+'.';
  if(item.rarity==='Unique'||item.limited||old?.limited||old?.rarity==='Unique'||item.slot==='Ring')
    return keep+detail+source+(fr?' Vérifie les autres effets avant de changer.':' Check the other effects before swapping.');
  if(!old||!Object.keys(old.values).length||item.slot==='Bow'&&(!v.dps||!old.values.dps))
    return keep+detail+(fr?' Il me manque une référence comparable.':' I need a comparable equipped item.');
  if(item.rarity==='Normal'&&gains.length&&!losses.length)
    return (fr?'Base de craft possible.':'Possible crafting base.')+detail+source;
  if(gains.length&&!losses.length&&Object.keys(v).length)
    return (fr?'Je l’équiperais si les prérequis sont couverts.':'I’d equip it if you meet the requirements.')+detail+source;
  if(losses.length&&!gains.length&&item.rarity==='Magic'&&Object.keys(v).length)
    return (fr?'Je penche pour la vente après vérification des autres effets.':'I’d lean toward selling after checking other effects.')+detail+source;
  return keep+detail+source;
}

export function lootCommand(text:string){
  const q=normalize(text).replace(/[.!?]+$/,'').replace(/^(?:sei|buddy),? /,'');
  if(/^(?:check|compare|rate|inspect|analyze) (?:the |my )?copied item$|^(?:analyse|compare|verifie) (?:lobjet|cet objet) copie$/.test(q))return 'inspect';
  if(/^(?:i equipped (?:it|that item)|save as equipped|je lai equipe|enregistre comme equipe)$/.test(q))return 'equip';
}
export function equipLoot(s:PoeState,item:Gear):Progress{
  const p=s.progress??progressSchema.parse({});
  return {...p,gear:{...p.gear,[item.slot]:item}};
}
