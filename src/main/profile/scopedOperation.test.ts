import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import path from 'node:path';
vi.mock('electron', () => ({ app: { getPath: () => '/synthetic' } }));
import { getActiveScope, paths, profileRootFor, setActiveScope } from '../paths';
import { beginScopeSwitch, _resetScopeBarrierForTests } from './scopeBarrier';
import { withProfileOperation } from './scopedOperation';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
beforeEach(() => { _resetScopeBarrierForTests(); setActiveScope(A); });
afterEach(() => { _resetScopeBarrierForTests(); setActiveScope('local'); });

describe('profile operation ownership', () => {
  it('pins nested asynchronous paths to the initiating profile', async () => {
    const work = withProfileOperation(async (outer) => {
      setActiveScope(B);
      await Promise.resolve();
      expect(getActiveScope()).toBe(B);
      expect(paths.configPath()).toBe(path.join(profileRootFor(A), 'config.json'));
      expect(outer.scope).toBe(A);
      expect(() => outer.assertCurrent()).toThrow('ACCOUNT_SWITCHING');
      await expect(withProfileOperation(async () => 'stale')).rejects.toThrow('ACCOUNT_SWITCHING');
    });
    await expect(work).rejects.toThrow('ACCOUNT_SWITCHING');
    expect(paths.configPath()).toBe(path.join(profileRootFor(B), 'config.json'));
  });

  it('aborts and settles a hung operation when a switch begins, before network work finishes', async () => {
    let resume!: () => void;
    let entered!: () => void;
    const started = new Promise<void>((resolve) => { entered = resolve; });
    const network = new Promise<void>((resolve) => { resume = resolve; });
    let committed = false;
    let signal!: AbortSignal;
    const work = withProfileOperation(async (operation) => {
      signal = operation.signal;
      entered();
      await network;
      operation.assertCurrent();
      committed = true;
    });
    const rejected = expect(work).rejects.toThrow('ACCOUNT_SWITCHING');
    await started;
    const release = beginScopeSwitch();
    setActiveScope(B);
    await rejected;
    expect(signal.aborted).toBe(true);
    resume();
    await new Promise((resolve) => setImmediate(resolve));
    expect(committed).toBe(false);
    release();
  });

  it('refuses new work during a switch', async () => {
    const release = beginScopeSwitch();
    const run = vi.fn(async () => undefined);
    await expect(withProfileOperation(run)).rejects.toThrow('ACCOUNT_SWITCHING');
    expect(run).not.toHaveBeenCalled();
    release();
  });
});
