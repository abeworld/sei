import { afterEach,beforeEach,describe,expect,it,vi } from 'vitest';
import {mkdtemp,rm,readdir} from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {BuddyConfigSchema} from '../../shared/buddyPolicy';
const h=vi.hoisted(()=>({root:'',renames:0,hold:null as Promise<void>|null,release:null as (()=>void)|null,fail:false}));
vi.mock('../paths',()=>({paths:{profileRoot:()=>h.root}}));
vi.mock('node:fs/promises',async orig=>{const real=await orig<typeof import('node:fs/promises')>();return {...real,rename:async(a:Parameters<typeof real.rename>[0],b:Parameters<typeof real.rename>[1])=>{h.renames++;if(h.renames===1&&h.hold)await h.hold;if(h.fail){h.fail=false;throw new Error('simulated rename failure');}return real.rename(a,b);}};});
import {readBuddyConfig,writeBuddyConfig,poeTraceFile,readRangerNote,writeRangerNote} from './buddyStore';
import {readFile as readTrace} from 'node:fs/promises';
describe('Buddy settings disk ordering',()=>{
 it('resumes only a matching Ranger profile, ignoring corrupt topics',async()=>{
  const note={topic:'intelligence' as const,previous:'herald' as const,at:Date.now(),unanswered:true};
  await writeRangerNote('sei','ranger',note);
  expect(await readRangerNote('sei','ranger')).toEqual(note);
  expect(await readRangerNote('sei','other')).toBeUndefined();
  await writeRangerNote('sei','ranger',{...note,topic:'constructor' as never});
  expect(await readRangerNote('sei','ranger')).toBeUndefined();
 });
 it('caps the latest call, excludes content, and replaces it on restart',async()=>{
  const file=path.join(h.root,'buddy','sei.last-call.jsonl');
  const trace=poeTraceFile('sei');
  for(let i=0;i<3000;i++)trace.add('delivery',{state:'stalled',ms:i,text:'secret',reason:'https://secret'});
  await trace.flush();
  const body=await readTrace(file,'utf8');
  expect(Buffer.byteLength(body)).toBeLessThanOrEqual(128*1024);
  expect(body).toContain('"ms":2999');
  expect(body).not.toContain('secret');
  const next=poeTraceFile('sei');next.add('call-start',{});await next.flush();
  expect(JSON.parse(await readTrace(file,'utf8')).event).toBe('call-start');
 });
 beforeEach(async()=>{h.root=await mkdtemp(path.join(tmpdir(),'buddy-store-test-'));h.renames=0;h.hold=null;h.release=null;h.fail=false;});
 afterEach(async()=>{h.release?.();if(!path.resolve(h.root).startsWith(path.resolve(tmpdir(),'buddy-store-test-')))throw new Error('Unexpected test path');await rm(h.root,{recursive:true,force:true});});
 it('serializes writes behind held rename and preserves latest edit',async()=>{h.hold=new Promise<void>(r=>h.release=r);const first=writeBuddyConfig('buddy',BuddyConfigSchema.parse({sociability:'quiet'}));while(h.renames===0)await new Promise(r=>setTimeout(r,0));const latest=writeBuddyConfig('buddy',BuddyConfigSchema.parse({sociability:'chatty'}));await new Promise(r=>setTimeout(r,15));expect(h.renames).toBe(1);h.release!();await Promise.all([first,latest]);expect((await readBuddyConfig('buddy')).sociability).toBe('chatty');expect(await readdir(path.join(h.root,'buddy'))).toEqual(['buddy.json']);});
 it('cleans failed temporary write and allows subsequent save',async()=>{h.fail=true;await expect(writeBuddyConfig('buddy',BuddyConfigSchema.parse({}))).rejects.toThrow('simulated');await writeBuddyConfig('buddy',BuddyConfigSchema.parse({trivia:false}));expect((await readBuddyConfig('buddy')).trivia).toBe(false);expect(await readdir(path.join(h.root,'buddy'))).toEqual(['buddy.json']);});
 it('round-trips manual context and clears it without changing references',async()=>{
  const c=BuddyConfigSchema.parse({profiles:[{id:'game',title:'Game',playerContext:'Level 22 mage',currentGoal:'Mining',playMode:'solo-leveling',notes:'Copper reference'}],selectedProfileId:'game'});
  await writeBuddyConfig('buddy',c);expect((await readBuddyConfig('buddy')).profiles[0]).toEqual(c.profiles[0]);
  c.profiles[0].playerContext='';c.profiles[0].currentGoal='';await writeBuddyConfig('buddy',c);
  expect((await readBuddyConfig('buddy')).profiles[0]).toMatchObject({playerContext:'',currentGoal:'',playMode:'solo-leveling',notes:'Copper reference'});
 });
});
