import React, { useEffect, useRef, useState } from 'react';
import { BUDDY_KNOWLEDGE_PACKS } from '@shared/buddyKnowledge';
import type { BuddyConfig, BuddyProfile } from '@shared/buddyPolicy';
import { newRanger } from '@shared/poe2';
import type { BuddySpeaker, BuddyVoiceStatus } from '@shared/ipc';
import { sei } from '../lib/ipcClient';
import { ArrowIcon, GamepadIcon, PhoneIcon, SettingsIcon } from '../components/icons';
import { isHomeCharacter } from '../lib/homeLibrary';
import { lastInteractionAt } from '../lib/lastInteraction';
import { useAuthStore } from '../lib/stores/useAuthStore';
import { useLibraryStateStore } from '../lib/stores/useLibraryStateStore';
import { useDataStore } from '../lib/stores/useDataStore';
import { useBuddyStore } from '../lib/stores/useBuddyStore';
import { useVoiceStore } from '../lib/stores/useVoiceStore';
import { useUiStore } from '../lib/stores/useUiStore';
import './BuddyGame.css';

function choices(config: BuddyConfig): BuddyProfile[] {
  const games = [...config.profiles].sort((a,b) =>
    Number(b.id === config.selectedProfileId) - Number(a.id === config.selectedProfileId));
  if (games.length >= 20) return games;
  // Empty ids are previews. Only the clicked game gets a persisted profile.
  if (!games.some(g => g.poe2)) games.push(newRanger(''));
  for (const pack of BUDDY_KNOWLEDGE_PACKS) {
    if (!games.some(g => g.title === pack.gameTitle)) {
      games.push({id:'', title:pack.gameTitle, version:pack.version, spoilers:'hints-first', notes:''});
    }
  }
  return games.sort((a,b) => Number(a.id === 'generic' && a.id !== config.selectedProfileId) -
    Number(b.id === 'generic' && b.id !== config.selectedProfileId));
}

function description(game: BuddyProfile) {
  const p = game.poe2;
  if (p) return [p.name, p.guide ? 'Ice Shot / Snipe Ranger' : 'Custom build', p.level && 'Level '+p.level, p.autoArea ? 'Local zone tracking' : 'Tracking off'].filter(Boolean).join(' · ');
  return game.version || game.currentGoal || 'Voice call · optional window sharing';
}

function LocalVoice() {
  const [voice, setVoice] = useState<BuddyVoiceStatus>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const audio = useRef<HTMLAudioElement | null>(null);
  const alive = useRef(true);
  function release() {
    if (audio.current) {
      audio.current.pause();
      URL.revokeObjectURL(audio.current.src);
      audio.current = null;
    }
  }
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; release(); };
  }, []);
  useEffect(() => {
    if (busy) return;
    let active = true;
    const refresh = () => void sei.buddyVoiceStatus?.().then(v => {
      if (active) setVoice(v);
    }).catch(() => { if (active) setError('Voice status unavailable'); });
    refresh();
    const timer = setInterval(refresh, 2000);
    return () => { active = false; clearInterval(timer); };
  }, [busy]);
  async function change(speaker: BuddySpeaker) {
    setBusy(true);
    setError('');
    try { setVoice(await sei.buddyVoiceStatus!(speaker)); }
    catch { setError('Couldn’t change voice'); }
    finally { setBusy(false); }
  }
  async function preview() {
    setBusy(true);
    setError('');
    try {
      const wav = await sei.voicePreview({});
      if (!alive.current) return;
      const player = new Audio(URL.createObjectURL(new Blob([wav], {type:'audio/wav'})));
      audio.current = player;
      player.onended = () => { release(); setBusy(false); };
      await player.play();
    } catch { release(); setError('Voice test failed'); setBusy(false); }
  }
  if (!voice) return error ? <p role="status">{error}</p> : null;
  const unavailable = voice.state === 'unavailable';
  const label = voice.state === 'warming' ? 'Warming up · Windows available'
    : unavailable ? (voice.reason === 'QWEN_LOW_VRAM' ? 'Low GPU memory · Windows active' : 'Windows fallback active')
    : voice.state === 'windows' ? 'Windows voice' : 'GPU ready';
  return <div className="bg-strip bg-voice">
    <select aria-label="Local voice" disabled={busy} value={voice.speaker}
      onChange={event => void change(event.target.value as BuddySpeaker)}>
      <option value="Aiden">Qwen · Aiden</option>
      <option value="Ryan">Qwen · Ryan</option>
      <option value="Windows">Windows</option>
    </select>
    <span role="status">{error || label}</span>
    {unavailable ? <button disabled={busy} onClick={() => void change(voice.speaker)}>Retry GPU</button>
      : <button disabled={busy || voice.state === 'warming'} onClick={() => void preview()}>Test voice</button>}
    <small title="Local speech generated since launch, including previews. No ElevenLabs credits used.">
      {voice.clips ? Math.round(voice.audioSeconds)+'s generated · '+voice.peakMiB+' MiB peak' : 'Local speech'}
    </small>
  </div>;
}

