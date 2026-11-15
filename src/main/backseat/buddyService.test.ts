import { beforeEach, describe, it, expect, vi } from "vitest";
import { BuddyConfigSchema } from "../../shared/buddyPolicy";
vi.mock("./buddyStore", () => ({
  readBuddyConfig: async () => BuddyConfigSchema.parse({ enabled: true }),
  writeBuddyConfig: async (_id: string, c: unknown) =>
    BuddyConfigSchema.parse(c),
}));
import {
  startBuddy,
  endBuddy,
  buddyDelivery,
  buddySet,
  buddyDiagnostics,
  buddyFocus,
  reserveBuddy,
  buddyClearDiagnostics,
  beginBuddyActivity,updateBuddyActivity,queueBuddyAudio,stopBuddyActivity,
  setBuddyActiveSink,
} from "./buddyService";
import {updateBuddyFacts} from '../../shared/buddyConversation';
describe("Buddy delivery lifecycle", () => {
  beforeEach(() => {
    setBuddyActiveSink(null);
    endBuddy("buddy");
  });
  it('notifies shortcut ownership only while an enabled Buddy session exists',async()=>{
    const sink=vi.fn();setBuddyActiveSink(sink);expect(sink).toHaveBeenLastCalledWith(false);
    const s=await startBuddy('buddy');expect(sink).toHaveBeenLastCalledWith(true);
    await buddySet('buddy',{...s.config,enabled:false});expect(sink).toHaveBeenLastCalledWith(false);
    await buddySet('buddy',{...s.config,enabled:true});expect(sink).toHaveBeenLastCalledWith(true);
    endBuddy('buddy');expect(sink).toHaveBeenLastCalledWith(false);
  });
  it('measures actual first audio separately from queued text',async()=>{
    const clock=vi.spyOn(Date,'now').mockReturnValue(1000);
    try {
      const s=await startBuddy('buddy');beginBuddyActivity(s,'turn',true);
      s.pending.set('part',{group:'turn',unsolicited:false,complete:async()=>{}});
      clock.mockReturnValue(1100);queueBuddyAudio(s,'turn');expect(s.activity.firstQueuedMs).toBe(100);expect(s.activity.firstAudioMs).toBeUndefined();
      clock.mockReturnValue(1350);await buddyDelivery('buddy','part','started');expect(s.activity.firstAudioMs).toBe(350);
      clock.mockReturnValue(1500);await buddyDelivery('buddy','part','started');expect(s.activity.firstAudioMs).toBe(350);
    } finally {clock.mockRestore();}
  });
  it('refreshes shortcut call ownership after a screenless Buddy setting is saved',async()=>{
    const sink=vi.fn();setBuddyActiveSink(sink);sink.mockClear();
    await buddySet('buddy',BuddyConfigSchema.parse({enabled:true,pushToTalk:true}));
    expect(sink).toHaveBeenCalledOnce();expect(sink).toHaveBeenCalledWith(false);
  });
  it('scopes confirmed facts to the current game/player context without resetting for a goal edit',async()=>{
    const s=await startBuddy('buddy');updateBuddyFacts(s.conversation,"I'm level 28. I'm a Druid.",1);s.conversation.opinion="I'd pick Mage.";
    const c=s.config;await buddySet('buddy',{...c,profiles:c.profiles.map(p=>({...p,currentGoal:'Finish this zone'}))});
    expect(s.conversation.facts.playerLevel?.value).toBe('28');
    await buddySet('buddy',{...s.config,profiles:s.config.profiles.map(p=>({...p,title:'A different game'}))});
    expect(s.conversation.facts).toEqual({});expect(s.conversation.opinion).toBeUndefined();
    updateBuddyFacts(s.conversation,"I'm level 12.",2);endBuddy('buddy');
    expect((await startBuddy('buddy')).conversation.facts).toEqual({});
  });
  it("does not record discarded/partial speech as shared history", async () => {
    const s = await startBuddy("buddy");
    const complete = vi.fn(async () => {});
    s.pending.set("a", { group: "turn", unsolicited: true, complete });
    await buddyDelivery("buddy", "a", "discarded");
    expect(complete).not.toHaveBeenCalled();
    expect(s.policy.exposures).toHaveLength(0);
    s.pending.set("b", { group: "turn", unsolicited: true, complete });
    await buddyDelivery("buddy", "b", "started");
    await buddyDelivery("buddy", "b", "interrupted");
    expect(complete).not.toHaveBeenCalled();
    expect(s.policy.exposures).toHaveLength(1);
  });
  it("counts chunks in one turn once, persists completed clips once", async () => {
    const s = await startBuddy("buddy"),
      complete = vi.fn(async () => {});
    for (const id of ["a", "b"]) {
      s.pending.set(id, { group: "turn", unsolicited: true, complete });
      await buddyDelivery("buddy", id, "started");
      await buddyDelivery("buddy", id, "completed");
      await buddyDelivery("buddy", id, "completed");
    }
    expect(s.policy.exposures).toHaveLength(1);
    expect(complete).toHaveBeenCalledTimes(2);
    expect(s.policy.unanswered).toBe(1);
  });
  it("late callbacks cannot revive ended or focused output", async () => {
    const s = await startBuddy("buddy"),
      complete = vi.fn(async () => {});
    s.pending.set("a", { group: "turn", unsolicited: true, complete });
    await buddyFocus("buddy", true);
    await buddyDelivery("buddy", "a", "completed");
    expect(complete).not.toHaveBeenCalled();
    expect(s.policy.pending).toBeNull();
    s.pending.set("b", { group: "turn", unsolicited: false, complete });
    endBuddy("buddy");
    await buddyDelivery("buddy", "b", "completed");
    expect(complete).not.toHaveBeenCalled();
  });
  it("profile invalidation clears pending reservation without deleting the engaged topic", async () => {
    const s = await startBuddy("buddy");
    s.policy.pending = "waiting";
    s.policy.topic = "a story";
    const cancel = vi.fn();
    s.cancel = cancel;
    await buddySet("buddy", { ...s.config, selectedProfileId: "other" });
    expect(s.policy.pending).toBeNull();
    expect(s.policy.topic).toBe("a story");
    expect(cancel).toHaveBeenCalledOnce();
  });
  it("reserves silent/failed attempt and preserves caps when diagnostics deleted", async () => {
    const s = await startBuddy("buddy");
    expect(reserveBuddy(s, "start")).toBe(true);
    expect(buddyDiagnostics("buddy").attempts).toBe(1);
    buddyClearDiagnostics("buddy");
    expect(buddyDiagnostics("buddy").events).toEqual([]);
    expect(buddyDiagnostics("buddy").attempts).toBe(1);
    expect(buddyDiagnostics("buddy").usage).toBe("unknown");
  });
  it('cancels research on disable and clears sources on profile changes',async()=>{
    const s=await startBuddy('buddy');s.research={status:'searching',sources:[{title:'Guide',url:'https://example.com',read:false}]};
    const cancel=vi.fn();s.cancel=cancel;await buddySet('buddy',{...s.config,webLookup:false});
    expect(cancel).toHaveBeenCalledWith(false);expect(s.research).toEqual({status:'idle',sources:[]});
    s.research={status:'complete',sources:[{title:'Guide',url:'https://example.com',read:true}]};
    await buddySet('buddy',{...s.config,selectedProfileId:'other'});expect(buddyDiagnostics('buddy').research?.sources).toEqual([]);
  });
  it('keeps a completed research lead separate from the unfinished answer',async()=>{
    const s=await startBuddy('buddy');beginBuddyActivity(s,'turn',true);updateBuddyActivity(s,'turn','searching',5);
    s.pending.set('lead',{group:'turn',unsolicited:false,complete:vi.fn(async()=>{})});queueBuddyAudio(s,'turn');
    await buddyDelivery('buddy','lead','started');expect(s.activity.audio).toBe('speaking');
    await buddyDelivery('buddy','lead','completed');expect(s.activity).toMatchObject({generation:'searching',audio:'complete',images:5});
    s.pending.set('answer',{group:'turn',unsolicited:false,complete:vi.fn(async()=>{})});queueBuddyAudio(s,'turn');
    updateBuddyActivity(s,'turn','complete');expect(s.activity.audio).toBe('queued');
  });
  it('tracks a multi-part answer through actual playback acknowledgments',async()=>{
    const s=await startBuddy('buddy');beginBuddyActivity(s,'turn',true);updateBuddyActivity(s,'turn','complete');
    for(const id of ['a','b'])s.pending.set(id,{group:'turn',unsolicited:false,complete:vi.fn(async()=>{})});
    queueBuddyAudio(s,'turn');await buddyDelivery('buddy','a','started');expect(s.activity.audio).toBe('speaking');
    await buddyDelivery('buddy','a','completed');expect(s.activity.audio).toBe('queued');
    await buddyDelivery('buddy','b','started');await buddyDelivery('buddy','b','completed');expect(s.activity.audio).toBe('complete');
  });
  it('reports completed playback before waiting for transcript persistence',async()=>{
    const s=await startBuddy('buddy');beginBuddyActivity(s,'turn',true);updateBuddyActivity(s,'turn','complete');
    let release!:()=>void;const persisted=new Promise<void>(r=>release=r);
    s.pending.set('part',{group:'turn',unsolicited:false,complete:()=>persisted});queueBuddyAudio(s,'turn');
    const ack=buddyDelivery('buddy','part','completed');expect(s.activity.audio).toBe('complete');release();await ack;
  });
  it('ignores progress from an obsolete turn and cannot revive a stopped answer',async()=>{
    const s=await startBuddy('buddy');beginBuddyActivity(s,'old',true);beginBuddyActivity(s,'new',true);
    updateBuddyActivity(s,'old','searching');queueBuddyAudio(s,'old');stopBuddyActivity(s,'old');expect(s.activity.generation).toBe('thinking');
    s.pending.set('part',{group:'new',unsolicited:false,complete:vi.fn(async()=>{})});queueBuddyAudio(s,'new');stopBuddyActivity(s);
    await buddyDelivery('buddy','part','completed');expect(s.activity).toMatchObject({generation:'interrupted',audio:'interrupted'});
    updateBuddyActivity(s,'new','thinking');expect(s.activity.generation).toBe('interrupted');
  });
  it('focus preserves a requested answer and profile edits clear its progress',async()=>{
    const s=await startBuddy('buddy');beginBuddyActivity(s,'turn',true);await buddyFocus('buddy',true);
    expect(s.activity.generation).toBe('thinking');
    await buddySet('buddy',{...s.config,profiles:s.config.profiles.map(p=>({...p,version:'new'}))});
    updateBuddyActivity(s,'turn','complete');expect(s.activity.generation).toBe('idle');
  });
});
