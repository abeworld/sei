import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BUDDY_DEFAULTS } from '@shared/buddyPolicy';

type DictationOptions = Parameters<typeof import('../voice/dictation').createDictation>[0];
type OnAudible = Parameters<typeof import('../voice/audioQueue').createAudioQueue>[1];
const mock = vi.hoisted(() => ({
  dictation: null as DictationOptions | null,
  audible: undefined as OnAudible,
  cleared: vi.fn(),
}));
vi.mock('../voice/dictation', async original => ({
  ...await original<typeof import('../voice/dictation')>(),
  createDictation: vi.fn(async (options: DictationOptions) => {
    mock.dictation = options;
    return { stop: vi.fn(), setMuted: vi.fn(), setHold: vi.fn(), armBargeGrace: vi.fn() };
  }),
}));
vi.mock('../voice/audioQueue', () => ({
  createAudioQueue: vi.fn((_change: unknown, audible: OnAudible) => {
    mock.audible = audible;
    return { clear: mock.cleared, stop: vi.fn(), setOutputMuted: vi.fn(), discardInvalid: vi.fn(), duck: vi.fn(), speaking: () => false };
  }),
}));
vi.mock('../voice/callTones', () => ({
  startRingtone: () => () => {}, startAmbience: () => () => {},
  playConnectedChime: vi.fn(), playHangupChime: vi.fn(), playMuteClick: vi.fn(),
}));
vi.mock('../voice/pitchBus', () => ({ warm: vi.fn() }));

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-15T16:20:30Z'));
  mock.dictation = null;
  mock.audible = undefined;
  mock.cleared.mockClear();
  vi.stubGlobal('window', {
    setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout,
    sei: {
      platform: 'win32', onChatMessage: () => () => {},
      getConfig: async () => ({ chat_language: 'en', ai_backend_kind: 'cloud-proxy' }),
      buddyGet: async () => BUDDY_DEFAULTS,
      voiceCallSetActive: async () => {}, voiceGreet: async () => {},
      backseatInterrupt: vi.fn(async () => {}), voiceSttPrewarm: async () => {},
      track: vi.fn(),
    },
  });
});
afterEach(async () => {
  const { useVoiceStore } = await import('./useVoiceStore');
  useVoiceStore.getState().endCall();
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const first = 'do you think I should use what spell should I use to';
const second = 'to slow him down and playing on the red-red of the Leech King.';
const combined = `${first} slow him down and playing on the red-red of the Leech King.`;

async function connect() {
  const { useVoiceStore } = await import('./useVoiceStore');
  const backseat = await import('./useBackseatStore');
  const { useBuddyStore } = await import('./useBuddyStore');
  const tick = vi.fn(async (_text: string, _span: unknown) => {});
  const capture = { sendUserTick: tick, armUserGrid: vi.fn() };
  const captureSpy = vi.spyOn(backseat, 'backseatCapture').mockReturnValue(capture as never);
  const call = useVoiceStore.getState().startCall('buddy');
  await vi.advanceTimersByTimeAsync(8000);
  await call;
  expect(useVoiceStore.getState().status).toBe('live');
  expect(mock.dictation).not.toBeNull();
  backseat.useBackseatStore.setState({ sharingFor: 'buddy', stopSharing: vi.fn(async () => {}), stopWatch: vi.fn() });
  return { voice: useVoiceStore, backseat: backseat.useBackseatStore, buddy: useBuddyStore, tick, captureSpy, capture };
}

function hear(text: string) {
  mock.dictation!.onUtterance(text);
}

describe('live Buddy speech continuation', () => {
  it('sends the first fragment immediately and survives automatic barge-in before the four-second continuation', async () => {
    const { voice, tick } = await connect();
    hear(first);
    expect(tick).toHaveBeenCalledWith(first, expect.any(Object));
    await vi.advanceTimersByTimeAsync(4000);
    mock.dictation!.onSpeechActive?.(true);
    mock.dictation!.onBargeIn?.();
    expect(mock.cleared).toHaveBeenCalledOnce();
    expect(window.sei.backseatInterrupt).toHaveBeenCalledWith('buddy');
    hear(second);
    expect(tick.mock.calls.map(c => c[0])).toEqual([first, combined]);
    expect(voice.getState().lastHeard).toBe(second);
  });

  it('never joins speech after the companion has become audible', async () => {
    const { tick } = await connect();
    hear(first);
    mock.audible?.('buddy', 'Try a slowing spell.');
    await vi.advanceTimersByTimeAsync(4000);
    mock.dictation!.onBargeIn?.();
    hear(second);
    expect(tick.mock.calls.map(c => c[0])).toEqual([first, second]);
  });

  it('manual stop clears carry and still accepts the next words', async () => {
    const { voice, tick } = await connect();
    hear(first);
    voice.getState().interrupt();
    hear(second);
    expect(tick.mock.calls.map(c => c[0])).toEqual([first, second]);
  });

  it('explicit correction neither inherits nor becomes a speech continuation', async () => {
    const { voice, tick } = await connect();
    hear(first);
    voice.getState().sendCorrectedTranscript('Which spell should I use to');
    hear(second);
    expect(tick.mock.calls[1][0]).toContain(`Earlier recognized words: ${JSON.stringify(first)}`);
    expect(tick.mock.calls[1][0]).toContain('Intended words: Which spell should I use to');
    expect(tick.mock.calls[2][0]).toBe(second);
  });

  it('typed input supersedes the carry while junk STT neither submits nor loses it', async () => {
    const { tick } = await connect();
    hear(first);
    hear('[BLANK_AUDIO]');
    expect(tick).toHaveBeenCalledTimes(1);
    hear(second);
    expect(tick.mock.calls[1][0]).toBe(combined);
    hear(first);
    const { notifyPlayerText } = await import('../voice/voiceBridge');
    notifyPlayerText('buddy', 'A separate typed question');
    hear(second);
    expect(tick.mock.calls[3][0]).toBe(second);
  });

  it('invalidates carry even when a selected profile changes away and back', async () => {
    const { buddy, voice, tick } = await connect();
    // In a group the shared companion need not be the call's original host.
    voice.setState({ callCharacterId: 'original-host' });
    hear(first);
    const original = buddy.getState().configs.buddy;
    buddy.setState({ configs: { buddy: { ...original, selectedProfileId: 'other' } } });
    buddy.setState({ configs: { buddy: original } });
    hear(second);
    expect(tick.mock.calls.map(c => c[0])).toEqual([first, second]);
  });

  it('rejects carry from a replaced capture controller', async () => {
    const { tick, captureSpy, capture } = await connect();
    hear(first);
    captureSpy.mockReturnValue({ ...capture } as never);
    hear(second);
    expect(tick.mock.calls.map(c => c[0])).toEqual([first, second]);
  });

  it('invalidates carry when sharing stops, even if the same mock capture is reused', async () => {
    const { backseat, tick } = await connect();
    hear(first);
    backseat.setState({ sharingFor: null });
    backseat.setState({ sharingFor: 'buddy' });
    hear(second);
    expect(tick.mock.calls.map(c => c[0])).toEqual([first, second]);
  });

  it('hangup ignores late transcripts and a fresh call never inherits them', async () => {
    const { voice, tick } = await connect();
    hear(first);
    const staleMic = mock.dictation!;
    voice.getState().endCall();
    staleMic.onUtterance(second);
    expect(tick).toHaveBeenCalledTimes(1);
    const call = voice.getState().startCall('buddy');
    await vi.advanceTimersByTimeAsync(8000);
    await call;
    hear(second);
    expect(tick.mock.calls.map(c => c[0])).toEqual([first, second]);
  });
});
