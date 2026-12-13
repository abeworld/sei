import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BUDDY_DEFAULTS } from '@shared/buddyPolicy';
const h=vi.hoisted(()=>({voice:{status:'live',callCharacterId:'buddy',participants:['buddy']},sharingFor:'buddy' as string|null,send:vi.fn(),navigate:vi.fn()}));
vi.mock('../../lib/ipcClient',()=>({sei:{}}));
vi.mock('../../lib/stores/useVoiceStore',()=>({useVoiceStore:{getState:()=>h.voice}}));
vi.mock('../../lib/stores/useBackseatStore',()=>({useBackseatStore:{getState:()=>({sharingFor:h.sharingFor})},backseatCapture:()=>h.sharingFor?{sendUserTick:h.send}:null}));
vi.mock('../../lib/stores/useUiStore',()=>({useUiStore:{getState:()=>({navigate:h.navigate})}}));
import { useBuddyStore } from '../../lib/stores/useBuddyStore';
import { handleBuddyShortcut } from './BuddyShortcutController';

describe('app-lifetime Buddy shortcuts',()=>{
  beforeEach(()=>{
    useBuddyStore.getState().reset();h.send.mockReset();h.navigate.mockReset();h.sharingFor='buddy';h.voice={status:'live',callCharacterId:'buddy',participants:['buddy']};
    useBuddyStore.setState({configs:{buddy:{...BUDDY_DEFAULTS,enabled:true,pushToTalk:true}}});
  });
  it('toggles deliberate input without a mounted call screen',async()=>{
    await handleBuddyShortcut('talk');expect(useBuddyStore.getState().pttHeld).toBe(true);
    await handleBuddyShortcut('talk');expect(useBuddyStore.getState().pttHeld).toBe(false);
  });
  it('cannot reopen input on an ended or disabled Buddy call',async()=>{
    h.voice.status='idle';await handleBuddyShortcut('talk');expect(useBuddyStore.getState().pttHeld).toBe(false);
    h.voice.status='live';useBuddyStore.setState({configs:{buddy:{...BUDDY_DEFAULTS,enabled:false}}});
    await handleBuddyShortcut('talk');expect(useBuddyStore.getState().pttHeld).toBe(false);
  });
  it('requests an acknowledged inspection of the selected shared source',async()=>{
    await handleBuddyShortcut('inspect');expect(h.send).toHaveBeenCalledWith(expect.stringContaining('Inspect this view'),undefined,{awaitOutcome:true});
    h.sharingFor=null;await handleBuddyShortcut('inspect');expect(h.send).toHaveBeenCalledOnce();
  });
  it('retains a region request through navigation to the call',async()=>{
    await handleBuddyShortcut('region');expect(h.navigate).toHaveBeenCalledWith({kind:'voice-call',characterId:'buddy'});
    expect(useBuddyStore.getState().shortcutRegion).toMatchObject({characterId:'buddy',serial:expect.any(Number)});
  });
});
