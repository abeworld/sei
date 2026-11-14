/** Real capture controller + worker, synthetic video, mocked IPC and game STT.
 * No desktop/microphone capture, account, Whisper download or inference calls.
 */
import {createServer} from 'vite';
import {_electron} from 'playwright';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';

const root=process.cwd();
const mocks={
  '/lib/ipcClient.ts':`export const sei={getConfig:async()=>({chat_language:'en'}),backseatShareLabel:async()=> 'Synthetic game',onBackseatClipRequest:()=>()=>{},backseatEnd:async()=>{},backseatTick:async tick=>{window.testTicks.push(tick);return window.testOutcome??'spoke';}};`,
  '/lib/backseat/sttStream.ts':`export const createSttStream=()=>({push:()=>{},tickTranscript:async()=>undefined,stop:()=>{}});`,
};
const server=await createServer({configFile:false,root:path.join(root,'src/renderer'),logLevel:'error',
  resolve:{alias:{'@shared':path.join(root,'src/shared')}},optimizeDeps:{noDiscovery:true,entries:[],include:['react','zustand','zustand/react']},
  server:{port:0,host:'127.0.0.1'},plugins:[{name:'offline-controller-fixture',enforce:'pre',
    resolveId(id){if(id==='/__capture_entry.ts')return '\0capture-entry';},
    load(id){if(id==='\0capture-entry')return `export {startCapture} from '/src/lib/backseat/captureController.ts';export {useBuddyStore} from '/src/lib/stores/useBuddyStore.ts';export {BUDDY_DEFAULTS} from ${JSON.stringify('/@fs/'+path.join(root,'src/shared/buddyPolicy.ts').replaceAll('\\','/'))};`;const key=Object.keys(mocks).find(k=>id.replaceAll('\\','/').endsWith(k));return key?mocks[key]:null;},
    configureServer(s){s.middlewares.use('/__capture_fixture',(_req,res)=>{res.setHeader('Content-Type','text/html');res.end('<html><body>Offline capture controller check</body></html>');});},
  }]});
const dir=await mkdtemp(path.join(tmpdir(),'buddy-capture-smoke-'));
let app;
try {
  await server.listen();
  const entry=path.join(dir,'app.cjs'),url=server.resolvedUrls.local[0]+'__capture_fixture';
  await writeFile(entry,`const {app,BrowserWindow}=require('electron');app.setName('Buddy Offline Capture Test');app.setPath('userData',${JSON.stringify(path.join(dir,'profile'))});app.whenReady().then(()=>{const w=new BrowserWindow({show:false,webPreferences:{backgroundThrottling:false}});w.loadURL(${JSON.stringify(url)});});`);
  app=await _electron.launch({executablePath:path.join(root,'node_modules/electron/dist/electron.exe'),args:[entry]});
  const page=await app.firstWindow();
  page.on('console',message=>console.log('fixture:',message.text()));
  page.on('pageerror',error=>console.error('fixture error:',error));
  const result=await page.evaluate(async()=>{
    const {startCapture,useBuddyStore,BUDDY_DEFAULTS}=await import('/__capture_entry.ts');
    // The normal store and cancellation tokens run unchanged. Only IPC/STT and
    // the media source are replaced; the controller and worker are real.
    useBuddyStore.setState({configs:{buddy:{...BUDDY_DEFAULTS,enabled:true,clips:false,selectedProfileId:'game',profiles:[{id:'game',title:'Synthetic game',version:'Test',spoilers:'hints-first',notes:''}]}}});
    window.testTicks=[];
    const canvas=document.createElement('canvas');canvas.width=2560;canvas.height=1440;
    const ctx=canvas.getContext('2d');ctx.fillStyle='#243245';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='white';ctx.font='18px sans-serif';ctx.fillText('Synthetic opponent',150,150);
    const stream=canvas.captureStream(10);
    Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async constraints=>{if(constraints.audio!==false)throw new Error('Fixture is video-only');return stream;}});
    Object.defineProperty(navigator.mediaDevices,'enumerateDevices',{value:async()=>[]});
    const timer=setInterval(()=>{ctx.fillStyle='#243245';ctx.fillRect(0,0,1,1);},100);
    let capture;
    try {
      capture=await startCapture('buddy','synthetic:only','Synthetic game',{skipOpening:true});
      capture.setPaused(true); // Suppress automatic looks, keeping direct questions available.
      await new Promise(resolve=>setTimeout(resolve,600));
      const send=async(text,options={})=>{const before=Date.now();await capture.sendUserTick(text,undefined,{awaitOutcome:true,...options});const tick=window.testTicks.at(-1);if(tick.text!==text)throw new Error('Question was lost');return {tick,before};};
      const ordinary=await send('I mean...');
      const overview=ordinary.tick.detail?.current;
      if(!overview?.dataUrl.startsWith('data:image/jpeg;base64,')||overview.sourceWidth!==2560||overview.sourceHeight!==1440||overview.capturedAt<ordinary.before-500||overview.tiles?.length)throw new Error('Ordinary speech lost its fresh overview or requested unnecessary crops: '+JSON.stringify({format:overview?.dataUrl.slice(0,30),source:[overview?.sourceWidth,overview?.sourceHeight],age:overview?ordinary.before-overview.capturedAt:null,tiles:overview?.tiles?.length}));
      for(const text of ['Do you see the rogue here?','Do you think I can kill him?']){
        const {tick,before}=await send(text);const d=tick.detail?.current;
        if(!d||d.capturedAt<before-500||d.tiles?.length!==4||!tick.awaitOutcome)throw new Error('Visual/tactical follow-up lost fresh native evidence');
      }
      const followup=await send('Do you see him now?',{conversationOnly:true});
      if(followup.tick.grid||followup.tick.detail||followup.tick.transcript||!followup.tick.conversationOnly)throw new Error('Explicit screenshot-free follow-up included screen evidence');
      window.testOutcome='failed';let failed=false;
      try{await send('Compare these');}catch(e){failed=String(e).includes('did not produce an answer');}
      if(!failed)throw new Error('Explicit quick request falsely reported success');
      const count=window.testTicks.length;await new Promise(resolve=>setTimeout(resolve,150));
      if(window.testTicks.length!==count||count!==5)throw new Error('Unexpected retry or automatic request');
      capture.stop();let stopped=false;
      try{await send('Try again');}catch(e){stopped=String(e).includes('Share ended');}
      if(!stopped)throw new Error('Stopped capture accepted another question');
      return {requests:count,overview:[overview.width,overview.height],nativeCrops:4,screenshotFree:true,failedOutcomeReported:true,automaticRetries:0};
    } finally {capture?.stop();clearInterval(timer);stream.getTracks().forEach(t=>t.stop());}
  });
  console.log('PASS: real capture controller and worker preserve shared-screen context for ordinary speech and tactical follow-ups; screenshot-free requests, explicit failures and stopped shares stay bounded.',JSON.stringify(result));
} finally {
  await app?.close();await server.close();
  if(path.dirname(path.resolve(dir))!==path.resolve(tmpdir())||!path.basename(dir).startsWith('buddy-capture-smoke-'))throw new Error('Unexpected smoke cleanup path');
  await rm(dir,{recursive:true,force:true});
}
