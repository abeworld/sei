/** Offline Chromium VideoFrame -> real capture worker -> provider-wire image check.
 * Optional --image PATH stays local; --evidence writes one crop to a temp directory.
 * No account, microphone, desktop capture or model request is used.
 */
import {createServer} from 'vite';
import {_electron} from 'playwright';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {anthropicToResponsesInput} from '../src/bot/brain/llm/responsesWire.js';

const root=process.cwd(), imageArg=process.argv.indexOf('--image');
if(imageArg>=0 && !process.argv[imageArg+1])throw new Error('--image requires a local PNG path');
const png=imageArg>=0?await readFile(process.argv[imageArg+1]):null;
const server=await createServer({configFile:false,root:path.join(root,'src/renderer'),logLevel:'error',
  resolve:{alias:{'@shared':path.join(root,'src/shared')}},optimizeDeps:{noDiscovery:true,entries:[]},
  server:{port:0,host:'127.0.0.1'},plugins:[{name:'offline-visual-fixture',configureServer(s){
    s.middlewares.use('/__visual_fixture',(_req,res)=>{res.setHeader('Content-Type','text/html');res.end('<html><body>Offline visual worker check</body></html>');});
    s.middlewares.use('/__visual_image',(_req,res)=>{res.setHeader('Content-Type','image/png');res.end(png??Buffer.alloc(0));});
  }}]});
const dir=await mkdtemp(path.join(tmpdir(),'buddy-worker-smoke-'));
let app;
try {
  await server.listen();
  const url=server.resolvedUrls.local[0]+'__visual_fixture';
  const entry=path.join(dir,'app.cjs');
  await writeFile(entry,`const {app,BrowserWindow}=require('electron');app.setName('Buddy Offline Visual Test');app.setPath('userData',${JSON.stringify(path.join(dir,'profile'))});app.whenReady().then(()=>{const w=new BrowserWindow({show:false});w.loadURL(${JSON.stringify(url)});});`);
  app=await _electron.launch({executablePath:path.join(root,'node_modules/electron/dist/electron.exe'),args:[entry]});
  const page=await app.firstWindow();
  const result=await page.evaluate(async ({hasImage,moduleUrl})=>{
    const {buddyDetailPlan,buddyNeedsVisualDetail,BUDDY_DETAIL_MAX_DATA_URL}=await import(moduleUrl);
    if(!buddyNeedsVisualDetail("What's my character's name?"))throw new Error('Character-name question lost visual routing');
    const canvas=document.createElement('canvas');
    if(hasImage){
      const image=new Image();image.src='/__visual_image';await image.decode();
      canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;canvas.getContext('2d').drawImage(image,0,0);
    } else {
      canvas.width=2560;canvas.height=1440;
      const ctx=canvas.getContext('2d');ctx.fillStyle='#243245';ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.fillStyle='#fff';ctx.font='16px sans-serif';ctx.fillText('Fablepine',363,163);
    }
    const expected=buddyDetailPlan(canvas.width,canvas.height,true);
    if(!expected.tiles.length)throw new Error('1440p fixture did not produce native crops');
    const worker=new Worker('/src/lib/backseat/captureWorker.ts',{type:'module'});
    const frames=new TransformStream();const writer=frames.writable.getWriter();
    let frameTimer,timeout,writing=false;
    try {
      const reply=new Promise((resolve,reject)=>{
        timeout=setTimeout(()=>reject(new Error('Capture worker timed out')),20000);
        worker.onerror=e=>reject(new Error(e.message));
        worker.onmessage=e=>{if(e.data.type==='detail'&&e.data.requestId==='native')resolve(e.data.detail);};
      });
      worker.postMessage({type:'start',readable:frames.readable},[frames.readable]);
      worker.postMessage({type:'detail',requestId:'native',includeTiles:true});
      // Keep feeding until the worker consumes the queued detail request.
      frameTimer=setInterval(()=>{if(writing)return;writing=true;
        void writer.write(new VideoFrame(canvas,{timestamp:performance.now()*1000})).catch(()=>{}).finally(()=>{writing=false;});
      },50);
      const detail=await reply;
      if(!detail)throw new Error('Worker could not encode native detail');
      if(detail.sourceWidth!==canvas.width||detail.sourceHeight!==canvas.height)throw new Error('Native source dimensions were lost');
      if(detail.tiles?.length!==expected.tiles.length)throw new Error('Native tiles were lost');
      for(let i=0;i<detail.tiles.length;i++){
        const tile=detail.tiles[i],rect=expected.tiles[i];
        for(const key of ['x','y','width','height'])if(tile[key]!==rect[key])throw new Error(`Crop ${key} drifted`);
        const decoded=new Image();decoded.src=tile.dataUrl;await decoded.decode();
        if(decoded.width!==rect.width||decoded.height!==rect.height)throw new Error('Crop was resized');
      }
      const dataUrls=[detail.dataUrl,...detail.tiles.map(t=>t.dataUrl)];
      const bytes=dataUrls.reduce((n,s)=>n+s.length,0);if(bytes>BUDDY_DETAIL_MAX_DATA_URL)throw new Error('Combined payload cap exceeded');
      return {source:[canvas.width,canvas.height],overview:[detail.width,detail.height],regions:expected.tiles,bytes,dataUrls};
    } finally {clearInterval(frameTimer);clearTimeout(timeout);worker.terminate();void writer.abort().catch(()=>{});canvas.width=canvas.height=1;}
  },{hasImage:!!png,moduleUrl:`/@fs/${path.join(root,'src/shared/buddyVisual.ts').replaceAll('\\','/')}`});
  const wire=anthropicToResponsesInput([{role:'user',content:result.dataUrls.map(url=>({type:'image',source:{type:'base64',media_type:'image/jpeg',data:url.split(',')[1]}}))}]);
  const sent=wire.flatMap(message=>Array.isArray(message.content)?message.content:[]).filter(part=>part.type==='input_image');
  if(sent.length!==result.dataUrls.length||sent.some((part,i)=>part.image_url!==result.dataUrls[i]))throw new Error('Provider wire lost or changed image data');
  const {dataUrls,...metadata}=result;
  if(process.argv.includes('--evidence')){
    const evidence=await mkdtemp(path.join(tmpdir(),'buddy-visual-evidence-'));
    const crop=path.join(evidence,'native-crop.jpg');await writeFile(crop,Buffer.from(dataUrls[1].split(',')[1],'base64'));
    console.log('LOCAL_CROP',crop);
  }
  console.log('PASS: real VideoFrame and capture worker preserved native crop coordinates, decoded pixels and provider-wire image data. No inference request.',JSON.stringify(metadata));
} finally {
  await app?.close();await server.close();
  if(path.dirname(path.resolve(dir))!==path.resolve(tmpdir())||!path.basename(dir).startsWith('buddy-worker-smoke-'))throw new Error('Unexpected smoke cleanup path');
  await rm(dir,{recursive:true,force:true});
}
