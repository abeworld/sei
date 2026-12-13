import {describe,expect,it} from 'vitest';
import {buddyIntent,buddyIntentCanSearch,buddyConversationNote,guardBuddyReply,newBuddyConversation,updateBuddyFacts,BUDDY_DEATH_REVIEW_TTL_MS} from './buddyConversation';

describe('actual-user session facts',()=>{
 it('keeps a fresh conversation compatible and invalidates manual player context on explicit identity',()=>{
  expect(newBuddyConversation()).toEqual({facts:{}});
  for(const user of ["I'm a Mage.","I'm level 28.","My character's name is Mira."]){
   const s=newBuddyConversation();updateBuddyFacts(s,user,1);
   expect(s.playerContextInvalidated,user).toBe(true);
  }
  const s=newBuddyConversation();updateBuddyFacts(s,"I'm a Warrior. I'm level 22.",1);
  updateBuddyFacts(s,"I'm a Mage.",2);
  expect(s.facts.playerClass?.value).toBe('Mage');expect(s.facts.playerLevel).toBeUndefined();
  expect(s.playerContextInvalidated).toBe(true);
  expect(newBuddyConversation().playerContextInvalidated).toBeUndefined();
 });
 it.each(["I'm not level 22.","I'm not a Warrior.","My character's name is not Mira."])(
  'invalidates the manual player brief on a recognized denial even with empty session facts: %s',user=>{
   const s=newBuddyConversation();expect(updateBuddyFacts(s,user,1)).toBe(true);
   expect(s.facts).toEqual({});expect(s.playerContextInvalidated).toBe(true);
  });
 it('does not invalidate manual context from quoted, hypothetical or other-unit identity',()=>{
  for(const user of ['The NPC said "I am a Mage."',"If I'm level 22, what should I do?",'My target is a Rogue.']){
   const s=newBuddyConversation();updateBuddyFacts(s,user,1);
   expect(s.playerContextInvalidated,user).toBeUndefined();
  }
 });
 it('marks a player or game/edition switch even when no replacement player tuple is known',()=>{
  for(const change of ["I'm now on my alt.","I'm playing Factorio now.","I'm playing World of Warcraft Retail."]){
   const s=newBuddyConversation();updateBuddyFacts(s,"I'm playing World of Warcraft 3.3.5.",1);
   expect(s.playerContextInvalidated).toBeUndefined();updateBuddyFacts(s,change,2);
   expect(s.playerContextInvalidated,change).toBe(true);
   expect(s.facts.playerClass).toBeUndefined();expect(s.facts.playerLevel).toBeUndefined();
  }
 });
 it('records an edition denial before any session edition and clears it on affirmative confirmation',()=>{
  const s=newBuddyConversation();updateBuddyFacts(s,"I'm not playing 3.3.5a.",1);
  expect(s.facts.edition).toBeUndefined();expect(s.deniedEdition).toBe('3.3.5a');
  updateBuddyFacts(s,"I'm a Mage.",2);expect(s.deniedEdition).toBe('3.3.5a');
  updateBuddyFacts(s,"I'm playing World of Warcraft Retail.",3);
  expect(s.deniedEdition).toBeUndefined();expect(s.facts.edition?.value).toBe('Retail');
  const other=newBuddyConversation();updateBuddyFacts(other,"I'm not playing TBC.",1);
  expect(other.deniedEdition).toBe('tbc');expect(other.playerContextInvalidated).toBeUndefined();
  updateBuddyFacts(other,"I'm playing World of Warcraft 3.3.5a.",2);
  expect(other.deniedEdition).toBeUndefined();expect(other.facts.edition?.value).toBe('3.3.5a');
 });
 it('removes a denied edition alias without denying another family and drops denials on game reset',()=>{
  const s=newBuddyConversation();updateBuddyFacts(s,"I'm playing World of Warcraft 3.3.5.",1);
  updateBuddyFacts(s,"I'm not playing TBC.",2);expect(s.facts.edition?.value).toBe('3.3.5');
  updateBuddyFacts(s,"I'm not playing 3.3.5a.",3);expect(s.facts.edition).toBeUndefined();
  updateBuddyFacts(s,"I'm playing Factorio now.",4);expect(s.deniedEdition).toBeUndefined();
  expect(newBuddyConversation().deniedEdition).toBeUndefined();
 });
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
  ['What should I have done better if you think to not die here?','review'],
 ])('%s -> %s',(text,intent)=>expect(buddyIntent(text)).toBe(intent));
 it('holds an opinion thread without forcing it onto a technical question',()=>{
  expect(buddyIntent('What do you think about mage?','opinion')).toBe('opinion');
  expect(buddyIntent('What is the best mage leveling build?','opinion')).toBe('advice');
  expect(buddyIntentCanSearch('opinion')).toBe(false);expect(buddyIntentCanSearch('advice')).toBe(true);
  const s=newBuddyConversation();s.opinion="I'd choose Mage for control.";expect(buddyConversationNote(s,'opinion')).toContain('not, by itself, a reason to reverse');
 });
 it('continues a tactical follow-up while allowing unrelated conversation to change intent',()=>{
  expect(buddyIntent('to slow him down and playing on the red-red of the Leech King.','advice')).toBe('advice');
  expect(buddyIntent('How are you?','advice')).toBe('social');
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
 it.each([
  "If you're dead, release spirit and run back to your corpse.",
  "When you're dead, the revive option becomes available.",
  "Remember, if you're dead you can release spirit.",
  "You're dead wrong about that quest.",
  'The tooltip says "You are dead" when the encounter ends.',
 ])('preserves conditional explanations and quoted or figurative speech: %s',text=>{
  expect(guardBuddyReply(newBuddyConversation(),text,'How does death work?').reason).toBeUndefined();
 });
 it('checks a present assertion after a separate hypothetical sentence',()=>{
  expect(guardBuddyReply(newBuddyConversation(),"If you die, release spirit. You're dead now.",'How does death work?').reason).toBe('unsupported-death');
 });
 it('preserves the captured Release Spirit explanation without inventing a present death',()=>{
  const reply="Release Spirit sends your ghost to a nearby graveyard. You can then run back to your corpse to resurrect, or speak to the Spirit Healer at the graveyard, though that comes with penalties.\n\nIt doesn’t mean you’ve died now. Just what the button does if you do.";
  expect(guardBuddyReply(newBuddyConversation(),reply,'What does Release Spirit mean?')).toEqual({text:reply});
 });
 it.each([
  "It doesn't mean you've died now.",
  'That does not imply that you are dead.',
  "I'm not saying that you've died.",
 ])('preserves a negated death description: %s',reply=>{
  expect(guardBuddyReply(newBuddyConversation(),reply,'Explain the button.')).toEqual({text:reply});
 });
 it.each([
  "You've died now.",
  "It doesn't mean you've died, but you've died now.",
  "That does not imply that you are dead. You have just died.",
  "I'm not saying that you've died; your character is dead.",
 ])('still rejects an independent unsupported current-death assertion: %s',reply=>{
  expect(guardBuddyReply(newBuddyConversation(),reply,'Explain the button.').reason).toBe('unsupported-death');
 });
});

