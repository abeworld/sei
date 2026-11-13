import {describe,it,expect,vi,beforeEach} from 'vitest';
const h=vi.hoisted(()=>({backend:'local',provider:'chatgpt',catalog:[{slug:'normal',display_name:'Normal',reasoning_levels:['low','high'],default_reasoning_level:'low',accepts_images:true},{slug:'deliberate',display_name:'Deliberate',reasoning_levels:['medium','high'],default_reasoning_level:'medium',accepts_images:true}]}));
vi.mock('../configStore',()=>({loadConfig:async()=>({provider:h.provider,provider_config:{chatgpt:{model:'normal'}}})}));
vi.mock('../apiKeyStore',()=>({getAiBackendKind:async()=>h.backend,localProviderKind:async()=>h.provider,hasApiKey:async()=>false,loadApiKey:async()=>''}));
vi.mock('../chatgptPlan',()=>({chatgptSession:()=>({cachedModels:()=>h.catalog,listModels:async()=>h.catalog})}));
vi.mock('./chatgptResponses',()=>({createChatgptProvider:(o:any)=>({kind:'chatgpt',model:o.model,reasoningEffort:o.reasoningEffort,vision:o.vision,backend:'local',streaming:true,call:vi.fn()})}));
import {buildLlmProvider} from './index';
const original = structuredClone(h.catalog);
beforeEach(()=>{h.catalog=structuredClone(original);});
describe('Buddy same-account provider routing',()=>{
 it('keeps the normal route if the selected alternate loses vision',async()=>{h.catalog[1].accepts_images=false;const p=await buildLlmProvider({model:'deliberate',reasoning:'deep'});expect(p.model).toBe('normal');expect(p.requestedModel).toBe('deliberate');});
 it('does not trust an arbitrary alternate when account catalog is unavailable',async()=>{h.catalog=[];const p=await buildLlmProvider({model:'unverified',reasoning:'deep'});expect(p.model).toBe('normal');expect(p.reasoningEffort).toBeNull();expect(p.requestedModel).toBe('unverified');});

 it('keeps normal chat at configured model and supported low effort',async()=>{const p=await buildLlmProvider();expect(p.model).toBe('normal');expect(p.reasoningEffort).toBe('low');});
 it('deliberate request uses the chosen available model and supported high effort',async()=>{const p=await buildLlmProvider({model:'deliberate',reasoning:'deep'});expect(p.model).toBe('deliberate');expect(p.reasoningEffort).toBe('high');expect(p.kind).toBe('chatgpt');});
 it('uses higher supported effort on the current model when no alternative is selected',async()=>{const p=await buildLlmProvider({reasoning:'deep'});expect(p.model).toBe('normal');expect(p.reasoningEffort).toBe('high');});
});
