/** Full local journey. Production capture, preload, main, ChatGPT wire and audio
 * queue; synthetic media/STT/TTS and a loopback Responses server. No account use. */
import { createServer as createHttpServer } from 'node:http';
import { mkdir, mkdtemp, readdir, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { _electron } from 'playwright';

const root = process.cwd();
const gpu = process.argv.includes('--qwen');
const dir = await mkdtemp(path.join(tmpdir(), 'buddy-e2e-'));
const requests = [];
const responses = [];
let app, vite, endpoint;
const reportPath = process.argv.includes('--output') ? process.argv[process.argv.indexOf('--output') + 1] : path.join(dir, 'report.json');
const report = { passed: false, checks: [], synthetic: true, externalInferenceRequests: 0 };
const check = name => { report.checks.push(name); console.log('PASS', name); };
const mockModules = {
  '/lib/voice/modelPrefetch.ts': 'export const isVoiceModelReady=async()=>true, prefetchInProgress=()=>false, prefetchPct=()=>0, prefetchVoiceModel=async()=>{};',
  '/lib/voice/dictation.ts': `export const burstLanguageFor=()=> 'en';export const cloudPassText=r=>r.text;export async function createDictation(options){window.__e2eMic=options;options.onMicReady?.();return {setMuted(v){window.__e2eMuted=v},setHold(){},armBargeGrace(){},speechActive(){return false},stop(){window.__e2eMic=null}};}`,
  '/lib/voice/callTones.ts': `export const startRingtone=()=>()=>{};export const startAmbience=()=>()=>{};export const playConnectedChime=()=>{};export const playHangupChime=()=>{};export const playMuteClick=()=>{};`,
  '/lib/backseat/sttStream.ts': `export const createSttStream=()=>({push(){},tickTranscript:async()=>undefined,textAround:()=>'',judgedThrough:()=>Date.now(),stop(){}});`,
};
try {
  endpoint = createHttpServer(async (req, res) => {
    const chunks = []; for await (const chunk of req) chunks.push(chunk);
    const body = JSON.parse(Buffer.concat(chunks).toString());
    const record = { body, aborted: false }; requests.push(record);
    req.on('aborted', () => { record.aborted = true; });
    res.on('close', () => { if (!res.writableEnded) record.aborted = true; });
    const response = responses.shift() ?? { text: 'I can see the synthetic opponent. Keep your escape ready.' };
    if (response.fail) { res.writeHead(503); res.end('synthetic failure'); return; }
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
    const event = value => res.write(`data: ${JSON.stringify(value)}\n\n`);
    event({ type: 'response.created', response: { id: 'synthetic-' + requests.length } });
    if (response.hold) { record.release = () => { event({ type: 'response.output_text.delta', delta: response.text }); event({ type: 'response.completed', response: { status: 'completed', usage: {} } }); res.end(); }; return; }
    const parts = response.text.match(/.{1,22}(?:\s|$)|.+$/g) ?? [response.text];
    for (const delta of parts) { if (res.destroyed) return; event({ type: 'response.output_text.delta', delta }); await new Promise(r => setTimeout(r, 12)); }
    event({ type: 'response.completed', response: { status: 'completed', usage: { input_tokens: 20, output_tokens: 15 } } }); res.end();
  });
  await new Promise(resolve => endpoint.listen(0, '127.0.0.1', resolve));
  vite = await createServer({ configFile: false, root: path.join(root, 'src/renderer'), logLevel: 'error',
    resolve: { alias: { '@shared': path.join(root, 'src/shared') } },
    optimizeDeps: { noDiscovery: true, entries: [], include: ['react', 'react-dom/client', 'zustand', 'zustand/react'] },
    plugins: [{ name: 'buddy-e2e-devices', enforce: 'pre', load(id) { const key = Object.keys(mockModules).find(k => id.replaceAll('\\', '/').endsWith(k)); return key ? mockModules[key] : null; },
      configureServer(server) { server.middlewares.use('/__buddy_e2e', async (_req, res) => { res.setHeader('Content-Type', 'text/html'); res.end(await server.transformIndexHtml('/__buddy_e2e', `<html><head><link rel="stylesheet" href="/src/styles/tokens.css"></head><body style="font-family:system-ui;background:#eef1f6"><div id="root"></div><script type="module" src="/@fs/${path.join(root, 'scripts/buddy-e2e-renderer.tsx').replaceAll('\\', '/')}"></script></body></html>`)); }); },
    }, react()], server: { host: '127.0.0.1', port: 0, fs: { allow: [root] } },
  });
  await vite.listen();
  const preloadPath = path.join(dir, 'preload.cjs');
  await build({ entryPoints: ['src/preload/index.ts'], outfile: preloadPath, bundle: true, platform: 'node', format: 'cjs', external: ['electron'], target: 'node22', logLevel: 'error' });
  const main = path.join(dir, 'main.cjs');
  const logFile=path.join(dir,'Client.txt');
  const zoneEvent=zone=>'2026/12/13 09:00:00 12345 abc123 [DEBUG Client '+process.pid+'] Generating level 10 area "'+zone+'" with seed 123456\r\n';
  await writeFile(logFile,zoneEvent('G1_11'));
  await build({ entryPoints: ['scripts/buddy-e2e-main.ts'], outfile: main, bundle: true, platform: 'node', format: 'cjs', packages: 'external', external: ['electron'], target: 'node22', logLevel: 'error',
    define: { 'import.meta.env': '{}' }, // Mirror the production build without account overrides.
    banner: { js: `module.paths.unshift(${JSON.stringify(path.join(root, 'node_modules'))});process.on('uncaughtException',error=>{console.error(error);process.exit(1)});` },
    plugins: [{ name: 'local-chatgpt-provider', setup(b) {
      b.onLoad({filter:/poe2Inspection\.ts$/},()=>({contents:`export const inspectPoeWindow=async()=>{const dataUrl=globalThis.__poeImage; if(!dataUrl)throw Error('Unexpected image request');delete globalThis.__poeImage;return {frozen:true,dataUrl,width:320,height:200,capturedAt:Date.now()}};export const runningPoeClient=async()=>({file:${JSON.stringify(logFile)},pid:${process.pid},started:'2026/12/13 08:00:00'});`,loader:'js'}));
      b.onResolve({ filter: /llm$/ }, args => path.resolve(path.dirname(args.importer), args.path) === path.join(root, 'src/main/llm') ? { path: 'e2e-llm', namespace: 'e2e' } : undefined);
      b.onLoad({ filter: /^e2e-llm$/, namespace: 'e2e' }, () => ({ contents: `export const activeLlmVision=async()=> 'yes';export const buildLlmProvider=async options=>globalThis.__buddyE2eCreateProvider(options);export const providerTimeoutMs=(_provider,ms)=>ms;export const resolveChatgptModel=async()=>({model:'gpt-e2e',vision:'yes',reasoningEffort:'low'});`, loader: 'js' }));
      b.onResolve({ filter: /(?:lazyAnalytics|analytics)$/ }, args => args.importer.includes(path.join('src', 'main')) ? { path: 'e2e-analytics', namespace: 'e2e' } : undefined);
      b.onLoad({ filter: /^e2e-analytics$/, namespace: 'e2e' }, () => ({ contents: `export const capture=()=>{};export const captureSurfaceError=()=>{};export const surfaceErrorClass=()=> 'synthetic';export const getAnalyticsOptOut=()=>true;export const setAnalyticsOptOut=async()=>{};export const loadAnalytics=async()=>({capture,captureSurfaceError,surfaceErrorClass});`, loader: 'js' }));
    } }],
  });
  app = await _electron.launch({ executablePath: path.join(root, 'node_modules/electron/dist/electron.exe'), args: [main], timeout: 30000,
    env: { ...process.env, SEI_BUDDY_QWEN:gpu?'1':'0', ELECTRON_RUN_AS_NODE: undefined, NODE_PATH: path.join(root, 'node_modules'), SEI_E2E_ARGS: JSON.stringify({ dir, rendererUrl: vite.resolvedUrls.local[0] + '__buddy_e2e', preloadPath, endpoint: `http://127.0.0.1:${endpoint.address().port}/responses`, characterId: '00000000-0000-4000-8000-000000000001' }) },
  });
  app.process().stderr.on('data', data => process.stderr.write(data));
  app.process().stdout.on('data', data => process.stdout.write(data));
  const page = await app.firstWindow();
  page.setDefaultTimeout(15000);
  page.on('pageerror', error => console.error('renderer:', error.message));
  page.on('console', message => { if (/\[sei|\[buddy/.test(message.text())) console.log('renderer:', message.text()); });
  await page.waitForFunction(() => window.e2e?.ready);
  const fixtureImage = process.argv.includes('--fixture-image') ? process.argv[process.argv.indexOf('--fixture-image') + 1] : undefined;
  if (fixtureImage) await writeFile(fixtureImage, Buffer.from((await page.evaluate(() => window.e2e.image())).split(',')[1], 'base64'));
  await page.getByRole('button', { name: 'Start call', exact: true }).click();
  await page.waitForFunction(() => window.e2e.voice.getState().status === 'live', { timeout: 20000 });
  await page.getByRole('button', { name: 'Share fixture', exact: true }).click();
  await page.waitForFunction(() => window.e2e.backseat.getState().sharingFor !== null);
  check('call and sharing start through real preload IPC');
  const mainReport = () => app.evaluate(() => globalThis.__buddyE2eReport);
  const waitFor = async predicate => { const until = Date.now() + 15000; while (Date.now() < until) { if (await predicate()) return; await new Promise(r => setTimeout(r, 40)); } throw new Error('Journey condition timed out'); };
  const before = requests.length;
  await page.evaluate(() => window.e2e.recognize('Do you see the rogue here?'));
  await waitFor(() => requests.length > before);
  await waitFor(async () => (await mainReport()).deliveries.some(d => d.state === 'completed'));
  const first = requests[before].body;
  assert.match(JSON.stringify(first), /input_image/);
  assert.ok((await mainReport()).tts.some(t => JSON.stringify(t).includes('synthetic opponent')));
  check('recognized speech carries real captured images through ChatGPT SSE to completed audio');
  const waitForSpoken = async text => waitFor(async () => {
    const r = await mainReport();
    const row = r.pushes.find(p => p.args[0]?.message?.text?.includes(text));
    const part = row?.args[0]?.speech?.buddy?.turnId;
    return part && r.deliveries.some(d => d.turnId === part && d.state === 'completed');
  });
  await page.getByRole('button', {name:'Use WoW 3.3.5 pack',exact:true}).click();
  await page.waitForFunction(() => {
    const e=window.e2e,c=e.buddy.getState().configs[e.id];return c.profiles.find(p=>p.id===c.selectedProfileId)?.version==='3.3.5a (build 12340)';
  });
  responses.push({text:'I will remember your Hunter level.'});
  await page.evaluate(() => window.e2e.request("I'm a Hunter. I'm level 22.", {conversationOnly:true}));
  // An answer beginning during split speech intentionally clears the unfinished question.
  await waitForSpoken('remember your Hunter level');
  responses.push({hold:true,text:'The incomplete question must not be spoken.'});
  const splitAt=requests.length;
  await page.evaluate(() => window.e2e.recognize('do you think I should use what spell should I use to'));
  await waitFor(() => requests.length>splitAt);
  responses.push({text:"Concussive Shot can slow the enemy if you have learned it. Check that it is ready before using it."});
  await page.evaluate(() => window.e2e.recognize('to slow him down and playing on the red-red of the Leech King.'));
  await waitFor(() => requests.length>splitAt+1);
  await waitForSpoken('Concussive Shot can slow');
  const splitBody=JSON.stringify(requests[splitAt+1].body);
  assert.match(splitBody,/what spell should I use to slow him down/);
  assert.match(splitBody,/red-red of the Leech King/);
  assert.equal(requests[splitAt+1].body.model,'gpt-e2e-deep');
  assert.ok((splitBody.match(/input_image/g)??[]).length>=5);
  assert.match(splitBody,/LOCAL KNOWLEDGE/);assert.match(splitBody,/Concussive Shot/);
  await waitFor(()=>requests[splitAt].aborted);
  requests[splitAt].release?.();
  assert.ok(!(await mainReport()).tts.some(t=>t.text.includes('incomplete question')));
  check('split speech keeps the full advice question, detailed capture and local WoW facts through completed playback');
  responses.push({text:'Steady Shot requires level 50 in this baseline, so do not use it at level 22.'});
  await page.evaluate(()=>window.e2e.request('Can I use Steady Shot at my level?'));
  await waitForSpoken('Steady Shot requires level 50');
  const lockedSpell=JSON.stringify(requests.at(-1).body);
  assert.match(lockedSpell,/ineligible-warning/);assert.match(lockedSpell,/above the confirmed level 22/);
  check('spell prerequisites reach the real provider request and do not masquerade as learned or ready abilities');
  responses.push({text:'Tell me about the final pull and your escape options.'});
  await page.evaluate(()=>window.e2e.request('I died because I could not escape.'));
  responses.push({text:"I can't tell why you died from this sampled view. Tell me the sequence of the final pull so we can review the decision."});
  await page.evaluate(()=>window.e2e.request('What should I have done better if you think to not die here?'));
  await waitForSpoken("I can't tell why you died");
  assert.ok((JSON.stringify(requests.at(-1).body).match(/input_image/g)??[]).length>=2);
  responses.push({text:"You're dead now."});
  await page.evaluate(()=>window.e2e.request('Read my current weapon.'));
  await waitForSpoken("I can't establish a death");
  check('retrospective death review is spoken while a new unsupported current-death claim remains guarded');
  await page.getByRole('button',{name:'Use MW4 DMZ pack',exact:true}).click();
  await page.waitForFunction(()=>{
    const e=window.e2e,c=e.buddy.getState().configs[e.id];return c.profiles.find(p=>p.id===c.selectedProfileId)?.title==='Call of Duty: Modern Warfare 4 DMZ';
  });
  responses.push({text:'Check the current extraction route before risking another objective.'});
  await page.evaluate(()=>window.e2e.request('Should I extract with my loot or push another objective?'));
  await waitForSpoken('Check the current extraction route');
  const codBody=JSON.stringify(requests.at(-1).body);
  assert.match(codBody,/LOCAL KNOWLEDGE: Modern Warfare 4 DMZ/);
  assert.doesNotMatch(codBody,/\[wow-|\[ac-trainers\]|\[ac-spells\]/);
  const codPrompt=requests.at(-1).body.input.at(-1).content.filter(block=>block.type==='input_text').map(block=>block.text).join('\n');
  assert.doesNotMatch(codPrompt,/"playerClass":/);
  await page.getByRole('combobox',{name:'Pinned game profile',exact:true}).selectOption('fixture');
  await page.waitForFunction(()=>window.e2e.buddy.getState().configs[window.e2e.id].selectedProfileId==='fixture');
  await page.evaluate(()=>window.e2e.request('Should I extract with my loot?'));
  assert.doesNotMatch(JSON.stringify(requests.at(-1).body),/LOCAL KNOWLEDGE:/);
  check('pack presets persist through IPC, switching games clears character facts and generic games receive no unrelated pack');
  await page.getByRole('textbox', { name: 'Corrected question', exact: true }).fill('Which sword am I using?');
  const correctionAt=requests.length;
  await page.getByRole('button', { name: 'Send correction', exact: true }).click();
  await waitFor(() => requests.length > correctionAt);
  assert.match(JSON.stringify(requests[correctionAt].body), /Which sword am I using/);
  check('editable transcription correction reaches the same live turn pipeline');
  await page.getByRole('button', { name: 'Navigate away', exact: true }).click();
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('buddy:shortcut', 'focus'));
  await page.waitForFunction(() => window.e2e.buddy.getState().configs[window.e2e.id]?.focus === true);
  await page.evaluate(async () => { const e = window.e2e, c = e.buddy.getState().configs[e.id]; await e.buddy.getState().save(e.id, { ...c, pushToTalk: true }); });
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('buddy:shortcut', 'talk'));
  await page.waitForFunction(() => window.e2e.buddy.getState().pttHeld === true);
  check('focus and push-to-talk survive navigation away from call controls');
  await page.evaluate(() => window.e2e.request('Explain the choice without another screenshot.', { conversationOnly: true }));
  assert.doesNotMatch(JSON.stringify(requests.at(-1).body), /input_image/);
  check('explicit conversation-only follow-up sends no screen imagery');
  await page.evaluate(() => window.e2e.request('What just happened in that fight?'));
  assert.ok((JSON.stringify(requests.at(-1).body).match(/input_image/g) ?? []).length >= 2);
  check('retrospective question preserves timeline evidence alongside current imagery');
  responses.push({ hold: true, text: 'Obsolete advice must never be heard.' });
  const heldAt = requests.length;
  const heldTurn = page.evaluate(() => window.e2e.request('Wait for the next move.')).catch(e => String(e));
  await waitFor(() => requests.length > heldAt);
  await page.evaluate(() => window.e2e.voice.getState().interrupt());
  await waitFor(() => requests[heldAt].aborted);
  await heldTurn;
  requests[heldAt].release?.();
  assert.ok(!(await mainReport()).tts.some(t => JSON.stringify(t).includes('Obsolete advice')));
  check('interruption cancels the active response body and prevents obsolete speech');
  responses.push({ hold: true, text: 'Old profile advice must never be heard.' });
  const oldProfileAt = requests.length;
  const oldProfileTurn = page.evaluate(() => window.e2e.request('Review this under my current game profile.')).catch(e => String(e));
  await waitFor(() => requests.length > oldProfileAt);
  await page.evaluate(async () => { const e = window.e2e, c = e.buddy.getState().configs[e.id]; await e.buddy.getState().save(e.id, { ...c, profiles: c.profiles.map(p => ({ ...p, version: 'changed during request' })) }); });
  await waitFor(() => requests[oldProfileAt].aborted);
  await oldProfileTurn;
  requests[oldProfileAt].release?.();
  assert.ok(!(await mainReport()).tts.some(t => JSON.stringify(t).includes('Old profile advice')));
  check('same-ID profile edits invalidate in-flight model work across IPC');
  responses.push({ fail: true });
  await assert.rejects(page.evaluate(() => window.e2e.request('Exercise one synthetic service failure.')));
  const failedCount = requests.length;
  await new Promise(r => setTimeout(r, 250));
  assert.equal(requests.length, failedCount);
  check('failed explicit turn surfaces failure with no automatic retry');
  await page.getByRole('button', { name: 'Stop sharing', exact: true }).click();
  await page.waitForFunction(() => window.e2e.backseat.getState().sharingFor === null);
  assert.equal(await page.evaluate(() => window.e2e.capture()), null);
  assert.ok((await page.evaluate(() => window.e2e.mediaState())).every(state => state === 'ended'));
  await page.getByRole('button',{name:'Return to call',exact:true}).click();
  const streamCount=await page.evaluate(()=>window.e2e.mediaState().length);
  await page.getByRole('button',{name:'PoE 2 · Ice Shot / Snipe Ranger',exact:true}).click();
  const trackZone=page.getByRole('checkbox',{name:/Track my zone automatically/});
  assert.equal(await trackZone.isChecked(),true);
  await page.getByRole('button',{name:'Start PoE 2',exact:true}).click();
  await page.waitForFunction(()=>!!window.e2e.backseat.getState().poeSession);
  assert.equal(await page.evaluate(()=>window.e2e.capture()),null);
  await page.getByText('Act 1 · Hunting Grounds',{exact:false}).first().waitFor({timeout:8000});
  await writeFile(logFile,zoneEvent('G1_13_1'),{flag:'a'});
  await page.getByText('Act 1 · Ogham Farmlands',{exact:false}).first().waitFor({timeout:8000});
  check('PoE session reads current zone at startup and follows a new area without a screenshot');
  await page.getByText('Import and compare · Path of Building 2',{exact:true}).click();
  const xml='<PathOfBuilding2><Build className="Ranger" level="26" mainSocketGroup="1"><PlayerStat stat="Life" value="900"/></Build><Skills activeSkillSet="2"><SkillSet id="1"><Skill><Gem nameSpec="Decoy"/></Skill></SkillSet><SkillSet id="2"><Skill><Gem nameSpec="Lightning Arrow" level="7"/></Skill></SkillSet></Skills><Items activeItemSet="1"><Item id="2">Test Bow</Item><ItemSet id="1"><Slot name="Weapon 1" itemId="2"/></ItemSet></Items><Tree activeSpec="1"><Spec nodes="30,3987" treeVersion="1_0"/></Tree></PathOfBuilding2>';
  const {deflateSync}=await import('node:zlib');
  await page.getByPlaceholder('PoB 2 code or XML').fill(deflateSync(xml).toString('base64url'));
  await page.getByRole('button',{name:'Import code',exact:true}).click();
  await page.getByText('Baseline',{exact:true}).waitFor();
  await page.getByLabel('Import role').selectOption('candidate');
  await page.getByPlaceholder('PoB 2 code or XML').fill(xml.replace('900','810'));
  await page.getByRole('button',{name:'Import code',exact:true}).click();
  await page.getByRole('cell',{name:'-90',exact:true}).waitFor();
  responses.push({text:'Keep your lightning setup until the ice package is ready.'});
  const poeAt=requests.length;
  await page.evaluate(()=>window.e2e.recognize('Does this support work with my main skill?'));
  await waitForSpoken('Keep your lightning setup');
  assert.ok((await mainReport()).windowsClips.some(text => text.includes('Keep your lightning setup')));
  const poe=JSON.stringify(requests[poeAt].body);
  assert.match(poe,/reportedZone.{1,12}Ogham Farmlands/);
  assert.doesNotMatch(poe,/Client\.txt|with seed 123456/);
  assert.match(poe,/Lightning Arrow 7/);
  assert.match(poe,/Test Bow/);
  assert.match(poe,/Gathering Winds/);
  assert.match(poe,/GuyThatDies/);
  assert.match(poe,/tier 5/);
  assert.doesNotMatch(poe,/Decoy|input_image|Steady Shot/);
  assert.equal(requests[poeAt].body.model,'gpt-e2e-deep');
  assert.equal(await page.evaluate(()=>window.e2e.mediaState().length),streamCount);
  check('PoE voice, real compressed and XML imports, comparison and Ranger context without a capture stream');
  const journalAt=requests.length;
  const gpuStatus=()=>page.evaluate(()=>window.sei.buddyVoiceStatus());
  if(gpu) {
    const deadline=Date.now()+125000;
    while ((await gpuStatus()).state==='warming' && Date.now()<deadline) await new Promise(resolve=>setTimeout(resolve,500));
    assert.equal((await gpuStatus()).state,'ready');
  }
  await page.evaluate(()=>window.e2e.recognize('Where am I?'));
  await waitForSpoken('Last zone detected');
  if(gpu) {
    const state=await gpuStatus();
    assert.ok(state.clips>0 && state.audioSeconds>0.5);
    const {first,playing,finished,packets}=(await mainReport()).gpu;
    console.log({first,playing,finished,packets});
    assert.ok(packets>1 && first>0 && playing>=first && playing<finished);
    check('Local GPU speech began before generation finished and played to completion in the muted PoE call');
  }
  const reply=page.locator('.poe-assistant .poe-tip').filter({hasText:'Latest reply'}).locator('p');
  assert.equal(await reply.textContent(),'Last zone detected, Ogham Farmlands, Act 1.');
  assert.equal(requests.length,journalAt);
  check('Spoken location check uses live zone without a model request and keeps the previous answer separate');
  await page.evaluate(()=>window.e2e.recognize('What should I do next?'));
  await waitForSpoken('Find the lute');
  // The confirmation cue arms only once all spoken parts were heard.
  await waitForSpoken('Ogham Village is the next stop');
  await page.evaluate(()=>window.e2e.recognize('Yeah, I already got that one.'));
  await waitForSpoken('Reward confirmed');
  await page.getByText('Campaign rewards · 1/28 confirmed',{exact:true}).waitFor();
  assert.equal(requests.length,journalAt);
  check('Local guidance and a spoken confirmation update the Ranger without a model or image');
  await page.evaluate(()=>window.e2e.recognize('Note dans mon journal, garder le prochain arc.'));
  await waitForSpoken('Ajouté au journal');
  assert.equal(requests.length,journalAt);
  await page.getByRole('button',{name:'End PoE 2 session',exact:true}).click();
  await page.waitForFunction(()=>window.e2e.backseat.getState().sharingFor===null);
  await page.evaluate(async()=>{const e=window.e2e;await e.buddy.getState().load(e.id);});
  await page.waitForFunction(()=>{const e=window.e2e,c=e.buddy.getState().configs[e.id];return c.profiles.find(p=>p.id===c.selectedProfileId)?.poe2?.journal.includes('garder le prochain arc');});
  check('French journal dictation persists on the selected character without a model request');

  const logs=path.join(dir,'profile','logs'),debug=path.join(dir,'profile','backseat-debug');
  await mkdir(logs,{recursive:true});
  await mkdir(debug,{recursive:true});
  const fixtureId=await page.evaluate(()=>window.e2e.id);
  await writeFile(path.join(logs,'backseat-'+fixtureId+'-2026-12-01T10-00-00-100Z.log'),'[10:00:00.100] [backseat] Buddy session\n');
  await writeFile(path.join(debug,'grid-idle-latest.jpg'),'synthetic grid');
  await writeFile(path.join(logs,'unrelated.log'),'keep');
  await writeFile(logFile,zoneEvent('G1_town'),{flag:'a'});
  await page.getByRole('button',{name:'Start PoE 2',exact:true}).click();
  await page.getByText('Act 1 · Clearfell Encampment',{exact:false}).first().waitFor({timeout:8000});
  await page.getByText('Campaign rewards · 1/28 confirmed',{exact:true}).waitFor();
  await page.evaluate(()=>window.e2e.recognize('Undo lute.'));
  await waitForSpoken('Back on your checklist');
  await page.getByText('Campaign rewards · 0/28 confirmed',{exact:true}).waitFor();
  await page.getByText('Last field visit · Ogham Farmlands',{exact:false}).first().waitFor({timeout:8000});
  assert.deepEqual((await readdir(logs)).filter(n=>n.startsWith('backseat-')),[]);
  assert.equal(await readFile(path.join(logs,'unrelated.log'),'utf8'),'keep');
  assert.deepEqual(await readdir(debug),[]);
  const buddyDir=path.join(dir,'profile','profiles','local','buddy');
  const checkpoints=(await readdir(buddyDir)).filter(n=>n.endsWith('.last-zone.json'));
  assert.equal(checkpoints.length,1);
  const readCheckpoint=async()=>JSON.parse(await readFile(path.join(buddyDir,checkpoints[0]),'utf8'));
  const saved=await readCheckpoint();
  assert.equal(saved.zone,'Ogham Farmlands');
  await writeFile(logFile,zoneEvent('G1_13_1'),{flag:'a'});
  await page.getByText('Act 1 · Ogham Farmlands',{exact:false}).first().waitFor({timeout:8000});
  assert.ok((await readCheckpoint()).seenAt>saved.seenAt,'Returning from town refreshes the checkpoint time');
  assert.equal(await page.evaluate(()=>{const e=window.e2e,c=e.buddy.getState().configs[e.id],p=c.profiles.find(p=>p.id===c.selectedProfileId).poe2;return p.journal.includes('garder le prochain arc')&&p.current.stats.Life===900&&p.candidate.stats.Life===810;}),true);
  assert.equal(requests.length,journalAt);
  const picture=await page.evaluate(()=>{
    const canvas=document.createElement('canvas');
    canvas.width=320;canvas.height=200;
    canvas.getContext('2d').fillText('Synthetic armour comparison',30,100);
    return canvas.toDataURL('image/jpeg');
  });
  await app.evaluate((_,image)=>{globalThis.__poeImage=image;},picture);
  responses.push({text:'The synthetic armour is worth keeping.'});
  await page.evaluate(()=>window.e2e.recognize('Buddy, can you please look at my screen and compare these armours?'));
  await waitForSpoken('synthetic armour is worth keeping');
  const inspected=JSON.stringify(requests[journalAt].body);
  assert.ok(inspected.includes(picture.split(',')[1]));
  assert.ok(inspected.includes('compare these armours'));
  await page.getByText('One image attached to the last question',{exact:true}).first().waitFor();
  await page.evaluate(()=>window.e2e.recognize('You can see our screen.'));
  await waitForSpoken('No image attached');
  assert.equal(requests.length,journalAt+1);
  check('PoE voice command attaches one synthetic image with the question and a visibility check stays local');
  await page.getByRole('button',{name:'End PoE 2 session',exact:true}).click();
  check('Next session removes old diagnostics, restores one field checkpoint in town and preserves journal and imports');
  await page.waitForFunction(()=>window.e2e.backseat.getState().sharingFor===null);
  await page.getByRole('button', { name: 'End call', exact: true }).click();
  await page.waitForFunction(() => window.e2e.voice.getState().status === 'idle');
  check('share and call teardown release capture and reject further visual work');
  await app.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows()[0].setContentSize(1160,660));
  // Start the picker with an existing Ranger and the default generic profile.
  await page.evaluate(async () => {
    const e=window.e2e, state=e.buddy.getState(), c=state.configs[e.id];
    await state.save(e.id,{...c, pushToTalk:false, profiles:[
      {id:'generic',title:'Generic / unfamiliar game',version:'',spoilers:'hints-first',notes:''},
      ...c.profiles.filter(p=>p.poe2),
    ]});
    e.showGames();
  });
  const play = page.getByRole('button',{name:/Start call · Path of Exile 2/});
  const preview = async name => {
    if (!process.argv.includes('--game-preview')) return;
    await app.evaluate(async ({BrowserWindow}) => {
      const wc=BrowserWindow.getAllWindows()[0].webContents;
      await wc.capturePage(undefined,{stayHidden:true});
      wc.invalidate();
    });
    await page.waitForTimeout(1200);
    const png = await app.evaluate(async ({BrowserWindow}) =>
      (await BrowserWindow.getAllWindows()[0].webContents.capturePage(undefined,{stayHidden:true})).toPNG().toString('base64'));
    await writeFile(path.join(root,'..',name+'.png'),Buffer.from(png,'base64'));
  };
  await play.waitFor();
  if(gpu) {
    await page.getByText('GPU ready',{exact:true}).waitFor();
    assert.equal(await page.getByRole('combobox',{name:'Local voice'}).inputValue(), (await gpuStatus()).speaker);
  }
  await preview('Buddy-games');
  await play.click();
  await page.waitForFunction(()=>window.e2e.voice.getState().status==='live' && !!window.e2e.backseat.getState().poeSession);
  await page.getByText('Location · Act 1 · Ogham Farmlands').waitFor({timeout:8000});
  assert.equal(await page.evaluate(()=>!!window.e2e.backseat.getState().stream),false);
  await preview('Buddy-call');
  await app.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows()[0].setContentSize(980,500));
  await page.waitForFunction(()=>window.innerHeight<=500);
  const review = await page.getByRole('button',{name:'Review build',exact:true}).boundingBox();
  const bar = await page.locator('.buddy-call footer').boundingBox();
  assert.ok(review && bar && review.y + review.height <= bar.y, 'Quick actions fit above the call bar');
  await preview('Buddy-compact');
  const list=page.locator('.poe-campaign');
  await list.locator('summary').first().click();
  await list.getByText('Act 4 · 0/8',{exact:true}).click();
  await list.getByLabel('Reward taken for Tawhoa').selectOption('1');
  await list.getByText('Act 4 · 1/8',{exact:true}).waitFor();
  await list.getByText('League challenges · optional',{exact:true}).click();
  await list.getByLabel('Challenges completed').selectOption('3');
  await list.getByText('Next Lordsworn piece at 4/8.',{exact:true}).waitFor();
  await list.locator('summary').first().click();
  check('Campaign folds away and saves a tattoo choice independently from optional league progress');
  const options=page.getByText('Reminders and session settings',{exact:true});
  await options.click();
  const inspection=page.getByRole('checkbox',{name:/Inspect PoE 2 by voice/});
  assert.equal(await inspection.isChecked(),true);
  await inspection.uncheck();
  await page.waitForFunction(()=>{const e=window.e2e,c=e.buddy.getState().configs[e.id];return c.profiles.find(p=>p.id===c.selectedProfileId)?.poe2?.voiceInspect===false;});
  await inspection.check();
  await page.waitForFunction(()=>{const e=window.e2e,c=e.buddy.getState().configs[e.id];return c.profiles.find(p=>p.id===c.selectedProfileId)?.poe2?.voiceInspect;});
  await options.click();
  const progress=page.getByText('Ranger progress and loot',{exact:true});
  await progress.click();
  await page.getByLabel('Freezing Mark availability').selectOption('false');
  await page.waitForFunction(()=>{const e=window.e2e,c=e.buddy.getState().configs[e.id];return c.profiles.find(p=>p.id===c.selectedProfileId)?.poe2?.progress?.gems['Freezing Mark']===false;});
  await page.getByLabel('Freezing Mark availability').selectOption('');
  await progress.click();
  check('Voice inspection defaults on and can be disabled. Ranger gem availability can be set and cleared');
  assert.equal(await page.getByLabel('Session journal').isVisible(),false);
  await page.getByText('Character, journal and build imports').click();
  assert.match(await page.getByLabel('Session journal').inputValue(),/garder le prochain arc/);
  await page.getByRole('button',{name:'Advanced',exact:true}).click();
  await page.getByRole('button',{name:'Back to call',exact:true}).click();
  await page.getByRole('button',{name:'Leave call',exact:true}).click();
  await play.waitFor();
  await page.waitForFunction(()=>window.e2e.voice.getState().status==='idle' && !window.e2e.backseat.getState().sharingFor);
  check('Game picker opens a single manual PoE call, keeps the journal and returns to games on hangup');
  await page.getByRole('button',{name:/Start call · World of Warcraft/}).first().click();
  await page.waitForFunction(()=>window.e2e.voice.getState().status==='live');
  assert.equal(await page.evaluate(()=>!!window.e2e.backseat.getState().sharingFor),false);
  assert.equal(await page.evaluate(()=>{const e=window.e2e,c=e.buddy.getState().configs[e.id];return c.profiles.find(p=>p.id===c.selectedProfileId)?.title;}),'World of Warcraft');
  await page.getByRole('button',{name:'Leave call',exact:true}).click();
  await play.waitFor();
  check('Another game starts voice only and leaves sharing off');
  await page.evaluate(() => window.e2e.stopDevices());
  report.main = await mainReport();
  assert.deepEqual(report.main.errors, []);
  assert.deepEqual(report.main.ipcErrors, []);
  report.requests = requests.map(({ body, aborted }) => ({ model: body.model, images: (JSON.stringify(body).match(/input_image/g) ?? []).length, aborted }));
  report.passed = true;
} catch (error) {
  report.error = error.stack ?? String(error);
  if (app) {
    report.main = await app.evaluate(() => globalThis.__buddyE2eReport).catch(() => null);
    report.renderer = await app.windows()[0]?.evaluate(() => ({ voice: window.e2e?.voice.getState().status, sharing: window.e2e?.backseat.getState().sharingFor, heard: window.e2e?.voice.getState().lastHeard, error: window.e2e?.buddy.getState().error })).catch(() => null);
  }
  throw error;
} finally {
  await writeFile(reportPath, JSON.stringify(report, null, 2));
  console.log('REPORT', reportPath);
  await app?.close().catch(() => {});
  await vite?.close();
  endpoint?.closeAllConnections();
  await new Promise(resolve => endpoint ? endpoint.close(resolve) : resolve());
  // Keep a failed fixture's diagnostics; successful runs clean their isolated profile.
  if (report.passed && path.resolve(reportPath).startsWith(path.resolve(dir) + path.sep)) console.log('Retained isolated report', dir);
  else if (report.passed) {
    if (path.dirname(path.resolve(dir)) !== path.resolve(tmpdir()) || !path.basename(dir).startsWith('buddy-e2e-')) throw new Error('Unexpected cleanup path');
    await rm(dir, { recursive: true, force: true });
  }
}
