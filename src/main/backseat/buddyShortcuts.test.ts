import { describe, expect, it, vi } from 'vitest';
import { BUDDY_SHORTCUTS, createBuddyShortcuts } from './buddyShortcuts';

describe('Buddy shortcut session ownership', () => {
  it('registers while active, remains idempotent, and rejects stale callbacks after stop', () => {
    const callbacks = new Map<string, () => void>();
    const register = vi.fn((key: string, fn: () => void) => { callbacks.set(key, fn); return true; });
    const unregister = vi.fn();
    const send = vi.fn();
    const shortcuts = createBuddyShortcuts({ register, unregister, send });
    shortcuts.setActive(false);
    expect(register).not.toHaveBeenCalled();
    shortcuts.setActive(true);
    shortcuts.setActive(true);
    expect(register).toHaveBeenCalledTimes(4);
    callbacks.get(BUDDY_SHORTCUTS[3][0])!();
    expect(send).toHaveBeenLastCalledWith('talk');
    shortcuts.dispose();
    expect(unregister).toHaveBeenCalledTimes(4);
    callbacks.get(BUDDY_SHORTCUTS[3][0])!();
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('never unregisters a shortcut owned by another application and retries on the next session', () => {
    let available = false;
    const register = vi.fn(() => available);
    const unregister = vi.fn();
    const shortcuts = createBuddyShortcuts({ register, unregister, send: vi.fn() });
    shortcuts.setActive(true);
    shortcuts.setActive(false);
    expect(unregister).not.toHaveBeenCalled();
    available = true;
    shortcuts.setActive(true);
    expect(register).toHaveBeenCalledTimes(8);
    shortcuts.dispose();
    expect(unregister).toHaveBeenCalledTimes(4);
  });
});
