import {describe,it,expect} from 'vitest';
import {buddyNeedsReasoning} from './buddyReasoning';
import {pickReasoningEffort} from './chatgptPlan';
describe('deliberate help routing',()=>{
 it.each(['What would be the best quest to do after this?','Which weapon should I upgrade?','Compare these two items','Think it through: how do I get there?','What should I do next?','What weapon am I having?','Do you see the rogue here?'])("escalates direct game help: %s",q=>expect(buddyNeedsReasoning(q,'user')).toBe(true));
 it.each(['Ask me a trivia question','another trivia question','Tell me a joke','How are you?','What is your best joke?','What is the best game you ever played?','Which class would you play?'])("keeps short exchanges normal: %s",q=>expect(buddyNeedsReasoning(q,'user')).toBe(false));
 it('never escalates automatic commentary',()=>expect(buddyNeedsReasoning('best strategy','idle')).toBe(false));
 it('preserves French strategy routing',()=>expect(buddyNeedsReasoning('Quelle quête devrais-je faire ensuite ?','user')).toBe(true));
 it.each(['Do you think I can kill him?','Can we win this fight?','Can I beat that boss?','Am I doing well in this fight?'])("escalates tactical follow-ups: %s",q=>expect(buddyNeedsReasoning(q,'user')).toBe(true));
 it.each(['I killed him','I can kill him','Can I take a break?','Can you tell me a joke?'])("keeps narration and conversation normal: %s",q=>expect(buddyNeedsReasoning(q,'user')).toBe(false));
 it('chooses only supported effort and tolerates catalogs without reasoning',()=>{expect(pickReasoningEffort(['none','low','high'],'deep')).toBe('high');expect(pickReasoningEffort(['low','medium'],'deep')).toBe('medium');expect(pickReasoningEffort([],'deep')).toBeNull();expect(pickReasoningEffort(['low','high'])).toBe('low');});
});
