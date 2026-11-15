/** Explicit opt-in: six requests maximum, existing ChatGPT-plan only. */
import {build} from 'esbuild';
import {_electron} from 'playwright';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
const option=name=>{const i=process.argv.indexOf(name);return i<0?undefined:process.argv[i+1];};
const args={profileRoot:option('--profile-root'),characterId:option('--character-id'),image:option('--image'),output:option('--output'),maxRequests:Number(option('--max-requests'))};
if(args.maxRequests!==6||Object.values(args).some(v=>!v))throw new Error('Pass --max-requests 6, --profile-root, --character-id, --image and --output explicitly. No default live run.');
const prior=await readFile(args.output,'utf8').then(JSON.parse).catch(()=>null);
if(prior?.requests>0)throw new Error('This report already contains live requests. Review it; no automatic repeat is allowed.');
const dir=await mkdtemp(path.join(tmpdir(),'buddy-quality-run-'));
let app;
try{
  const entry=path.join(dir,'entry.cjs');
  await build({entryPoints:['scripts/buddy-quality-eval.ts'],outfile:entry,bundle:true,platform:'node',format:'cjs',external:['electron'],target:'node22',logLevel:'error'});
  try{app=await _electron.launch({executablePath:path.resolve('node_modules/electron/dist/electron.exe'),args:[entry],env:{...process.env,ELECTRON_RUN_AS_NODE:undefined,BUDDY_QUALITY_ARGS:JSON.stringify(args)}});}catch(error){const report=await readFile(args.output,'utf8').catch(()=>null);if(report){process.exitCode=1;}else throw error;}
  if(app){
  app.process().stdout.on('data',chunk=>process.stdout.write(chunk));
  await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('Bounded quality run exceeded 8 minutes')),480000);app.process().once('exit',()=>{clearTimeout(timer);resolve();});});
  }
  const report=JSON.parse(await readFile(args.output,'utf8'));console.log(JSON.stringify(report,null,2));if(report.error||report.results.some(r=>!r.passed))process.exitCode=1;
}finally{
  await app?.close().catch(()=>{});
  if(path.dirname(path.resolve(dir))!==path.resolve(tmpdir())||!path.basename(dir).startsWith('buddy-quality-run-'))throw new Error('Unexpected cleanup path');
  await rm(dir,{recursive:true,force:true});
}
