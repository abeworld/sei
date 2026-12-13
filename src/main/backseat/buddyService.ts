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
import {idleBuddyActivity,buddyActivityBusy,type BuddyActivity} from '../../shared/buddyActivity';
import {newBuddyConversation,buddyGameScope,type BuddyConversation} from '../../shared/buddyConversation';
export interface BuddyRuntime {
  config: BuddyConfig;
  policy: BuddyPolicyState;
  pending: Map<
    string,
    {
      group: string;
      unsolicited: boolean;
      complete: () => Promise<void>;
      started?: boolean;
    }
  >;
  exposed: Set<string>;
  poeArea?:BuddyDiagnostics['poeArea'];
  inspection?: BuddyDiagnostics['inspection'];
  research: BuddyResearch;
  activity: BuddyActivity;
  conversation: BuddyConversation;
  deliveryTrace?: (state:BuddyDelivery,part:string,group:string)=>void;
  clearTrace?: ()=>void;
  cancel?: (unsolicitedOnly?:boolean) => void;
}
const live = new Map<string, BuddyRuntime>();
let configSink: ((id: string, config: BuddyConfig) => void) | null = null;
let activeSink: ((active: boolean) => void) | null = null;
const notifyActive = () => activeSink?.([...live.values()].some(state => state.config.enabled));
export function setBuddyActiveSink(sink: typeof activeSink): void {
  activeSink = sink;
  notifyActive();
}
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
    activity: idleBuddyActivity(),
    conversation: newBuddyConversation(),
  };
  live.set(id, state);
  notifyActive();
  return state;
}
export function endBuddy(id: string) {
  live.delete(id);
  notifyActive();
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
    notifyActive();
    const before=old.profiles.find(p=>p.id===old.selectedProfileId),after=config.profiles.find(p=>p.id===config.selectedProfileId);
    if(buddyGameScope(before)!==buddyGameScope(after)||before?.playerContext!==after?.playerContext)s.conversation=newBuddyConversation();
    // A profile edit is newer than the level we heard earlier in this call.
    if(before?.poe2&&after?.poe2&&before.poe2.level!==after.poe2.level)
      delete s.conversation.facts.playerLevel;
    const profileChanged=old.selectedProfileId!==config.selectedProfileId || JSON.stringify(old.profiles.find(p=>p.id===old.selectedProfileId))!==JSON.stringify(config.profiles.find(p=>p.id===config.selectedProfileId));
    const researchChanged=old.webLookup!==config.webLookup;
    if(profileChanged || researchChanged || old.focus!==config.focus || old.enabled!==config.enabled){
      const focusOnly=!profileChanged && !researchChanged && old.enabled===config.enabled;
      s.cancel?.(focusOnly);
      for(const [id,p] of s.pending)if(!focusOnly||p.unsolicited)s.pending.delete(id);
      s.policy.pending = [...s.pending.values()].some(p=>p.unsolicited)?s.policy.pending:null;
      if(profileChanged||researchChanged)s.research={status:'idle',sources:[]};
      if(profileChanged||researchChanged||!config.enabled)s.activity=idleBuddyActivity();
      else if(!focusOnly||!s.activity.requested)stopBuddyActivity(s);
      noteBuddyEvent(
        s.policy,
        "settings changed: obsolete output invalidated",
        Date.now(),
      );
    }
  }
  configSink?.(id, config);
  await writeBuddyConfig(id, config);
  // There need not be a share runtime: a live screenless call can still use
  // Buddy's deliberate microphone input and its app-lifetime shortcuts.
  notifyActive();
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
    poeArea:s?.poeArea,
    inspection: s?.inspection,
    activity: s?.activity ?? idleBuddyActivity(),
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
  if (!["started", "completed", "interrupted", "discarded", "stalled", "synthesis", "playback", "muted"].includes(state))
    throw new Error("Invalid delivery");
  const s = live.get(id);
  const p = s?.pending.get(turnId);
  if (!s || !p) return;
  if(state==='started')p.started=true;
  if (state === 'started' && s.activity.turn === p.group && s.activity.firstAudioMs === undefined) {
    s.activity.firstAudioMs = Math.max(0, Date.now() - s.activity.startedAt);
    noteBuddyEvent(s.policy, `latency:first-audio=${s.activity.firstAudioMs}ms`, Date.now());
  }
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
  if (state !== "started") s.pending.delete(turnId);
  if(s.activity.turn===p.group && s.activity.generation!=='interrupted' && s.activity.generation!=='failed'){
    const remaining=[...s.pending.values()].filter(x=>x.group===p.group);
    s.activity.audio=remaining.some(x=>x.started)?'speaking':remaining.length?'queued':state==='completed'?'complete':'interrupted';
    s.activity.updatedAt=Date.now();
  }
  if (state === "completed") {
    if (s.config.focus && p.unsolicited) return;
    await p.complete();
  }
  if (!s.pending.size) s.policy.pending = null;
}
export function beginBuddyActivity(s:BuddyRuntime,turn:string,requested:boolean):void {
  s.activity={...idleBuddyActivity(),turn,generation:'thinking',requested,startedAt:Date.now(),updatedAt:Date.now()};
}
export function updateBuddyActivity(s:BuddyRuntime,turn:string,generation:BuddyActivity['generation'],images?:number):void {
  if(s.activity.turn!==turn||s.activity.generation==='interrupted'||s.activity.generation==='failed')return;
  s.activity={...s.activity,generation,updatedAt:Date.now(),...(images===undefined?{}:{images})};
}
export function queueBuddyAudio(s:BuddyRuntime,turn:string):void {
  if(s.activity.turn!==turn||s.activity.generation==='interrupted'||s.activity.generation==='failed')return;
  s.activity.firstQueuedMs ??= Math.max(0, Date.now() - s.activity.startedAt);
  s.activity.audio=s.activity.audio==='speaking'?'speaking':'queued';s.activity.updatedAt=Date.now();
}
export function stopBuddyActivity(s:BuddyRuntime,turn?:string):void {
  if((turn&&s.activity.turn!==turn)||!buddyActivityBusy(s.activity))return;
  s.activity={...s.activity,generation:'interrupted',audio:'interrupted',updatedAt:Date.now()};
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
    s.clearTrace?.();
    s.research={status:'idle',sources:[]};
    s.policy.lastReason = "diagnostics cleared";
  }
}
