import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { _electron } from 'playwright';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
const root = process.cwd();
const mockIpc = `const config={enabled:true,webLookup:true,sociability:'balanced',advice:'on-request',trivia:true,clips:false,focus:false,pushToTalk:false,selectedProfileId:'generic',profiles:[{id:'generic',title:'Generic',version:'',spoilers:'hints-first',notes:''}]};let listener;export const sei={llmListModels:async()=>({models:[{id:'deliberate',label:'Deliberate model',vision:'yes'}]}),buddyGet:async()=>config,buddySet:async(_id,c)=>{Object.assign(config,c);window.testConfig=config;return config;},buddyFocus:async(_id,focus)=>{config.focus=focus;listener?.('buddy',{...config});},onBuddyConfig:cb=>{listener=cb;return()=>{};},onBuddyShortcut:cb=>{window.testShortcut=cb;return()=>{};},buddyDiagnostics:async()=>({sessionId:'test',focus:config.focus,attempts:0,exposures:0,availability:'unknown',provider:'mock',model:'mock',usage:'unknown',lastReason:'offline test',events:[],research:window.testResearch??{status:'idle',sources:[]}}),buddyClearDiagnostics:async()=>{},buddyFeedback:async(_id,v)=>{window.testFeedback=v;},knowledgeRestoreCompaction:async()=>{},openExternal:async url=>{window.testOpenedSource=url;}};`;
const mocks = {
    '/lib/ipcClient.ts': mockIpc+`\nconst getDiagnostic=sei.buddyDiagnostics;sei.buddyDiagnostics=async(...args)=>({...await getDiagnostic(...args),activity:window.testActivity});`,
    '/lib/stores/useBackseatStore.ts': `const canvas=document.createElement('canvas');canvas.width=3840;canvas.height=2160;const ctx=canvas.getContext('2d');ctx.fillStyle='#17283e';ctx.fillRect(0,0,3840,2160);ctx.fillStyle='#fff';ctx.font='28px sans-serif';ctx.fillText('Synthetic tooltip: Copper Sword',2800,1700);const stream=canvas.captureStream(10);setInterval(()=>{ctx.fillRect(0,0,1,1);},100);const capture={stream,sendUserTick:async(text,mic,options)=>{window.testInspect=text;window.testDetail=options?.detail;window.testOptions=options;}};const state=()=>({sourceName:'Offline test window',sharingFor:'buddy',stream});export const useBackseatStore=Object.assign(fn=>fn(state()),{getState:state});export const backseatCapture=()=>capture;export const startPoeSession=()=>{};export const askPoe=async()=>{throw Error("Unexpected PoE question in generic controls fixture")};`,
    '/lib/stores/useVoiceStore.ts': `import {create} from 'zustand';export const useVoiceStore=create(()=>({status:'live',participants:['buddy'],callCharacterId:'buddy',lastHeard:'Which axe am I using?',transcriptionNotice:'',interrupt:()=>{window.testStopped=true;if(window.testActivity)window.testActivity={...window.testActivity,generation:'interrupted',audio:'interrupted'};},sendCorrectedTranscript:(text,original)=>{window.testCorrection={text,original};}}));`,
    '/lib/stores/useUiStore.ts': `const state={callMuted:false,callDeafened:false,navigate:()=>{}};export const useUiStore=Object.assign(fn=>fn(state),{getState:()=>state});`,
};
const server = await createServer({ configFile: false, root: path.join(root, 'src/renderer'), resolve: { alias: { '@shared': path.join(root, 'src/shared') } }, plugins: [{ name: 'buddy-offline-fixture', enforce: 'pre', resolveId(id) { if (id === '/__buddy-entry.tsx')
                return '\0buddy-entry'; }, load(id) { if (id === '\0buddy-entry')
                return `import React from 'react';import {createRoot} from 'react-dom/client';import {BuddyControls} from '${path.join(root, 'src/renderer/src/components/backseat/BuddyControls.tsx').replaceAll('\\', '/')}';import {BuddyShortcutController} from '${path.join(root, 'src/renderer/src/components/backseat/BuddyShortcutController.tsx').replaceAll('\\', '/')}';createRoot(document.getElementById('root')).render(React.createElement(React.Fragment,null,React.createElement(BuddyShortcutController),React.createElement(BuddyControls,{characterId:'buddy',initiallyOpen:true})));`; const key = Object.keys(mocks).find(k => id.replaceAll('\\', '/').endsWith(k)); return key ? mocks[key] : null; }, configureServer(s) { s.middlewares.use('/__buddy_controls', (_req, res) => { res.setHeader('Content-Type', 'text/html'); res.end(`<html><body style="background:#141824;font-family:system-ui,sans-serif"><div id="root"></div><script type="module" src="/__buddy-entry.tsx"></script></body></html>`); }); } }], server: { port: 0, host: '127.0.0.1' } });
