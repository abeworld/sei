import { useEffect } from 'react';
import { sei } from '../../lib/ipcClient';
import { useBuddyStore } from '../../lib/stores/useBuddyStore';
import { backseatCapture, useBackseatStore } from '../../lib/stores/useBackseatStore';
import { useVoiceStore } from '../../lib/stores/useVoiceStore';
import { useUiStore } from '../../lib/stores/useUiStore';

type BuddyShortcut = 'focus' | 'inspect' | 'talk' | 'region';
let regionSerial = 0;

/** App-lifetime ownership: navigation away from the call cannot disable PTT. */
export async function handleBuddyShortcut(action: BuddyShortcut): Promise<void> {
  const voice = useVoiceStore.getState();
  const sharing = useBackseatStore.getState().sharingFor;
  const characterId = sharing && voice.participants.includes(sharing) ? sharing : voice.callCharacterId;
  if (!characterId || voice.status !== 'live') return;
  const config = useBuddyStore.getState().configs[characterId];
  if (!config?.enabled) return;
  if (action === 'focus') {
    await useBuddyStore.getState().focus(characterId, !config.focus);
  } else if (action === 'talk') {
    if (config.pushToTalk) useBuddyStore.setState(state => ({ pttHeld: !state.pttHeld }));
  } else {
    const capture = backseatCapture();
    if (!capture || sharing !== characterId) return;
    if (action === 'region') {
      useBuddyStore.setState({ shortcutRegion: { characterId, serial: ++regionSerial } });
      useUiStore.getState().navigate({ kind: 'voice-call', characterId });
    } else {
      await capture.sendUserTick('Inspect this view. Read the relevant labels and answer only what is supported.', undefined, { awaitOutcome: true });
    }
  }
}

export function BuddyShortcutController(): null {
  useEffect(() => sei.onBuddyShortcut?.(action => {
    void handleBuddyShortcut(action).catch(error => useBuddyStore.setState({ error: String(error) }));
  }), []);
  return null;
}
