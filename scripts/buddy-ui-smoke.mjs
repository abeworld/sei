import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { _electron } from 'playwright';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
const root = process.cwd();
const mockIpc = `const config={enabled:true,sociability:'balanced',advice:'on-request',trivia:true,clips:false,focus:false,pushToTalk:false,selectedProfileId:'generic',profiles:[{id:'generic',title:'Generic',version:'',spoilers:'hints-first',notes:''}]};let listener;export const sei={llmListModels:async()=>({models:[{id:'deliberate',label:'Deliberate model',vision:'yes'}]}),buddyGet:async()=>config,buddySet:async(_id,c)=>{Object.assign(config,c);window.testConfig=config;return config;},buddyFocus:async(_id,focus)=>{config.focus=focus;listener?.('buddy',{...config});},onBuddyConfig:cb=>{listener=cb;return()=>{};},onBuddyShortcut:()=>()=>{},buddyDiagnostics:async()=>({sessionId:'test',focus:config.focus,attempts:0,exposures:0,availability:'unknown',provider:'mock',model:'mock',usage:'unknown',lastReason:'offline test',events:[]}),buddyClearDiagnostics:async()=>{},buddyFeedback:async(_id,v)=>{window.testFeedback=v;},knowledgeRestoreCompaction:async()=>{}};`;
const mocks = {
    '/lib/ipcClient.ts': mockIpc,
    '/lib/stores/useBackseatStore.ts': `export const useBackseatStore=fn=>fn({sourceName:'Offline test window'});export const backseatCapture=()=>({sendUserTick:async text=>{window.testInspect=text;}});`,
    '/lib/stores/useVoiceStore.ts': `export const useVoiceStore={getState:()=>({status:'live',callCharacterId:'buddy',interrupt:()=>{}})};`,
    '/lib/stores/useUiStore.ts': `export const useUiStore=fn=>fn({callMuted:false,callDeafened:false});`,
};
const server = await createServer({ configFile: false, root: path.join(root, 'src/renderer'), resolve: { alias: { '@shared': path.join(root, 'src/shared') } }, plugins: [{ name: 'buddy-offline-fixture', enforce: 'pre', resolveId(id) { if (id === '/__buddy-entry.tsx')
                return '\0buddy-entry'; }, load(id) { if (id === '\0buddy-entry')
                return `import React from 'react';import {createRoot} from 'react-dom/client';import {BuddyControls} from '${path.join(root, 'src/renderer/src/components/backseat/BuddyControls.tsx').replaceAll('\\', '/')}';createRoot(document.getElementById('root')).render(React.createElement(BuddyControls,{characterId:'buddy',initiallyOpen:true}));`; const key = Object.keys(mocks).find(k => id.replaceAll('\\', '/').endsWith(k)); return key ? mocks[key] : null; }, configureServer(s) { s.middlewares.use('/__buddy_controls', (_req, res) => { res.setHeader('Content-Type', 'text/html'); res.end(`<html><body style="background:#141824;font-family:system-ui,sans-serif"><div id="root"></div><script type="module" src="/__buddy-entry.tsx"></script></body></html>`); }); } }], server: { port: 0, host: '127.0.0.1' } });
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
    await page.getByRole('button', {name:'Think through this question',exact:true}).click();
    await page.waitForFunction(()=>window.testInspect?.startsWith('Think it through:'));
    await page.getByRole('checkbox', { name: /Push-to-talk/ }).check();
    await page.getByRole('button', { name: 'Talk to Buddy', exact: true }).click();
    await page.getByRole('button', { name: 'Finish talking', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Inspect view (Ctrl+Alt+I)', exact: true }).click();
    await page.waitForFunction(() => window.testInspect?.startsWith('Inspect'));
    await page.getByRole('button', { name: 'Create profile', exact: true }).click();
    await page.getByRole('textbox', { name: 'Exact title', exact: true }).fill('Offline game');
    await page.waitForFunction(() => window.testConfig?.profiles.some(p => p.title === 'Offline game'));
    await page.getByRole('button', { name: 'useful', exact: true }).click();
    await page.waitForFunction(() => window.testFeedback === 'useful');
    await page.getByRole('button', { name: 'Refresh diagnostics', exact: true }).click();
    await page.locator('pre').filter({ hasText: 'offline test' }).waitFor();
    await page.getByRole('button', { name: 'Delete diagnostics', exact: true }).click();
    await page.getByText('Diagnostic metadata deleted.', { exact: true }).waitFor();
    await page.locator('aside > div').evaluate(el => {el.scrollTop = 0;});
    await page.screenshot({ path: path.join(root, 'docs/buddy-v1-controls-smoke.png') });
    console.log('PASS: real Electron rendered controls: focus, sociability, PTT, inspect, profile edit, feedback, diagnostics/delete. Offline IPC fixture only.');
}
finally {
    await app?.close();
    await server.close();
    await rm(dir, { recursive: true, force: true });
}

