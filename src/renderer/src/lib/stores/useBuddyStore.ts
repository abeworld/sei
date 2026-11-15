import { create } from 'zustand';
import { sei } from '../ipcClient';
import { BUDDY_DEFAULTS, type BuddyConfig } from '@shared/buddyPolicy';
const saves = new Map<string, number>();
let scopeEpoch = 0;
interface State {
    reset: () => void;
    configs: Record<string, BuddyConfig>;
    preparing: Record<string,string>;
    pttHeld: boolean;
    shortcutRegion: { characterId: string; serial: number } | null;
    error: string | null;
    load: (id: string) => Promise<void>;
    save: (id: string, c: BuddyConfig) => Promise<void>;
    focus: (id: string, value: boolean) => Promise<void>;
}
export const useBuddyStore = create<State>((set, get) => ({ reset: () => { scopeEpoch++; saves.clear(); set({ configs: {}, preparing:{}, pttHeld: false, shortcutRegion: null, error: null }); }, configs: {}, preparing:{}, pttHeld: false, shortcutRegion: null, error: null,
    load: async (id) => { const epoch = scopeEpoch; try {
        const c = await sei.buddyGet?.(id) ?? { ...BUDDY_DEFAULTS, enabled: false };
        if (epoch === scopeEpoch)
            set(s => ({ configs: { ...s.configs, [id]: c }, error: null }));
    }
    catch (e) {
        set({ error: String(e) });
    } },
    save: async (id, c) => { const n = (saves.get(id) ?? 0) + 1, epoch = scopeEpoch; saves.set(id, n); set(s => ({ configs: { ...s.configs, [id]: c }, error: null })); try {
        const saved = await sei.buddySet(id, c);
        if (epoch === scopeEpoch && saves.get(id) === n)
            set(s => ({ configs: { ...s.configs, [id]: saved }, error: null }));
    }
    catch (e) {
        if (epoch === scopeEpoch)
            set({ error: String(e) });
    } },
    focus: async (id, value) => { const c = get().configs[id] ?? BUDDY_DEFAULTS; set(s => ({ configs: { ...s.configs, [id]: { ...c, focus: value } } })); try {
        await sei.buddyFocus(id, value);
    }
    catch (e) {
        set({ error: String(e) });
        await get().load(id);
    } },
}));
export function buddyInputOpen(id: string | null): boolean { const s = useBuddyStore.getState(), c = id ? s.configs[id] : null; return !c?.enabled || !c.pushToTalk || s.pttHeld; }
/** A late capture completion cannot clear a newer question's local status. */
export function beginBuddyQuestion(id:string):{valid:()=>boolean;finish:()=>void} {
    const token=crypto.randomUUID();
    useBuddyStore.setState(s=>({preparing:{...s.preparing,[id]:token}}));
    const valid=()=>useBuddyStore.getState().preparing[id]===token;
    return {valid,finish:()=>{if(valid())cancelBuddyQuestion(id);}};
}
export function cancelBuddyQuestion(id:string):void {
    if(!useBuddyStore.getState().preparing[id])return;
    useBuddyStore.setState(s=>{const preparing={...s.preparing};delete preparing[id];return {preparing};});
}
sei.onBuddyConfig?.((id, c) => useBuddyStore.setState(s => ({ configs: { ...s.configs, [id]: c } })));
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('keydown', e => { if (e.code === 'AltRight' && !e.repeat) {
        useBuddyStore.setState({ pttHeld: true });
        e.preventDefault();
    } });
    window.addEventListener('keyup', e => { if (e.code === 'AltRight')
        useBuddyStore.setState({ pttHeld: false }); });
    window.addEventListener('blur', () => useBuddyStore.setState({ pttHeld: false }));
}
