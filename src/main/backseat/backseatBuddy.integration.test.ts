/**
 * 261010: a user tick claims the turn BEFORE it awaits the player's chat-row
 * write. In the 261009 live replay a jolt that landed during that await saw
 * no turn in flight and started a second, concurrent one (4 of 18 runs): a
 * paid call the user turn then discarded, or a screen line spoken ahead of
 * the answer. Everything around the turn is mocked; the tick arbitration is
 * real, and the chat-row write is held open so the window can be hit.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MIN_SPEAK_GAP_MS, type BackseatTick, type BackseatTickOutcome } from '../../shared/backseatIpc';

const h = vi.hoisted(() => ({
  calls: [] as string[],
  said: [] as string[],
  modelGate: null as null | {promise:Promise<void>;release:()=>void},
  appendGate: null as null | { promise: Promise<void>; release: () => void },
  companionGate: null as null | { promise: Promise<void>; release: () => void },
  appended: [] as string[],
  speech: [] as Array<{ text: string; id:string; ambientCapturedAt?: number }>,
  prewarms: 0,
  requests: [] as string[],
  replies: [] as string[],
  contents: [] as Array<Array<{type:string; text?:string}>>,
  routes: [] as unknown[],
  fullRequests: [] as Array<{tools?:Array<{name:string}>;toolChoice?:unknown}>,
  rawReplies: [] as Array<{content:unknown[]}>,
  webRuns: [] as string[],
  timeline: [] as string[],
  logs: [] as string[],
  webGate: null as null | {promise:Promise<void>;release:()=>void},
}));

vi.mock('electron', () => ({ app: { isPackaged: true, getPath: () => '/tmp' } }));
vi.mock('../analytics', () => ({ capture: () => {}, captureSurfaceError: () => {}, surfaceErrorClass: () => 'x' }));
vi.mock('./buddyStore', () => ({ readBuddyConfig: async () => ({enabled:true,webLookup:true,sociability:'balanced',advice:'on-request',trivia:true,clips:false,focus:false,pushToTalk:false,selectedProfileId:'generic',profiles:[{id:'generic',title:'Generic',version:'',spoilers:'hints-first',notes:''}]}), writeBuddyConfig: async (_id:string,c:unknown)=>c }));
vi.mock('../paths', () => ({ paths: { memoryDir: () => '/nonexistent/sei-test-memory' } }));
vi.mock('../configStore', () => ({ loadConfig: async () => ({}) }));
vi.mock('../characterStore', () => ({
  getCharacter: async () => ({ name: 'Sui', persona: { expanded: 'Sui persona' }, metadata: {} }),
}));
vi.mock('../chat/sdk', () => ({ CHAT_TIMEOUT_MS: 1000 }));
vi.mock('../llm', () => ({
  activeLlmVision: async () => 'yes',
  buildLlmProvider: async (route:unknown) => { h.routes.push(route); return ({
    kind: 'anthropic',
    model: 'test',
    call: async (req: { messages: Array<{ content: Array<{ type: string; text?: string }> }> }) => {
      h.fullRequests.push(req as typeof h.fullRequests[number]);
      const last = req.messages[req.messages.length - 1];
      const text = last.content.find((b) => b.type === 'text')?.text ?? '';
      const kind = /saying this/.test(text) ? 'user' : 'screen';
      h.calls.push(kind);
      h.requests.push(text);
      h.contents.push(last.content);
      const gate=h.modelGate;h.modelGate=null;if(gate)await gate.promise;
      const raw=h.rawReplies.shift();if(raw)return {...raw,usage:{},stopReason:'end_turn'};
      return { content: [{ type: 'text', text: h.replies.shift() ?? `${kind} line` }], usage: {}, stopReason: 'end_turn' };
    },
  }); },
}));
vi.mock('../chat/chatPrompts', () => ({
  buildSystemBlocks: () => [],
  markMessageCached: () => {},
  REMEMBER_TOOL: { name: 'remember', description: '', input_schema: { type: 'object', properties: {} } },
}));
vi.mock('../chat/chatService', () => ({
  toMessages: () => [],
  isSilenceFiller: (t: string) => t.trim() === '(silence)',
  splitReply: (t: string) => [t],
}));
vi.mock('../chat/noteLeak', () => ({ isNoteLeak: () => false, stripThoughtTags: (t: string) => t }));
vi.mock('../chat/continuity', () => ({ readChatContext: async () => ({ summary: '', history: [] }), foldIfDue: async () => {} }));
vi.mock('../chat/playSummary', () => ({ playSummaryText: () => '' }));
vi.mock('../knowledge/knowledgeStore', () => ({ readKnowledgeForPrompt: async () => '' }));
vi.mock('../../bot/brain/memory/memoryLog.js', () => ({ appendMemory: async () => {}, humanizeMemoryStamps: (t: string) => t }));
vi.mock('../chat/chatStore', () => ({
  appendMessage: async (_id: string, m: { role: string; text: string }) => {
    // Only the player's row is held: that is the await the jolt slipped into.
    if (m.role === 'user' && h.appendGate) await h.appendGate.promise;
    if (m.role === 'companion' && h.companionGate) await h.companionGate.promise;
    h.appended.push(`${m.role}:${m.text}`);
  },
}));
vi.mock('./backseatLog', () => ({
  createBackseatLog: async () => ({ line: (text:string) => h.logs.push(text), close: async () => {} }),
  NULL_BACKSEAT_LOG: { line: () => {}, close: async () => {} },
}));
vi.mock('../../bot/web/webTools.js',async original=>{const actual=await original<typeof import('../../bot/web/webTools.js')>();return {...actual,createWebSession:()=>{
 const refs=new Map();return {refs,beginTurn(){},runTool:async(name:string)=>{h.webRuns.push(name);h.timeline.push(`web:${name}`);const gate=h.webGate;h.webGate=null;if(gate)await gate.promise;if(name==='search')refs.set('a',{url:'https://example.com/wrath',title:'Wrath guide'});return {content:'A source about this exact edition.',is_error:false};}};
}};});

import { buddyDelivery, buddyFocus, buddyGet, buddySet, buddyDiagnostics } from './buddyService';
import { endBackseat, handleTick, initBackseatService, interruptBackseat, startBackseat } from './backseatService';

const CH = 'sui';
let now = 2_000_000;

const flush = async () => {
  for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0));
};

function tick(kind: BackseatTick['kind'], text?: string): Promise<BackseatTickOutcome> {
  return handleTick({
    characterId: CH,
    kind,
    grid: 'data:image/jpeg;base64,AAAA',
    capturedAt: now,
    frameAges: [0],
    ...(text ? { text } : {}),
  });
}

function hold(): void {
  let release!: () => void;
  const promise = new Promise<void>((r) => (release = r));
  h.appendGate = { promise, release };
}

describe('integrated Buddy persistence and cancellation', () => {
 beforeEach(() => {
  vi.useFakeTimers({toFake:['Date']}); now+=100000;vi.setSystemTime(now);
  h.calls=[];h.said=[];h.appended=[];h.speech=[];h.requests=[];h.replies=[];h.contents=[];h.routes=[];h.appendGate=null;h.companionGate=null;h.modelGate=null;h.webGate=null;h.fullRequests=[];h.rawReplies=[];h.webRuns=[];h.timeline=[];h.logs=[];
  initBackseatService({pushChatMessage:(_c,m,speech)=>{if(m.role==='companion'){h.said.push(m.text);h.timeline.push(`said:${m.text}`);h.speech.push({text:m.text,id:speech?.buddy?.turnId??'',ambientCapturedAt:speech?.ambientCapturedAt});}},pushState:()=>{},pushLine:()=>{},requestClip:()=>{},isCallActive:()=>true});
 });
 afterEach(async()=>{h.appendGate?.release();h.companionGate?.release();await endBackseat(CH);vi.useRealTimers();});
 it('strategy routes once to deeper reasoning but trivia stays normal',async()=>{
  await startBackseat(CH,'window:1:0','Game','voice');
  await tick('user','What would be the best quest to do after this?');
  expect(h.routes[0]).toMatchObject({reasoning:'deep'});
  await tick('user','Ask me a trivia question');
  expect(h.routes[1]).toEqual({});
 });
 it('uses the current goal/mode for quick help and does not carry them across profiles',async()=>{
  await startBackseat(CH,'window:1:0','Game','voice');const cfg=await buddyGet(CH);
  await buddySet(CH,{...cfg,profiles:[{...cfg.profiles[0],title:'Game',version:'Edition 1',playMode:'solo-leveling',currentGoal:'Finish the zone',notes:'Finish the zone by inspecting the quest log.'}]});
  await tick('user',"What's next?");expect(h.routes[0]).toMatchObject({reasoning:'deep'});
  expect(h.requests[0]).toContain('NEXT-STEP HELP');expect(h.requests[0]).toContain('Finish the zone');expect(h.requests[0]).toContain('"playMode":"solo-leveling"');
  expect(h.requests[0]).toContain('note line 1');
  expect(h.contents[0].some(b=>b.type==='image')).toBe(true);
  await buddySet(CH,cfg);await tick('user','Compare these choices.');
  expect(h.requests[1]).toContain('CHOICE COMPARISON');expect(h.requests[1]).not.toContain('Finish the zone');
 });
 it('reports model work, queued speech and actual playback separately',async()=>{
  await startBackseat(CH,'window:1:0','Game','voice');let release!:()=>void;
  h.modelGate={promise:new Promise<void>(r=>release=r),release:()=>release()};
  const pending=tick('user','What is my character name?');await flush();
  expect(buddyDiagnostics(CH).activity).toMatchObject({generation:'thinking',audio:'none',images:1});
  release();await pending;expect(buddyDiagnostics(CH).activity).toMatchObject({generation:'complete',audio:'queued'});
  await buddyDelivery(CH,h.speech[0].id,'started');expect(buddyDiagnostics(CH).activity?.audio).toBe('speaking');
  await buddyDelivery(CH,h.speech[0].id,'completed');expect(buddyDiagnostics(CH).activity?.audio).toBe('complete');
 });
 it('does not report an answer finished when only the research lead has played',async()=>{
  await startBackseat(CH,'window:1:0','Game','voice');let release!:()=>void;
  h.webGate={promise:new Promise<void>(r=>release=r),release:()=>release()};
  h.rawReplies.push({content:[{type:'text',text:'Let me check.'},{type:'tool_use',id:'s',name:'search',input:{query:'hunter guide'}}]},
   {content:[{type:'tool_use',id:'v',name:'visit',input:{ref:'a'}}]}, {content:[{type:'text',text:'The source supports this option.'}]});
  const pending=tick('user','Look this up online: hunter guide');await flush();
  await buddyDelivery(CH,h.speech[0].id,'completed');expect(buddyDiagnostics(CH).activity).toMatchObject({generation:'searching',audio:'complete'});
  release();await pending;expect(buddyDiagnostics(CH).activity).toMatchObject({generation:'complete',audio:'queued'});
 });
 it('researches with a spoken lead, read-only tools and actual source metadata',async()=>{
  await startBackseat(CH,'window:1:0','Game','voice');
  h.rawReplies.push(
   {content:[{type:'text',text:'Let me check that.'},{type:'tool_use',id:'s1',name:'search',input:{query:'WoW 3.3.5 hunter solo specialization'}}]},
   {content:[{type:'tool_use',id:'v1',name:'visit',input:{ref:'a'}}]},
   {content:[{type:'text',text:'For that edition and mode, this guide suggests BM.'}]},
  );
  await tick('user','Look this up online: best hunter specialization for solo Wrath');
  expect(h.webRuns).toEqual(['search','visit']);expect(h.said).toEqual(['Let me check that.','For that edition and mode, this guide suggests BM.']);
  expect(h.timeline.indexOf('said:Let me check that.')).toBeLessThan(h.timeline.indexOf('web:search'));
  expect(h.fullRequests[0].tools?.map(t=>t.name)).toEqual(['search','visit']);expect(h.fullRequests[0].toolChoice).toEqual({type:'tool',name:'search'});
  expect(buddyDiagnostics(CH).research).toMatchObject({status:'complete',sources:[{url:'https://example.com/wrath',read:true}]});
  expect(h.logs.join('\n')).not.toContain('WoW 3.3.5 hunter');expect(h.logs.join('\n')).toContain('web-end');
 });
 it('never researches automatically or when web lookup is disabled',async()=>{
  await startBackseat(CH,'window:1:0','Game','voice');
  h.rawReplies.push({content:[{type:'tool_use',id:'s1',name:'search',input:{query:'uninvited'}}]});
  await tick('start');expect(h.fullRequests[0].tools).toEqual([]);expect(h.webRuns).toEqual([]);
  const c=await buddyGet(CH);await buddySet(CH,{...c,webLookup:false});
  await tick('user','Search the web for a guide');expect(h.fullRequests[1].tools).toEqual([]);expect(h.webRuns).toEqual([]);
 });
 it('a newer Buddy question supersedes an older requested answer',async()=>{
  await startBackseat(CH,'window:1:0','Game','voice');let release!:()=>void;
  h.modelGate={promise:new Promise<void>(r=>release=r),release:()=>release()};
  const old=tick('user','old question');await flush();await tick('user','answer this instead');release();expect(await old).toBe('aborted');
  expect(h.calls).toHaveLength(2);expect(h.said).toHaveLength(1);
 });
 it('distinguishes missing images from stopped sharing and records structural delivery evidence',async()=>{
  await startBackseat(CH,'window:1:0','Game','voice');
  await handleTick({characterId:CH,kind:'user',text:'private-example-42',grid:'',capturedAt:now,frameAges:[],captureUnavailable:true});
  expect(h.requests[0]).toContain('active screen-sharing session');expect(h.requests[0]).toContain('No image was attached');
  await buddyDelivery(CH,h.speech[0].id,'completed');const log=h.logs.join('\n');
  expect(log).toContain('model-input');expect(log).toContain('delivery');expect(log).toContain('"images":0');expect(log).not.toContain('private-example-42');
 });
 it('native detail crops reach the model without a low-resolution montage',async()=>{
  await startBackseat(CH,'window:1:0','Game','voice');
  await handleTick({characterId:CH,kind:'user',text:'What weapon am I having?',grid:'data:image/jpeg;base64,MONTAGE',capturedAt:now,frameAges:[],detail:{current:{dataUrl:'data:image/jpeg;base64,OVERVIEW',capturedAt:now,width:2560,height:1440,sourceWidth:3840,sourceHeight:2160,tiles:[{dataUrl:'data:image/jpeg;base64,NATIVE',capturedAt:now,width:2048,height:1152,x:0,y:0}]}}});
  const serialized=JSON.stringify(h.contents[0]);expect(serialized).toContain('NATIVE');expect(serialized).toContain('CURRENT native text crop');expect(serialized).not.toContain('MONTAGE');
 });
 it('includes visual evidence for a character-name question instead of a text-only request',async()=>{
  await startBackseat(CH,'window:1:0','Game','voice');
  await tick('user',"What's my character's name?");
  expect(h.contents[0].some(b=>b.type==='image')).toBe(true);
  expect(buddyDiagnostics(CH).events.some(e=>e.kind==='visual:input=montage,images=1')).toBe(true);
 });
 it.each([
  'All right, do you see my screen, my dude?',
  'Do you see the rogue here?',
  'Do you think I can kill him?',
  "You don't see me in my screen right now?",
  'I mean...',
 ])('keeps available screen evidence for ordinary shared-call speech: %s',async text=>{
  await startBackseat(CH,'window:1:0','Game','voice');await tick('user',text);
  expect(h.contents[0].some(b=>b.type==='image')).toBe(true);
  expect(h.requests[0]).not.toContain('No image was attached');
 });
 it('routes a short tactical follow-up through the configured deeper route',async()=>{
  await startBackseat(CH,'window:1:0','Game','voice');await buddySet(CH,{...await buddyGet(CH),strategyModel:'tactical-model'});
  await tick('user','Do you think I can kill him?');
  expect(h.routes[0]).toEqual({reasoning:'deep',model:'tactical-model'});
 });
 it('keeps player corrections and blocks adversarial level/death replies before speech',async()=>{
  await startBackseat(CH,'window:1:0','Game','voice');
  h.replies.push("On this frame, you're level 61.");await tick('user',"I'm actually level 28. I'm a Druid.");
  expect(h.said.join(' ')).toContain('level 28');expect(h.said.join(' ')).not.toContain('level 61');
  h.replies.push("You're level 33, not 61.");await tick('user','Do you see the opponent?');
  expect(h.said.at(-1)).toContain('level 28');expect(h.logs.join(' ')).toContain('player-level-conflict');
  h.replies.push("You've just died.");await tick('user','Can you comment on the fight?');
  expect(h.said.at(-1)).not.toContain("You've just died");expect(h.logs.join(' ')).toContain('unsupported-death');
  h.replies.push('Got it.');await tick('user',"I'm playing my Hunter now.");
  expect(h.requests.at(-1)).toContain('"playerClass":{"value":"Hunter"');expect(h.requests.at(-1)).not.toContain('"playerLevel":{"value":"28"');
 });
 it('gives personal-choice turns no web tools and remembers only heard opinions',async()=>{
  await startBackseat(CH,'window:1:0','Game','voice');
  h.replies.push('I’d pick Mage because I enjoy control.');await tick('user','Which class would you play?');
  expect(h.fullRequests[0].tools).toEqual([]);expect(h.routes[0]).toEqual({});expect(h.requests[0]).toContain('PERSONAL OPINION');
  await buddyDelivery(CH,h.speech[0].id,'completed');
  await tick('user','What do you think about Druid?');
  expect(h.fullRequests[1].tools).toEqual([]);expect(h.routes[1]).toEqual({});
  expect(h.requests[1]).toContain('YOUR LAST EXPRESSED PREFERENCE');expect(h.requests[1]).toContain('I’d pick Mage');
 });
 it('does not turn a complaint into a screen readout or web research',async()=>{
  await startBackseat(CH,'window:1:0','Game','voice');await tick('user',"You're not talking much, right?");
  expect(h.requests[0]).toContain('CONVERSATION:');expect(h.requests[0]).toContain('not an agreeable status announcer');expect(h.fullRequests[0].tools).toEqual([]);
 });
 it('keeps Standard authoritative for visual and review requests',async()=>{
  await startBackseat(CH,'window:1:0','Game','voice');await buddySet(CH,{...await buddyGet(CH),strategyReasoning:'standard',strategyModel:'tactical-model'});
  await tick('user','What level am I?');await tick('user','Review that fight.');expect(h.routes).toEqual([{},{}]);
 });
 it('cannot transfer an opinion through a delayed completion into a different game',async()=>{
  await startBackseat(CH,'window:1:0','Game','voice');h.replies.push('I’d pick Mage.');await tick('user','Which class would you play?');
  let release!:()=>void;h.companionGate={promise:new Promise<void>(r=>release=r),release:()=>release()};
  const ack=buddyDelivery(CH,h.speech[0].id,'completed');await flush();const cfg=await buddyGet(CH);
  await buddySet(CH,{...cfg,profiles:cfg.profiles.map(p=>({...p,title:'Another game'}))});release();await ack;
  await tick('user','Which class would you play?');expect(h.requests[1]).not.toContain('YOUR LAST EXPRESSED PREFERENCE');
 });
 it('keeps the montage fallback when a requested detail capture returns no images',async()=>{
  await startBackseat(CH,'window:1:0','Game','voice');
  await handleTick({characterId:CH,kind:'user',text:"What's my character's name?",grid:'data:image/jpeg;base64,FALLBACK',capturedAt:now,frameAges:[0],detail:{}});
  expect(JSON.stringify(h.contents[0])).toContain('FALLBACK');
  expect(buddyDiagnostics(CH).events.some(e=>e.kind==='visual:input=montage,images=1')).toBe(true);
 });
 it('text follow-ups omit current, previous and detailed images and game audio',async()=>{
  await startBackseat(CH,'window:1:0','Game','voice');
  await handleTick({characterId:CH,kind:'user',text:'Inspect this item',grid:'data:image/jpeg;base64,OLD',gridSmall:'data:image/jpeg;base64,PREVIOUS',capturedAt:now,frameAges:[0]});
  await handleTick({characterId:CH,kind:'user',text:'Why is that weapon better?',conversationOnly:true,grid:'data:image/jpeg;base64,NEW',capturedAt:now,frameAges:[0],transcript:'GAME AUDIO',detail:{current:{dataUrl:'data:image/jpeg;base64,DETAIL',capturedAt:now,width:100,height:100}}});
  expect(h.contents[1].some(b=>b.type==='image')).toBe(false);
  const text=JSON.stringify(h.contents[1]);expect(text).toContain('TEXT FOLLOW-UP');expect(text).toContain('cannot re-read earlier images');expect(text).not.toContain('GAME AUDIO');expect(text).not.toContain('DETAIL');
 });
 it('uses only selected manual context and scoped references, with per-question spoiler depth',async()=>{
  await startBackseat(CH,'window:1:0','Game','voice');
  const cfg=await buddyGet(CH);
  await buddySet(CH,{...cfg,selectedProfileId:'wow',profiles:[...cfg.profiles,{id:'wow',title:'WoW',version:'3.3.5',playerContext:'Level 22 mage',currentGoal:'Copper mining',notes:'# Mining\nCopper is in the starting zone.\nSource: https://example.com/copper',spoilers:'hints-first'}]});
  await tick('user','Full solution: where can I mine copper?');
  expect(h.requests[0]).toContain('Level 22 mage');expect(h.requests[0]).toContain('USER-ENTERED');expect(h.requests[0]).toContain('this question only');expect(h.requests[0]).toContain('note line 2');expect(h.requests[0]).toContain('not web research');
  await buddySet(CH,{...cfg,profiles:cfg.profiles});
  await tick('user','Where is copper?');expect(h.requests[1]).not.toContain('Level 22 mage');expect(h.requests[1]).not.toContain('https://example.com/copper');
 });
 it('manual interruption while a user history write is held prevents any late generated answer',async()=>{
  await startBackseat(CH,'window:1:0','Game','voice');hold();
  const pending=tick('user','what is this item');await flush();
  interruptBackseat(CH);h.appendGate!.release();await pending;
  expect(h.calls).toHaveLength(0);expect(h.said).toHaveLength(0);
 });
 it('end during a held history write prevents any late output',async()=>{
  await startBackseat(CH,'window:1:0','Game','voice');hold();
  const pending=tick('user','what is this item');await flush();
  await endBackseat(CH);h.appendGate!.release();await pending;
  expect(h.said).toHaveLength(0);expect(h.calls).toHaveLength(0);
 });
 it('generated voice text is not shared history; discarded text never becomes history',async()=>{
  await startBackseat(CH,'window:1:0','Game','voice');await tick('user','hello');
  expect(h.said).toHaveLength(1);expect(h.appended.some(x=>x.startsWith('companion:'))).toBe(false);
  await buddyDelivery(CH,h.speech[0].id,'discarded');
  expect(h.appended.some(x=>x.startsWith('companion:'))).toBe(false);
 });
 it('completed playback records exactly one shared line',async()=>{
  await startBackseat(CH,'window:1:0','Game','voice');await tick('user','hello');
  await buddyDelivery(CH,h.speech[0].id,'started');await buddyDelivery(CH,h.speech[0].id,'completed');await buddyDelivery(CH,h.speech[0].id,'completed');
  expect(h.appended.filter(x=>x.startsWith('companion:'))).toHaveLength(1);
 });
 it('a user question supersedes an automatic provider result that resolves late',async()=>{
  await startBackseat(CH,'window:1:0','Game','voice');
  let release!:()=>void;const promise=new Promise<void>(r=>{release=r;});h.modelGate={promise,release};
  const automatic=tick('start');await flush();
  await tick('user','answer me first');release();await automatic;
  expect(h.calls).toHaveLength(2);expect(h.said).toHaveLength(1);
 });
 it('keeps the checked answer key after an in-character trivia question completes',async()=>{
  await startBackseat(CH,'window:1:0','Game','voice');
  h.replies.push('How many little squares cover a normal chessboard?');
  await tick('user','Ask me a trivia question');
  await buddyDelivery(CH,h.speech[0].id,'completed');
  await tick('user','sixty four');
  expect(h.requests[1]).toContain('answer: 64');
  expect(h.requests[1]).toContain('accepted alternatives');
  expect(h.requests[1]).toContain('Otherwise answer the actual request');
 });
 it('does not treat a discarded trivia question as a shared question',async()=>{
  await startBackseat(CH,'window:1:0','Game','voice');
  h.replies.push('How many little squares cover a normal chessboard?');
  await tick('user','Ask me a trivia question');
  await buddyDelivery(CH,h.speech[0].id,'discarded');
  await tick('user','what should I do next');
  expect(h.requests[1]).not.toContain('previous trivia question');
 });
 it('a focus toggle preserves an already requested answer and its delivery record',async()=>{
  await startBackseat(CH,'window:1:0','Game','voice');
  let release!:()=>void;const promise=new Promise<void>(r=>{release=r;});h.modelGate={promise,release};
  const requested=tick('user','explain this item');await flush();
  await buddyFocus(CH,true);release();await requested;
  expect(h.said).toHaveLength(1);
  await buddyFocus(CH,false);
  await buddyDelivery(CH,h.speech[0].id,'completed');
  expect(h.appended.filter(x=>x.startsWith('companion:'))).toHaveLength(1);
 });
 it('focus and resume commands preserve the engaged topic',async()=>{
  await startBackseat(CH,'window:1:0','Game','voice');
  await tick('user','I would love to experience my first adventure again');
  await tick('user','focus');await tick('user',"Let's chat");
  expect(h.requests[1]).toContain('Current engaged conversation (preserve across scene changes): I would love to experience my first adventure again');
 });
 it('direct questions bypass focus without admitting automatic work',async()=>{
  await startBackseat(CH,'window:1:0','Game','voice');await tick('user','hello');
  await buddyDelivery(CH,h.speech[0].id,'completed');
  await buddyFocus(CH,true);now+=200000;vi.setSystemTime(now);
  expect(await tick('idle')).toBe('dropped');
  await tick('user','answer during focus');expect(h.said).toHaveLength(2);
 });
});
