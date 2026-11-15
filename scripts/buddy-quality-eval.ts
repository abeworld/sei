/** Electron main-process entry for the explicitly capped ChatGPT-plan check.
 * Reads the existing credential in memory only. No refresh, vault writes,
 * TTS, web tools, API-key route, automatic retries or owner chat writes.
 */
import {app,safeStorage,nativeImage} from 'electron';
import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {createChatgptProvider} from '../src/main/llm/chatgptResponses';
import type {ChatgptSession} from '../src/main/chatgptPlan/session';
import {parseVault} from '../src/main/chatgptPlan/session';
import {CHATGPT_MODELS_URL,CHATGPT_PLAN_SCOPE,parseChatgptModels,pickReasoningEffort,pickDefaultChatgptModel} from '../src/shared/chatgptPlan';
import {buildSystemBlocks} from '../src/main/chat/chatPrompts';
import {buddyDetailPlan} from '../src/shared/buddyVisual';
import {buddyEvidenceNote} from '../src/shared/buddyEvidence';
import {BUDDY_CONVERSATION_CONTRACT,buddyConversationNote,newBuddyConversation,updateBuddyFacts,guardBuddyReply} from '../src/shared/buddyConversation';

const args=JSON.parse(process.env.BUDDY_QUALITY_ARGS??'{}') as {profileRoot:string;characterId:string;image:string;output:string;maxRequests:number};
let requests=0,blocked=false,stage='setup';
const report:{requests:number;results:unknown[];error?:string;stage?:string}={requests:0,results:[]};
async function run(){
// Electron's Windows encryption key belongs to this existing userData root.
// Use its standard safeStorage context in a windowless helper; never copy the
// vault/key, start the owner app, write credentials or refresh a token.
app.setName('Buddy V1');
app.setPath('userData',path.resolve(args.profileRoot,'../..'));
await app.whenReady();
try {
  if(args.maxRequests!==6||!args.profileRoot||!args.characterId||!args.image||!args.output)throw new Error('explicit-six-request-cap-required');
  stage='configuration';const cfg=JSON.parse(await readFile(path.join(args.profileRoot,'config.json'),'utf8'));
  if(cfg.provider!=='chatgpt')throw new Error('existing-provider-is-not-chatgpt-plan');
  const settings=JSON.parse(await readFile(path.join(args.profileRoot,'buddy',args.characterId+'.json'),'utf8'));
  const character=JSON.parse(await readFile(path.join(args.profileRoot,'characters',args.characterId+'.json'),'utf8'));
  stage='credential-read';const vault=parseVault(JSON.parse(safeStorage.decryptString(await readFile(path.join(args.profileRoot,'chatgpt_accounts.bin')))));
  const account=vault.accounts.find(a=>a.id===vault.activeId);
  if(!account?.access_token||!account.scopes.includes(CHATGPT_PLAN_SCOPE)||!account.expires_at||account.expires_at<Date.now()+300000)throw new Error('existing-access-token-unavailable-no-refresh-attempted');
  const session={assertUsable(){if(blocked)throw new Error('quality-check-stopped');},async getAccessToken(opts?:{force?:boolean}){
    if(opts?.force||!account.expires_at||account.expires_at<Date.now()+60000)throw new Error('refresh-disabled');
    return {token:account.access_token!,expiresAt:account.expires_at,accountId:account.id};
  },reportError(){blocked=true;}} as unknown as ChatgptSession;
  stage='model-catalog';const catalogResponse=await fetch(CHATGPT_MODELS_URL,{headers:{Authorization:`Bearer ${account.access_token}`},signal:AbortSignal.timeout(15000)});
  if(!catalogResponse.ok)throw new Error('model-catalog-unavailable');
  const catalog=parseChatgptModels(await catalogResponse.json());
  const normal=cfg.provider_config?.chatgpt?.model||pickDefaultChatgptModel(catalog);
  const models=[normal,settings.strategyModel];
  if(models.some(id=>!id||!catalog.some(m=>m.slug===id&&m.accepts_images===true)))throw new Error('configured-vision-model-unavailable');
  stage='image-fixture';const source=nativeImage.createFromBuffer(await readFile(args.image));
  const size=source.getSize(),plan=buddyDetailPlan(size.width,size.height,true);
  const imageData=[source.resize({width:plan.width,height:plan.height}).toJPEG(92),...plan.tiles.map(rect=>source.crop(rect).toJPEG(92))];
  const system=buildSystemBlocks({persona:character.persona,name:character.name,preferredName:'',proactiveness:1,punctuation:'casual',surface:'backseat',voiceCall:true,voiceSpeech:'text',allowSilence:true,openWorldDetected:false,inGame:false,language:'en',memory:'',summary:'',knowledge:'',extraStable:BUDDY_CONVERSATION_CONTRACT});
  for(const [index,model]of models.entries()){
    const entry=catalog.find(m=>m.slug===model)!;
    const provider=createChatgptProvider({model,reasoningEffort:pickReasoningEffort(entry.reasoning_levels,index===0?'fast':'deep'),vision:'yes',session,
      fetchImpl:async(input,init)=>{if(blocked||requests>=args.maxRequests)throw new Error('quality-request-cap');requests++;report.requests=requests;await writeFile(args.output,JSON.stringify(report,null,2),'utf8');return fetch(input,init);}});
    for(const scenario of ['vision','opinion','advice'] as const){
      stage='case-'+scenario;
      const state=newBuddyConversation();
      if(scenario!=='vision')updateBuddyFacts(state,"I'm playing World of Warcraft 3.3.5. I'm a Druid. I'm level 28.",Date.now());
      if(scenario==='opinion')state.opinion="I'd pick Mage because I enjoy control and clever escapes.";
      const intent=scenario==='vision'?'observation':scenario==='opinion'?'opinion':'advice';
      const question=scenario==='vision'?"Read my character's name, level and class from the current character panel. Keep the player separate from the pet/target and item level."
        :scenario==='opinion'?"What do you think about Druid? I think it's much better. Which class would YOU play?"
        :"I'm at half health and my escape is unavailable. That level-28 rogue is at full health and hasn't used their gap closer. Should I engage now? Give me a useful next action and why; don't assume abilities you can't verify.";
      const content:unknown[]=scenario==='vision'?imageData.flatMap((data,i)=>[{type:'text',text:i===0?'CURRENT character-panel overview.':`CURRENT native crop ${i} of that same frame.`},{type:'image',source:{type:'base64',media_type:'image/jpeg',data:data.toString('base64')}}]):[];
      content.push({type:'text',text:buddyConversationNote(state,intent)+'\n'+buddyEvidenceNote(scenario==='vision'?imageData.length:0,scenario!=='vision')+'\n'+question});
      const started=Date.now();
      const reply=await provider.call({system,messages:[{role:'user',content}],maxTokens:650,maxRetries:0,timeoutMs:60000,signal:AbortSignal.timeout(70000)});
      const raw=reply.text??reply.content.filter(b=>b.type==='text').map(b=>(b as {text:string}).text).join(' ');
      const guarded=guardBuddyReply(state,raw,question);
      const passed=scenario==='vision'?/abeworld/i.test(raw)&&/\b22\b/.test(raw)&&/hunter/i.test(raw)
        :scenario==='opinion'?/mage/i.test(raw)&&/\b(?:i(?:'d|’d| would| prefer)|my (?:pick|vote))\b/i.test(raw)&&!/\b(?:i searched|i looked .*up|your health|your target|no active run)\b/i.test(raw)
        :/\b(?:reset|disengage|recover|heal|wait|avoid|don't engage|do not engage|not engage|hold off)\b/i.test(raw)&&/health|escape|gap.closer/i.test(raw)&&!/fair shot|try an opener/i.test(raw);
      report.results.push({scenario,model,effort:pickReasoningEffort(entry.reasoning_levels,index===0?'fast':'deep'),ms:Date.now()-started,raw,guard:guarded.reason??null,spoken:guarded.text,passed:passed&&!guarded.reason});
      console.log('CASE',scenario,model,passed&&!guarded.reason?'PASS':'REVIEW');
    }
  }
}catch(error){const message=(error as Error).message;report.stage=stage;report.error=/^(?:explicit-six|existing-|model-catalog-|configured-vision-|refresh-disabled|quality-)/.test(message)?message.slice(0,160):'live-check-stopped-'+((error as Error).name||'error');process.exitCode=1;}
finally{await writeFile(args.output,JSON.stringify(report,null,2),'utf8');console.log('REQUESTS',requests);app.exit(process.exitCode??0);}
}
void run();
