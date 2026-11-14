import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, vi, beforeEach } from 'vitest';
vi.mock('../../lib/ipcClient', () => ({ sei: {} }));
vi.mock('../../lib/stores/useBackseatStore', () => ({ useBackseatStore: (fn: any) => fn({ sourceName: 'Pinned game window' }), backseatCapture: () => null }));
vi.mock('../../lib/stores/useVoiceStore', () => ({ useVoiceStore: Object.assign((fn:any)=>fn({status:'live',callCharacterId:'buddy',lastHeard:'Which weapon?',transcriptionNotice:''}), {getState:()=>({status:'live',callCharacterId:'buddy',sendCorrectedTranscript:vi.fn()})}) }));
vi.mock('../../lib/stores/useUiStore', () => ({ useUiStore: (fn: any) => fn({ callMuted: false, callDeafened: false }) }));
vi.mock('../../lib/stores/useBuddyStore', async (original) => { const actual = await original<typeof import('../../lib/stores/useBuddyStore')>(); return { ...actual, useBuddyStore: Object.assign((selector: any) => selector(actual.useBuddyStore.getState()), actual.useBuddyStore) }; });
import { BuddyControls } from './BuddyControls';
import { useBuddyStore, buddyInputOpen } from '../../lib/stores/useBuddyStore';
import { BUDDY_DEFAULTS } from '@shared/buddyPolicy';
import {ResearchSources} from './ResearchSources';
import {BuddyActivityStatus} from './BuddyActivityStatus';
import {idleBuddyActivity} from '@shared/buddyActivity';
import {GameSessionBrief} from './GameSessionBrief';
describe('Buddy controls rendered content', () => {
    beforeEach(() => useBuddyStore.getState().reset());
    it('renders independent controls, inspection, profiles, references and feedback', () => {
        useBuddyStore.setState({ configs: { buddy: { ...BUDDY_DEFAULTS, enabled: true } } });
        const html = renderToStaticMarkup(<BuddyControls characterId="buddy" initiallyOpen/>);
        for (const label of ['Sociability', 'Unsolicited advice', 'Focus', 'Inspect view', 'Pinned game profile', 'Scoped references', 'Push-to-talk', 'Export feedback', 'Restore knowledge', 'Local Whisper quality', 'Game-help reasoning', 'ChatGPT model for deeper game help', 'Think through this question', 'Corrected question', 'Send correction', 'Choose screen region', 'Player context (optional)', 'Current goal (optional)', 'Help for this question', 'Ask follow-up without screenshot', 'Preview matching local references', 'Look this up online', 'Look up uncertain game facts online'])
            expect(html).toContain(label);
        expect(html).toContain('Pinned game window');
    });
    it('shows real page-read status and excludes executable source URLs',()=>{
        const html=renderToStaticMarkup(<ResearchSources research={{status:'partial',sources:[{title:'<Guide>',url:'https://example.com/guide',read:false},{title:'Bad source',url:'javascript:alert(1)',read:true}]}}/>);
        expect(html).toContain('https://example.com/guide');expect(html).toContain('search result only');expect(html).toContain('&lt;Guide&gt;');expect(html).not.toContain('javascript:');
    });
    it('shows ongoing research, elapsed time and a deliberate stop without claiming the lead is the answer',()=>{
        const html=renderToStaticMarkup(<BuddyActivityStatus activity={{...idleBuddyActivity(),turn:'t',generation:'searching',audio:'complete',images:5,requested:true,startedAt:Date.now()-20_000,updatedAt:Date.now()}} onStop={()=>{}}/>);
        expect(html).toContain('Checking online');expect(html).toContain('Stop answer');expect(html).toContain('Screen image included');expect(html).toContain('nothing will retry automatically');expect(html).not.toContain('Answer finished');
    });
    it('shows manual game context, help depth, readiness and direct quick-help actions',()=>{
        const profile={...BUDDY_DEFAULTS.profiles[0],title:'Game',version:'Edition 1',playMode:'solo-leveling' as const,currentGoal:'Finish this zone'};
        const html=renderToStaticMarkup(<GameSessionBrief profile={profile} disabled={false} onEdit={()=>{}} onHelp={()=>{}}/>);
        for(const value of ['Edition 1','Solo leveling','Hints first','Finish this zone','Next useful step','Compare choices','Explain mechanic','Edit game brief'])expect(html).toContain(value);
        expect(html).not.toContain('set: edition');
        const empty=renderToStaticMarkup(<GameSessionBrief profile={undefined} disabled onEdit={()=>{}} onHelp={()=>{}}/>);
        expect(empty).toContain('game title, edition / version, play mode');expect(empty).toContain('disabled');
    });
    it('does not display another profile as selected when the stored selection is missing',()=>{
        useBuddyStore.setState({configs:{buddy:{...BUDDY_DEFAULTS,selectedProfileId:'missing',profiles:[{...BUDDY_DEFAULTS.profiles[0],currentGoal:'Other profile goal'}]}}});
        const html=renderToStaticMarkup(<BuddyControls characterId="buddy" initiallyOpen/>);
        expect(html).toContain('Game not set');expect(html).not.toContain('Other profile goal');
    });
    it('renders reference text as data without executing markup',()=>{
        const p={...BUDDY_DEFAULTS.profiles[0],notes:'Inspect <script>alert(1)</script>'};
        useBuddyStore.setState({configs:{buddy:{...BUDDY_DEFAULTS,profiles:[p]}}});
        const html=renderToStaticMarkup(<BuddyControls characterId="buddy" initiallyOpen/>);
        expect(html).not.toContain('<script>');expect(html).toContain('&lt;script&gt;');
    });
    it('renders focus and deliberate-input status without hiding direct inspection', () => {
        useBuddyStore.setState({ configs: { buddy: { ...BUDDY_DEFAULTS, enabled: true, focus: true, pushToTalk: true } } });
        const html = renderToStaticMarkup(<BuddyControls characterId="buddy" initiallyOpen/>);
        expect(html).toContain('Release focus');
        expect(html).toContain('closed (push-to-talk)');
        expect(html).toContain('Inspect view');
    });
    it('keeps microphone admission closed until deliberate input and closes after reset', () => {
        useBuddyStore.setState({ configs: { buddy: { ...BUDDY_DEFAULTS, enabled: true, pushToTalk: true } } });
        expect(buddyInputOpen('buddy')).toBe(false);
        useBuddyStore.setState({ pttHeld: true });
        expect(buddyInputOpen('buddy')).toBe(true);
        useBuddyStore.setState({ pttHeld: false });
        expect(buddyInputOpen('buddy')).toBe(false);
    });
});
