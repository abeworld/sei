import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('electron', () => ({ app: { getPath: () => '/synthetic' } }));
vi.mock('./apiKeyStore', () => ({ getAiBackendKind: async () => 'cloud-proxy' }));
vi.mock('./auth/supabaseClient', () => ({ getClient: () => ({ auth: { getSession: async () => ({ data: { session: { access_token: 'synthetic', user: { id: '11111111-1111-4111-8111-111111111111' } } } }) } }) }));
vi.mock('./configStore', () => ({ loadConfig: async () => ({}) }));
vi.mock('./characterStore', () => ({ listCharacters: async () => [], checkCreateQuota: async () => ({ blocked: false }), saveCharacter: vi.fn() }));
vi.mock('./voice/voiceAssign', () => ({ assignedVoiceId: () => null }));
vi.mock('soulcaster', () => ({
  rollFields: () => ({ combat: {}, heritage: 'human', voice: { id: 'synthetic' } }),
  CharacterSheetSchema: { safeParse: (data: unknown) => ({ success: true, data }) },
  stripFences: (text: string) => text,
}));
import { setActiveScope } from './paths';
import { _resetScopeBarrierForTests, beginScopeSwitch } from './profile/scopeBarrier';
import { saveCharacter } from './characterStore';
import { generateUnique } from './uniqueGeneration';

beforeEach(() => { _resetScopeBarrierForTests(); setActiveScope('11111111-1111-4111-8111-111111111111'); });
afterEach(() => { vi.unstubAllGlobals(); _resetScopeBarrierForTests(); setActiveScope('local'); });

describe('unique generation scope cancellation', () => {
  it('aborts the real sheet pipeline when the account changes and never saves its result', async () => {
    let entered!: () => void;
    const started = new Promise<void>((resolve) => { entered = resolve; });
    let modelSignal!: AbortSignal;
    vi.stubGlobal('fetch', vi.fn(async (_url: string, options: RequestInit) => {
      modelSignal = options.signal as AbortSignal;
      entered();
      return new Promise<Response>((_resolve, reject) => modelSignal.addEventListener('abort', () => reject(modelSignal.reason), { once: true }));
    }));
    const work = generateUnique({ requestId: 'synthetic', gender: 'other' }, { emit: vi.fn() });
    expect(await Promise.race([started.then(() => 'started'), work])).toBe('started');
    const release = beginScopeSwitch();
    setActiveScope('22222222-2222-4222-8222-222222222222');
    expect(await work).toMatchObject({ ok: false, code: 'generation_failed' });
    expect(modelSignal.aborted).toBe(true);
    expect(saveCharacter).not.toHaveBeenCalled();
    release();
  });
});
