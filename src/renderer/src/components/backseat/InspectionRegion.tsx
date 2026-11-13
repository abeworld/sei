import React,{useEffect,useRef,useState} from 'react';
import {captureInspection,INSPECTION_TTL_MS,type InspectionSnapshot} from '../../lib/backseat/inspectionSnapshot';
import {backseatCapture,useBackseatStore} from '../../lib/stores/useBackseatStore';
import {useBuddyStore} from '../../lib/stores/useBuddyStore';
import {useVoiceStore} from '../../lib/stores/useVoiceStore';
import type {InspectionRegion as Region} from '@shared/buddyVisual';
const full:Region={x:0,y:0,width:1,height:1};
export function InspectionRegion({characterId,question,request=0,onRequestConsumed}:{characterId:string;question:string;request?:number;onRequestConsumed?:()=>void}){
  const stream=useBackseatStore(s=>s.stream);
  const sharing=useBackseatStore(s=>s.sharingFor);
  const status=useVoiceStore(s=>s.status);
  const profileKey=useBuddyStore(s=>{const c=s.configs[characterId];return JSON.stringify(c?.profiles.find(p=>p.id===c.selectedProfileId));});
  const [image,setImage]=useState<InspectionSnapshot|null>(null),[region,setRegion]=useState(full),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
  const frozen=useRef<{image:InspectionSnapshot;capture:ReturnType<typeof backseatCapture>;profile:string|undefined}|null>(null);
  const capturing=useRef(false);
  const generation=useRef(0),timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined),drag=useRef<{x:number;y:number}|null>(null);
  const clear=()=>{generation.current++;clearTimeout(timer.current);frozen.current?.image.dispose();frozen.current=null;setImage(null);setBusy(false);};
  useEffect(()=>{if(frozen.current)setNotice('Preview cleared because the share, call or profile changed.');clear();return()=>{generation.current++;clearTimeout(timer.current);frozen.current?.image.dispose();frozen.current=null;};},[stream,profileKey,characterId,status]);
  const valid=()=>{const f=frozen.current,c=useBuddyStore.getState().configs[characterId];return !!f&&backseatCapture()===f.capture&&useVoiceStore.getState().status==='live'&&JSON.stringify(c?.profiles.find(p=>p.id===c.selectedProfileId))===f.profile;};
  const preview=async()=>{
    if(capturing.current)return;
    clear();const capture=backseatCapture();if(!stream||!capture||sharing!==characterId){setNotice('Share a game window first.');return;}
    capturing.current=true;
    const seq=generation.current;setBusy(true);setNotice('');
    try{
      const snapshot=await captureInspection(stream);
      if(seq!==generation.current||backseatCapture()!==capture){snapshot.dispose();return;}
      frozen.current={image:snapshot,capture,profile:profileKey};setImage(snapshot);setRegion(full);
      timer.current=setTimeout(()=>{clear();setNotice('Preview expired. Capture a fresh preview.');},Math.max(0,INSPECTION_TTL_MS-(Date.now()-snapshot.capturedAt)));
      setNotice('Frozen local preview. Choose a region, then send it. Nothing has been sent yet.');
    }catch(e){if(seq===generation.current)setNotice(String(e));}
    finally{capturing.current=false;if(seq===generation.current)setBusy(false);}
  };
  useEffect(()=>{if(request){onRequestConsumed?.();void preview();}},[request]);
  const send=async()=>{
    if(!valid()||!frozen.current){clear();setNotice('Share or profile changed. Capture a fresh preview.');return;}
    const seq=generation.current,f=frozen.current;setBusy(true);
    try{
      const detail=await f.image.detail(region);
      if(seq!==generation.current||!valid())return;
      await f.capture!.sendUserTick(question.trim()||'Inspect this selected region and read its labels.',undefined,{detail,valid:()=>seq===generation.current&&valid()});
      if(seq===generation.current){clear();setNotice('Selected region sent with its original capture time.');}
    }catch(e){if(seq===generation.current)setNotice(String(e));}
    finally{if(seq===generation.current)setBusy(false);}
  };
  const point=(e:React.PointerEvent<HTMLDivElement>)=>{const r=e.currentTarget.getBoundingClientRect();return{x:Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),y:Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))};};
  const move=(e:React.PointerEvent<HTMLDivElement>)=>{if(!drag.current)return;const a=drag.current,b=point(e);setRegion({x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),width:Math.abs(a.x-b.x),height:Math.abs(a.y-b.y)});};
  return <section aria-label="Inspect a screen region">
    <button disabled={busy||!stream||sharing!==characterId||status!=='live'} onClick={()=>void preview()}>Choose screen region</button>
    <small>Ctrl+Alt+Shift+I freezes the shared view without moving the pointer off the game.</small>
    {image&&<div role="dialog" aria-label="Choose inspection area" onKeyDown={e=>{if(e.key==='Escape')clear();}} style={{position:'fixed',left:'8vw',top:'6vh',width:'84vw',maxHeight:'88vh',overflowY:'auto',background:'#171c28',color:'#f5f5fa',padding:16,boxSizing:'border-box',border:'1px solid #9ddbff',borderRadius:8,zIndex:100}}>
      <button autoFocus onClick={clear}>Discard preview</button>
      <p>Frozen {image.sourceWidth}×{image.sourceHeight} preview. Drag over a tooltip or use the percentage fields. Cleared after one minute.</p>
      <div style={{position:'relative',touchAction:'none',overflow:'hidden',cursor:'crosshair'}} onPointerDown={e=>{if(e.button!==0)return;drag.current=point(e);e.currentTarget.setPointerCapture(e.pointerId);}} onPointerMove={move} onPointerUp={e=>{move(e);drag.current=null;}} onPointerCancel={()=>{drag.current=null;}}>
        <img src={image.preview} alt="Frozen shared window for region selection" draggable={false} style={{display:'block',width:'100%'}}/>
        <div style={{position:'absolute',pointerEvents:'none',boxSizing:'border-box',left:`${region.x*100}%`,top:`${region.y*100}%`,width:`${region.width*100}%`,height:`${region.height*100}%`,border:'2px solid #9ddbff',background:'#9ddbff22'}}/>
      </div>
      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:6}}>{(['x','y','width','height'] as const).map(key=><label key={key}>Region {key} (%)<input type="number" min={key==='width'||key==='height'?1:0} max={100} value={Math.round(region[key]*100)} onChange={e=>{const n=Number(e.target.value)/100;if(Number.isFinite(n))setRegion(r=>({...r,[key]:Math.max(key==='width'||key==='height'?0.01:0,Math.min(1,n))}));}}/></label>)}</div>
      <button disabled={busy||region.width<0.01||region.height<0.01} onClick={()=>void send()}>Send selected region</button>{' '}
    </div>}
    <p role="status">{notice}</p>
  </section>;
}
