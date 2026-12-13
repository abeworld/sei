import { afterEach, describe, expect, it, vi } from 'vitest';
import { poeSpeech, windowsVoice } from './poeSpeech';

function fixture() {
  return {
    cooldown: { until: 0, reason: '' },
    active: vi.fn(() => true),
    report: vi.fn(),
  };
}

describe('PoE call speech', () => {
  afterEach(() => { vi.useRealTimers(); });

  it('speaks the rejected line locally, skips the API for ten minutes and then restores the selected voice', async () => {
    vi.useFakeTimers();
    const ctx = fixture();
    const voice = new ArrayBuffer(8);
    const backup = new ArrayBuffer(4);
    const primary = vi.fn(async () => voice).mockRejectedValueOnce(new Error('VOICE_ELEVEN_QUOTA: private detail'));
    const local = vi.fn(async () => backup);
    expect(await poeSpeech(ctx, primary, local)).toBe(backup);
    vi.advanceTimersByTime(599_999);
    expect(await poeSpeech(ctx, primary, local)).toBe(backup);
    expect(primary).toHaveBeenCalledTimes(1);
    expect(ctx.report.mock.calls).toEqual([
      ['failed', 'ELEVEN_QUOTA'], ['windows', 'ELEVEN_QUOTA'], ['windows', 'ELEVEN_QUOTA'],
    ]);
    vi.advanceTimersByTime(1);
    expect(await poeSpeech(ctx, primary, local)).toBe(voice);
    expect(ctx.report).toHaveBeenLastCalledWith('restored', 'OK');
    expect(ctx.cooldown.until).toBe(0);
    expect(local).toHaveBeenCalledTimes(2);
  });

  it('falls back before the playback watchdog and ignores late primary audio', async () => {
    vi.useFakeTimers();
    const ctx = fixture();
    const local = vi.fn(async () => new ArrayBuffer(4));
    const result = poeSpeech(ctx, () => new Promise(resolve => {
      setTimeout(() => resolve(new ArrayBuffer(8)), 12000);
    }), local);
    await vi.advanceTimersByTimeAsync(9000);
    expect((await result).byteLength).toBe(4);
    expect(ctx.cooldown.until).toBe(Date.now() + 60_000);
    await vi.advanceTimersByTimeAsync(3000);
    expect(ctx.report).toHaveBeenLastCalledWith('windows', 'TIMEOUT');
    expect(local).toHaveBeenCalledTimes(1);
  });

  it('respects intentional silence and discards audio after interruption', async () => {
    const ctx = fixture();
    const local = vi.fn(async () => new ArrayBuffer(4));
    const disabled = async () => { throw new Error('VOICE_DISABLED'); };
    await expect(poeSpeech(ctx, disabled, local)).rejects.toThrow('VOICE_DISABLED');
    expect(local).not.toHaveBeenCalled();
    await expect(poeSpeech(ctx, async () => {
      ctx.active.mockReturnValue(false);
      return new ArrayBuffer(4);
    }, local)).rejects.toThrow('VOICE_STALE');
    expect(local).not.toHaveBeenCalled();
    expect(ctx.report).not.toHaveBeenCalled();
  });

  it('reports both failures without the provider message or local command', async () => {
    const ctx = fixture();
    await expect(poeSpeech(ctx, async () => { throw new Error('private'); },
      async () => { throw new Error('private'); })).rejects.toThrow('VOICE_WINDOWS_FAILED');
    expect(ctx.report.mock.calls).toEqual([['failed', 'TTS_FAILED'], ['fallback-failed', 'TTS_FAILED']]);
  });

  it.skipIf(process.platform !== 'win32' || process.env.BUDDY_TEST_WINDOWS_SPEECH !== '1')(
    'generates non-silent local WAV audio after a simulated quota rejection', async () => {
      const ctx = fixture();
      const primary = async () => { throw new Error('VOICE_ELEVEN_QUOTA'); };
      for (const text of ['Your next stop is the camp.', 'Tu es dans la forêt.']) {
        const wav = Buffer.from(await poeSpeech(ctx, primary, () => windowsVoice(text)));
        expect(wav.toString('ascii', 0, 4)).toBe('RIFF');
        const data = wav.indexOf('data');
        expect(data).toBeGreaterThan(0);
        expect(wav.subarray(data + 8).some(byte => byte !== 0)).toBe(true);
      }
    }, 20_000,
  );
});
