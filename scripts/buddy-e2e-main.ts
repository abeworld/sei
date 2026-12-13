/** Offline Electron main fixture. Uses the real services, persistence,
 * preload bridge and ChatGPT wire adapter; only inference and TTS are local
 * fixtures. The orchestrator supplies an isolated directory and loopback URL.
 */
import { app, BrowserWindow, ipcMain } from 'electron';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { CharacterSchema, UserConfigSchema } from '../src/shared/characterSchema';
import { IpcChannel, type ChatMessage, type ChatMessagePush } from '../src/shared/ipc';
import type { BackseatTick } from '../src/shared/backseatIpc';
import { BuddyConfigSchema } from '../src/shared/buddyPolicy';
import { _setUserDataOverride, paths, setActiveScope } from '../src/main/paths';
import { loadConfig, saveConfig } from '../src/main/configStore';
import { getCharacter, saveCharacterRaw } from '../src/main/characterStore';
import * as chatStore from '../src/main/chat/chatStore';
import { addKnowledgeEntry } from '../src/main/knowledge/knowledgeStore';
import { writeBuddyConfig } from '../src/main/backseat/buddyStore';
import * as buddy from '../src/main/backseat/buddyService';
import * as backseat from '../src/main/backseat/backseatService';
import { poeSpeech } from '../src/main/voice/poeSpeech';
import { buddyVoiceStatus, shutdownBuddyVoice, warmBuddyVoice } from '../src/main/voice/buddyQwen';
import { createChatgptProvider } from '../src/main/llm/chatgptResponses';
import type { ChatgptSession } from '../src/main/chatgptPlan/session';

const args = JSON.parse(process.env.SEI_E2E_ARGS ?? '{}') as {
  dir: string; rendererUrl: string; preloadPath: string; endpoint: string; characterId?: string;
};
const endpoint = new URL(args.endpoint);
const rendererUrl = new URL(args.rendererUrl);
if (!['127.0.0.1', 'localhost', '[::1]'].includes(endpoint.hostname) ||
    !['127.0.0.1', 'localhost', '[::1]'].includes(rendererUrl.hostname)) {
  throw new Error('The E2E fixture requires loopback inference and renderer endpoints');
}
const id = args.characterId ?? '00000000-0000-4000-8000-000000000001';
const report = {
  characterId: id, ready: false,
  pushes: [] as Array<{ channel: string; args: unknown[] }>,
  tts: [] as Array<{ characterId: string; text: string }>,
  windowsClips: [] as string[],
  gpu: {part:'',start:0,first:0,playing:0,finished:0,packets:0},
  deliveries: [] as Array<{ characterId: string; turnId: string; state: string }>,
  ticks: [] as BackseatTick[],
  errors: [] as string[],
  ipcErrors: [] as Array<{ channel: string; message: string }>,
  providerCalls: [] as Array<{ model: string; reasoning?: string }>,
};
Object.assign(globalThis, { __buddyE2eReport: report });
process.on('unhandledRejection', error => { report.errors.push(String(error)); });
process.on('uncaughtException', error => { report.errors.push(error.stack ?? String(error)); });

app.setName('Buddy Offline E2E');
app.setPath('userData', path.join(args.dir, 'profile'));
_setUserDataOverride(path.join(args.dir, 'profile'));
setActiveScope('local');
process.env.SEI_BUDDY_V1 = '1';
delete process.env.SEI_BACKSEAT_ACT;

