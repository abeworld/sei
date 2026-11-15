/** Preloaded local lookup only. Synthetic profiles; no account, network or model. */
import {performance} from 'node:perf_hooks';
import {mkdir, writeFile} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {BuddyConfigSchema} from '../src/shared/buddyPolicy';
import {buildBuddyLocalContext} from '../src/shared/buddyLocalContext';

const arg = process.argv.indexOf('--output');
const output = arg < 0 ? null : path.resolve(process.argv[arg + 1]);
const profile = (title:string, version:string, playerContext='') => BuddyConfigSchema.parse({
  selectedProfileId:'benchmark', profiles:[{id:'benchmark', title, version, playerContext,
    notes: Array.from({length:16},()=>`Escape slow enemy guide ${'context '.repeat(100)}`).join('\n')}],
});
const cases = [
  {config:profile('World of Warcraft','3.3.5a','level 22 hunter'), query:'What spell should I use to slow the enemy and escape?'},
  {config:profile('World of Warcraft','3.3.5a','level 22 hunter'), query:'Can I use Steady Shot at my level?'},
  {config:profile('Call of Duty: Modern Warfare 4','DMZ Season 1 (2026)'), query:'Should I extract or keep looting? What is secured by exfil?'},
  {config:profile('Generic / unfamiliar game',''), query:'How should I escape this enemy?'},
];
const timings:number[]=[];
const samples=cases.map(({config,query})=>{
  const durations:number[]=[];
  for(let i=0;i<250;i++){
    const start=performance.now();
    const result=buildBuddyLocalContext(config,query,'advice');
    durations.push(performance.now()-start);
    assert.ok(result.text.length<=4000, 'Combined knowledge and notes exceeded the prompt budget');
    if(i===0)assert.equal(result.pack?.id !== undefined, /World of Warcraft|Call of Duty/.test(config.profiles[0].title));
  }
  timings.push(...durations);
  const sorted=durations.sort((a,b)=>a-b);
  return {title:config.profiles[0].title,query,count:sorted.length,p50Ms:sorted[124],p95Ms:sorted[237],maxMs:sorted.at(-1)};
});
timings.sort((a,b)=>a-b);
const report={scope:'preloaded local lookup; excludes module startup and model latency',externalRequests:0, samples,
  p50Ms:timings[499],p95Ms:timings[949],maxMs:timings.at(-1),targetP95Ms:20,targetMet:timings[949]<20};
if(output){await mkdir(path.dirname(output),{recursive:true});await writeFile(output,JSON.stringify(report,null,2));}
console.log(JSON.stringify(report,null,2));
assert.ok(report.targetMet,'Preloaded knowledge lookup exceeded the 20ms p95 target');
