import { EventEmitter } from 'node:events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ access: vi.fn(), spawn: vi.fn() }));
vi.mock('node:fs/promises', () => ({ access: (...args: unknown[]) => h.access(...args) }));
vi.mock('node:child_process', () => ({ spawn: (...args: unknown[]) => h.spawn(...args) }));
vi.mock('electron', () => ({ app: { isPackaged: false, getAppPath: () => '/offline-fixture' } }));
import { startAudioTap, stopAudioTap } from './audioTap';

function child() {
  return Object.assign(new EventEmitter(), {
    stdin: { end: vi.fn() },
    stdout: new EventEmitter(),
    stderr: Object.assign(new EventEmitter(), { setEncoding: vi.fn() }),
    kill: vi.fn(),
  });
}
type Child = ReturnType<typeof child>;
let children: Child[];
const sender = { send: vi.fn(), isDestroyed: () => false };
const platform = Object.getOwnPropertyDescriptor(process, 'platform')!;
const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
async function ready() {
  const pending = startAudioTap(sender as unknown as Electron.WebContents);
  await flush();
  const process = children.at(-1)!;
  process.stderr.emit('data', '{"ready":true}');
  return { process, format: (await pending)! };
}

describe('audio tap lease ownership', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Object.defineProperty(process, 'platform', { value: 'darwin' });
    children = [];
    sender.send.mockReset();
    h.access.mockReset().mockResolvedValue(undefined);
    h.spawn.mockReset().mockImplementation(() => { const process = child(); children.push(process); return process; });
  });
  afterEach(() => {
    stopAudioTap();
    vi.clearAllTimers();
    vi.useRealTimers();
    Object.defineProperty(process, 'platform', platform);
  });

  it('a stale capture can release only its own tap, never the replacement', async () => {
    const old = await ready(), current = await ready();
    expect(old.format.leaseId).not.toBe(current.format.leaseId);
    stopAudioTap(old.format.leaseId);
    await vi.advanceTimersByTimeAsync(600);
    expect(old.process.stdin.end).toHaveBeenCalledOnce();
    expect(current.process.stdin.end).not.toHaveBeenCalled();
    expect(current.process.kill).not.toHaveBeenCalled();
    stopAudioTap(current.format.leaseId);
    expect(current.process.stdin.end).toHaveBeenCalledOnce();
  });

  it('an old helper readiness timeout cannot stop a newer ready helper', async () => {
    const old = startAudioTap(sender as unknown as Electron.WebContents);
    await flush();
    const current = await ready();
    await vi.advanceTimersByTimeAsync(5001);
    expect(await old).toBeNull();
    expect(current.process.stdin.end).not.toHaveBeenCalled();
    expect(current.process.kill).not.toHaveBeenCalled();
  });

  it('a replaced preflight cannot spawn later or overwrite the current lease', async () => {
    let release!: () => void;
    h.access.mockImplementationOnce(() => new Promise<void>(resolve => { release = resolve; }));
    const old = startAudioTap(sender as unknown as Electron.WebContents);
    const current = await ready();
    release();
    expect(await old).toBeNull();
    expect(h.spawn).toHaveBeenCalledOnce();
    expect(current.process.stdin.end).not.toHaveBeenCalled();
  });

  it('stopping during preflight prevents any later helper spawn', async () => {
    let release!: () => void;
    h.access.mockImplementationOnce(() => new Promise<void>(resolve => { release = resolve; }));
    const pending = startAudioTap(sender as unknown as Electron.WebContents);
    stopAudioTap();release();
    expect(await pending).toBeNull();expect(h.spawn).not.toHaveBeenCalled();
  });

  it('does not relay PCM from a superseded helper into the current capture', async () => {
    const old = await ready(), current = await ready();
    old.process.stdout.emit('data', Buffer.alloc(24000));
    expect(sender.send).not.toHaveBeenCalled();
    current.process.stdout.emit('data', Buffer.alloc(24000));
    expect(sender.send).toHaveBeenCalledOnce();
  });
});