const nativeFetch = globalThis.fetch;
globalThis.fetch = ((input: string | URL | Request, options?: RequestInit) => {
  const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
  if (url.origin !== endpoint.origin) throw new Error(`External request blocked by offline fixture: ${url.origin}`);
  return nativeFetch(input, options);
}) as typeof fetch;
const fakeSession = {
  assertUsable() {},
  getAccessToken: async () => ({ token: 'offline-e2e-fixture', expiresAt: null }),
  reportError() {},
} as unknown as ChatgptSession;
const createProvider = (route: { model?: string; reasoning?: string } = {}) => {
  const model = route.model || 'gpt-e2e';
  report.providerCalls.push({ model, reasoning: route.reasoning });
  return createChatgptProvider({
    model, vision: 'yes', session: fakeSession,
    reasoningEffort: route.reasoning === 'deep' ? 'high' : 'low', url: endpoint.href,
  });
};
Object.assign(globalThis, {
  __buddyE2eCreateProvider: createProvider,
  __buddyE2eProvider: createProvider(),
});

let window: BrowserWindow;
let callActive = false;
const send = (channel: string, ...values: unknown[]) => {
  report.pushes.push({ channel, args: values });
  if (window && !window.isDestroyed()) window.webContents.send(channel, ...values);
};
const pushChat = (characterId: string, message: ChatMessage, speech?: ChatMessagePush['speech']) =>
  send(IpcChannel.chat.message, { characterId, message, ...(speech ? { speech } : {}) });
const charId = z.string().uuid();
const handle = (channel: string, fn: (...values: any[]) => unknown) => {
  ipcMain.handle(channel, async (_event, ...values) => {
    try { return await fn(...values); }
    catch (error) { report.ipcErrors.push({ channel, message: String(error) }); throw error; }
  });
};

function silenceWav(): ArrayBuffer {
  const samples = 2400;
  const bytes = Buffer.alloc(44 + samples * 2);
  bytes.write('RIFF'); bytes.writeUInt32LE(bytes.length - 8, 4); bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16); bytes.writeUInt16LE(1, 20); bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(16000, 24); bytes.writeUInt32LE(32000, 28);
  bytes.writeUInt16LE(2, 32); bytes.writeUInt16LE(16, 34); bytes.write('data', 36);
  bytes.writeUInt32LE(samples * 2, 40);
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

