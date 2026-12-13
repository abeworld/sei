import {open,stat} from 'node:fs/promises';
import {basename} from 'node:path';

// Base IDs from ovestokke/poe2campain 2bd959f. Later areas checked against PoE2DB 1.0.
// Only these labels leave this parser. Never propagate free text from Client.txt.
const zones:Record<string,string>={
  g1_1:'Riverbank',g1_town:'Clearfell Encampment',g1_2:'Clearfell',g1_3:'Mud Burrow',g1_4:'Grelwood',g1_5:'Red Vale',
  g1_6:'Grim Tangle',g1_7:'Cemetery of the Eternals',g1_8:'Mausoleum of the Praetor',g1_9:'Tomb of the Consort',
  g1_10:'Root Hollow',g1_11:'Hunting Grounds',g1_12:'Freythorn',g1_13_1:'Ogham Farmlands',g1_13_2:'Ogham Village',
  g1_14:'Manor Ramparts',g1_15:'Ogham Manor',
  g2_1:'Vastiri Outskirts',g2_town:'Ardura Caravan',g2_2:"Traitor's Passage",g2_3:'Halani Gates',g2_4_1:'Keth',
  g2_4_2:'Lost City',g2_4_3:'Buried Shrines',g2_5_1:'Mastodon Badlands',g2_5_2:'Bone Pits',g2_6:'Valley of the Titans',
  g2_7:'Titan Grotto',g2_8:'Deshar',g2_8a:'Deshar',g2_9_1:'Path of Mourning',g2_9_2:'Spires of Deshar',g2_10_1:'Mawdun Quarry',
  g2_10_2:'Mawdun Mine',g2_12_1:'Dreadnought',g2_12_2:'Dreadnought Vanguard',g2_13:'Trial of the Sekhemas',
  g3_1:'Sandswept Marsh',g3_town:'Ziggurat Encampment',g3_2_1:'Infested Barrens',g3_2_2:'Matlan Waterways',
  g3_3:'Jungle Ruins',g3_4:'Venom Crypts',g3_5:'Chimeral Wetlands',g3_6_1:"Jiquani's Machinarium",g3_6_2:"Jiquani's Sanctum",
  g3_7:'Azak Bog',g3_8:'Drowned City',g3_9:'Molten Vault',g3_11:'Apex of Filth',g3_12:'Temple of Kopec',
  g3_14:'Utzaal',g3_16:'Aggorat',g3_17:'Black Chambers',g4_town:'Kingsmarch',g4_1_1:'Isle of Kin',
  g4_1_2:'Volcanic Warrens',g4_2_1:'Kedge Bay',g4_2_2:"Journey's End",g4_3_1:'Whakapanu Island',g4_3_2:'Singing Caverns',
  g4_4_1:'Eye of Hinekora',g4_4_2:'Halls of the Dead',g4_4_3:'Trial of the Ancestors',g4_5_1:'Abandoned Prison',
  g4_5_2:'Solitary Confinement',g4_7:'Shrike Island',g4_10:'Excavation',g4_11_2:'Heart of the Tribe',
  g5_1:'Oriath Harbour',g5_town:'The Hideaway',g5_2:'Slums of Theopolis',g5_3_1:'The Cisterns',
  g5_4:'Den of Pleasure',g5_5:'Plaza of Patrons',g5_6:'The Grand Arena',g5_7:'Eternal Pantheon',
  g5_8_1:'The Hallowed Tombs',g5_8_2:'Blighted Crypt',g5_9:'Gardens of Cecilia',g5_10:'Fallen Estates',
  g5_11:'Estate of the High Templar',g5_12:'The Undercroft',g5_13:'Cradle of the Nine',
  g5_14:'The Procession Hall',g5_15:'Noble Terraces',g5_16:'Square of the Saviour',
  g6_town:'All That Remains',g6_1:'Corrupted Expanse',g6_2:"Asala's Dream",g6_3:"Doryani's Dream",
  g6_4:"Tavakai's Dream",g6_5:"Oriana's Dream",g6_6_1:'Domain of the Beast',g6_6_2:'Nexus of Nightmare'
};
export type Area={zone:string;act:number};
type Client={pid:number;started:string};

// A visit to town should not replace the field we were working through.
export function isFieldArea(area:Area){
  return Object.entries(zones).some(([id,name])=>
    !id.endsWith('_town')&&name===area.zone&&Number(id[1])===area.act);
}

export function parsePoeArea(line:string,client?:Client):Area|null|undefined{
  const header=line.match(/^(\d{4}\/\d\d\/\d\d \d\d:\d\d:\d\d) [\d a-fA-F:]+ \[(?:INFO|DEBUG) Client (\d+)\] (.*)$/);
  if(!header||client&&(Number(header[2])!==client.pid||header[1]<client.started))return;
  if(/^(Connecting to (instance|login) server|Abnormal disconnect|Disconnecting from instance server)\b/.test(header[3]))return null;
  const match=header[3].match(/^Generating level \d+ area "([^"]+)" with seed \d+/);
  if(!match)return;
  const id=match[1].toLowerCase();
  return Object.hasOwn(zones,id)?{zone:zones[id],act:Number(id[1])}:null;
}

export async function followPoeAreas(file:string,changed:(area:Area|null)=>void,failed:()=>void,client?:Client){
  if(basename(file).toLowerCase()!=='client.txt')throw Error('Choose Client.txt');
  const log=await open(file,'r');
  let offset=0,partial='',stopped=false,reading=false;
  let inode:number;
  try{
    const opened=await log.stat();
    if(!opened.isFile())throw Error('Expected a file');
    inode=opened.ino;
    offset=opened.size;
    if(client){
      // Read a bounded tail once, emit only the latest transition for this process.
      const size=Math.min(offset,262144);
      const {buffer,bytesRead}=await log.read(Buffer.alloc(size),0,size,offset-size);
      offset+=bytesRead-size;
      const lines=buffer.toString('utf8',0,bytesRead).split(/\r?\n/);
      partial=lines.pop()!.slice(0,512);
      for(let i=lines.length-1;i>=0;i--){
        const area=parsePoeArea(lines[i],client);
        if(area!==undefined){changed(area);break;}
      }
    }
  }catch(error){await log.close();throw error;}
  const close=()=>{if(stopped)return;stopped=true;clearInterval(timer);void log.close().catch(()=>{});};
  async function poll(){
    if(reading||stopped)return;
    reading=true;
    try{
      if(client)process.kill(client.pid,0); // Signal 0 checks existence without sending a signal.
      // A rotated log can leave the old file handle readable but permanently stale.
      const {size,ino}=await stat(file);
      if(stopped)return;
      if(ino!==inode){close();failed();return;}
      if(size<offset||size-offset>262144){partial='';offset=Math.max(0,size-65536);if(!stopped)changed(null);}
      if(size===offset||stopped)return;
      const {buffer,bytesRead}=await log.read(Buffer.alloc(Math.min(size-offset,65536)),0,Math.min(size-offset,65536),offset);
      offset+=bytesRead;
      const lines=(partial+buffer.toString('utf8',0,bytesRead)).split(/\r?\n/);
      partial=lines.pop()!.slice(0,512);
      for(const line of lines){
        const area=parsePoeArea(line,client);
        if(area!==undefined&&!stopped)changed(area);
      }
    }catch{if(!stopped){close();failed();}}finally{reading=false;}
  }
  const timer=setInterval(()=>void poll(),2000);
  timer.unref();
  return close;
}
