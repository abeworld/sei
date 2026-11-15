/** Transient progress metadata. Never contains the question, images or sources. */
export interface BuddyActivity {
  turn: string | null;
  generation: 'idle' | 'thinking' | 'searching' | 'complete' | 'interrupted' | 'failed';
  audio: 'none' | 'queued' | 'speaking' | 'complete' | 'interrupted';
  requested: boolean;
  images: number | null;
  startedAt: number;
  updatedAt: number;
  /** Milliseconds from turn admission; audio means the actual playing event. */
  firstTextMs?: number;
  firstQueuedMs?: number;
  firstAudioMs?: number;
}
export const idleBuddyActivity=():BuddyActivity=>({turn:null,generation:'idle',audio:'none',requested:false,images:null,startedAt:0,updatedAt:0});
export function buddyActivityBusy(activity:BuddyActivity|undefined):boolean {
  return !!activity && (activity.generation==='thinking'||activity.generation==='searching'||activity.audio==='queued'||activity.audio==='speaking') && activity.generation!=='interrupted'&&activity.generation!=='failed';
}
export function buddyActivityLabel(activity:BuddyActivity|undefined,capturing=false):string {
  if(capturing)return 'Preparing your question';
  if(!activity||activity.generation==='idle')return 'Ready';
  if(activity.generation==='thinking')return activity.images?'Reading screen and thinking':'Thinking';
  if(activity.generation==='searching')return 'Checking online';
  if(activity.generation==='failed')return 'Could not finish the answer';
  if(activity.generation==='interrupted')return 'Answer stopped';
  if(activity.audio==='queued')return 'Preparing voice';
  if(activity.audio==='speaking')return 'Speaking';
  if(activity.audio==='interrupted')return 'Playback interrupted';
  return activity.requested?'Answer finished':'Ready';
}
