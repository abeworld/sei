import React,{useEffect,useState} from 'react';
import {buddyActivityBusy,buddyActivityLabel,type BuddyActivity} from '@shared/buddyActivity';
export function BuddyActivityStatus({activity,preparing=false,available=true,onStop}:{activity?:BuddyActivity;preparing?:boolean;available?:boolean;onStop:()=>void}) {
  const busy=preparing||buddyActivityBusy(activity),[now,setNow]=useState(Date.now());
  useEffect(()=>{setNow(Date.now());if(!busy)return;const timer=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(timer);},[busy,activity?.turn,preparing]);
  const elapsed=activity?.startedAt&&!preparing?Math.max(0,Math.floor(((busy?now:activity.updatedAt)-activity.startedAt)/1000)):0;
  return <section aria-label="Buddy response status" style={{background:'#171c28f5',border:'1px solid #687080',borderRadius:6,padding:8,marginTop:6}}>
    <span role="status" aria-live="polite">{available?buddyActivityLabel(activity,preparing):'Response status unavailable'}</span>
    {available&&busy&&!preparing&&<span aria-hidden="true"> · {elapsed}s</span>}
    {busy&&<button style={{marginLeft:8}} onClick={onStop}>Stop answer</button>}
    {available&&activity?.images!==null&&activity?.images!==undefined&&activity.generation!=='idle'&&!preparing&&<small style={{display:'block'}}>{activity.images?'Screen image included for this request':'No new screenshot for this request'}</small>}
    {available&&busy&&elapsed>=15&&<p style={{margin:'6px 0 0'}}>Still waiting. You can stop the request; nothing will retry automatically.</p>}
    {available&&activity?.generation==='failed'&&<p style={{margin:'6px 0 0'}}>No automatic retry. Review or reuse your question before sending it again.</p>}
  </section>;
}
