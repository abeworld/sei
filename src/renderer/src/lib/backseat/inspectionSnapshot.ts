import { buddyDetailPlan, inspectionTiles, BUDDY_CAPTURE_WIDTH, BUDDY_CAPTURE_HEIGHT, BUDDY_DETAIL_MAX_DATA_URL, type InspectionRegion } from '@shared/buddyVisual';
import type { BackseatDetail } from '@shared/backseatIpc';
export const INSPECTION_TTL_MS = 60_000;
export interface InspectionSnapshot {
  preview: string;
  capturedAt: number;
  sourceWidth: number;
  sourceHeight: number;
  detail: (region: InspectionRegion) => Promise<BackseatDetail>;
  dispose: () => void;
}
function jpeg(canvas: HTMLCanvasElement): Promise<string> {
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>{
    if (!blob) {reject(new Error('Unable to encode inspection image'));return;}
    const reader=new FileReader();
    reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(new Error('Unable to read inspection image'));reader.readAsDataURL(blob);
  },'image/jpeg',0.97));
}
/** Owns ONE frozen native canvas. Nothing is saved or sent until the explicit send action. */
export async function snapshotFromCanvas(source: HTMLCanvasElement, capturedAt = Date.now()): Promise<InspectionSnapshot> {
  const sourceWidth=source.width,sourceHeight=source.height;
  if (!sourceWidth || !sourceHeight || sourceWidth>BUDDY_CAPTURE_WIDTH || sourceHeight>BUDDY_CAPTURE_HEIGHT) throw new Error('Inspection source is outside supported dimensions');
  let disposed=false;
  const plan=buddyDetailPlan(sourceWidth,sourceHeight,false);
  const overview=document.createElement('canvas');overview.width=plan.width;overview.height=plan.height;
  overview.getContext('2d')!.drawImage(source,0,0,plan.width,plan.height);
  const preview=await jpeg(overview);overview.width=overview.height=1;
  const dispose=()=>{disposed=true;source.width=source.height=1;};
  if(preview.length>BUDDY_DETAIL_MAX_DATA_URL){dispose();throw new Error('Inspection image exceeds size limit');}
  return {preview,capturedAt,sourceWidth,sourceHeight,dispose,detail:async region=>{
    if(disposed || Date.now()-capturedAt>=INSPECTION_TTL_MS)throw new Error('Inspection expired. Capture a fresh preview.');
    const tiles=[];
    for(const rect of inspectionTiles(sourceWidth,sourceHeight,region)){
      if(disposed || Date.now()-capturedAt>=INSPECTION_TTL_MS)throw new Error('Inspection expired. Capture a fresh preview.');
      const crop=document.createElement('canvas');crop.width=rect.width;crop.height=rect.height;
      crop.getContext('2d')!.drawImage(source,rect.x,rect.y,rect.width,rect.height,0,0,rect.width,rect.height);
      try {tiles.push({...rect,capturedAt,dataUrl:await jpeg(crop)});} finally {crop.width=crop.height=1;}
    }
    if(disposed || Date.now()-capturedAt>=INSPECTION_TTL_MS)throw new Error('Inspection expired. Capture a fresh preview.');
    if(preview.length+tiles.reduce((n,t)=>n+t.dataUrl.length,0)>BUDDY_DETAIL_MAX_DATA_URL)throw new Error('Inspection area is too large. Choose a smaller region.');
    return {frozen:true,dataUrl:preview,capturedAt,width:plan.width,height:plan.height,sourceWidth,sourceHeight,tiles};
  }};
}
/** Uses only the already selected stream. Never requests another screen permission. */
export async function captureInspection(stream: MediaStream): Promise<InspectionSnapshot> {
  if (!stream.getVideoTracks().some(track=>track.readyState==='live'))throw new Error('Shared window is unavailable');
  const video=document.createElement('video');video.muted=true;video.playsInline=true;video.srcObject=stream;
  let native:HTMLCanvasElement|null=null;
  try {
    await new Promise<void>((resolve,reject)=>{
      const cleanup=()=>{clearTimeout(timer);video.onloadeddata=null;video.onerror=null;};
      const timer=setTimeout(()=>{cleanup();reject(new Error('No frame from shared window.'));},2500);
      video.onloadeddata=()=>{cleanup();resolve();};video.onerror=()=>{cleanup();reject(new Error('Cannot preview shared window'));};
      void video.play().catch(error=>{cleanup();reject(error);});
    });
    native=document.createElement('canvas');native.width=video.videoWidth;native.height=video.videoHeight;
    native.getContext('2d')!.drawImage(video,0,0);
    return await snapshotFromCanvas(native);
  } catch(error) {if(native)native.width=native.height=1;throw error;}
  finally {video.pause();video.srcObject=null;}
}
