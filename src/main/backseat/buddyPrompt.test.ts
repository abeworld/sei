import {describe,expect,it} from 'vitest';
import {buildSystemBlocks} from '../chat/chatPrompts';
import {BUDDY_CONVERSATION_CONTRACT} from '../../shared/buddyConversation';
const args={persona:{source:'A dry, curious friend.',expanded:'A dry, curious friend.'},name:'Buddy',preferredName:'',proactiveness:1,punctuation:'casual' as const,voiceCall:true,voiceSpeech:'text' as const,openWorldDetected:false,inGame:false,memory:'',summary:'',knowledge:''};
describe('real Buddy prompt composition',()=>{
 it('uses a watching surface without Minecraft world/LAN status',()=>{
  const prompt=buildSystemBlocks({...args,surface:'backseat',extraStable:BUDDY_CONVERSATION_CONTRACT}).map(b=>b.text).join('\n');
  expect(prompt).toContain('watching the user');expect(prompt).toContain('A dry, curious friend.');expect(prompt).toContain('Default tastes');
  expect(prompt).not.toContain('World status: no open Minecraft world');expect(prompt).not.toContain('You cannot see their screen');
  expect(prompt).toContain('recommendation, reason');expect(prompt).toContain('Warmth does not require agreement');
 });
 it('preserves ordinary chat connection behavior',()=>{
  expect(buildSystemBlocks(args).map(b=>b.text).join('\n')).toContain('World status: no open Minecraft world');
 });
});
