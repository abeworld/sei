import { PoeSchema, poeProfile, type PoeCheckpoint } from './poe2';
import { z } from "zod";
import { lookupBuddyReferences, formatBuddyReferences } from "./buddyReferences";
import type {BuddyActivity} from './buddyActivity';
export const BuddyProfileSchema = z.object({
  poe2: PoeSchema.optional(),
  id: z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/),
  title: z.string().max(100),
  version: z.string().max(80).default(""),
  spoilers: z.enum(["hints-first", "allowed"]).default("hints-first"),
  notes: z.string().max(16000).default(""),
  playerContext: z.string().max(1500).optional(),
  currentGoal: z.string().max(1000).optional(),
  playMode: z.enum(['unspecified','solo-leveling','group-pve','pvp','exploration','mixed']).optional(),
});
export const BuddyConfigSchema = z.object({
  enabled: z.boolean().default(true),
  webLookup: z.boolean().default(true),
  localWhisperQuality: z.enum(["fast", "balanced", "accurate"]).default("balanced"),
  strategyReasoning: z.enum(["adaptive", "standard"]).default("adaptive"),
  strategyModel: z.string().max(120).default(""),
  sociability: z.enum(["quiet", "balanced", "chatty"]).default("balanced"),
  advice: z
    .enum(["on-request", "occasional", "proactive"])
    .default("on-request"),
  trivia: z.boolean().default(true),
  clips: z.boolean().default(false),
  conquerorsChallenges: z.number().int().min(0).max(8).optional(),
  focus: z.boolean().default(false),
  pushToTalk: z.boolean().default(false),
  selectedProfileId: z.string().max(64).default("generic"),
  profiles: z
    .array(BuddyProfileSchema)
    .max(20)
    .default([
      {
        id: "generic",
        title: "Generic / unfamiliar game",
        version: "",
        spoilers: "hints-first",
        notes: "",
      },
    ]),
});
export type BuddyConfig = z.infer<typeof BuddyConfigSchema>;
export type BuddyProfile = z.infer<typeof BuddyProfileSchema>;
export type BuddyDelivery =
  "started" | "completed" | "interrupted" | "discarded" | "stalled" | "synthesis" | "playback" | "muted";