async function main() {
  await app.whenReady();
  if (process.env.SEI_BUDDY_QWEN === '1') {
    warmBuddyVoice();
    app.once('will-quit', shutdownBuddyVoice);
    handle(IpcChannel.voice.buddyVoice, () => buddyVoiceStatus());
  }
  const character = CharacterSchema.parse({
    id, name: 'Buddy Fixture', shared: false, owner: null, created: new Date().toISOString(),
    persona: { source: 'A candid gaming friend.', expanded: 'You are a candid, concise gaming friend. Give independent, evidence-based advice.' },
    metadata: { voice_id: 'fixture', punctuation: 'casual' },
  });
  await saveConfig(UserConfigSchema.parse({
    ai_backend_kind: 'local', provider: 'chatgpt', preferred_name: 'Fixture Player',
    chat_language: 'en', ui_language: 'en', tts_engine: 'local', stt_engine: 'whisper',
    analytics_opt_out: true, realistic_typing: false,
    provider_config: { chatgpt: { model: 'gpt-e2e' } },
  }));
  await saveCharacterRaw(character);
  await writeBuddyConfig(id, BuddyConfigSchema.parse({
    enabled: true, webLookup: false, clips: false, sociability: 'quiet', advice: 'on-request',
    strategyModel: 'gpt-e2e-deep',
    selectedProfileId: 'fixture', profiles: [{
      id: 'fixture', title: 'Synthetic test game', version: 'offline fixture',
      spoilers: 'hints-first', notes: 'Only describe evidence in the synthetic shared window.',
      playerContext: 'The player is testing a game companion with synthetic visual evidence.',
    }],
  }));
  await addKnowledgeEntry(id, { title: 'Fixture reference', content: 'This is a synthetic offline game fixture. The player prefers concise explanations.', source: 'text' });
  await mkdir(paths.memoryDir(id), { recursive: true });
  await writeFile(path.join(paths.memoryDir(id), 'MEMORY.md'), '# Memory\n\n- [2026-11-15T12:00:00.000Z] The player prefers concise evidence-based advice.\n');

  backseat.initBackseatService({
    pushChatMessage: pushChat,
    pushState: state => send(IpcChannel.backseat.state, state),
    pushLine: (characterId, line) => send(IpcChannel.backseat.line, { characterId, line }),
    requestClip: (characterId, requestId) => send(IpcChannel.backseat.clipRequest, { characterId, requestId }),
    isCallActive: () => callActive,
    prewarmSpeech: () => {},
  });
  buddy.setBuddyConfigSink((characterId, config) => send(IpcChannel.buddy.config, characterId, config));
  handle(IpcChannel.config.get, loadConfig);
  handle(IpcChannel.config.save, config => saveConfig(UserConfigSchema.parse(config)));
  handle(IpcChannel.chars.get, characterId => getCharacter(charId.parse(characterId)));
  handle(IpcChannel.chars.list, () => [character]);
  handle(IpcChannel.user.getProfile, () => null);
  // The fixture starts no game runtimes or discovery processes.
  handle(IpcChannel.world.get, () => ({ minecraft: { game: 'minecraft', kind: 'closed' } }));
  handle(IpcChannel.lan.get, () => ({ kind: 'closed' }));
  handle(IpcChannel.bot.getStatuses, () => []);
  handle(IpcChannel.region.status, () => ({ loc: null, blocked: false }));
  handle(IpcChannel.chat.history, characterId => chatStore.readAll(charId.parse(characterId)));
  handle(IpcChannel.buddy.get, characterId => buddy.buddyGet(charId.parse(characterId)));
  handle(IpcChannel.buddy.set, value => buddy.buddySet(charId.parse(value.characterId), value.config));
  handle(IpcChannel.buddy.focus, value => buddy.buddyFocus(charId.parse(value.characterId), z.boolean().parse(value.focus)));
  handle(IpcChannel.buddy.diagnostics, characterId => buddy.buddyDiagnostics(charId.parse(characterId)));
  handle(IpcChannel.buddy.clear, characterId => buddy.buddyClearDiagnostics(charId.parse(characterId)));
  handle(IpcChannel.buddy.feedback, value => buddy.buddyFeedback(charId.parse(value.characterId), value.verdict));
  handle(IpcChannel.buddy.delivery, value => {
    if(value.turnId===report.gpu.part && value.state==='started') report.gpu.playing=Date.now()-report.gpu.start;
    report.deliveries.push(value);
    return buddy.buddyDelivery(charId.parse(value.characterId), value.turnId, value.state);
  });
  handle(IpcChannel.backseat.start, value => backseat.startBackseat(charId.parse(value.characterId), value.sourceId, value.sourceName, value.mode, value.game, value.trigger));
  handle(IpcChannel.backseat.getState, characterId => backseat.getBackseatState(charId.parse(characterId)));
  handle(IpcChannel.backseat.tick, async (tick: BackseatTick) => {
    charId.parse(tick.characterId);
    report.ticks.push(tick);
    return backseat.handleTick(tick);
  });
  handle(IpcChannel.backseat.end, (characterId, reason) => backseat.endBackseat(charId.parse(characterId), reason));
  handle(IpcChannel.backseat.interrupt, characterId => backseat.interruptBackseat(charId.parse(characterId)));
  handle(IpcChannel.backseat.setPaused, value => backseat.setBackseatPaused(charId.parse(value.characterId), value.paused));
  handle(IpcChannel.backseat.lineHeard, value => backseat.backseatLineHeard(charId.parse(value.characterId), value.confirmId, value.completed));
  handle(IpcChannel.backseat.shareLabel, () => 'Synthetic test game');
  handle(IpcChannel.backseat.audioStart, () => ({ ok: true }));
  handle(IpcChannel.backseat.audioStop, () => {});
  handle(IpcChannel.voice.tts, (value: { characterId: string; text: string; poePart?: string; poeStream?: boolean }) => {
    report.tts.push({ characterId: value.characterId, text: value.text });
    if (value.poePart) {
      const ctx = backseat.poeSpeechContext(value.characterId, z.string().uuid().parse(value.poePart));
      if (!ctx) throw new Error('Missing pending PoE speech');
      if (process.env.SEI_BUDDY_QWEN === '1' && value.text.startsWith('Last zone detected')) {
        if (!value.poeStream) throw new Error('Missing Qwen streaming request');
        const gpu=report.gpu;
        gpu.start=Date.now();
        gpu.part=value.poePart;
        return import('../src/main/voice/tts').then(({poeVoiceTts}) => poeVoiceTts(value,{
          ...ctx,onChunk:chunk=>{
            if(!gpu.packets++)gpu.first=Date.now()-gpu.start;
            if(!window.isDestroyed()) window.webContents.send(IpcChannel.voice.ttsChunk,{streamId:'poe-'+value.poePart,chunk});
          },
        })).finally(()=>{gpu.finished=Date.now()-gpu.start;});
      }
      return poeSpeech(ctx, async () => { throw new Error('VOICE_ELEVEN_QUOTA'); }, async () => {
        report.windowsClips.push(value.text);
        return silenceWav();
      });
    }
    return silenceWav();
  });
  handle(IpcChannel.voice.callState, value => { callActive = value.active === true; });
  handle(IpcChannel.voice.greet, async (value: string | { characterId: string }) => {
    const characterId = charId.parse(typeof value === 'string' ? value : value.characterId);
    const message: ChatMessage = { id: randomUUID(), role: 'companion', text: 'Ready when you are.', ts: Date.now(), voice: true };
    await chatStore.appendMessage(characterId, message);
    pushChat(characterId, message, { more: false });
  });
  handle(IpcChannel.voice.sttPrewarm, () => {});
  handle(IpcChannel.voice.elevenKeyStatus, () => ({ present: false }));
  handle(IpcChannel.voice.overlaySet, () => {});
  handle(IpcChannel.voice.observe, () => {});
  handle(IpcChannel.voice.idleNudge, () => ({ messages: [], endCall: false }));
  handle(IpcChannel.voice.companionTurn, () => []);
  handle(IpcChannel.speech.packStatus, () => ({ packs: {} }));
  handle(IpcChannel.llm.listModels, () => ({ models: [{ id: 'gpt-e2e', name: 'Offline ChatGPT fixture', vision: true, reasoningEfforts: ['low', 'high'] }], defaultModel: 'gpt-e2e' }));
  handle(IpcChannel.llm.capabilityGet, () => ({ provider: 'chatgpt', model: 'gpt-e2e', vision: 'yes', kind: 'local' }));
  handle(IpcChannel.permissions.status, () => 'granted');
  handle(IpcChannel.permissions.requestMic, () => true);
  handle(IpcChannel.avatar.overlayLevel, () => {});
  ipcMain.on(IpcChannel.analytics.track, () => {});

  window = new BrowserWindow({ show: false, webPreferences: {
    preload: args.preloadPath, contextIsolation: true, nodeIntegration: false,
    sandbox: false, backgroundThrottling: false,
  } });
  window.webContents.setAudioMuted(true);
  window.webContents.on('render-process-gone', (_event, details) => report.errors.push(`Renderer gone: ${details.reason}`));
  window.webContents.session.webRequest.onBeforeRequest((details, callback) => {
    const protocol = new URL(details.url).protocol;
    callback({ cancel: !['file:', 'data:', 'blob:', 'devtools:'].includes(protocol) && new URL(details.url).origin !== rendererUrl.origin });
  });
  await window.loadURL(rendererUrl.href);
  report.ready = true;
}

void main().catch(error => { report.errors.push(error.stack ?? String(error)); console.error(error); app.exit(1); });
