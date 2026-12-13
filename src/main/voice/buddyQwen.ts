import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import type { BuddySpeaker, BuddyVoiceStatus } from '../../shared/ipc';
import type { PoeSpeechContext } from './poeSpeech';

export function buddyLocalVoice(): boolean {
  return process.env.SEI_BUDDY_V1 === '1' && process.env.SEI_BUDDY_QWEN === '1';
}

const root = join(process.env.LOCALAPPDATA ?? '', 'BuddyV1', 'Qwen');
const preference = join(root, 'speaker.txt');
const status: BuddyVoiceStatus = { speaker: 'Aiden', state: 'unavailable', clips: 0, audioSeconds: 0, peakMiB: 0 };
let worker: ChildProcessWithoutNullStreams | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
let retryAfter = 0;
let closing = false;
let nextId = 0;
let deferRemindersUntil = 0;
let monitor: ReturnType<typeof setInterval> | undefined;
type Output = Pick<PoeSpeechContext,'onChunk'|'timing'|'unsolicited'>;
type Job = Output & {
  id: number;
  queued: number;
  started: number;
  first?: number;
  deadline: number;
  cancelled?: number;
  text: string;
  language: 'French' | 'English';
  active: () => boolean;
  resolve: (audio: ArrayBuffer) => void;
  reject: (error: Error) => void;
};
let current: Job | undefined;
const waiting: Job[] = [];

function stop(reason: string) {
  clearTimeout(timer);
  clearInterval(monitor);
  const old = worker;
  worker = undefined;
  old?.stdin.end();
  old?.kill();
  status.state = status.speaker === 'Windows' ? 'windows' : 'unavailable';
  status.reason = reason;
  retryAfter = Date.now() + (reason === 'QWEN_TIMEOUT' ? 5_000 : 60_000);
  const error = new Error('VOICE_' + reason);
  current?.reject(error);
  current = undefined;
  for (const job of waiting.splice(0)) job.reject(error);
}

export function shutdownBuddyVoice() {
  closing = true;
  stop('QWEN_STOPPED');
}

function cancel(job: Job, reason: string) {
  if (job.cancelled) return;
  job.cancelled = Date.now();
  job.reject(new Error(reason));
  worker?.stdin.write(JSON.stringify({cancel:job.id}) + '\n');
}

function pump() {
  if (!worker || current || status.state !== 'ready') return;
  while (waiting.length) {
    const job = waiting.shift()!;
    if (!job.active()) {
      job.reject(new Error('VOICE_STALE'));
      continue;
    }
    current = job;
    job.started = Date.now();
    job.deadline = job.started + (job.onChunk ? 6500 : 15000);
    monitor = setInterval(() => {
      if (job.cancelled) {
        // A cooperative cancellation normally completes at the next codec block.
        if (Date.now() - job.cancelled > 4000) stop('QWEN_TIMEOUT');
      } else if (!job.active()) cancel(job,'VOICE_STALE');
      else if (Date.now() > job.deadline) cancel(job,'VOICE_QWEN_TIMEOUT');
    }, 80);
    worker.stdin.write(JSON.stringify({id:job.id, stream:!!job.onChunk, optional:job.unsolicited,
      speaker: status.speaker, language: job.language, text: job.text}) + '\n');
    return;
  }
}

function receive(line: string) {
  const message = JSON.parse(line);
  clearTimeout(timer);
  if (message.error === 'LOW_VRAM' || message.error === 'NO_CUDA') {
    stop('QWEN_' + message.error);
    return;
  }
  if (message.ready && status.state === 'warming') {
    status.state = 'ready';
    status.reason = undefined;
    return;
  }
  if (!current || current.id !== message.id) throw new Error('Unexpected worker response');
  const job = current;
  if (message.chunk) {
    if (job.cancelled) return;
    if (!job.active()) return cancel(job,'VOICE_STALE');
    job.first ??= Date.now();
    job.deadline = Date.now() + 4500;
    job.onChunk?.(Uint8Array.from(Buffer.from(message.chunk,'base64')).buffer);
    return;
  }
  clearInterval(monitor);
  current = undefined;
  job.timing?.({queueMs:job.started-job.queued, firstChunkMs:(job.first ?? Date.now())-job.started,
    generationMs:Date.now()-job.started, cancelled:!!(job.cancelled || message.cancelled),
    ...(job.cancelled ? {cancelMs:Date.now()-job.cancelled} : {}),
    peakMiB:message.peakMiB ?? 0, freeMiB:message.freeMiB ?? 0});
  const wav = Buffer.from(typeof message.audio === 'string' ? message.audio : '', 'base64');
  if (job.cancelled || message.cancelled || !job.active()) job.reject(new Error('VOICE_STALE'));
  else if (job.first && message.seconds > 0 && wav.length) {
    // When synthesis falls behind real time, leave the GPU to the game
    // and direct questions until load has a chance to settle.
    deferRemindersUntil = message.ms > message.seconds * 1000 ? Date.now()+30_000 : 0;
    status.peakMiB = message.peakMiB;
    status.clips++;
    status.audioSeconds += message.seconds;
    job.resolve(Uint8Array.from(wav).buffer); // last MP3 frames, in order after the pushes
  }
  else if (wav.length <= 44 || wav.toString('ascii', 0, 4) !== 'RIFF' ||
           wav.toString('ascii', 8, 12) !== 'WAVE' || !wav.readUInt32LE(28)) {
    job.reject(new Error('VOICE_QWEN_FAILED'));
  } else {
    status.peakMiB = message.peakMiB;
    status.clips++;
    status.audioSeconds += (wav.length - 44) / wav.readUInt32LE(28);
    job.resolve(Uint8Array.from(wav).buffer);
  }
  pump();
}

