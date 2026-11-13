import {describe,it,expect,vi} from 'vitest';
import {boundedTranscriber} from './boundedTranscriber';
const flush=async()=>{for(let i=0;i<8;i++)await Promise.resolve();};
function setup(){let time=0;const releases:Array<(text:string)=>void>=[];const run=vi.fn(()=>new Promise<string>(r=>releases.push(r)));const done=vi.fn(),dropped=vi.fn();return {q:boundedTranscriber({run,completed:done,dropped,now:()=>time,maxAgeMs:1000}),run,done,dropped,releases,advance:(n:number)=>time+=n};}
describe('bounded local speech work',()=>{
 it('runs one clip at a time and retains only the latest waiting clip',async()=>{const h=setup();h.q.submit(1,'one');h.q.submit(2,'old');h.q.submit(3,'latest');expect(h.run).toHaveBeenCalledTimes(1);expect(h.dropped).toHaveBeenCalledWith(2,'superseded');h.releases[0]('first');await flush();expect(h.run.mock.calls).toHaveLength(2);h.releases[1]('last');await flush();expect(h.done.mock.calls).toEqual([[1,'first'],[3,'last']]);});
 it('drops stale running and pending results instead of producing delayed turns',async()=>{const h=setup();h.q.submit(1,'one');h.q.submit(2,'two');h.advance(1000);h.releases[0]('late');await flush();expect(h.done).not.toHaveBeenCalled();expect(h.run).toHaveBeenCalledTimes(1);expect(h.dropped.mock.calls).toEqual([[1,'expired'],[2,'expired']]);});
 it('cancellation drains waiting clips and suppresses running output',async()=>{const h=setup();h.q.submit(1,'one');h.q.submit(2,'two');h.q.cancel();h.releases[0]('late');await flush();expect(h.done).not.toHaveBeenCalled();expect(h.dropped.mock.calls).toEqual([[2,'cancelled'],[1,'cancelled']]);h.q.submit(3,'fresh');h.releases[1]('fresh');await flush();expect(h.done).toHaveBeenCalledWith(3,'fresh');});
});
