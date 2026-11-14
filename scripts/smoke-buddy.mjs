import { _electron as electron } from 'playwright';
import path from 'node:path';
const app = await electron.launch({executablePath:path.resolve('node_modules/electron/dist/electron.exe'),args:['.'],env:{...process.env,SEI_DEV_USERDATA:'Buddy V1 Smoke',SEI_BUDDY_V1:'1',ELECTRON_RUN_AS_NODE:undefined}});
app.process().stderr.on('data',d=>process.stdout.write(d));
try {
 await new Promise(r=>setTimeout(r,7000));
 const windows = app.windows();
 const win = windows.find(w=>w.url().includes('index.html')) ?? windows.at(-1);
 console.log('WINDOWS', windows.map(w=>w.url()));
 if(!win)throw new Error('No application window');
 await win.waitForLoadState('domcontentloaded');
 const visible = await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().some(w=>!w.isDestroyed() && w.isVisible() && w.webContents.getURL().includes('index.html')));
 if(!visible) throw new Error('Main graphical window is not visible');
 console.log('VISIBLE_MAIN_WINDOW', visible);
 console.log('REGION_SHORTCUT_REGISTERED', await app.evaluate(({globalShortcut})=>globalShortcut.isRegistered('CommandOrControl+Alt+Shift+I')));
 console.log('ISOLATION',await app.evaluate(({app})=>({name:app.getName(),data:app.getPath('userData'),packaged:app.isPackaged})));
 console.log('RENDERER', {loaded: await win.locator('body').isVisible(), preload: await win.evaluate(()=>typeof window.sei?.buddyGet === 'function')});
 console.log('CONFIG', await win.evaluate(async()=>{const c=await window.sei.buddyGet('00000000-0000-4000-8000-000000000001'); return {enabled:c.enabled,webLookup:c.webLookup,sociability:c.sociability,advice:c.advice,clips:c.clips};}));
 if(process.argv.includes('--evidence')) await win.screenshot({path:'C:/Temp/buddy-v1-smoke.png'});
} finally {await app.close();}

