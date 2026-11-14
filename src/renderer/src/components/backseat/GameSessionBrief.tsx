import React from 'react';
import type {BuddyProfile} from '@shared/buddyPolicy';
import {BUDDY_PLAY_MODES,buddyBriefMissing,type BuddyQuickHelp} from '@shared/buddySession';
export function GameSessionBrief({profile,disabled,onEdit,onHelp}:{profile:BuddyProfile|undefined;disabled:boolean;onEdit:()=>void;onHelp:(kind:BuddyQuickHelp)=>void}) {
  const missing=buddyBriefMissing(profile);
  return <section aria-label="Game session brief" style={{padding:8,margin:'10px 0',border:'1px solid #687080',borderRadius:6}}>
    <strong>Game brief · {profile?.title||'Game not set'}</strong>
    <p style={{margin:'5px 0'}}>{profile?.version||'Edition not set'} · {BUDDY_PLAY_MODES[profile?.playMode??'unspecified']} · {profile?.spoilers==='allowed'?'Full solutions allowed':'Hints first'}</p>
    <p style={{margin:'5px 0',display:'-webkit-box',WebkitLineClamp:2,WebkitBoxOrient:'vertical',overflow:'hidden',overflowWrap:'anywhere'}}>Player: {profile?.playerContext?.trim()||'No player context saved.'}</p>
    <p style={{margin:'5px 0',display:'-webkit-box',WebkitLineClamp:2,WebkitBoxOrient:'vertical',overflow:'hidden',overflowWrap:'anywhere'}}>Goal: {profile?.currentGoal?.trim()||'No goal saved; Buddy can ask what you want to achieve.'}</p>
    {missing.length>0&&<p style={{margin:'5px 0'}}>For version-specific recommendations, set: {missing.join(', ')}.</p>}
    <button onClick={onEdit}>Edit game brief</button>
    <p style={{margin:'6px 0'}}>Ask using the current shared view:</p>
    <div style={{display:'flex',flexWrap:'wrap',gap:5}}>
      <button disabled={disabled} onClick={()=>onHelp('next')}>Next useful step</button>
      <button disabled={disabled} onClick={()=>onHelp('compare')}>Compare choices</button>
      <button disabled={disabled} onClick={()=>onHelp('explain')}>Explain mechanic</button>
    </div>
    <small>Brief and help preference from your saved profile. Buttons make one direct request; opening this card makes none.</small>
  </section>;
}
