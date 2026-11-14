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
} from "./buddyService";
describe("Buddy delivery lifecycle", () => {
  beforeEach(() => {
    endBuddy("buddy");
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
});
