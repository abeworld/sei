import {describe,expect,it} from 'vitest';
import {buddyIntent,buddyIntentCanSearch,buddyConversationNote,guardBuddyReply,newBuddyConversation,updateBuddyFacts} from './buddyConversation';

describe('actual-user session facts',()=>{
 it('retains a level correction independently of assistant/target claims',()=>{
  const s=newBuddyConversation();updateBuddyFacts(s,"I'm playing my Druid now. I'm actually level 28.",1);
  expect(s.facts.playerLevel?.value).toBe('28');expect(s.facts.playerClass?.value).toBe('Druid');
  for(const text of ["You're level 61, fighting a level 33 rogue.","You are level 33, not 61."]){const r=guardBuddyReply(s,text,'Please comment.');expect(r.reason).toBe('player-level-conflict');expect(r.text).toContain('level 28');}
  expect(s.facts.playerLevel?.value).toBe('28');
  expect(guardBuddyReply(s,"You're level 28 and the target is level 33.",'Can I win?').reason).toBeUndefined();
 });
 it.each(["The tooltip says I'm level 61.",'The NPC said "I am level 61".',"If I'm level 61, what next?","Why do you say that I'm level 61?","I'm not level 61.",'My pet is level 61.',"Could I say I'm level 61?","I'm level 0."])("does not confirm quoted/negated/other-unit facts: %s",text=>{
  const s=newBuddyConversation();updateBuddyFacts(s,text,1);expect(s.facts.playerLevel).toBeUndefined();
 });
 it('clears player identity on an alt/class/game switch without guessing drudge',()=>{
  const s=newBuddyConversation();updateBuddyFacts(s,"I'm a Hunter. I'm level 22.",1);
  updateBuddyFacts(s,"I'm playing my Dread now.",2);expect(s.facts.playerClass).toBeUndefined();expect(s.facts.playerLevel).toBeUndefined();
  updateBuddyFacts(s,"I'm level 28. I'm a drudge.",3);expect(s.facts.playerLevel?.value).toBe('28');expect(s.facts.playerClass).toBeUndefined();
  updateBuddyFacts(s,"I'm a Druid.",4);expect(s.facts.playerClass?.value).toBe('Druid');
  updateBuddyFacts(s,"I'm playing Factorio now.",5);expect(s.facts.game?.value).toBe('factorio');expect(s.facts.playerClass).toBeUndefined();expect(s.facts.playerLevel).toBeUndefined();
 });
 it('separates the confirmed edition from later window text and assistant guesses',()=>{
  const s=newBuddyConversation();updateBuddyFacts(s,"I'm playing World of Warcraft 3.3.5 Wrath of the Lich King.",1);
  expect(s.facts.game?.value).toBe('World of Warcraft');expect(s.facts.edition?.value).toBe('3.3.5');
  updateBuddyFacts(s,"The tooltip says Classic Era.",2);expect(s.facts.edition?.value).toBe('3.3.5');
  expect(buddyConversationNote(s,'research')).toContain('user statement');
 });
 it('invalidates an explicitly denied fact without guessing a replacement',()=>{
  const s=newBuddyConversation();updateBuddyFacts(s,"I'm playing World of Warcraft TBC. I'm level 61. I'm a Hunter.",1);
  expect(s.facts.playerLevel?.value).toBe('61');expect(s.facts.playerClass?.value).toBe('Hunter');expect(s.facts.edition?.value).toBe('TBC');
  updateBuddyFacts(s,"I'm not level 61. I'm not a Hunter. I'm not playing TBC.",2);
  expect(s.facts.playerLevel).toBeUndefined();expect(s.facts.playerClass).toBeUndefined();expect(s.facts.edition).toBeUndefined();
  const empty=newBuddyConversation();updateBuddyFacts(empty,"I'm not playing TBC.",3);expect(empty.facts).toEqual({});
 });
 it('does not erase a player correction when the game is first clarified',()=>{
  const s=newBuddyConversation();updateBuddyFacts(s,"I'm level 28. I'm a Druid.",1);updateBuddyFacts(s,"I'm playing World of Warcraft 3.3.5.",2);
  expect(s.facts.playerLevel?.value).toBe('28');expect(s.facts.playerClass?.value).toBe('Druid');expect(s.facts.edition?.value).toBe('3.3.5');
 });
});
describe('conversation owns the turn',()=>{
 it.each([
  ['Which class would you play?','opinion'],['What is your favorite character?','opinion'],
  ['What have you been doing?','social'],["You're not talking much, right?",'social'],
  ["Can you comment a little bit what's happening?",'review'],['Tell me something interesting about this game.','question'],
  ['Do you think I can kill him?','advice'],["What's my character's name?",'observation'],
  ['Search the web for the best mage build','research'],
 ])('%s -> %s',(text,intent)=>expect(buddyIntent(text)).toBe(intent));
 it('holds an opinion thread without forcing it onto a technical question',()=>{
  expect(buddyIntent('What do you think about mage?','opinion')).toBe('opinion');
  expect(buddyIntent('What is the best mage leveling build?','opinion')).toBe('advice');
  expect(buddyIntentCanSearch('opinion')).toBe(false);expect(buddyIntentCanSearch('advice')).toBe(true);
  const s=newBuddyConversation();s.opinion="I'd choose Mage for control.";expect(buddyConversationNote(s,'opinion')).toContain('not, by itself, a reason to reverse');
 });
 it('does not invent deaths or an excuse about earlier screenshots',()=>{
  const s=newBuddyConversation();
  for(const text of ["You've just died in Hillsbrad.","You're dead.","Your character is lying on the ground."]){const r=guardBuddyReply(s,text,"I was never dead.");expect(r.reason).toBe('unsupported-death');expect(r.text).not.toContain('earlier view');}
  expect(guardBuddyReply(s,"You just died; let's discuss your next attempt.",'I just died.').reason).toBeUndefined();
  expect(guardBuddyReply(s,"You're dead, but we can review it.","I'm dead.").reason).toBeUndefined();
 });
 it('guards confirmed class and edition without confusing an opponent',()=>{
  const s=newBuddyConversation();updateBuddyFacts(s,"I'm playing World of Warcraft 3.3.5. I'm a Druid. I'm level 28.",1);
  expect(guardBuddyReply(s,"You're a level 28 Hunter.",'What am I?').reason).toBe('player-class-conflict');
  expect(guardBuddyReply(s,"You're playing Classic Era with a custom addon.",'What build?').reason).toBe('edition-conflict');
  expect(guardBuddyReply(s,"You're fighting a Hunter.",'What do you see?').reason).toBeUndefined();
 });
 it('does not confuse a hypothetical or target death with the player',()=>{
  const s=newBuddyConversation();for(const text of ["If you die, we can review it.",'Your target is dead.',"You aren't dead."]){expect(guardBuddyReply(s,text,'What happened?').reason).toBeUndefined();}
 });
});
