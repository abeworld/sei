import React,{useEffect,useState} from 'react';
import {PoeCampaign} from './PoeCampaign';
import {attributes,gemStatus,gems,progressSchema,swapAdvice,swapChecks,type Progress} from '@shared/poeProgress';
import {matchesCampaign,rewardsHere,setReward} from '@shared/poeCampaign';
import {ICE_PATCH,poeDeltas,rangerAdvice,RANGER_GUIDE,type PoeState} from '@shared/poe2';
import type {BuddyDiagnostics,BuddyProfile} from '@shared/buddyPolicy';
import {useBackseatStore,askPoe,startPoeSession} from '../../lib/stores/useBackseatStore';
import {decodePob,parsePlan,parsePob} from '../../lib/backseat/poeImport';
import {sei} from '../../lib/ipcClient';
import {useBuddyStore} from '../../lib/stores/useBuddyStore';
import './PoePanel.css';

type Props={
  compact?:boolean;
  id:string; profile:BuddyProfile; live:boolean; enabled:boolean; inspection?:BuddyDiagnostics['inspection'];
  area?:BuddyDiagnostics['poeArea'];
  update:(p:Partial<BuddyProfile>)=>void;
};
export function PoePanel({id,profile,live,enabled,inspection,area,update,compact=false}:Props){
  const session=useBackseatStore(s=>s.sharingFor===id?s.poeSession:null);
  const active=!!session;
  const [answer,setAnswer]=useState('');
  useEffect(()=>{
    setAnswer('');
    if(!session)return;
    const show=(s:import('@shared/backseatIpc').BackseatState|null)=>{
      if(s?.sessionId!==session||s.characterId!==id||s.phase==='ended')return;
      const turn=s.lines.at(-1)?.turnTag;
      setAnswer(turn?s.lines.filter(l=>l.turnTag===turn).map(l=>l.text).join(' '):'');
    };
    let valid=true;
    const off=sei.onBackseatState(s=>{if(s.sessionId===session){valid=false;show(s);}});
    void sei.backseatGetState(id).then(s=>{if(valid)show(s);}).catch(()=>{});
    return ()=>{valid=false;off();};
  },[session,id]);
  const busy=useBackseatStore(s=>s.starting||!!s.sharingFor);
  const failure=useBackseatStore(s=>s.error);
  const [message,setMessage]=useState(''),[code,setCode]=useState(''),[question,setQuestion]=useState('');
  const [target,setTarget]=useState<'current'|'candidate'>('current');
  const [tracking,setTracking]=useState(false);
  async function toggleTracking(){
    const sessionId=useBackseatStore.getState().poeSession;
    if(!sessionId)return;
    setTracking(true);
    try{await sei.poeTracking(id,sessionId,!area||area.state==='error');}
    catch{setMessage('Choose the PoE 2 logs/Client.txt file.');}
    finally{setTracking(false);}
  }
  const [reading,setReading]=useState(false);
  const state=profile.poe2!;
  const advice=rangerAdvice(state,profile.version);
  const progress=state.progress??progressSchema.parse({});
  function remember(patch:Partial<Progress>){
    for(const group of Object.values(patch)){
      for(const [key,value] of Object.entries(group))if(value===undefined)Reflect.deleteProperty(group,key);
    }
    save({progress:{...progress,...patch}});
  }
  function save(changes:Partial<PoeState>){
    update({poe2:{...state,...changes,updated:Date.now()}});
  }
  async function load(input:string|File) {
    const original=useBuddyStore.getState().configs[id];
    function applyImport(changes:Partial<PoeState>){
      if(!original||original.selectedProfileId!==profile.id||useBuddyStore.getState().configs[id]!==original)
        throw Error('Profile changed during import. Check your character and try again.');
      save(changes);
    }
    setReading(true);setMessage('');
    try{
      if(typeof input!=='string'&&input.size>2_000_000)throw Error('Choose a file up to 2 MB.');
      const raw=typeof input==='string'?input:await input.text();
      if(raw.trimStart().startsWith('{')){
        applyImport({plan:parsePlan(raw)});
        setMessage('Saved as a target only. Check the selected variant and its level ranges in the guide.');
      }else{
        const snap=parsePob(await decodePob(raw));
        applyImport({[target]:snap});
        setMessage('Saved exported totals. Check the main skill and configuration before comparing.');
      }
      setCode('');
    }catch(error){setMessage('Import failed. '+String(error).slice(0,200));}
    finally{setReading(false);}
  }
  async function ask(text:string){
    setMessage('');
    try{await askPoe(id,text);}catch(error){setMessage(String(error));}
  }
  const build = (
    <fieldset disabled={reading}>
      <div className="poe-row">
        <label>Character<input maxLength={64} value={state.name} onChange={e=>save({name:e.target.value})}/></label>
        <label>League<input maxLength={64} value={state.league} onChange={e=>save({league:e.target.value})}/></label>
      </div>
      <div className="poe-row">
        <label>Level<input type="number" min={1} max={100} placeholder={String(state.current?.level??'?')} value={state.level??''} onChange={e=>{if(e.target.validity.valid)save({level:Number(e.target.value)||undefined});}}/></label>
        <label>Progress<select value={state.act} onChange={e=>save({act:Number(e.target.value)})}>{[1,2,3,4,5,6,7].map(n=><option key={n} value={n}>{n===7?'Endgame':'Act '+n}</option>)}</select></label>
      </div>
      <label>Last confirmed zone<input value={state.zone} maxLength={100} onChange={e=>save({zone:e.target.value})}/></label>
      <label><input type="checkbox" checked={state.guide} onChange={e=>save({guide:e.target.checked})}/> Follow GuyThatDies’s leveling guide</label>
      {state.guide&&<>
        <label>Current setup<select value={state.phase} onChange={e=>save({phase:e.target.value as PoeState['phase']})}>
          <option value="unknown">Unconfirmed</option><option value="lightning">Lightning Arrow + Rod</option><option value="ice">Ice Shot + Snipe</option>
        </select></label>
        <div className="poe-tip"><strong>{advice.stage}</strong><p>{advice.next}</p>{advice.patch}</div>
        <button onClick={()=>void sei.openExternal(RANGER_GUIDE)}>Guide · 0.5.5 ↗</button>
        <button onClick={()=>void sei.openExternal(ICE_PATCH)}>Ice Shot · 1.0 ↗</button>
      </>}

      <p>Save a note by voice with “Add to my journal…” or “Note dans mon journal…”</p>
      <label>Session journal<textarea rows={3} value={state.journal} maxLength={3000} placeholder="Decisions, gear, currency, next goal…" onChange={e=>save({journal:e.target.value})}/></label>
      <details><summary>Import and compare · Path of Building 2</summary>
        <p>Use PoB 2 XML or a raw export code. A GGG .build file always imports as a target. Imports replace the selected entry. Stats and gear are stored locally and used in model questions.</p>
        <select aria-label="Import role" value={target} onChange={e=>setTarget(e.target.value as typeof target)}><option value="current">My current character</option><option value="candidate">Proposed alternative</option></select>
        <input aria-label="Build file" type="file" accept=".xml,.build" onChange={e=>{const f=e.target.files?.[0];if(f)void load(f);e.target.value='';}}/>
        <textarea rows={2} placeholder="PoB 2 code or XML" value={code} onChange={e=>setCode(e.target.value)} maxLength={2000000}/>
        <button disabled={!code.trim()} onClick={()=>void load(code)}>Import code</button>
        {(['current','candidate'] as const).map(key=>{const snap=state[key];return snap&&<p key={key}><b>{key==='current'?'Baseline':'Alternative'}</b> · {snap.className} {snap.level} · {snap.main} · {snap.items.length} slots · {snap.nodes.length} nodes · {new Date(snap.at).toLocaleDateString()} <button onClick={()=>save({[key]:undefined})}>Remove</button></p>;})}
        {state.plan&&<p>Target · {state.plan.name} · {state.plan.nodes.length} nodes <button onClick={()=>save({plan:undefined})}>Remove</button></p>}
        {state.current&&state.candidate&&<>
          <p>Exported values only. Check that levels, skills and conditions match.</p>
          <table><thead><tr><th>Stat</th><th>Current</th><th>Proposed</th><th>Δ</th></tr></thead><tbody>
            {poeDeltas(state.current,state.candidate).map(d=><tr key={d.stat}><td>{d.stat}</td><td>{+d.from.toFixed(2)}</td><td>{+d.to.toFixed(2)}</td><td>{d.change}</td></tr>)}
          </tbody></table>
          <button disabled={!active} onClick={()=>void ask('Compare the proposed PoB build to my baseline. Is the trade-off worth it?')}>Compare with SEI</button>
        </>}
      </details>
      <label><input type="checkbox" checked={state.deeperSearch} onChange={e=>save({deeperSearch:e.target.checked})}/> Extended web research when enabled · up to 2 searches, 4 reads and 5 model follow-ups. Uses more allowance.</label>
    </fieldset>
  );
  const preferences = <>
    <label><input type="checkbox" checked={state.voiceInspect} onChange={e=>save({voiceInspect:e.target.checked})}/> Inspect PoE 2 by voice
      <small style={{display:'block'}}>“Look at my screen”, “Is this better?”, “Which one should I pick?” or “Where should I go from here?” sends one foreground game image, including overlays and chat, to your model. Speech recognition can make mistakes. On by default.</small>
    </label>
    {!active&&<label><input type="checkbox" checked={state.autoArea} disabled={busy} onChange={e=>save({autoArea:e.target.checked})}/> Track my zone automatically
      <small style={{display:'block'}}>SEI looks for the game every 30 seconds until connected. It reads recent zone events from the running game’s Client.txt locally, then checks every 2 seconds. Keeps one last field visit per character, including its time. No chat or screenshots.</small>
    </label>}
    <label>Spoken reminders
      <select value={state.reminders} onChange={e=>save({reminders:e.target.value as PoeState['reminders']})}>
        <option value="off">Off</option><option value="en">English</option><option value="fr">Français</option>
      </select>
    </label>
    {state.reminders!=='off'&&<p>Occasional goals, route tips and trivia. Follows Buddy’s advice, trivia and quiet settings. No automatic screenshots or AI research.</p>}
    <button className="poe-primary" disabled={!active&&(!live||busy||!enabled)} onClick={()=>{
      const store=useBackseatStore.getState();
      if(active)void store.stopSharing();
      else void startPoeSession(id);
    }}>{active?'End PoE 2 session':'Start PoE 2'}</button>
    <p>Talk normally. For one image, bring PoE 2 to the front and press <strong>Ctrl+Alt+I</strong> once. Hold the view still. The next voice question or button below sends the visible game area, including overlays and chat, to your model. Expires in 60 seconds. No stream or game audio.</p>
    {!active&&<small>Start during a voice call with ordinary screen sharing off.</small>}
  </>;
  return <section className="poe-assistant" aria-label="Path of Exile 2 assistant">
    {!compact && <><header><b>Path of Exile 2</b><span>{active?'In session':'Ready to start'}</span></header>
    <p>{state.guide?'Ice Shot / Snipe · Ranger':'Custom build'} · {profile.version||'Patch unknown'}</p>
    </>}
    {(!compact || !active && live && !busy) && preferences}
    {compact && !active && (!live || busy) && <p role="status">{busy?'Starting game assistance...':'Waiting for voice...'}</p>}
    {failure&&<p role="alert">{failure}</p>}
    {active&&<>
      {compact && <p className="bg-shortcut"><kbd>Ctrl + Alt + I</kbd> {state.voiceInspect?'Or say “Screen check, which armour is better?” for one image.':'Attach one game image to your next question.'} Includes chat and overlays.</p>}
      <strong role="status">{inspection==='ready'?'One image ready for your next question':inspection==='capturing'?'Capturing PoE 2…':inspection==='attached'?'One image attached to the last question':inspection==='failed'?'Capture failed. Bring PoE 2 to the front and retry.':'No image pending'}</strong>
      <details open={!compact && !!area}><summary>{compact?'Location':'Optional area tracking'} · {area?.zone?`Act ${area.act} · ${area.zone}`:area?.state??'off'}</summary>
        {area?.state==='reconnecting'&&<p role="status">Looking for PoE 2. Retrying every 30 seconds. Stop tracking to choose Client.txt manually.</p>}
        {area?.state==='error'&&<p role="alert">Couldn’t follow the game. Choose logs/Client.txt again.</p>}
        {area?.lastField&&area.lastField.zone!==area.zone&&<p>Last field visit · {area.lastField.zone} · Act {area.lastField.act} · {new Date(area.lastField.seenAt).toLocaleString()}</p>}
        <p>Checks Client.txt locally every 2 seconds until this session ends. Manual selection starts at the next zone change. Recognizes selected areas across Acts 1–6. Chat is ignored.</p>
        <button disabled={tracking} onClick={()=>void toggleTracking()}>{area&&area.state!=='error'?'Stop tracking':'Choose Client.txt'}</button>
        {area?.zone&&<button onClick={()=>save({act:area.act,zone:area.zone})}>Confirm {area.zone}</button>}
      </details>
      {area?.zone&&area.act&&matchesCampaign(profile.version)&&rewardsHere(area.zone,area.act)
        .filter(c=>!state.completed.includes(c.id)).slice(0,1).map(c=>
          <div className="poe-tip poe-current" key={c.id}>
            <span><strong>{c.objective}</strong> · {c.reward} · Unconfirmed</span>
            <button disabled={reading} onClick={()=>save(setReward(state,c.id,true))}>Claimed</button>
          </div>)}
      <div className={compact?'bg-question':undefined}>
      <input value={question} onChange={e=>setQuestion(e.target.value)} maxLength={1000} placeholder="Ask about your build or the next step" aria-label="PoE question" onKeyDown={e=>{if(e.key==='Enter'&&question.trim())void ask(question);}}/>
      <button disabled={!question.trim()} onClick={()=>void ask(question)}>Ask SEI</button>
      </div>
      <button onClick={()=>void ask('Where do I go next and which permanent reward matters most?')}>Next step</button>
      <button onClick={()=>void ask('Review my build. What should I upgrade first and why?')}>Review build</button>
      {state.guide&&<button onClick={()=>void ask('Am I ready to swap to Ice Shot?')}>Check swap</button>}
    </>}
    {active&&answer&&<div className="poe-tip"><strong>Latest reply</strong><p>{answer}</p>
      <button disabled={reading||state.journal.length+answer.length+10>3000} onClick={()=>save({journal:[state.journal,'SEI · '+answer].filter(Boolean).join('\n')})}>Save reply to journal</button>
    </div>}
    <details>
      <summary>{state.guide?'Ranger progress and loot':'Character stats and loot'}</summary>
      {state.guide&&matchesCampaign(profile.version)&&<>
        <p>{state.phase==='ice'?'Ice setup · check your gems below.':swapAdvice(state,false)}</p>
        <p>Minimums for the full setup · {swapChecks(state).map(c=>c.key+' '+(c.value??'?')+'/'+c.min).join(' · ')}</p>
        <p>Say “I have Freezing Mark” or “I’m missing Snipe”. These track availability, not sockets.</p>
        <div className="poe-progress">{gems.map(g=><label key={g}>{g}
          <select aria-label={g+' availability'} value={progress.gems[g]===undefined?'':String(progress.gems[g])}
            onChange={e=>remember({gems:{...progress.gems,[g]:e.target.value===''?undefined:e.target.value==='true'}})}>
            <option value="">{gemStatus({...state,progress:undefined},g)==='import'?'PoB import':'Unknown'}</option>
            <option value="true">Available</option><option value="false">Missing</option>
          </select>
        </label>)}</div>
      </>}
      <p>Say “I have 24 Intelligence” or “I’m level 22”. Clear a value to use the last import.</p>
      <div className="poe-progress">{attributes.map(k=><label key={k}>{k}
        <input type="number" min={k.endsWith('Resist')?-200:0} max={99999} value={progress.stats[k]??''}
          placeholder={state.current?.stats[k]?.toString()??'?'} onChange={e=>{
            if(e.target.validity.valid)remember({stats:{...progress.stats,[k]:e.target.value===''?undefined:+e.target.value}});
          }}/>
      </label>)}</div>
      <p>Hover an item, press Ctrl+C and say “Check copied item”. Only that command reads clipboard text. The comparison runs locally. Say “I equipped it” within two minutes to save the numeric summary for that slot. Confirmed updates go into future build questions.</p>
      {active&&<button onClick={()=>void ask('Check copied item')}>Check copied item</button>}
      {Object.values(progress.gear).map(item=>item&&<p key={item.slot}>{item.slot} · {Object.entries(item.values).map(([k,v])=>v+' '+k).join(' · ')}
        <button onClick={()=>remember({gear:{...progress.gear,[item.slot]:undefined}})}>Forget {item.slot}</button></p>)}
      {state.progress&&<button onClick={()=>save({progress:undefined})}>Clear stat, gem and gear updates</button>}
    </details>
    <PoeCampaign id={id} state={state} act={area?.act??area?.lastField?.act??state.act} version={profile.version} save={save}/>
    {compact && active && <details><summary>Reminders and session settings</summary>{preferences}</details>}
    {compact ? <details><summary>Character, journal and build imports</summary>{build}</details> : build}
    {message&&<p role="status">{message}</p>}
  </section>;
}
