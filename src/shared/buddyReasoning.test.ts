import {describe,it,expect} from 'vitest';
import {buddyNeedsReasoning} from './buddyReasoning';
import {pickReasoningEffort} from './chatgptPlan';
describe('deliberate help routing',()=>{
 it.each(['What would be the best quest to do after this?','Which weapon should I upgrade?','Compare these two items','Think it through: how do I get there?','What should I do next?'])("escalates direct strategy: %s",q=>expect(buddyNeedsReasoning(q,'user')).toBe(true));
 it.each(['Ask me a trivia question','another trivia question','Tell me a joke','What weapon am I having?','How are you?','What is your best joke?','What is the best game you ever played?'])("keeps short exchanges normal: %s",q=>expect(buddyNeedsReasoning(q,'user')).toBe(false));
 it('never escalates automatic commentary',()=>expect(buddyNeedsReasoning('best strategy','idle')).toBe(false));
 it('chooses only supported effort and tolerates catalogs without reasoning',()=>{expect(pickReasoningEffort(['none','low','high'],'deep')).toBe('high');expect(pickReasoningEffort(['low','medium'],'deep')).toBe('medium');expect(pickReasoningEffort([],'deep')).toBeNull();expect(pickReasoningEffort(['low','high'])).toBe('low');});
});
