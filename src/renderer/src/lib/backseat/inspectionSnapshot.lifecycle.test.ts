import {beforeEach,afterEach,describe,it,expect,vi} from 'vitest';
import {snapshotFromCanvas,INSPECTION_TTL_MS} from './inspectionSnapshot';
class Canvas {
 width=1;height=1;
 drawImage=vi.fn();
 getContext(){return {drawImage:this.drawImage};}
 toBlob(callback:(blob:Blob|null)=>void){const finish=()=>callback({} as Blob);if(hold)callbacks.push(finish);else queueMicrotask(finish);}
}
class Reader {
 result:string|null=null;onload:null|(()=>void)=null;onerror:null|(()=>void)=null;
 readAsDataURL(){this.result='data:image/jpeg;base64,AAAA';queueMicrotask(()=>this.onload?.());}
}
let hold=false;let callbacks:Array<()=>void>=[];let canvases:Canvas[]=[];
beforeEach(()=>{
 hold=false;callbacks=[];canvases=[];vi.useFakeTimers({toFake:['Date']});vi.setSystemTime(100000);
 vi.stubGlobal('document',{createElement:()=>{const canvas=new Canvas();canvases.push(canvas);return canvas;}});
 vi.stubGlobal('FileReader',Reader);
});
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();});
function source(width=3840,height=2160){const canvas=new Canvas();canvas.width=width;canvas.height=height;return canvas as unknown as HTMLCanvasElement;}
describe('frozen inspection canvas lifecycle',()=>{
 it('crops native source coordinates and keeps overview context with original timestamp',async()=>{
  const native=source();const snapshot=await snapshotFromCanvas(native,99900);
  const detail=await snapshot.detail({x:.5,y:.25,width:.25,height:.25});
  expect(detail.capturedAt).toBe(99900);expect(detail.sourceWidth).toBe(3840);expect(detail.width).toBe(2560);
  expect(detail.tiles).toHaveLength(1);expect(detail.tiles![0]).toMatchObject({x:1920,y:540,width:960,height:540,capturedAt:99900});
  expect(canvases[1].drawImage).toHaveBeenCalledWith(native,1920,540,960,540,0,0,960,540);
  snapshot.dispose();expect(native.width).toBe(1);expect(native.height).toBe(1);
 });
 it('rejects after disposal without retaining a usable image',async()=>{
  const native=source();const snapshot=await snapshotFromCanvas(native);
  snapshot.dispose();snapshot.dispose();
  await expect(snapshot.detail({x:0,y:0,width:1,height:1})).rejects.toThrow('expired');
  expect(native.width).toBe(1);
 });
 it('rejects a crop that finishes encoding after preview disposal',async()=>{
  const snapshot=await snapshotFromCanvas(source());hold=true;
  const pending=snapshot.detail({x:0,y:0,width:.25,height:.25});
  const rejected=expect(pending).rejects.toThrow('expired');
  snapshot.dispose();for(const done of callbacks.splice(0))done();
  await rejected;expect(canvases[1].width).toBe(1);
 });
 it('expires by original capture time before producing another crop',async()=>{
  const snapshot=await snapshotFromCanvas(source(),100000);
  vi.setSystemTime(100000+INSPECTION_TTL_MS);
  await expect(snapshot.detail({x:0,y:0,width:.25,height:.25})).rejects.toThrow('expired');
  expect(canvases).toHaveLength(1);snapshot.dispose();
 });
 it('rejects unsupported source dimensions',async()=>{
  await expect(snapshotFromCanvas(source(7680,4320))).rejects.toThrow('supported dimensions');
 });
});
