// Offline, reproducible data reduction. Input paths and revisions in docs/buddy-v1/POE2.md.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
function input(path,sha) {
  const b=readFileSync(path);
  if(createHash('sha256').update(b).digest('hex')!==sha)throw Error('Source revision mismatch: '+path);
  return b.toString('utf8');
}
const tree=JSON.parse(input(process.argv[2],'765bcfa6f95d7361d8f0dbd820a38b32fe0a02ecf616bfbac75eba4b8e0f5966'));
const source=input(process.argv[3],'28649ca509d1356fc44be7c020611c09bd189e385e6908955ae92d8855cf5ff6');
const clean=s=>s.replace(/\[(?:[^|\]]+\|)?([^\]]+)\]/g,'$1');
const nodes=Object.values(tree.nodes).filter(n=>n.name&&n.skill!=null).map(n=>[
  n.skill,n.id,n.name,n.ascendancyId||'',n.isNotable||n.isKeystone?clean((n.stats||[]).join(' / ')):'',Array.from(new Set([...(n.out||[]),...(n.in||[])].map(Number)))
]);
const gems=[];
for(const [,key,block] of source.matchAll(/^\t\["([^"]+)"\] = \{([\s\S]*?)^\t\},/gm)){
  const field=k=>block.match(new RegExp('\\n\\t\\t'+k+' = "([^"]+)"'))?.[1]||'';
  const name=field('name');
  if(name)gems.push([key.split('/').pop(),name,[field('gemType'),field('tagString'),field('weaponRequirements')].filter(Boolean).join(', ')]);
}
const rows=a=>a.map(x=>JSON.stringify(x)).join(',\n');
writeFileSync(new URL('../src/main/backseat/poe2-index.json',import.meta.url),'{"nodes":[\n'+rows(nodes)+'\n],"gems":[\n'+rows(gems)+'\n]}\n');
console.log(nodes.length,'nodes,',gems.length,'gem records');
