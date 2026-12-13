/** Opt-in real public-web check through Electron transport; no LLM/auth/key. */
import {_electron} from 'playwright';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
if(!process.argv.includes('--live')){console.log('Pass --live to make one keyless search and up to two public-page reads. No model request.');process.exit(0);}
const root=process.cwd(),dir=await mkdtemp(path.join(tmpdir(),'buddy-web-smoke-'));
let app;
try{
 const entry=path.join(dir,'main.cjs');
 await writeFile(entry,`const {app,BrowserWindow}=require('electron');globalThis.buddyWebToolsReady=import(${JSON.stringify(pathToFileURL(path.join(root,'src/bot/web/webTools.js')).href)}).then(m=>{globalThis.buddyWebTools=m;});app.setName('Buddy Web Smoke');app.setPath('userData',${JSON.stringify(path.join(dir,'profile'))});app.whenReady().then(()=>{const w=new BrowserWindow({show:false});w.loadURL('data:text/html,<body>Buddy web smoke</body>');});`);
 app=await _electron.launch({executablePath:path.join(root,'node_modules/electron/dist/electron.exe'),args:[entry]});
 await app.firstWindow({timeout:10000});
 const result=await app.evaluate(async()=>{
  await globalThis.buddyWebToolsReady;
  const {createWebSession,electronFetchProvider}=globalThis.buddyWebTools;
  const ws=createWebSession({provider:'auto',fetchProvider:electronFetchProvider});ws.beginTurn();
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),35000);
  try{
   const search=await ws.runTool('search',{query:'World of Warcraft Wrath 3.3.5 hunter solo leveling specialization'},{signal:ctrl.signal});
   const reads=[];
   if(!search.is_error)for(const [ref,source]of [...ws.refs].slice(0,2)){
    const page=await ws.runTool('visit',{ref},{signal:ctrl.signal});reads.push({url:source.url,ok:!page.is_error,chars:page.content.length});
    if(!page.is_error)break;
   }
   return {searchOk:!search.is_error,provider:ws.lastProvider,results:ws.refs.size,reads,calls:ws.callsThisTurn};
  }finally{clearTimeout(timer);}
 });
 console.log('LIVE_WEB_SMOKE',JSON.stringify(result));
 if(!result.searchOk||!result.reads.some(r=>r.ok))process.exitCode=1;
}finally{
 await app?.close();
 if(path.dirname(path.resolve(dir))!==path.resolve(tmpdir())||!path.basename(dir).startsWith('buddy-web-smoke-'))throw new Error('Unexpected smoke cleanup path');
 await rm(dir,{recursive:true,force:true});
}