export function BuddyHome({onLibrary}: {onLibrary: () => void}) {
  const navigate = useUiStore(s => s.navigate);
  const auth = useAuthStore(s => s.state);
  const defaults = useLibraryStateStore(s => s.addedDefaultIds);
  const world = useLibraryStateStore(s => s.addedWorldIds);
  const party = useDataStore(s => s.characters)
    .filter(c => isHomeCharacter(c, auth.kind === 'signed_in' ? auth.user.id : null, defaults, world))
    .sort((a,b) => (lastInteractionAt(b) ?? '').localeCompare(lastInteractionAt(a) ?? ''));
  const [picked, setPicked] = useState('');
  const companion = party.find(c => c.id === picked) ?? party[0];
  const id = companion?.id;
  const config = useBuddyStore(s => id ? s.configs[id] : undefined);
  const error = useBuddyStore(s => s.error);
  const load = useBuddyStore(s => s.load);
  const active = useVoiceStore(s => s.callCharacterId);
  const [loaded,setLoaded] = useState('');
  const [saving,setSaving] = useState(false);
  const launch = useRef(false);
  useEffect(() => {
    setSaving(false);
    let current = true;
    setLoaded('');
    if (id) void load(id).then(() => { if (current) setLoaded(id); });
    return () => { current = false; launch.current = false; };
  }, [id, load]);

  async function call(game: BuddyProfile) {
    if (!config || !id || launch.current || useVoiceStore.getState().callCharacterId) return;
    launch.current = true;
    setSaving(true);
    const profile = game.id ? game : {...game, id: crypto.randomUUID()};
    const store = useBuddyStore.getState();
    if (!config.enabled || !game.id || game.id !== config.selectedProfileId) {
      await store.save(id, {...config, enabled:true, selectedProfileId:profile.id,
        profiles: game.id ? config.profiles : [...config.profiles, profile]});
    }
    const current = useBuddyStore.getState();
    if (!launch.current) return;
    launch.current = false;
    setSaving(false);
    if (current.error || current.configs[id]?.selectedProfileId !== profile.id ||
        useVoiceStore.getState().callCharacterId || useUiStore.getState().view.kind !== 'home') return;
    navigate({ kind:'voice-call', characterId:id, buddyProfileId:profile.id });
  }

  return <section className="buddy-game buddy-home">
    <header className="bg-nav">
      <strong><GamepadIcon single size={25}/> SEI</strong>
      <button disabled={saving} onClick={onLibrary}>Full SEI</button>
      <button disabled={saving} onClick={() => navigate({kind:'settings'})}><SettingsIcon size={16}/> Settings</button>
    </header>
    <div className="bg-content">
      <div className="bg-title">
        <h1>What are we playing?</h1>
        {companion && <label>Call with
          {party.length > 1 ? <select aria-label="Companion" value={id} disabled={saving} onChange={e => setPicked(e.target.value)}>
            {party.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select> : <strong>{companion.name}</strong>}
        </label>}
      </div>
      {!active && sei.buddyLocalVoice && <LocalVoice/>}
      {active ? <button className="bg-action" onClick={() => navigate({kind:'voice-call',characterId:active})}>Return to call</button>
        : !id ? <button className="bg-action" onClick={onLibrary}>Set up a companion</button>
        : error ? <p role="alert">{error} <button onClick={() => void load(id)}>Reload games</button></p>
        : !config || loaded !== id ? <p role="status">Loading games…</p>
        : <>
          <div className="bg-games">
            {choices(config).map((game,index) => {
              const title = game.id === 'generic' && game.title === 'Generic / unfamiliar game' ? 'Other game' : game.title || 'Untitled game';
              return <button key={game.id ? 'game-'+game.id : 'preset-'+game.title} disabled={saving} onClick={() => void call(game)}
                  aria-label={'Start call · '+title+' · '+description(game)}>
                <span className="bg-name">
                  {!index && <small>{game.id === config.selectedProfileId ? 'Selected game' : 'Play'}</small>}
                  <strong>{title}</strong>
                  <span>{description(game)}</span>
                </span>
                {!index ? <span className="bg-action"><PhoneIcon size={17}/> Start call</span> : <ArrowIcon size={20}/>}
              </button>;
            })}
          </div>
          <p className="bg-note">Choose a game to start a voice call. Screen sharing stays off until you choose a window.</p>
        </>}
    </div>
  </section>;
}
