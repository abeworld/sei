import {describe,expect,it} from 'vitest';
import {idleBuddyActivity,buddyActivityBusy,buddyActivityLabel} from './buddyActivity';
describe('Buddy work and playback presentation',()=>{
 it('keeps research busy after the checking line has played',()=>{
  const activity={...idleBuddyActivity(),turn:'a',generation:'searching' as const,audio:'complete' as const};
  expect(buddyActivityBusy(activity)).toBe(true);expect(buddyActivityLabel(activity)).toBe('Checking online');
 });
 it('distinguishes text-only thinking, visual evidence and local request preparation',()=>{
  const a={...idleBuddyActivity(),generation:'thinking' as const,images:0};
  expect(buddyActivityLabel(a)).toBe('Thinking');expect(buddyActivityLabel({...a,images:5})).toContain('Reading screen');
  expect(buddyActivityLabel(a,true)).toBe('Preparing your question');
 });
 it('waits for playback before reporting the answer finished',()=>{
  const a={...idleBuddyActivity(),generation:'complete' as const,requested:true};
  expect(buddyActivityLabel({...a,audio:'queued'})).toBe('Preparing voice');
  expect(buddyActivityLabel({...a,audio:'speaking'})).toBe('Speaking');
  expect(buddyActivityLabel({...a,audio:'complete'})).toBe('Answer finished');
 });
 it('does not present a failed or canceled request as active voice preparation',()=>{
  const a={...idleBuddyActivity(),generation:'interrupted' as const,audio:'queued' as const};
  expect(buddyActivityBusy(a)).toBe(false);expect(buddyActivityLabel(a)).toBe('Answer stopped');
  expect(buddyActivityLabel({...a,generation:'failed'})).toBe('Could not finish the answer');
 });
});
