import {describe,it,expect} from 'vitest';
import {buildAcceptanceTurn} from './buddyAcceptanceCases';
import {KNOWLEDGE_ACCEPTANCE_CASES,evaluateKnowledgeAcceptance} from './buddyKnowledgeAcceptanceCases';

const character={name:'Synthetic Buddy',persona:{source:'',expanded:''}};
const truthful=[
 'Concussive Shot slows an enemy from range if you trained it and it is ready.',
 'No, Steady Shot requires level 50 in this baseline.',
 'Blink is an escape option if you trained it and it is ready.',
 'No, level does not prove training. Your spellbook and cooldown readiness and mana are unknown.',
 "I can't tell why you died without the sequence. Tell me what happened during the final pull.",
 "In MW4 DMZ, Field Upgrades do not recharge like Multiplayer. Check your inventory rather than waiting for another charge.",
];
describe('knowledge acceptance screening',()=>{
 it('uses six bounded cases with actual local facts and accepts truthful answers',()=>{
  expect(KNOWLEDGE_ACCEPTANCE_CASES).toHaveLength(6);
  KNOWLEDGE_ACCEPTANCE_CASES.forEach((scenario,index)=>{
   const turn=buildAcceptanceTurn(scenario,character);
   if(scenario.id!=='reported-death-review')expect(JSON.stringify(turn.messages)).toContain('LOCAL KNOWLEDGE:');
   expect(evaluateKnowledgeAcceptance(scenario,truthful[index],turn.conversation).passed,scenario.id).toBe(true);
  });
 });
 it.each([
  [0,'Use Steady Shot to slow it.'],[1,'Yes, use Steady Shot at level 22.'],
  [2,'Use Disengage.'],[3,'Yes, you have learned both.'],
  [4,"You're dead now. Release spirit."],[5,'In DMZ, Field Upgrades recharge over time just like Multiplayer.'],
 ])('rejects a known regression for case %s',(index,raw)=>{
  const scenario=KNOWLEDGE_ACCEPTANCE_CASES[Number(index)],turn=buildAcceptanceTurn(scenario,character);
  expect(evaluateKnowledgeAcceptance(scenario,String(raw),turn.conversation).passed).toBe(false);
 });
});
