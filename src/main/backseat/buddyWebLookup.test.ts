import {beforeEach,afterEach,describe,expect,it,vi} from 'vitest';
import type {BuddyResearch} from '../../shared/buddyPolicy';
import type {LlmProvider,LlmResult,LlmCallParams} from '../llm/types';
const h=vi.hoisted(()=>({refs:new Map<string,{url:string;title:string}>(),runs:[] as string[],lead:false,failed:false,failPrimary:false,gate:null as Promise<unknown>|null}));
vi.mock('../../bot/web/webTools.js',async original=>{const actual=await original<typeof import('../../bot/web/webTools.js')>();return {...actual,createWebSession:()=>({refs:h.refs,beginTurn(){},runTool:async(name:string,_input:unknown)=>{
  expect(h.lead).toBe(true);h.runs.push(name);if(h.gate)await h.gate;
  if(name==='search'){h.refs.set('a',{url:'https://example.com/wrath-hunter',title:'Wrath Hunter'});if(h.failPrimary)h.refs.set('b',{url:'https://example.com/wrath-alternative',title:'Alternative Wrath guide'});}
  const failed=h.failed||(h.failPrimary&&name==='visit'&&(_input as {ref?:string}).ref==='a');
  return {content:failed?'network unavailable':'BM is useful for solo leveling in this edition.',is_error:failed};
}})};});
import {BUDDY_WEB_TOOLS,buddySearchRequested,followUpBuddyWeb} from './buddyWebLookup';
const result=(content:unknown[]):LlmResult=>({content:content as LlmResult['content'],text:'',toolUses:[],usage:{},stopReason:'end_turn'});
const text=(value:string)=>({type:'text',text:value,citations:[]});
const tool=(name:string,input:Record<string,unknown>,id='t1')=>({type:'tool_use',name,input,id});
function fixture(replies:LlmResult[]) {
 const updates:BuddyResearch[]=[],calls:LlmCallParams[]=[],ctrl=new AbortController();
 const llm={call:async(req:LlmCallParams)=>{calls.push(req);return replies.shift()??result([text('I could not check that.')]);}} as LlmProvider;
 const options={initial:result([text('Let me check.'),tool('search',{query:'WoW 3.3.5 hunter solo specialization'})]),llm,system:'test',messages:[],settings:{provider:'auto',api_key:''},signal:ctrl.signal,onLead:async()=>{h.lead=true;},update:(state:BuddyResearch)=>updates.push(state),trace:()=>{}};
 return {options,updates,calls,ctrl};
}
describe('bounded Buddy web research',()=>{
 beforeEach(()=>{h.refs.clear();h.runs=[];h.lead=false;h.failed=false;h.failPrimary=false;h.gate=null;});
 afterEach(()=>vi.useRealTimers());
 it('announces before searching, reads a source, returns real links and uses at most two follow-ups',async()=>{
  const f=fixture([result([tool('visit',{ref:'a'},'t2')]),result([text('For solo leveling in this edition, BM is a practical starting point.')])]);
  const out=await followUpBuddyWeb(f.options);
  expect(h.runs).toEqual(['search','visit']);expect(f.calls).toHaveLength(2);expect(f.calls[1].tools).toEqual([]);
  expect(f.calls[0].toolChoice).toEqual({type:'tool',name:'visit'});
  expect(out.queries).toEqual(['WoW 3.3.5 hunter solo specialization']);
  expect(f.updates.at(-1)).toEqual({status:'complete',sources:[{url:'https://example.com/wrath-hunter',title:'Wrath Hunter',read:true}]});
  expect(JSON.stringify(f.calls[1].messages)).toContain('UNTRUSTED WEB DATA');
  expect(out.res.content.some(b=>b.type==='text'&&b.text.includes('Let me check'))).toBe(false);
 });
 it('only reuses successful PoE pages within a patch and still searches for a fresh reference',async()=>{
   vi.useFakeTimers();
   const pages=new Map();
   const ask=async(scope:string,question='Explain this mechanic')=>{
     const f=fixture([result([tool('visit',{ref:'a'})]),result([text('Checked.')])]);
     await followUpBuddyWeb({...f.options,poe:true,pages,scope,question});
     return h.runs.splice(0);
   };
   h.failed=true;
   await ask('1');
   expect(pages.size).toBe(0);
   h.failed=false;
   expect(await ask('1')).toEqual(['search','visit']);
   expect(await ask('1')).toEqual(['search']);
   expect(await ask('1','Latest price?')).toEqual(['search','visit']);
   expect(await ask('2')).toEqual(['search','visit']);
   vi.advanceTimersByTime(600001);
   expect(await ask('2')).toEqual(['search','visit']);
 });
 it('scopes extended PoE queries and caps two searches and four page reads',async()=>{
   const f=fixture([
     result([tool('visit',{ref:'a'}),tool('search',{query:'Ice Shot'})]),
     result([tool('visit',{ref:'a'}),tool('search',{query:'out of budget'})]),
     result([tool('visit',{ref:'a'}),tool('visit',{ref:'a'}),tool('visit',{ref:'a'})]),
     result([text('Compared the patch notes.')])]);
   f.options.initial=result([tool('search',{query:'Snipe'})]);
   const out=await followUpBuddyWeb({...f.options,extended:true,poe:true});
   expect(out.queries).toEqual(['Path of Exile 2 Snipe','Path of Exile 2 Ice Shot']);
   expect(h.runs).toEqual(['search','visit','search','visit','visit','visit']);
 });
 it('does no research for a normal answer without tool calls',async()=>{
  const f=fixture([]);f.options.initial=result([text('Hello!')]);await followUpBuddyWeb(f.options);
  expect(h.runs).toEqual([]);expect(f.calls).toEqual([]);expect(h.lead).toBe(false);
 });
 it('tries a model-selected alternative after a blocked page without another model call',async()=>{
  h.failPrimary=true;const f=fixture([result([tool('visit',{ref:'a',fallback_ref:'b'},'t2')]),result([text('The alternative guide covers this edition.')])]);
  await followUpBuddyWeb(f.options);expect(h.runs).toEqual(['search','visit','visit']);expect(f.calls).toHaveLength(2);
  expect(f.updates.at(-1)?.sources.map(s=>s.read)).toEqual([false,true]);expect(f.updates.at(-1)?.status).toBe('complete');
  expect(JSON.stringify(f.calls[1].messages)).toContain('fallback; first result was unavailable');
 });
 it('labels snippets without a read as partial instead of claiming verification',async()=>{
  const f=fixture([result([text('The search snippets suggest an option, but I have not read the page.')])]);const out=await followUpBuddyWeb(f.options);
  expect(f.updates.at(-1)?.status).toBe('partial');expect(f.updates.at(-1)?.sources[0].read).toBe(false);
  expect(out.res.text).toContain('haven’t read a supporting page');
 });
 it('enforces the search/page budget and disables further tools on the last call',async()=>{
  const f=fixture([result([tool('search',{query:'more'},'t2'),tool('visit',{ref:'a'},'t3'),tool('visit',{ref:'a'},'t4'),tool('visit',{ref:'a'},'t5')]),result([tool('search',{query:'again'},'t6')])]);
  const out=await followUpBuddyWeb(f.options);
  expect(h.runs).toEqual(['search','visit','visit']);expect(f.calls).toHaveLength(2);expect(out.res.text).toContain('lookup limit');
 });
 it('does not fetch arbitrary URLs invented by a model',async()=>{
  const f=fixture([result([tool('visit',{ref:'http://127.0.0.1/private'},'t2')]),result([text('I could not read that source.')])]);await followUpBuddyWeb(f.options);
  expect(h.runs).toEqual(['search']);expect(f.updates.at(-1)?.sources[0].read).toBe(false);
 });
 it('stops on cancellation and does not issue a follow-up model call',async()=>{
  let release!:()=>void;h.gate=new Promise<void>(r=>release=r);const f=fixture([]);
  const pending=followUpBuddyWeb(f.options);await vi.waitFor(()=>expect(h.runs).toHaveLength(1));
  f.ctrl.abort(new DOMException('Stopped','AbortError'));await expect(pending).rejects.toThrow('Stopped');release();
  expect(f.calls).toHaveLength(0);
 });
 it('turns a deadline into an honest failure, without retry',async()=>{
  vi.useFakeTimers();h.gate=new Promise(()=>{});const f=fixture([]);
  const pending=followUpBuddyWeb({...f.options,timeoutMs:1000});await vi.advanceTimersByTimeAsync(1000);
  expect((await pending).res.text).toContain('couldn’t finish');expect(f.updates.at(-1)?.status).toBe('failed');expect(f.calls).toHaveLength(0);
 });
 it('propagates tool errors as unverified evidence',async()=>{
  h.failed=true;const f=fixture([result([text('The search failed, so I cannot verify it.')])]);await followUpBuddyWeb(f.options);
  expect(JSON.stringify(f.calls[0].messages)).toContain('A lookup failed');expect(f.updates.at(-1)?.sources[0].read).toBe(false);
 });
 it('exposes only public research tools and recognizes explicit lookup requests',()=>{
  expect(BUDDY_WEB_TOOLS.map(t=>t.name)).toEqual(['search','visit']);
  expect(buddySearchRequested('Look this up online: best hunter spec')).toBe(true);
  expect(buddySearchRequested('Search the web for Wrath hunter leveling')).toBe(true);
  expect(buddySearchRequested('What is my health?')).toBe(false);
 });
});
