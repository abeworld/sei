import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';

const spawn = vi.hoisted(()=>vi.fn());
vi.mock('node:child_process',()=>({spawn}));
vi.mock('node:fs',()=>({readFileSync:()=> 'Aiden'}));

const line={text:'Speak now.', language:'English' as const};
const sent: Array<{id?:number;cancel?:number}>=[];
let gpu: typeof import('./buddyQwen');
let reply: (message:object)=>void;
beforeEach(async()=>{
  vi.resetModules();
  vi.useFakeTimers();
  vi.stubEnv('SEI_BUDDY_V1','1');
  vi.stubEnv('SEI_BUDDY_QWEN','1');
  sent.length=0;
  const child=Object.assign(new EventEmitter(),{
    stdin:new PassThrough(), stdout:new PassThrough(), stderr:new PassThrough(), kill:vi.fn(),
  });
  child.stdin.on('data',data=>sent.push(JSON.parse(data.toString())));
  reply=message=>{child.stdout.write(JSON.stringify(message)+'\n');};
  spawn.mockReturnValue(child);
  gpu=await import('./buddyQwen');
  gpu.warmBuddyVoice();
  reply({ready:true});
});
afterEach(()=>{
  gpu.shutdownBuddyVoice();
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

it('cancels a reminder for a direct question and ignores packets until cancellation is acknowledged',async()=>{
  const onChunk=vi.fn();
  const old=gpu.qwenClip(line,()=>true,{unsolicited:true,onChunk});
  const direct=gpu.qwenClip(line,()=>true,{onChunk});
  await expect(old).rejects.toThrow('VOICE_STALE');
  expect(sent[1]).toEqual({cancel:1});
  reply({id:1,chunk:'YQ=='});
  expect(onChunk).not.toHaveBeenCalled();
  reply({id:1,cancelled:true});
  expect(sent[2]?.id).toBe(2);
  reply({id:2,chunk:'YQ=='});
  reply({id:2,audio:'Yg==',seconds:2,ms:600,peakMiB:2500});
  expect((await direct).byteLength).toBe(1);
  expect(onChunk).toHaveBeenCalledTimes(1);
  expect(gpu.buddyVoiceStatus().clips).toBe(1);
});

it('allows long progressing audio, suppresses reminders under load and cancels a real stall',async()=>{
  const timing=vi.fn(), onChunk=vi.fn();
  const long=gpu.qwenClip(line,()=>true,{onChunk,timing});
  for(let i=0;i<4;i++){
    vi.advanceTimersByTime(3000);
    reply({id:1,chunk:'YQ=='});
  }
  reply({id:1,audio:'Yg==',seconds:10,ms:12000,peakMiB:2500});
  await long;
  expect(timing).toHaveBeenCalledWith(expect.objectContaining({firstChunkMs:3000,generationMs:12000}));
  await expect(gpu.qwenClip(line,()=>true,{unsolicited:true,onChunk})).rejects.toThrow('VOICE_STALE');
  const stalled=gpu.qwenClip(line,()=>true,{onChunk});
  reply({id:2,chunk:'YQ=='});
  vi.advanceTimersByTime(4700);
  await expect(stalled).rejects.toThrow('VOICE_QWEN_TIMEOUT');
  expect(sent.at(-1)).toEqual({cancel:2});
  reply({id:2,cancelled:true});
  expect(gpu.buddyVoiceStatus().state).toBe('ready');
});

it('cancels retired speech without waiting for a replacement and stops only a wedged worker',async()=>{
  let live=true;
  const stale=gpu.qwenClip(line,()=>live,{onChunk:vi.fn()});
  live=false;
  vi.advanceTimersByTime(100);
  await expect(stale).rejects.toThrow('VOICE_STALE');
  expect(sent.at(-1)).toEqual({cancel:1});
  vi.advanceTimersByTime(4200);
  expect(gpu.buddyVoiceStatus().state).toBe('unavailable');
});
