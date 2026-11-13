import React, {useEffect, useState} from 'react';
import {useVoiceStore} from '../../lib/stores/useVoiceStore';
export function TranscriptCorrection({characterId}:{characterId:string}) {
  const heard=useVoiceStore(s=>s.lastHeard);
  const status=useVoiceStore(s=>s.status);
  const active=useVoiceStore(s=>s.callCharacterId);
  const warning=useVoiceStore(s=>s.transcriptionNotice);
  const [draft,setDraft]=useState(''),[dirty,setDirty]=useState(false),[notice,setNotice]=useState(''),[original,setOriginal]=useState('');
  const live=status==='live'&&active===characterId;
  useEffect(()=>{setDraft('');setDirty(false);setNotice('');setOriginal('');},[characterId,active,status]);
  useEffect(()=>{if(!live){setDraft('');setOriginal('');}else if(!dirty){setDraft(heard??'');setOriginal(heard??'');}},[heard,dirty,live]);
  return <section aria-label="Correct speech recognition">
    <p>Heard you say: {live&&heard?heard:'No recognized speech yet.'}</p>
    {dirty&&original!==heard&&<p>Correcting earlier words: {original}. New speech has arrived; this edit still refers to the earlier quote.</p>}
    {warning&&<p role="status">{warning}</p>}
    <label style={{display:'grid',gap:4}}>Corrected question<textarea rows={2} value={draft} maxLength={2800} onChange={e=>{setDraft(e.target.value);setDirty(true);setNotice('');}}/></label>
    <button disabled={!live||!draft.trim()} onClick={()=>{
      const current=useVoiceStore.getState();
      if(current.status!=='live'||current.callCharacterId!==characterId)return;
      current.sendCorrectedTranscript(draft,original);setDirty(false);setNotice('Correction sent as a new turn. Previous history is preserved.');
    }}>Send correction</button>
    <p role="status">{notice}</p>
  </section>;
}
