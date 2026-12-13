import {PoePanel} from './PoePanel';
import {newRanger} from '@shared/poe2';
import {askPoe} from '../../lib/stores/useBackseatStore';
import {TranscriptCorrection} from './TranscriptCorrection';
import {InspectionRegion} from './InspectionRegion';
import {ReferencePreview} from './ReferencePreview';
import {ResearchSources} from './ResearchSources';
import {BuddyActivityStatus} from './BuddyActivityStatus';
import {GameSessionBrief} from './GameSessionBrief';
import {BUDDY_PLAY_MODES,BUDDY_QUICK_QUESTIONS,type BuddyQuickHelp} from '@shared/buddySession';
import type {BuddyActivity} from '@shared/buddyActivity';
import React, { useEffect, useState, useRef } from 'react';
import { sei } from '../../lib/ipcClient';
import { useBuddyStore,cancelBuddyQuestion } from '../../lib/stores/useBuddyStore';
import { useBackseatStore, backseatCapture } from '../../lib/stores/useBackseatStore';
import { useVoiceStore } from '../../lib/stores/useVoiceStore';
import { useUiStore } from '../../lib/stores/useUiStore';
import { BUDDY_DEFAULTS, type BuddyConfig, type BuddyDiagnostics, type BuddyResearch } from '@shared/buddyPolicy';
import {BUDDY_KNOWLEDGE_PACKS, matchBuddyKnowledgePack, type BuddyKnowledgeManifest} from '@shared/buddyKnowledge';
import {buddyKnowledgeContext} from '@shared/buddyLocalContext';
export function BuddyControls({ characterId, initiallyOpen = false, compact = false }: {
    characterId: string;
    initiallyOpen?: boolean;
    compact?: boolean;
}): React.ReactElement {
    const cfg = useBuddyStore(s => s.configs[characterId]);
    const error = useBuddyStore(s => s.error);
    const held = useBuddyStore(s => s.pttHeld);
    const source = useBackseatStore(s => s.sourceName);
    const watching=useBackseatStore(s=>s.sharingFor)===characterId;
    const sharing=useBackseatStore(s=>!!s.sharingFor||s.starting||!!s.watch);
    const poeSession=useBackseatStore(s=>s.poeSession);
    const shareError=useBackseatStore(s=>s.error);
    const [area,setArea]=useState<BuddyDiagnostics['poeArea']>();
    const [inspection,setInspection]=useState<BuddyDiagnostics['inspection']>();
    const microphone = useUiStore(s => s.callMuted);
    const outputMuted = useUiStore(s => s.callDeafened);
    const voiceStatus=useVoiceStore(s=>s.status),voiceCharacter=useVoiceStore(s=>s.callCharacterId),heard=useVoiceStore(s=>s.lastHeard);
    const live=voiceStatus==='live'&&voiceCharacter===characterId;
    const showActivity=live&&watching&&cfg?.enabled!==false;
    const preparing=useBuddyStore(s=>!!s.preparing[characterId]);
    const [diag, setDiag] = useState<BuddyDiagnostics | null>(null), [notice, setNotice] = useState('');
    const [question, setQuestion] = useState('Inspect this view. Read the relevant labels and answer only what is supported.');
    const [helpStyle,setHelpStyle]=useState('profile');
    const [sendingFollowup,setSendingFollowup]=useState(false);
    const [quickPending,setQuickPending]=useState(false);
    const profileEditor=useRef<HTMLDivElement>(null);
    const styledQuestion=(body:string)=>helpStyle==='hint'?`Hint only: ${body}`:helpStyle==='solution'?`Full solution: ${body}`:body;
    const requestedQuestion=styledQuestion(question);
    const [open, setOpen] = useState(initiallyOpen);
    const [research,setResearch]=useState<BuddyResearch>();
    const [activity,setActivity]=useState<BuddyActivity>(),[statusAvailable,setStatusAvailable]=useState(true);
    useEffect(()=>{setResearch(undefined);setActivity(undefined);if(!open&&!showActivity)return;let active=true,pending=false;
      const refresh=async()=>{if(pending)return;pending=true;try{const d=await sei.buddyDiagnostics(characterId);if(active){setArea(d.poeArea);setInspection(d.inspection);setResearch(d.research);setActivity(d.activity);setStatusAvailable(true);}}catch{if(active)setStatusAvailable(false);}finally{pending=false;}};
      void refresh();const timer=showActivity?setInterval(()=>void refresh(),1500):undefined;return()=>{active=false;clearInterval(timer);};
    },[open,showActivity,characterId]);
    const regionRequest=useBuddyStore(s=>s.shortcutRegion?.characterId===characterId?s.shortcutRegion.serial:0);
    useEffect(()=>{if(regionRequest)setOpen(true);},[regionRequest]);
    const [models, setModels] = useState<Array<{id:string;label?:string}>>([]);
    useEffect(() => { void sei.llmListModels?.('chatgpt').then(r => setModels(r.models.filter(m=>m.vision !== 'no'))).catch(()=>{}); }, []);
    const c = cfg ?? BUDDY_DEFAULTS;
    const save = (patch: Partial<BuddyConfig>) => void useBuddyStore.getState().save(characterId, { ...c, ...patch });
    const focus = () => void useBuddyStore.getState().focus(characterId, !useBuddyStore.getState().configs[characterId]?.focus);
    const stopAnswer=()=>{cancelBuddyQuestion(characterId);useVoiceStore.getState().interrupt();};
    const inspect = async () => { const capture = backseatCapture(); if (!capture) {
        setNotice('Share a game window to inspect it. Ordinary voice conversation is still available.');
        return;
    } try { await capture.sendUserTick(styledQuestion(`Inspect this view. ${question}`)); setNotice('Inspection submitted.'); } catch(e) { setNotice(String(e)); } };
    const followup = async (online=false) => {
        const capture=backseatCapture(), voice=useVoiceStore.getState();
        if(poeSession&&watching){
          setSendingFollowup(true);
          try{await askPoe(characterId,online?'Look this up online: '+requestedQuestion:requestedQuestion,true);}
          catch(e){setNotice(String(e));}finally{setSendingFollowup(false);}
          return;
        }
        if(!capture || voice.status!=='live' || voice.callCharacterId!==characterId) {setNotice('Start a live call and share before asking a text follow-up.');return;}
        if(!question.trim() || sendingFollowup)return;
        setSendingFollowup(true);
        try {await capture.sendUserTick(online?`Look this up online: ${requestedQuestion}`:requestedQuestion,undefined,{conversationOnly:true});setNotice('Response generated without a new screenshot or game audio.');}
        catch(e){setNotice(String(e));}
        finally{setSendingFollowup(false);}
    };
    useEffect(() => { void useBuddyStore.getState().load(characterId); }, [characterId]);
    const profile = c.profiles.find(p => p.id === c.selectedProfileId);
    const knowledgePack = matchBuddyKnowledgePack(buddyKnowledgeContext(c));
    const useKnowledgePack = (pack: BuddyKnowledgeManifest) => {
        const existing = c.profiles.find(p => p.title === pack.gameTitle && p.version === pack.version);
        if (existing) { save({selectedProfileId: existing.id}); return; }
        if (c.profiles.length >= 20) return;
        const id = crypto.randomUUID();
        save({selectedProfileId: id, profiles: [...c.profiles, {id, title:pack.gameTitle, version:pack.version, spoilers:'hints-first', notes:''}]});
    };
    const updateProfile = (patch: Partial<NonNullable<typeof profile>>) => { if (profile)
        save({ profiles: c.profiles.map(p => p.id === profile.id ? { ...p, ...patch } : p) }); };
    const quickHelp=async(kind:BuddyQuickHelp)=>{
        const voice=useVoiceStore.getState(),capture=backseatCapture();
        if(poeSession&&watching){try{await askPoe(characterId,BUDDY_QUICK_QUESTIONS[kind]);}catch(e){setNotice(String(e));}return;}
        if(!c.enabled||!capture||voice.status!=='live'||voice.callCharacterId!==characterId||useBackseatStore.getState().sharingFor!==characterId){setNotice('Start a live call and share a game window for quick help.');return;}
        if(quickPending)return;
        const text=BUDDY_QUICK_QUESTIONS[kind];setQuestion(text);setHelpStyle('profile');setQuickPending(true);
        try{await capture.sendUserTick(text,undefined,{awaitOutcome:true});setNotice('Quick-help response generated.');}catch(e){setNotice(String(e));}finally{setQuickPending(false);}
    };
    const exportFeedback = async () => { const {research:_research,poeArea:_area,...diagnostic} = await sei.buddyDiagnostics(characterId); const blob = new Blob([JSON.stringify({ version: 1, diagnostic, preferences: { sociability: c.sociability, advice: c.advice, focus: c.focus } }, null, 2)], { type: 'application/json' }); const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = 'buddy-feedback.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); setNotice('Export contains diagnostic metadata only; no screenshots, transcript, notes, research sources or credentials.'); };
    const label: React.CSSProperties = { display: 'grid', gap: 4, margin: '8px 0' };
    const control: React.CSSProperties = { padding: 6, color: 'inherit', background: '#252a36', border: '1px solid #687080', borderRadius: 5 };
    return <aside aria-label="Buddy companion controls" style={compact ? undefined : { position: 'absolute', right: 16, top: 64, zIndex: 25, maxWidth: 380, width: 'calc(100% - 32px)', color: '#f5f5fa', fontSize: 13 }}>
 {compact ? <>
    <div className="bg-title">
      <h1>{profile?.id==='generic' && profile.title==='Generic / unfamiliar game' ? 'Other game' : profile?.title || 'Game call'}</h1>
      <button onClick={()=>setOpen(!open)} aria-expanded={open}>{open?'Back to call':'Advanced'}</button>
    </div>
    {!open && <div className="bg-strip">
      {profile?.poe2 ? <span>{profile.poe2.guide?'Ice Shot / Snipe Ranger':'Custom build'}{profile.poe2.name?' / '+profile.poe2.name:''}</span> :
        <span>{watching ? 'Sharing '+source : 'Voice only'}</span>}
      {microphone && <strong>Mic muted</strong>}
      {outputMuted && <strong>Audio muted</strong>}
      {c.pushToTalk && <button aria-pressed={held} onClick={()=>useBuddyStore.setState({pttHeld:!held})}>{held?'Finish talking':'Push to talk'}</button>}
      <button disabled={!c.enabled} aria-pressed={c.focus} onClick={focus}>{c.focus?'Focus on':'Focus'}</button>
    </div>}
  </> :  <button style={control} onClick={() => setOpen(!open)} aria-expanded={open}>Buddy {c.focus ? ' · Focus' : ''} {held ? ' · Talking' : ''} {open ? '▴' : '▾'}</button>}
  {showActivity&&(!compact||preparing||!statusAvailable||activity?.generation&&activity.generation!=='idle')&&<BuddyActivityStatus activity={activity} preparing={preparing} available={statusAvailable} onStop={stopAnswer}/>}

 {compact && !open && <>
   {!profile?.poe2 && <>
     {shareError && <p role="alert">{shareError}</p>}
     {watching && <GameSessionBrief profile={profile} disabled={!live||quickPending||preparing} onHelp={kind=>void quickHelp(kind)} onEdit={()=>setOpen(true)}/>}
     {!watching && live && <p>Use the screen button below to share a game window for visual help.</p>}
   </>}
   {notice && <p role="status">{notice}</p>}
   {error && <p role="alert">{error}</p>}
   <ResearchSources research={research}/>
 </>}
 {compact && profile?.poe2 && <div hidden={open}><PoePanel compact key={profile.id} id={characterId} profile={profile} live={live} enabled={c.enabled} inspection={inspection} area={area} update={updateProfile}/></div>}
 {open && <div style={compact ? { padding: 14 } : { padding: 14, background: '#171c28f5', border: '1px solid #687080', borderRadius: 8, maxHeight: '70vh', overflowY: 'auto' }}>
 <label style={label}><span><input type="checkbox" disabled={!!poeSession} checked={c.enabled} onChange={e => save({ enabled: e.target.checked })}/> Buddy V1 experiment</span></label>
 <p>View: {source ?? 'not sharing'} · Mic: {microphone ? 'muted' : c.pushToTalk && !held ? 'closed (push-to-talk)' : 'open'} · Buddy audio: {outputMuted ? 'muted' : 'on'}</p>
 <button style={control} disabled={!c.enabled} onClick={focus}>{c.focus ? 'Release focus' : 'Focus'} (Ctrl+Alt+F)</button>{' '}
 <button style={control} onClick={stopAnswer}>Stop speaking</button>
 <button style={control} disabled={sharing||c.profiles.length>=20} onClick={()=>{
   const ranger=newRanger(crypto.randomUUID());
   save({enabled:true,selectedProfileId:ranger.id,profiles:[...c.profiles,ranger]});
 }}>{profile?.poe2?'New PoE 2 character':'PoE 2 · Ice Shot / Snipe Ranger'}</button>
 {!compact&&profile?.poe2&&<PoePanel key={profile.id} id={characterId} profile={profile} live={live} enabled={c.enabled} inspection={inspection} area={area} update={updateProfile}/>}
 <GameSessionBrief profile={profile} disabled={!c.enabled||!live||!watching||quickPending||preparing} onHelp={kind=>void quickHelp(kind)} onEdit={()=>{profileEditor.current?.scrollIntoView({block:'start'});profileEditor.current?.focus({preventScroll:true});}}/>
 <TranscriptCorrection characterId={characterId}/>
 <label style={label}>Inspection question<input style={control} value={question} maxLength={1000} onChange={e => setQuestion(e.target.value)}/></label>
 <button style={control} disabled={!live||!heard?.trim()} onClick={()=>{
   const voice=useVoiceStore.getState();if(voice.status!=='live'||voice.callCharacterId!==characterId||!voice.lastHeard?.trim())return;
   if(voice.lastHeard.length>1000){setNotice('Use Corrected question to review this long voice question in full.');return;}
   setQuestion(voice.lastHeard);setHelpStyle('profile');setNotice('Voice question loaded. Review it, then use Inspect or Look this up online. No request has been sent.');
 }}>Reuse last voice question</button>
 <label style={label}>Help for this question<select style={control} value={helpStyle} onChange={e=>setHelpStyle(e.target.value)}><option value="profile">Use profile spoiler preference</option><option value="hint">One hint only</option><option value="solution">Full solution for this question</option></select></label>
 {!profile?.poe2&&<><button style={control} onClick={() => void inspect()}>Inspect view (Ctrl+Alt+I)</button>
 <button style={control} onClick={()=>void backseatCapture()?.sendUserTick(`${helpStyle==='hint'?'Hint only: ':helpStyle==='solution'?'Full solution: ':''}Think it through: ${question}`).catch(e=>setNotice(String(e)))}>Think through this question</button></>}
 <button style={control} disabled={!c.enabled || !question.trim() || sendingFollowup} onClick={()=>void followup()}>{sendingFollowup?'Answering follow-up…':'Ask follow-up without screenshot'}</button>
 <label style={label}><span><input type="checkbox" checked={c.webLookup!==false} onChange={e=>save({webLookup:e.target.checked})}/> Look up uncertain game facts online</span></label>
 <button style={control} disabled={!c.enabled || c.webLookup===false || !question.trim() || sendingFollowup} onClick={()=>void followup(true)}>Look this up online</button>
 <ResearchSources research={research}/>
 <p>Uses your Search settings and extra model allowance for direct questions. Research can take about a minute. Pin the game version for relevant advice.</p>
 <p>Text follow-ups use the conversation, not a fresh view. Inspect again when visible details matter.</p>
 {!profile?.poe2&&<InspectionRegion characterId={characterId} question={requestedQuestion} request={regionRequest} onRequestConsumed={()=>useBuddyStore.setState({shortcutRegion:null})}/>}
 <label style={label}>Sociability<select style={control} value={c.sociability} onChange={e => save({ sociability: e.target.value as BuddyConfig['sociability'] })}><option value="quiet">Quiet</option><option value="balanced">Balanced</option><option value="chatty">Chatty</option></select></label>
 <label style={label}>Unsolicited advice<select style={control} value={c.advice} onChange={e => save({ advice: e.target.value as BuddyConfig['advice'] })}><option value="on-request">On request</option><option value="occasional">Occasional</option><option value="proactive">Proactive suggestions</option></select></label>
 <label style={label}><span><input type="checkbox" checked={c.trivia} onChange={e => save({ trivia: e.target.checked })}/> Occasional checked trivia</span></label>
 {!profile?.poe2&&<><button style={control} onClick={() => void backseatCapture()?.sendUserTick('Ask me a trivia question')}>Ask trivia now</button>{' '}
 <button style={control} onClick={() => void backseatCapture()?.sendUserTick("Let's chat")}>Let's chat</button></>}
 <label style={label}><span><input type="checkbox" checked={c.pushToTalk} onChange={e => save({ pushToTalk: e.target.checked })}/> Push-to-talk (Ctrl+Alt+Space toggles input)</span></label>
 {c.pushToTalk && <button style={control} aria-pressed={held} onClick={() => useBuddyStore.setState({ pttHeld: !held })}>{held ? 'Finish talking' : 'Talk to Buddy'}</button>}
 <label style={label}>Local Whisper quality (next call)<select style={control} value={c.localWhisperQuality ?? 'balanced'} onChange={e=>save({localWhisperQuality:e.target.value as BuddyConfig['localWhisperQuality']})}><option value="fast">Fast · Tiny</option><option value="balanced">Balanced · multilingual Base</option><option value="accurate">Accuracy · multilingual Small</option></select></label>
 <p>Larger local models need a first-use download and may take longer. This changes recognition, not Buddy’s voice.</p>
 <label style={label}>Game-help reasoning<select style={control} value={c.strategyReasoning ?? 'adaptive'} onChange={e=>save({strategyReasoning:e.target.value as BuddyConfig['strategyReasoning']})}><option value="adaptive">Adaptive · deeper for strategy questions</option><option value="standard">Standard · current model settings</option></select></label>
 <label style={label}>ChatGPT model for deeper game help<select style={control} value={c.strategyModel ?? ''} onChange={e=>save({strategyModel:e.target.value})}><option value="">Current model · higher supported reasoning</option>{models.map(m=><option key={m.id} value={m.id}>{m.label??m.id}</option>)}</select></label>
 <p>Only direct strategy questions escalate. Banter and trivia retain the normal model. Higher reasoning can take longer and consume more allowance. Other providers keep their existing route.</p>
 <label style={label}><span><input type="checkbox" checked={c.clips} onChange={e => save({ clips: e.target.checked })}/> Record rolling clips (applies on next share)</span></label>
 <div ref={profileEditor} tabIndex={-1}>
 <label style={label}>Pinned game profile<select style={control} value={c.selectedProfileId} onChange={e => save({ selectedProfileId: e.target.value })} disabled={!!poeSession}>{c.profiles.map(p => <option key={p.id} value={p.id} disabled={sharing&&!!p.poe2}>{p.poe2?`PoE 2 · ${p.poe2.name||p.id.slice(0,6)}`:p.title || 'Untitled game'}</option>)}</select></label>
 <button style={control} disabled={!!poeSession||c.profiles.length >= 20} onClick={() => { const id = crypto.randomUUID(); save({ selectedProfileId: id, profiles: [...c.profiles, { id, title: 'New game', version: '', spoilers: 'hints-first', notes: '' }] }); }}>Create profile</button>
 <p>{BUDDY_KNOWLEDGE_PACKS.map(pack => <button key={pack.id} style={{...control, marginRight:4, marginBottom:4}} disabled={!!poeSession||c.profiles.length>=20&&!c.profiles.some(p=>p.title===pack.gameTitle&&p.version===pack.version)} onClick={()=>useKnowledgePack(pack)}>{pack.id==='wow-3.3.5a'?'Use WoW 3.3.5 pack':'Use MW4 DMZ pack'}</button>)}</p>
 {profile?.poe2?<p>Local references · GGG preview tree 1.0, PoB 2 gem tags, selected campaign rewards and optional Ranger guide.</p>:knowledgePack ? <div><p>Local knowledge: {knowledgePack.title} · {knowledgePack.version}</p><p>{knowledgePack.coverage} {knowledgePack.limitations}</p></div> : <p>No matching bundled knowledge pack. Your notes and ordinary game help remain available.</p>}
 {profile && <><label style={label}>Exact title<input readOnly={!!profile.poe2} style={control} value={profile.title} maxLength={100} onChange={e => updateProfile({ title: e.target.value })}/></label><label style={label}>Edition / version<input style={control} value={profile.version} maxLength={80} onChange={e => updateProfile({ version: e.target.value })}/></label>
 <label style={label}>Play mode<select style={control} value={profile.playMode??'unspecified'} onChange={e=>updateProfile({playMode:e.target.value as NonNullable<typeof profile.playMode>})}>{Object.entries(BUDDY_PLAY_MODES).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
 <label style={label}>Player context (optional)<textarea style={control} rows={2} maxLength={1500} placeholder="For example: level 22 mage, mostly solo" value={profile.playerContext??''} onChange={e=>updateProfile({playerContext:e.target.value})}/></label>
 <label style={label}>Current goal (optional)<textarea style={control} rows={2} maxLength={1000} placeholder="For example: finish quests in this zone" value={profile.currentGoal??''} onChange={e=>updateProfile({currentGoal:e.target.value})}/></label>
 <p>Only what you enter here is saved as profile context. These fields start empty and are not automatically filled from screenshots or other apps. Update or clear them as you progress.</p>
 <button style={control} onClick={()=>updateProfile({playerContext:'',currentGoal:''})}>Clear player context and goal</button>
 <label style={label}>Spoilers<select style={control} value={profile.spoilers} onChange={e => updateProfile({ spoilers: e.target.value as 'hints-first' | 'allowed' })}><option value="hints-first">Hints first</option><option value="allowed">Full solutions allowed</option></select></label><label style={label}>Scoped references / notes (include sources)<textarea style={control} rows={4} maxLength={16000} value={profile.notes} onChange={e => updateProfile({ notes: e.target.value })}/></label>
 <p>Use Markdown headings to separate topics, and a “Source: https://…” line in each section to label its source.</p>
 <ReferencePreview config={c} query={question}/>
 <label style={label}>Attach small text reference<input type="file" accept=".txt,.md" onChange={e => { const file = e.target.files?.[0]; if (!file)
            return; if (file.size > 16000) {
            setNotice('Reference must be 16 KB or smaller.');
            return;
        } void file.text().then(notes => updateProfile({ notes })); }}/></label></>}
 </div>
 <p><button style={control} onClick={() => void sei.knowledgeRestoreCompaction(characterId).then(() => setNotice('Latest pre-compaction knowledge snapshot restored.')).catch(e => setNotice(String(e)))}>Restore knowledge before compaction</button></p>
 <p>Mark the last interaction:</p>{(['useful', 'annoying', 'wrong'] as const).map(v => <button key={v} style={{ ...control, marginRight: 4 }} onClick={() => void sei.buddyFeedback(characterId, v).then(() => setNotice('Feedback saved as metadata.'))}>{v}</button>)}
 <p><button style={control} onClick={() => void sei.buddyDiagnostics(characterId).then(setDiag)}>Refresh diagnostics</button>{' '}<button style={control} onClick={() => void exportFeedback()}>Export feedback</button>{' '}<button style={control} onClick={() => void sei.buddyClearDiagnostics(characterId).then(() => { setDiag(null); setNotice('Diagnostic metadata deleted.'); })}>Delete diagnostics</button></p>
 {diag && <pre style={{ whiteSpace: 'pre-wrap', fontSize: 11 }}>{JSON.stringify(diag, null, 2)}</pre>}
 <p role="status">{notice}</p>{error && <p role="alert">{error}</p>}
 </div>}
 </aside>;
}
