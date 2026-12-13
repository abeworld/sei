import {PoeSnapshotSchema,POE_STATS,PoeSchema,type PoeSnapshot,type PoeState} from '../../../../shared/poe2';

export async function decodePob(raw:string){
  const text=raw.trim();
  if(text.length>2_000_000)throw Error('Export exceeds 2 MB');
  if(text.startsWith('<'))return text;
  if(!/^[\w+/=-]+$/.test(text))throw Error('Paste a PoB 2 export code or select an XML file.');
  const bytes=Uint8Array.from(atob(text.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
  const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
  const decoder=new TextDecoder();
  let total=0,result='';
  for(;;){
    const {value,done}=await reader.read();
    if(done)return result+decoder.decode();
    total+=value.byteLength;
    if(total>2_000_000){await reader.cancel();throw Error('Expanded build exceeds 2 MB');}
    result+=decoder.decode(value,{stream:true});
  }
}
function selected(parent:Element|null,tag:string,attr:string){
  if(!parent)return null;
  const sets=Array.from(parent.getElementsByTagName(tag));
  if(!sets.length)return parent;
  const id=parent.getAttribute(attr)||'1';
  const active=sets.find(x=>x.getAttribute('id')===id);
  if(!active)throw Error('Missing active '+tag);
  return active;
}
export function parsePob(xml:string):PoeSnapshot{
  if(xml.length>2_000_000||/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('Unsupported XML');
  const doc=new DOMParser().parseFromString(xml,'application/xml');
  const root=doc.documentElement;
  const build=root.querySelector('Build');
  if(root.tagName!=='PathOfBuilding2'||!build||doc.querySelector('parsererror'))throw Error('Expected Path of Building 2 XML.');
  const stats:PoeSnapshot['stats']={};
  for(const entry of build.querySelectorAll('PlayerStat')){
    const name=entry.getAttribute('stat') as typeof POE_STATS[number],value=entry.getAttribute('value');
    if(POE_STATS.includes(name)&&value?.trim()&&Number.isFinite(Number(value)))stats[name]=Number(value);
  }
  const sets=selected(root.querySelector('Skills'),'SkillSet','activeSkillSet');
  const groups=Array.from(sets?.querySelectorAll('Skill')??[]).map(group=>{
    if(group.getAttribute('enabled')==='false'||group.getAttribute('removed')==='true')return '';
    return Array.from(group.querySelectorAll('Gem')).filter(g=>g.getAttribute('enabled')!=='false')
      .map(g=>(g.getAttribute('nameSpec')||g.getAttribute('variantId')||g.getAttribute('skillId')||'?')+' '+(g.getAttribute('level')||'')).join(' + ');
  });
  const items=root.querySelector('Items');
  const byId=new Map(Array.from(items?.querySelectorAll('Item')??[]).map(i=>[i.getAttribute('id'),i.textContent?.trim()]));
  const equipped=selected(items,'ItemSet','activeItemSet');
  const slots=Array.from(equipped?.querySelectorAll('Slot')??[]).flatMap(slot=>{
    const id=slot.getAttribute('itemId'),text=id&&id!=='0'?byId.get(id):undefined;
    return text?[{slot:slot.getAttribute('name'),text:text.slice(0,1600)}]:[];
  });
  const tree=root.querySelector('Tree');
  const spec=tree?.querySelectorAll('Spec')[Number(tree.getAttribute('activeSpec')||1)-1];
  return PoeSnapshotSchema.parse({at:Date.now(),level:Number(build.getAttribute('level')),className:build.getAttribute('className'),
    ascendancy:build.getAttribute('ascendClassName')||'',stats,skills:groups.filter(Boolean),items:slots,
    main:groups[Number(build.getAttribute('mainSocketGroup')||1)-1]?.split(' + ')[0]??'',
    nodes:(spec?.getAttribute('nodes')??'').split(',').filter(Boolean).map(Number),
    tree:spec?.getAttribute('treeVersion')?.replace('_','.')||''});
}

// GGG planner entries express a target, never an equipped build. Ignore notes and links.
export function parsePlan(raw:string):NonNullable<PoeState['plan']>{
  if(raw.length>500_000)throw Error('Build plan too large');
  const plan=JSON.parse(raw);
  const id=(entry:string|{id:string})=>(typeof entry==='string'?entry:entry.id).split('/').pop()!;
  const skills=(plan.skills??[]).map((skill:any)=>[id(skill),...(skill.support_skills??[]).map(id)].join(' + '));
  const nodes=(plan.passives??[]).map(id);
  if(!nodes.length&&!skills.length)throw Error('No planned skills or passives.');
  return PoeSchema.shape.plan.unwrap().parse({name:plan.name,nodes,skills});
}
