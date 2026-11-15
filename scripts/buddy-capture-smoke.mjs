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
  '/lib/ipcClient.ts':`export const sei={getConfig:async()=>{if(window.testHoldConfig){window.testHoldConfig=false;await new Promise(resolve=>window.testReleaseConfig=resolve);}return {chat_language:'en'};},backseatShareLabel:async()=> 'Synthetic game',onBackseatClipRequest:()=>()=>{},backseatAudioStart:async()=>window.testAudioFormat??null,backseatAudioStop:async leaseId=>{(window.testAudioStops??=[]).push(leaseId);},onBackseatPcm:()=>()=>{},backseatEnd:async()=>{},backseatTick:async tick=>{window.testTicks.push(tick);return window.testOutcome??'spoke';}};`,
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
    const stream=canvas.captureStream(10),canceledStream=canvas.captureStream(10);let selectedStream=canceledStream;
    Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async constraints=>{if(constraints.audio!==false)throw new Error('Fixture is video-only');return selectedStream;}});
    Object.defineProperty(navigator.mediaDevices,'enumerateDevices',{value:async()=>[]});
    const timer=setInterval(()=>{ctx.fillStyle='#243245';ctx.fillRect(0,0,1,1);},100);
    let capture;const extraStreams=[];
    try {
      let canceled=false;
      try{await startCapture('buddy','synthetic:only','Synthetic game',{skipOpening:true,valid:()=>false});}catch(e){canceled=String(e).includes('sharing was stopped');}
      if(!canceled||canceledStream.getTracks().some(t=>t.readyState!=='ended')||window.testTicks.length)throw new Error('Canceled capture startup retained media or emitted a request');
      selectedStream=stream;
      capture=await startCapture('buddy','synthetic:only','Synthetic game',{skipOpening:true,sessionId:'fixture-share'});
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
      const beforeProfileChange=window.testTicks.length;
      const oldQuestion=capture.sendUserTick('Inspect the old profile',undefined,{awaitOutcome:true});
      useBuddyStore.setState(s=>({configs:{...s.configs,buddy:{...s.configs.buddy,profiles:s.configs.buddy.profiles.map(p=>({...p,version:'Changed during capture'}))}}}));
      let profileCanceled=false;try{await oldQuestion;}catch(e){profileCanceled=String(e).includes('profile changed');}
      if(!profileCanceled||window.testTicks.length!==beforeProfileChange)throw new Error('A same-id profile edit admitted obsolete evidence');
      window.testOutcome='failed';let failed=false;
      try{await send('Compare these');}catch(e){failed=String(e).includes('did not produce an answer');}
      if(!failed)throw new Error('Explicit quick request falsely reported success');
      const count=window.testTicks.length;await new Promise(resolve=>setTimeout(resolve,150));
      if(window.testTicks.length!==count||count!==5)throw new Error('Unexpected retry or automatic request');
      if(window.testTicks.some(t=>t.sessionId!=='fixture-share'))throw new Error('A capture route omitted the owning share token');
      capture.stop();let stopped=false;
      try{await send('Try again');}catch(e){stopped=String(e).includes('Share ended');}
      if(!stopped)throw new Error('Stopped capture accepted another question');
      // Reproduce a stale macOS recovery finishing after a replacement opens.
      // The helper IPC is mocked; controller/worker and source teardown are real.
      const userAgent=navigator.userAgent;Object.defineProperty(navigator,'userAgent',{configurable:true,value:'Macintosh'});
      let replacement;
      try {
        const oldStream=canvas.captureStream(10),newStream=canvas.captureStream(10);extraStreams.push(oldStream,newStream);
        selectedStream=oldStream;let valid=true;
        window.testAudioFormat={sampleRate:48000,channels:2,leaseId:'old-tap'};window.testHoldConfig=true;window.testAudioStops=[];
        const old=startCapture('buddy','synthetic:old','Old',{skipOpening:true,valid:()=>valid}).then(()=>false,error=>String(error).includes('sharing was stopped'));
        for(let i=0;i<100&&!window.testReleaseConfig;i++)await new Promise(resolve=>setTimeout(resolve,10));
        if(!window.testReleaseConfig)throw new Error('Old capture did not reach the held startup');
        valid=false;selectedStream=newStream;window.testAudioFormat={sampleRate:48000,channels:2,leaseId:'new-tap'};
        replacement=await startCapture('buddy','synthetic:new','New',{skipOpening:true});replacement.setPaused(true);
        window.testReleaseConfig();
        if(!await old||JSON.stringify(window.testAudioStops)!=='["old-tap"]'||newStream.getVideoTracks()[0].readyState!=='live')throw new Error('Stale startup released the replacement audio/source');
        replacement.stop();replacement=null;
        if(JSON.stringify(window.testAudioStops)!=='["old-tap","new-tap"]')throw new Error('Replacement did not release its own audio lease');
      } finally {replacement?.stop();Object.defineProperty(navigator,'userAgent',{configurable:true,value:userAgent});}
      return {requests:count,overview:[overview.width,overview.height],nativeCrops:4,screenshotFree:true,canceledStartup:true,profileInvalidation:true,sessionToken:true,audioLease:true,failedOutcomeReported:true,automaticRetries:0};
    } finally {capture?.stop();clearInterval(timer);for(const media of [stream,...extraStreams])media.getTracks().forEach(t=>t.stop());}
  });
  console.log('PASS: real capture controller and worker preserve shared-screen context for ordinary speech and tactical follow-ups; screenshot-free requests, explicit failures and stopped shares stay bounded.',JSON.stringify(result));
} finally {
  await app?.close();await server.close();
  if(path.dirname(path.resolve(dir))!==path.resolve(tmpdir())||!path.basename(dir).startsWith('buddy-capture-smoke-'))throw new Error('Unexpected smoke cleanup path');
  await rm(dir,{recursive:true,force:true});
}