await server.listen();
const url = server.resolvedUrls.local[0] + '__buddy_controls';
const dir = await mkdtemp(path.join(tmpdir(), 'buddy-ui-'));
const entry = path.join(dir, 'app.cjs');
await writeFile(entry, `const {app,BrowserWindow}=require('electron');app.whenReady().then(()=>{const w=new BrowserWindow({show:true,width:1100,height:900});w.loadURL(${JSON.stringify(url)});});`);
let app;
try {
    app = await _electron.launch({ executablePath: path.join(root, 'node_modules/electron/dist/electron.exe'), args: [entry] });
    const page = await app.firstWindow();
    page.on('pageerror', error => console.error('pageerror', error));
    await page.getByRole('button', { name: 'Focus (Ctrl+Alt+F)', exact: true }).click();
    await page.getByRole('button', { name: 'Release focus (Ctrl+Alt+F)', exact: true }).waitFor();
    await page.getByRole('combobox', { name: 'Sociability', exact: true }).selectOption('chatty');
    await page.waitForFunction(() => window.testConfig?.sociability === 'chatty');
    await page.getByRole('combobox', {name:'Local Whisper quality (next call)',exact:true}).selectOption('accurate');
    await page.waitForFunction(()=>window.testConfig?.localWhisperQuality==='accurate');
    await page.getByRole('combobox', {name:'Game-help reasoning',exact:true}).selectOption('adaptive');
    await page.getByRole('combobox', {name:'ChatGPT model for deeper game help',exact:true}).selectOption('deliberate');
    await page.waitForFunction(()=>window.testConfig?.strategyModel==='deliberate');
    const beforeReuse=await page.evaluate(()=>window.testInspect);
    await page.getByRole('button',{name:'Reuse last voice question',exact:true}).click();
    if(await page.getByRole('textbox',{name:'Inspection question',exact:true}).inputValue()!=='Which axe am I using?')throw new Error('Voice question was not loaded into the editable field');
    if(await page.evaluate(()=>window.testInspect)!==beforeReuse)throw new Error('Reusing a question unexpectedly sent a request');
    await page.evaluate(()=>{window.testActivity={turn:'ui-turn',generation:'searching',audio:'complete',requested:true,images:5,startedAt:Date.now()-20_000,updatedAt:Date.now()};});
    await page.getByText('Checking online',{exact:true}).waitFor();
    await page.locator('aside > button').click();
    await page.getByText('Still waiting. You can stop the request; nothing will retry automatically.',{exact:true}).waitFor();
    await page.getByRole('button',{name:'Stop answer',exact:true}).click();
    await page.waitForFunction(()=>window.testStopped===true);
    await page.getByText('Answer stopped',{exact:true}).waitFor();
    await page.locator('aside > button').click();
    await page.evaluate(async()=>{const {beginBuddyQuestion}=await import('/src/lib/stores/useBuddyStore.ts');window.testPendingQuestion=beginBuddyQuestion('buddy');});
    await page.getByText('Preparing your question',{exact:true}).waitFor();
    await page.getByRole('button',{name:'Stop answer',exact:true}).click();
    await page.waitForFunction(()=>window.testPendingQuestion.valid()===false);
    await page.evaluate(()=>{window.testPendingQuestion.finish();window.testActivity={...window.testActivity,generation:'complete',audio:'queued'};});
    await page.getByText('Preparing voice',{exact:true}).waitFor();
    await page.evaluate(()=>{window.testActivity={...window.testActivity,audio:'speaking'};});
    await page.getByText('Speaking',{exact:true}).waitFor();
    await page.evaluate(()=>{window.testActivity={...window.testActivity,audio:'complete'};});
    await page.getByText('Answer finished',{exact:true}).waitFor();
    await page.getByRole('button', {name:'Think through this question',exact:true}).click();
    await page.waitForFunction(()=>window.testInspect?.startsWith('Think it through:'));
    await page.getByRole('checkbox', { name: /Push-to-talk/ }).check();
    await page.getByRole('button', { name: 'Talk to Buddy', exact: true }).click();
    await page.getByRole('button', { name: 'Finish talking', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Inspect view (Ctrl+Alt+I)', exact: true }).click();
    await page.waitForFunction(() => window.testInspect?.startsWith('Inspect'));
    await page.getByRole('textbox',{name:'Corrected question',exact:true}).fill('Which sword am I using?');
    await page.getByRole('button',{name:'Send correction',exact:true}).click();
    await page.waitForFunction(()=>window.testCorrection?.text==='Which sword am I using?'&&window.testCorrection?.original==='Which axe am I using?');
    await page.evaluate(()=>window.testShortcut('region'));
    await page.getByRole('dialog',{name:'Choose inspection area'}).waitFor();
    const bounds=await page.getByAltText('Frozen shared window for region selection').boundingBox();
    await page.mouse.move(bounds.x+bounds.width*.25,bounds.y+bounds.height*.25);await page.mouse.down();
    await page.mouse.move(bounds.x+bounds.width*.5,bounds.y+bounds.height*.5,{steps:4});await page.mouse.up();
    const draggedWidth=Number(await page.getByRole('spinbutton',{name:'Region width (%)',exact:true}).inputValue());
    if(Math.abs(draggedWidth-25)>1)throw new Error('Pointer region selection did not update');
    for(const [name,value] of [['x','70'],['y','70'],['width','20'],['height','20']]) await page.getByRole('spinbutton',{name:`Region ${name} (%)`,exact:true}).fill(value);
    await page.getByRole('button',{name:'Send selected region',exact:true}).click();
    await page.getByRole('dialog',{name:'Choose inspection area'}).waitFor({state:'hidden'});
    const selected=await page.evaluate(async()=>{const d=window.testDetail,t=d.tiles[0];const img=new Image();img.src=t.dataUrl;await img.decode();return {width:img.width,height:img.height,x:t.x,y:t.y,frozen:d.frozen,sourceWidth:d.sourceWidth,sourceHeight:d.sourceHeight};});
    if(JSON.stringify(selected)!==JSON.stringify({width:768,height:432,x:2688,y:1512,frozen:true,sourceWidth:3840,sourceHeight:2160}))throw new Error(`Incorrect native selection ${JSON.stringify(selected)}`);
    await page.getByRole('button',{name:'Choose screen region',exact:true}).click();
    await page.getByRole('dialog',{name:'Choose inspection area'}).waitFor();
    await page.evaluate(async()=>{const {useBuddyStore}=await import('/src/lib/stores/useBuddyStore.ts');const c=useBuddyStore.getState().configs.buddy;await useBuddyStore.getState().save('buddy',{...c,profiles:c.profiles.map(p=>({...p,version:'changed during preview'}))});});
    await page.getByRole('dialog',{name:'Choose inspection area'}).waitFor({state:'hidden'});
    await page.getByRole('button', { name: 'Create profile', exact: true }).click();
    await page.getByRole('textbox', { name: 'Exact title', exact: true }).fill('Offline game');
    await page.waitForFunction(() => window.testConfig?.profiles.some(p => p.title === 'Offline game'));
    await page.getByRole('textbox',{name:'Edition / version',exact:true}).fill('Edition 1');
    await page.getByRole('combobox',{name:'Play mode',exact:true}).selectOption('solo-leveling');
    await page.getByRole('textbox',{name:'Player context (optional)',exact:true}).fill('Level 22 mage, solo');
    await page.getByRole('textbox',{name:'Current goal (optional)',exact:true}).fill('Find copper ore');
    await page.waitForFunction(()=>window.testConfig.profiles.some(p=>p.playerContext==='Level 22 mage, solo'&&p.currentGoal==='Find copper ore'));
    const brief=page.getByRole('region',{name:'Game session brief',exact:true});
    if(!(await brief.innerText()).includes('Solo leveling')||!(await brief.innerText()).includes('Find copper ore'))throw new Error('Saved mode and goal are absent from the brief');
    await page.getByRole('button',{name:'Edit game brief',exact:true}).click();
    if(!await page.getByRole('textbox',{name:'Edition / version',exact:true}).evaluate(el=>document.activeElement?.contains(el)))throw new Error('Brief edit did not focus the profile editor');
    await page.getByRole('combobox',{name:'Help for this question',exact:true}).selectOption('solution');
    for(const [button,question]of [['Next useful step','What should I do next?'],['Compare choices','Compare these choices.'],['Explain mechanic','Explain this mechanic.']]){
      await page.getByRole('button',{name:button,exact:true}).click();
      await page.waitForFunction(expected=>window.testInspect===expected&&window.testOptions?.awaitOutcome===true&&!window.testOptions?.conversationOnly,question);
      if(await page.getByRole('combobox',{name:'Help for this question',exact:true}).inputValue()!=='profile')throw new Error('A quick action inherited an old question spoiler override');
    }
    await page.getByRole('textbox',{name:'Scoped references / notes (include sources)',exact:true}).fill('# Mining\nCopper ore is in this zone.\nSource: https://example.com/copper');
    await page.getByRole('textbox',{name:'Inspection question',exact:true}).fill('Where is copper ore?');
    await page.getByText('Preview matching local references (1)',{exact:true}).click();
    await page.locator('blockquote').filter({hasText:'note line 2'}).waitFor();
    await page.locator('blockquote').filter({hasText:'https://example.com/copper'}).waitFor();
    await page.getByRole('combobox',{name:'Help for this question',exact:true}).selectOption('hint');
    await page.getByRole('button',{name:'Ask follow-up without screenshot',exact:true}).click();
    await page.waitForFunction(()=>window.testInspect==='Hint only: Where is copper ore?'&&window.testOptions?.conversationOnly===true&&!window.testOptions?.detail);
    await page.getByRole('combobox',{name:'Help for this question',exact:true}).selectOption('solution');
    await page.getByRole('button',{name:'Inspect view (Ctrl+Alt+I)',exact:true}).click();
    await page.waitForFunction(()=>window.testInspect==='Full solution: Inspect this view. Where is copper ore?');
    await page.getByRole('checkbox',{name:'Look up uncertain game facts online',exact:true}).uncheck();
    if(await page.getByRole('button',{name:'Look this up online',exact:true}).isEnabled())throw new Error('Web lookup ignored disabled setting');
    await page.getByRole('checkbox',{name:'Look up uncertain game facts online',exact:true}).check();
    await page.getByRole('button',{name:'Look this up online',exact:true}).click();
    await page.waitForFunction(()=>window.testInspect==='Look this up online: Full solution: Where is copper ore?'&&window.testOptions?.conversationOnly===true);
    await page.evaluate(()=>{window.testResearch={status:'complete',sources:[{title:'Example guide',url:'https://example.com/guide',read:true}]};});
    await page.getByRole('link',{name:'Example guide',exact:true}).click();
    await page.waitForFunction(()=>window.testOpenedSource==='https://example.com/guide');
    await page.evaluate(()=>{const old=URL.createObjectURL;URL.createObjectURL=blob=>{void blob.text().then(text=>window.testExport=text);return old(blob);};const click=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){if(this.download!=='buddy-feedback.json')click.call(this);};});
    await page.getByRole('button',{name:'Export feedback',exact:true}).click();
    await page.waitForFunction(()=>!!window.testExport);
    const feedback=await page.evaluate(()=>JSON.parse(window.testExport));
    if(feedback.diagnostic.research||JSON.stringify(feedback).includes('example.com'))throw new Error('Research source data leaked into feedback export');
    await page.getByRole('button',{name:'Clear player context and goal',exact:true}).click();
    await page.waitForFunction(()=>window.testConfig.profiles.some(p=>p.title==='Offline game'&&p.playerContext===''&&p.currentGoal===''));
    await page.getByRole('button', { name: 'useful', exact: true }).click();
    await page.waitForFunction(() => window.testFeedback === 'useful');
    await page.getByRole('button', { name: 'Refresh diagnostics', exact: true }).click();
    await page.locator('pre').filter({ hasText: 'offline test' }).waitFor();
    await page.getByRole('button', { name: 'Delete diagnostics', exact: true }).click();
    await page.getByText('Diagnostic metadata deleted.', { exact: true }).waitFor();
    await page.locator('aside > div').evaluate(el => {el.scrollTop = 0;});
    await page.screenshot({ path: path.join(root, 'docs/buddy-v1-controls-smoke.png') });
    console.log('PASS: real Electron controls: saved game brief/mode, profile editor access, three quick-help request routes, plus response status, question reuse, region pixels, research links and feedback privacy. Synthetic stream/mocked IPC only.');
}
finally {
    await app?.close();
    await server.close();
    if(path.dirname(path.resolve(dir))!==path.resolve(tmpdir())||!path.basename(dir).startsWith('buddy-ui-'))throw new Error('Unexpected UI fixture cleanup path');
    await rm(dir, { recursive: true, force: true });
}

