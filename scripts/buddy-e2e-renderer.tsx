/** Synthetic devices only; production stores, capture worker, UI and audio queue. */
import React from 'react';
import { createRoot } from 'react-dom/client';
import { BuddyHome } from '../src/renderer/src/screens/BuddyHome';
import { VoiceCallScreen } from '../src/renderer/src/screens/VoiceCallScreen';
import { BuddyControls } from '../src/renderer/src/components/backseat/BuddyControls';
import { BuddyShortcutController } from '../src/renderer/src/components/backseat/BuddyShortcutController';
import { useBackseatStore, backseatCapture } from '../src/renderer/src/lib/stores/useBackseatStore';
import { useBuddyStore } from '../src/renderer/src/lib/stores/useBuddyStore';
import { useVoiceStore } from '../src/renderer/src/lib/stores/useVoiceStore';
import { useUiStore } from '../src/renderer/src/lib/stores/useUiStore';
import { useDataStore } from '../src/renderer/src/lib/stores/useDataStore';

const w = window as any;
const id = '00000000-0000-4000-8000-000000000001';
const canvas = document.createElement('canvas');
canvas.width = 2560; canvas.height = 1440;
const context = canvas.getContext('2d')!;
const streams: MediaStream[] = [];
let frame = 0;
const draw = () => {
  context.fillStyle = frame++ % 2 ? '#22394a' : '#233a4b';
  context.fillRect(0, 0, 2560, 1440);
  context.fillStyle = 'white'; context.font = '32px sans-serif';
  context.fillText('Synthetic arena replay', 100, 100);
  context.fillText('Player Mira — Warrior — Level 22', 100, 160);
  context.fillText('Target Vex — Rogue — Level 28', 1500, 160);
};
draw();
const timer = setInterval(draw, 100);
Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { value: async () => {
  const stream = canvas.captureStream(10); streams.push(stream); return stream;
} });
Object.defineProperty(navigator.mediaDevices, 'enumerateDevices', { value: async () => [] });
useDataStore.setState({ characters: [{ id, name: 'Buddy', persona: { expanded: 'A thoughtful gaming companion.' }, metadata: {}, voice: { pitch: 0 } } as any] });
useUiStore.setState({ view: { kind: 'voice-call', characterId: id }, llmVision: 'yes', callMuted: false, callDeafened: false });

function Journey() {
  const view = useUiStore(s => s.view);
  const status = useVoiceStore(s => s.status);
  const sharing = useBackseatStore(s => s.sharingFor);
  const [games, setGames] = React.useState(false);
  w.e2e.showGames = () => {useUiStore.getState().navigate({kind:'home'}); setGames(true);};
  if (games) return <main style={{position:'fixed',inset:0,overflow:'auto'}}>
    <BuddyShortcutController />
    {view.kind === 'home' ? <BuddyHome onLibrary={()=>setGames(false)}/> :
      view.kind === 'voice-call' && <VoiceCallScreen characterId={id} buddyProfileId={view.buddyProfileId}/>}
  </main>;
  return <main>
    <BuddyShortcutController />
    <p data-testid="call-status">{status}</p>
    <p data-testid="share-status">{sharing ? 'sharing' : 'stopped'}</p>
    <nav style={{ position: 'fixed', right: 16, top: 16, zIndex: 100001, width: 180, display: 'grid', gap: 8 }}>
    <button onClick={() => void useVoiceStore.getState().startCall(id)}>Start call</button>
    <button onClick={() => void useBackseatStore.getState().share(id, { id: 'synthetic:arena', name: 'Synthetic arena', kind: 'window', thumbnail: '' }).then(ok => { if (ok) backseatCapture()?.setPaused(true); })}>Share fixture</button>
    <button onClick={() => void useBackseatStore.getState().stopSharing()}>Stop sharing</button>
    <button onClick={() => useVoiceStore.getState().endCall()}>End call</button>
    <button onClick={() => useUiStore.getState().navigate({ kind: 'home' })}>Navigate away</button>
    <button onClick={() => useUiStore.getState().navigate({ kind: 'voice-call', characterId: id })}>Return to call</button>
    </nav>
    {view.kind === 'voice-call' ? <BuddyControls characterId={id} initiallyOpen /> : <p>Another application page</p>}
  </main>;
}

w.e2e = {
  id, voice: useVoiceStore, backseat: useBackseatStore, buddy: useBuddyStore,
  capture: backseatCapture,
  image: () => canvas.toDataURL('image/png'),
  mediaState: () => streams.flatMap(stream => stream.getTracks().map(track => track.readyState)),
  recognize(text: string) {
    const mic = w.__e2eMic;
    if (!mic) throw new Error('Synthetic dictation is not ready');
    mic.onSpeechActive?.(true);
    mic.onSpeechActive?.(false);
    mic.onUtterance(text, { t0: Date.now() - 400, t1: Date.now() });
  },
  async request(text: string, options = {}) {
    const capture = backseatCapture();
    if (!capture) throw new Error('Capture is not active');
    await capture.sendUserTick(text, undefined, { awaitOutcome: true, ...options });
  },
  stopDevices() { clearInterval(timer); streams.forEach(s => s.getTracks().forEach(t => t.stop())); },
};
createRoot(document.getElementById('root')!).render(<Journey />);
w.e2e.ready = true;
