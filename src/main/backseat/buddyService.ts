import { randomUUID } from "node:crypto";
import {
  BuddyConfigSchema,
  buddyAdmission,
  newBuddyPolicy,
  noteBuddyEvent,
  type BuddyConfig,
  type BuddyPolicyState,
  type BuddyDiagnostics,
  type BuddyDelivery,
  type BuddyResearch,
} from "../../shared/buddyPolicy";
import { readBuddyConfig, writeBuddyConfig } from "./buddyStore";
export interface BuddyRuntime {
  config: BuddyConfig;
  policy: BuddyPolicyState;
  pending: Map<
    string,
    {
      group: string;
      unsolicited: boolean;
      complete: () => Promise<void>;
    }
  >;
  exposed: Set<string>;
  research: BuddyResearch;
  deliveryTrace?: (state:BuddyDelivery,part:string,group:string)=>void;
  cancel?: (unsolicitedOnly?:boolean) => void;
}
const live = new Map<string, BuddyRuntime>();
let configSink: ((id: string, config: BuddyConfig) => void) | null = null;
export function setBuddyConfigSink(sink: typeof configSink) {
  configSink = sink;
}
export async function startBuddy(id: string): Promise<BuddyRuntime> {
  const config = await readBuddyConfig(id);
  const state = {
    config,
    policy: newBuddyPolicy(Date.now(), randomUUID()),
    pending: new Map(),
    exposed: new Set<string>(),
    research: {status:'idle' as const,sources:[]},
  };
  live.set(id, state);
  return state;
}
export function endBuddy(id: string) {
  live.delete(id);
}
export async function buddyGet(id: string) {
  return live.get(id)?.config ?? readBuddyConfig(id);
}
export async function buddySet(id: string, value: unknown) {
  const config = BuddyConfigSchema.parse(value);
  const s = live.get(id);
  if (s) {
    const old = s.config;
    s.config = config;
    const profileChanged=old.selectedProfileId!==config.selectedProfileId || JSON.stringify(old.profiles.find(p=>p.id===old.selectedProfileId))!==JSON.stringify(config.profiles.find(p=>p.id===config.selectedProfileId));
    const researchChanged=old.webLookup!==config.webLookup;
    if(profileChanged || researchChanged || old.focus!==config.focus || old.enabled!==config.enabled){
      const focusOnly=!profileChanged && !researchChanged && old.enabled===config.enabled;
      s.cancel?.(focusOnly);
      for(const [id,p] of s.pending)if(!focusOnly||p.unsolicited)s.pending.delete(id);
      s.policy.pending = [...s.pending.values()].some(p=>p.unsolicited)?s.policy.pending:null;
      if(profileChanged||researchChanged)s.research={status:'idle',sources:[]};
      noteBuddyEvent(
        s.policy,
        "settings changed: obsolete output invalidated",
        Date.now(),
      );
    }
  }
  configSink?.(id, config);
  await writeBuddyConfig(id, config);
  return config;
}
export async function buddyFocus(id: string, focus: boolean) {
  const c = await buddyGet(id);
  await buddySet(id, { ...c, focus });
}
export function buddyFeedback(
  id: string,
  verdict: "useful" | "annoying" | "wrong",
) {
  if (!["useful", "annoying", "wrong"].includes(verdict))
    throw new Error("Invalid feedback");
  const s = live.get(id);
  if (s) noteBuddyEvent(s.policy, `feedback:${verdict}`, Date.now());
}
export function buddyDiagnostics(id: string): BuddyDiagnostics {
  const s = live.get(id);
  return {
    research: s?.research ?? {status:'idle',sources:[]},
    sessionId: s?.policy.sessionId ?? null,
    focus: s?.config.focus ?? false,
    attempts: s?.policy.totalAttempts ?? 0,
    exposures: s?.policy.exposures.length ?? 0,
    availability: !s
      ? "unknown"
      : Date.now() < s.policy.busyUntil
        ? "busy"
        : Date.now() < s.policy.invitedUntil
          ? "possibly-available"
          : "unknown",
    model: s?.policy.model ?? null,
    provider: s?.policy.provider ?? null,
    effort: s?.policy.effort ?? null,
    fallback: s?.policy.fallback ?? null,
    usage: "unknown",
    lastReason: s?.policy.lastReason ?? "No live share",
    events: s?.policy.events ?? [],
  };
}
export async function buddyDelivery(
  id: string,
  turnId: string,
  state: BuddyDelivery,
) {
  if (!["started", "completed", "interrupted", "discarded"].includes(state))
    throw new Error("Invalid delivery");
  const s = live.get(id);
  const p = s?.pending.get(turnId);
  if (!s || !p) return;
  if (
    p.unsolicited &&
    (state === "started" || state === "interrupted" || state === "completed") &&
    !s.exposed.has(p.group)
  ) {
    s.exposed.add(p.group);
    s.policy.exposures.push(Date.now());
    s.policy.unanswered++;
  }
  noteBuddyEvent(s.policy, `delivery:${state}`, Date.now());
  s.deliveryTrace?.(state,turnId,p.group);
  if (state === "completed") {
    s.pending.delete(turnId);
    if (s.config.focus && p.unsolicited) return;
    await p.complete();
  } else if (state !== "started") s.pending.delete(turnId);
  if (!s.pending.size) s.policy.pending = null;
}
export function reserveBuddy(s: BuddyRuntime, kind: string) {
  const now = Date.now();
  const why = buddyAdmission(s.policy, s.config, kind, now);
  if (why) {
    noteBuddyEvent(s.policy, `suppressed:${why}`, now);
    return false;
  }
  if (kind !== "user" && s.config.enabled) {
    s.policy.attempts.push(now);
    s.policy.totalAttempts++;
    s.policy.lastAttempt = now;
  }
  return true;
}

export function buddyClearDiagnostics(id: string): void {
  const s = live.get(id);
  if (s) {
    s.policy.events = [];
    s.research={status:'idle',sources:[]};
    s.policy.lastReason = "diagnostics cleared";
  }
}
