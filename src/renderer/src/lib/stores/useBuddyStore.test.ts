import {beforeEach,describe,expect,it,vi} from 'vitest';
vi.mock('../ipcClient',()=>({sei:{}}));
import {useBuddyStore,beginBuddyQuestion,cancelBuddyQuestion} from './useBuddyStore';
describe('local question preparation ownership',()=>{
 beforeEach(()=>useBuddyStore.getState().reset());
 it('late completion of a superseded capture cannot clear the newer capture status',()=>{
  const old=beginBuddyQuestion('buddy'),latest=beginBuddyQuestion('buddy');
  expect(old.valid()).toBe(false);old.finish();expect(latest.valid()).toBe(true);
  latest.finish();expect(useBuddyStore.getState().preparing.buddy).toBeUndefined();
 });
 it('stop invalidates pre-send work and leaves another companion alone',()=>{
  const question=beginBuddyQuestion('buddy'),other=beginBuddyQuestion('other');
  cancelBuddyQuestion('buddy');expect(question.valid()).toBe(false);expect(other.valid()).toBe(true);
  question.finish();expect(other.valid()).toBe(true);
 });
 it('account reset prevents old work from clearing a new request',()=>{
  const old=beginBuddyQuestion('buddy');useBuddyStore.getState().reset();const current=beginBuddyQuestion('buddy');
  old.finish();expect(current.valid()).toBe(true);expect(old.valid()).toBe(false);
 });
});