describe('reported past deaths and current-state claims',()=>{
 it.each([
  'I died because I could not escape.',
  'I just died, but I was not stunned.',
  'I was killed because I did not heal.',
  'My character died. I was not paying attention.',
  'Why did I die there?',
 ])('recognizes a scoped past report despite unrelated negation: %s',user=>{
  const s=newBuddyConversation();updateBuddyFacts(s,user,1000);
  expect(s.lastReportedDeath).toEqual({at:1000});
  expect(guardBuddyReply(s,'You died. We can review your next attempt.',user,1000).reason).toBeUndefined();
 });

 it.each([
  'If I died, what would happen?',
  'The NPC said "I just died."',
  'I said I died earlier.',
  "I'm not saying I died.",
  "It doesn't mean I died.",
  'Do you think I died?',
  'I think I died.',
  'I died?',
  "I'm dead serious.",
  "I'm dead wrong about that.",
  "'I'm dead' is a line from the game.",
  'What should I have done better if you think to not die here?',
 ])('does not turn a hypothetical, quote or avoidance question into a death report: %s',user=>{
  const s=newBuddyConversation();updateBuddyFacts(s,user,1000);
  expect(s.lastReportedDeath).toBeUndefined();
  expect(guardBuddyReply(s,'You died.',user,1000).reason).toBe('unsupported-death');
 });

 it('keeps qualified historical uncertainty for the exact review request without confirming a death',()=>{
  const s=newBuddyConversation(),user='What should I have done better if you think to not die here?';
  updateBuddyFacts(s,user,1000);
  const reply="I can't tell why you died from this still. Tell me what happened at the deciding moment.";
  expect(guardBuddyReply(s,reply,user,1000)).toEqual({text:reply});
  expect(s.lastReportedDeath).toBeUndefined();
  expect(guardBuddyReply(s,"You're dead now.",user,1000).reason).toBe('unsupported-death');
  expect(guardBuddyReply(s,'You died because you wasted your escape.',user,1000).reason).toBe('unsupported-death');
 });

 it('retains a reported past event for follow-ups without asserting a current or new death',()=>{
  const s=newBuddyConversation();updateBuddyFacts(s,'I died because I could not escape.',1000);
  updateBuddyFacts(s,'Have you seen it?',2000);
  const reply="You died. I can't reconstruct the sequence from this still; tell me the deciding moment.";
  expect(guardBuddyReply(s,reply,'Have you seen it?',2000)).toEqual({text:reply});
  for(const current of ["You're dead now.","You've just died.",'You died again.','Your character is dead.']){
   expect(guardBuddyReply(s,current,'Have you seen it?',2000).reason).toBe('unsupported-death');
  }
 });

 it('allows an explicit current report despite unrelated negation without retaining current state',()=>{
  const s=newBuddyConversation(),user="I'm dead and my escape is not available.";
  updateBuddyFacts(s,user,1000);
  expect(guardBuddyReply(s,"You're dead now.",user,1000).reason).toBeUndefined();
  expect(guardBuddyReply(s,"You're dead now.",'Have you seen it?',2000).reason).toBe('unsupported-death');
 });

 it('does not turn an old event reported this turn into a new or current death',()=>{
  for(const user of ['I died yesterday.','I was dead in the previous fight.','I died because I could not escape.']){
   const s=newBuddyConversation();updateBuddyFacts(s,user,1000);
   expect(guardBuddyReply(s,'You died. We can discuss that fight.',user,1000).reason).toBeUndefined();
   expect(guardBuddyReply(s,"You've just died.",user,1000).reason).toBe('unsupported-death');
   expect(guardBuddyReply(s,"You're dead now.",user,1000).reason).toBe('unsupported-death');
  }
  expect(guardBuddyReply(newBuddyConversation(),"You've just died.",'I just died because I could not escape.',1000).reason).toBeUndefined();
 });

 it('clears a denied report and expires past-event context',()=>{
  const s=newBuddyConversation();updateBuddyFacts(s,'I died.',1000);
  expect(guardBuddyReply(s,'You died.','Review that fight.',1001+BUDDY_DEATH_REVIEW_TTL_MS).reason).toBe('unsupported-death');
  updateBuddyFacts(s,'I did not die; I escaped.',2000);
  expect(s.lastReportedDeath).toBeUndefined();
  expect(guardBuddyReply(s,'You died.','Have you seen it?',2001).reason).toBe('unsupported-death');
  expect(guardBuddyReply(s,"I can't tell why you died.",'I did not die.',2001).reason).toBe('unsupported-death');
  const fresh=newBuddyConversation();
  expect(guardBuddyReply(fresh,'You died.','Have you seen it?',2001).reason).toBe('unsupported-death');
 });

 it('clears the event on a player, game or edition change',()=>{
  for(const change of ["I'm now on my alt.","I'm playing Factorio now.","I'm playing World of Warcraft Retail."]){
   const s=newBuddyConversation();updateBuddyFacts(s,"I'm playing World of Warcraft 3.3.5. I'm a Warrior. I'm level 22.",1);
   updateBuddyFacts(s,'I died.',1000);updateBuddyFacts(s,change,2000);
   expect(s.lastReportedDeath,change).toBeUndefined();
   expect(guardBuddyReply(s,'You died.','Have you seen it?',2001).reason).toBe('unsupported-death');
  }
 });
});