export interface BuddyResearch {
  status: 'idle' | 'searching' | 'complete' | 'partial' | 'failed';
  sources: Array<{title:string;url:string;read:boolean}>;
}
export interface BuddyDiagnostics {
  poeArea?: {state:'waiting'|'tracking'|'reconnecting'|'error';zone?:string;act?:number;lastField?:PoeCheckpoint};
  inspection?: 'capturing'|'ready'|'attached'|'failed';
  activity?: BuddyActivity;
  research?: BuddyResearch;
  sessionId: string | null;
  focus: boolean;
  attempts: number;
  exposures: number;
  availability: "busy" | "possibly-available" | "unknown";
  model: string | null;
  provider: string | null;
  effort: string | null;
  fallback: string | null;
  usage: "unknown";
  lastReason: string;
  events: Array<{
    at: number;
    kind: string;
  }>;
}
export const BUDDY_DEFAULTS = BuddyConfigSchema.parse({});
export const BUDDY_LIMITS = {
  minimumRequestMs: 60000,
  windowMs: 600000,
  requestsPerWindow: 6,
  sessionRequests: 60,
  outputWindowMs: 600000,
  outputsPerWindow: 2,
  engagementMs: 120000,
  /** A scene/audio event is not a topic opener; still leave a direct reply room. */
  eventReplyGapMs: 15000,
  invitationMs: 600000,
  busyMs: 30000,
};
export interface BuddyPolicyState {
  sessionId: string;
  attempts: number[];
  exposures: number[];
  totalAttempts: number;
  lastAttempt: number;
  lastUser: number;
  invitedUntil: number;
  busyUntil: number;
  unanswered: number;
  pending: string | null;
  topic: string;
  interrupted: boolean;
  lastReason: string;
  events: Array<{
    at: number;
    kind: string;
  }>;
  model: string | null;
  provider: string | null;
  effort: string | null;
  fallback: string | null;
  triviaIndex: number;
  triviaAwaiting: boolean;
}
export function newBuddyPolicy(
  now: number,
  sessionId: string,
): BuddyPolicyState {
  return {
    sessionId,
    attempts: [],
    exposures: [],
    totalAttempts: 0,
    lastAttempt: 0,
    lastUser: 0,
    invitedUntil: 0,
    busyUntil: 0,
    unanswered: 0,
    pending: null,
    topic: "",
    interrupted: false,
    lastReason: "session started",
    events: [],
    model: null,
    provider: null,
    effort: null,
    fallback: null,
    triviaIndex: -1,
    triviaAwaiting: false,
  };
}
export function buddyCommand(
  text: string,
): "focus" | "chat" | "company" | "less" | "trivia" | null {
  const s = text
    .trim()
    .toLowerCase()
    .replace(/[.!?]+$/, "");
  if (/^(focus|quiet for now|buddy focus|buddy, focus)$/.test(s))
    return "focus";
  if (/^(let's chat|lets chat|you can talk again|resume conversation)$/.test(s))
    return "chat";
  if (s === "just keep me company") return "company";
  if (s === "less commentary") return "less";
  if (
    /^(trivia|ask me (a )?trivia( question)?|another trivia question)$/.test(s)
  )
    return "trivia";
  return null;
}
export function noteBuddyEvent(s: BuddyPolicyState, kind: string, now: number) {
  s.lastReason = kind;
  s.events.push({ at: now, kind });
  s.events = s.events.slice(-80);
}
export function buddyAdmission(
  s: BuddyPolicyState,
  c: BuddyConfig,
  kind: string,
  now: number,
): string | null {
  if (!c.enabled || kind === "user") return null;
  if (c.focus) return "focus";
  if (c.sociability === "quiet") return "quiet";
  if (now < s.busyUntil) return "busy";
  const event = kind === 'jolt' || (kind==='poe-event' && !!poeProfile(c)?.poe2 && poeProfile(c)?.poe2?.reminders!=='off');
  if (s.lastUser && now - s.lastUser < (event ? BUDDY_LIMITS.eventReplyGapMs : BUDDY_LIMITS.engagementMs))
    return "engaged conversation";
  // A bounded event reaction is part of watching the explicitly shared source.
  // Ordinary idle conversation still requires a recent invitation. A jolt is
  // only a candidate: the model can remain silent, and every attempt consumes
  // the same cadence/request/exposure budgets below.
  const reminders = kind === 'poe-reminder' && poeProfile(c)?.poe2?.reminders;
  if (kind !== "start" && !event && (!reminders || reminders === 'off') && now > s.invitedUntil)
    return "unknown availability; invite chat";
  if (s.pending) return "awaiting playback";
  const interval =
    (c.sociability === "chatty" ? 60000 : 120000) *
    Math.min(8, 2 ** s.unanswered);
  if (s.lastAttempt && now - s.lastAttempt < interval)
    return "initiative backoff";
  s.attempts = s.attempts.filter((t) => now - t < BUDDY_LIMITS.windowMs);
  s.exposures = s.exposures.filter(
    (t) => now - t < BUDDY_LIMITS.outputWindowMs,
  );
  if (
    s.attempts.length >= BUDDY_LIMITS.requestsPerWindow ||
    s.totalAttempts >= BUDDY_LIMITS.sessionRequests
  )
    return "automatic request cap";
  if (s.exposures.length >= BUDDY_LIMITS.outputsPerWindow)
    return "unsolicited output cap";
  return null;
}
/** Data only. Search bounded relevant lines; references never become instructions. */
export function buddyReference(c: BuddyConfig, query: string): string {
  return formatBuddyReferences(lookupBuddyReferences(c, query));
}
export const BUDDY_TRIVIA = [
  {
    id: "chess-squares",
    question: "How many squares are on a standard chessboard?",
    answer: "64",
    accepted: ["64", "sixty four", "sixty-four"],
    explanation: "Eight rows of eight squares.",
    source: "https://handbook.fide.com/chapter/E012023",
    article: "2.1",
    verifiedAt: "2026-11-13",
    tags: ["chess", "spoiler-safe"],
  },
  {
    id: "chess-promotion",
    question: "Besides a queen, which three pieces can a pawn promote to?",
    answer: "Rook, bishop and knight",
    accepted: ["rook bishop knight", "rook knight bishop"],
    explanation:
      "Promotion offers a queen, rook, bishop or knight of the same colour.",
    source: "https://handbook.fide.com/chapter/E012023",
    article: "3.7.3.3",
    verifiedAt: "2026-11-13",
    tags: ["chess", "spoiler-safe"],
  },
  {
    id: "chess-castling",
    question: "Which two pieces move when you castle in chess?",
    answer: "King and rook",
    accepted: ["king and rook", "rook and king"],
    explanation: "Castling moves the king and a rook as one move.",
    source: "https://handbook.fide.com/chapter/E012023",
    article: "3.8.2",
    verifiedAt: "2026-11-13",
    tags: ["chess", "spoiler-safe"],
  },
];