function start() {
  if (worker || closing || !buddyLocalVoice()) return;
  if (status.speaker === 'Windows') {
    status.state = 'windows';
    return;
  }
  status.state = 'warming';
  status.reason = undefined;
  const child = spawn(join(root, 'venv', 'Scripts', 'python.exe'),
    ['-I', '-u', join(process.cwd(), 'scripts', 'buddy-qwen.py')], { windowsHide: true });
  worker = child;
  const fail = () => { if (worker === child) stop('QWEN_FAILED'); };
  timer = setTimeout(fail, 120_000);
  child.on('error', fail);
  child.on('exit', fail);
  child.stdin.on('error', fail);
  child.stderr.resume(); // Never copy model logs or speech text into the call journal.
  createInterface({input: child.stdout}).on('line', line => {
    if (worker !== child) return;
    try { receive(line); } catch { fail(); }
  });
}

export function warmBuddyVoice() {
  if (!buddyLocalVoice()) return;
  try {
    const saved = readFileSync(preference, 'utf8').trim();
    if (saved === 'Ryan' || saved === 'Windows' || saved === 'Aiden') status.speaker = saved;
  } catch { /* First launch uses Aiden. */ }
  start();
}

export function buddyVoiceStatus(speaker?: BuddySpeaker): BuddyVoiceStatus {
  if (speaker && buddyLocalVoice()) {
    if (status.speaker !== speaker) {
      writeFileSync(preference, speaker, 'utf8');
      status.speaker = speaker;
    }
    if (speaker === 'Windows') stop('WINDOWS');
    else start();
  }
  return {...status};
}

// A paragraph can exceed the GPU watchdog. Prefer a sentence or a clause,
// otherwise use a word boundary. Leave long single tokens (e.g. URLs) intact.
export function qwenSpeechParts(text: string): string[] {
  const parts: string[] = [];
  let rest = text.trim();
  while (rest.length > 110) {
    const head = rest.slice(0, 111);
    const ends = [...head.matchAll(/\S(?=\s)/g)].map(m => m.index! + 1).reverse();
    const split = ends.find(i => i >= 35 && /[.!?]/.test(head[i - 1]))
      ?? ends.find(i => i >= 45 && /[,;:]/.test(head[i - 1]))
      ?? ends.find(i => rest.length - i >= 25)
      ?? ends[0] ?? rest.search(/\s/);
    if (split <= 0) break;
    parts.push(rest.slice(0, split));
    rest = rest.slice(split).trimStart();
  }
  if (rest) parts.push(rest);
  return parts;
}

export function prepareBuddyLine(input: string) {
  const plain = input.replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/gi, '$1')
    .replace(/https?:\/\/\S+|[*_~\x60#]/gi, ' ').replace(/\s+/g, ' ').trim();
  const french = /[àâçèéêëîïôùûœ]|\b(les|une|dans|avec|pour|ton|toi|tu|cette|suis|est|sur|avant|voici|votre|vous|garde|vers|niveau|froid|puis|carte|prochain|fais|va|prends|bonjour|oui|merci|maintenant)\b/i.test(plain)
    || /(?:^|\s)[ldjcn]['’]\w/i.test(plain);
  const text = plain.replace(/\bpoe\s*2\b/gi, french ? 'Path of Exile deux' : 'Path of Exile two')
    .replace(/\bDPS\b/g, french ? 'dégâts par seconde' : 'damage per second')
    .replace(/(\d)\s*%/g, french ? '$1 pour cent' : '$1 percent')
    .replace(/(^|\s)\+(?=\d)/g, '$1plus ')
    .replace(/\b(\d+)\s*ES\b/g, french ? '$1 de bouclier d’énergie' : '$1 energy shield')
    .replace(/\b([2-6])L bow\b/gi, '$1 link bow');
  return { text, language: french ? 'French' as const : 'English' as const };
}

export function qwenClip(line: ReturnType<typeof prepareBuddyLine>, active: () => boolean, output: Output = {}): Promise<ArrayBuffer> {
  if (status.state === 'unavailable' && Date.now() >= retryAfter) start();
  if (status.state !== 'ready') return Promise.reject(new Error('VOICE_' + (status.reason ?? 'QWEN_WARMING')));
  for (let i=waiting.length-1;i>=0;i--) {
    if (!waiting[i].active() || (!output.unsolicited && waiting[i].unsolicited))
      waiting.splice(i,1)[0].reject(new Error('VOICE_STALE'));
  }
  if (current && (!current.active() || (current.unsolicited && !output.unsolicited))) cancel(current,'VOICE_STALE');
  if (output.unsolicited && (Date.now()<deferRemindersUntil || (current && !current.unsolicited)))
    return Promise.reject(new Error('VOICE_STALE'));
  if (line.text.length > 480 || waiting.length >= 5) return Promise.reject(new Error('VOICE_QWEN_BUSY'));
  return new Promise((resolve, reject) => {
    waiting.push({...line, ...output, id:++nextId, queued:Date.now(), started:0, deadline:0, active, resolve, reject});
    pump();
  });
}
