export const BUDDY_SHORTCUTS = [
  ['CommandOrControl+Alt+F', 'focus'],
  ['CommandOrControl+Alt+I', 'inspect'],
  ['CommandOrControl+Alt+Shift+I', 'region'],
  ['CommandOrControl+Alt+Space', 'talk'],
] as const;

type Action = typeof BUDDY_SHORTCUTS[number][1];

/** Own only registrations acquired for an active Buddy session. */
export function createBuddyShortcuts(host: {
  register: (key: string, callback: () => void) => boolean;
  unregister: (key: string) => void;
  send: (action: Action) => void;
  unavailable?: (key: string) => void;
}) {
  const owned = new Set<string>();
  let active = false;
  const setActive = (value: boolean): void => {
    active = value;
    if (!value) {
      for (const key of owned) host.unregister(key);
      owned.clear();
      return;
    }
    for (const [key, action] of BUDDY_SHORTCUTS) {
      if (owned.has(key)) continue;
      if (host.register(key, () => { if (active) host.send(action); })) owned.add(key);
      else host.unavailable?.(key);
    }
  };
  return { setActive, dispose: () => setActive(false) };
}
