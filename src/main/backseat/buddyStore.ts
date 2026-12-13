import { mkdir, readFile, writeFile, rename, rm } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { paths } from "../paths";
import { isFieldArea } from "./poeArea";
import { topics, type RangerNote } from "./poeRanger";
import type { PoeCheckpoint } from "../../shared/poe2";
import { BuddyConfigSchema, type BuddyConfig } from "../../shared/buddyPolicy";
// Disk access is scoped at entry. No tokens or persona data are copied here.
function configPath(id: string) {
  if (!/^[a-zA-Z0-9_-]{1,100}$/.test(id))
    throw new Error("Invalid character id");
  return path.join(paths.profileRoot(), "buddy", `${id}.json`);
}
export async function readBuddyConfig(id: string): Promise<BuddyConfig> {
  if (typeof paths.profileRoot !== "function")
    return BuddyConfigSchema.parse({ enabled: false });
  try {
    return BuddyConfigSchema.parse(
      JSON.parse(await readFile(configPath(id), "utf8")),
    );
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
    return BuddyConfigSchema.parse({
      enabled: process.env.SEI_BUDDY_V1 === "1",
    });
  }
}
const writes = new Map<string, Promise<void>>();

export async function writeBuddyConfig(
  id: string,
  value: unknown,
): Promise<BuddyConfig> {
  const p = configPath(id);
  const c = BuddyConfigSchema.parse(value);
  await writeAtomic(p, JSON.stringify({ ...c, focus: false }, null, 2));
  return c;
}

// A separate tiny file keeps tracker writes out of the editable build and journal.
function checkpointPath(id: string, profileId: string) {
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(profileId)) throw Error('Invalid PoE profile');
  return path.join(path.dirname(configPath(id)), `${id}.${profileId}.last-zone.json`);
}

export async function readPoeCheckpoint(id: string, profileId: string): Promise<PoeCheckpoint | undefined> {
  const file = checkpointPath(id, profileId);
  try {
    await writes.get(file);
    const { zone, act, seenAt } = JSON.parse(await readFile(file, 'utf8'));
    if (isFieldArea({zone, act}) && Number.isSafeInteger(seenAt) && seenAt > 0 && seenAt <= Date.now()) {
      return { zone, act, seenAt };
    }
  } catch {
    // Missing or damaged checkpoints never prevent live tracking.
  }
}

export function writePoeCheckpoint(id: string, profileId: string, point: PoeCheckpoint) {
  const { zone, act, seenAt } = point;
  if (!isFieldArea(point) || !Number.isSafeInteger(seenAt) || seenAt <= 0) throw Error('Invalid PoE checkpoint');
  return writeAtomic(checkpointPath(id, profileId), JSON.stringify({zone, act, seenAt}));
}

export async function readRangerNote(id:string,profileId:string):Promise<RangerNote|undefined>{
  const file=checkpointPath(id,profileId).replace(/last-zone\.json$/,'ranger.json');
  try{
    await writes.get(file);
    const {topic,previous,at,unanswered,blocker,mentions}=JSON.parse(await readFile(file,'utf8'));
    const valid=(value:unknown):value is keyof typeof topics=>typeof value==='string'&&Object.hasOwn(topics,value);
    if(valid(topic)&&typeof unanswered==='boolean'&&
       Number.isSafeInteger(at)&&at>0&&at<=Date.now()){
      return {topic,at,unanswered,previous:valid(previous)?previous:undefined,
        ...(valid(blocker)&&Number.isInteger(mentions)&&mentions>0&&mentions<=9?{blocker,mentions}:{})};
    }
  }catch{ /* missing or corrupt run notes are optional */ }
}
export function writeRangerNote(id:string,profileId:string,note:RangerNote){
  const file=checkpointPath(id,profileId).replace(/last-zone\.json$/,'ranger.json');
  const {topic,previous,at,unanswered,blocker,mentions}=note;
  return writeAtomic(file,JSON.stringify({topic,previous,at,unanswered,blocker,mentions}));
}

// One bounded, replace-in-place trace per companion. Never persist free-form
// log lines, provider errors, queries, prompts, URLs, paths or media.
export function poeTraceFile(id:string) {
  const file=path.join(path.dirname(configPath(id)), id+'.last-call.jsonl');
  const lines:string[]=[];
  let size=0;
  const fields=/^(?:kind|model|provider|effort|images|ms|turn|part|state|elapsedMs|aborted|generatedParts|ok|calls|read|tool|reason|queueMs|firstChunkMs|generationMs|cancelled|cancelMs|peakMiB|freeMiB|sttMs|micMs|cached)$/;
  return {
    add(event:string,data:Record<string,string|number|boolean|null>){
      if(!/^[a-z-]{1,48}$/.test(event))return;
      const safe=Object.fromEntries(Object.entries(data).filter(([k,v])=>fields.test(k) &&
        (typeof v!=='string'||/^[\w.:-]{1,72}$/.test(v))));
      const line=JSON.stringify({at:Date.now(),event,...safe})+'\n';
      lines.push(line);
      size+=line.length; // ASCII only
      while(size>128*1024)size-=lines.shift()!.length;
    },
    flush:()=>writeAtomic(file,lines.join('')),
    clear:()=>{lines.length=0;size=0;},
  };
}

async function writeAtomic(p: string, content: string): Promise<void> {
  const next = (writes.get(p) ?? Promise.resolve()).catch(() => undefined).then(async () => {
    await mkdir(path.dirname(p), { recursive: true });
    const tmp = `${p}.${randomUUID()}.tmp`;
    try {
      await writeFile(tmp, content, "utf8");
      await rename(tmp, p);
    } finally {
      await rm(tmp, { force: true }).catch(() => undefined);
    }
  });
  writes.set(p, next);
  try {
    await next;
  } finally {
    if (writes.get(p) === next) writes.delete(p);
  }
}
