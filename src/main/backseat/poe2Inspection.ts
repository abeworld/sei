import {execFile} from 'node:child_process';
import {dirname,join} from 'node:path';
import {promisify} from 'node:util';
import type {BackseatDetail} from '../../shared/backseatIpc';
import {buddyDetailPlan} from '../../shared/buddyVisual';

// Limit startup recovery to the one running game. PoE 1 shares executable names.
export async function runningPoeClient(){
  if(process.platform!=='win32')throw Error('Windows required');
  const script=String.raw`
[Console]::OutputEncoding=[Text.Encoding]::UTF8
Get-Process -Name 'PathOfExile*' -ErrorAction SilentlyContinue |
 Where-Object { $_.ProcessName -match '^PathOfExile2?(Steam)?(_x64)?$' -and $_.MainWindowTitle -match '^Path of Exile 2\b' -and $_.Path } |
 ForEach-Object { @{pid=$_.Id;started=$_.StartTime.ToString('yyyy/MM/dd HH:mm:ss',[cultureinfo]::InvariantCulture);exe=$_.Path} } |
 ConvertTo-Json -Compress
`;
  const {stdout}=await promisify(execFile)(join(process.env.SystemRoot??'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe'),
    ['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,timeout:5000,maxBuffer:16384});
  const result=JSON.parse(stdout.trim());
  if(!Number.isSafeInteger(result?.pid)||result.pid<=0||typeof result.started!=='string'||!result.exe)
    throw Error('Expected one running PoE 2 client');
  return {file:join(dirname(result.exe),'logs','Client.txt'),pid:Number(result.pid),started:String(result.started)};
}

// Fixed helper for the main process hotkey or an explicit voice request. No stream,
// desktop picker, second capture, clipboard, disk image, or renderer capture API.
const script=String.raw`
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class PoeWindow {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint id);
  [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool ClientToScreen(IntPtr h, ref POINT p);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern short GetAsyncKeyState(int key);
  public struct RECT { public int left,top,right,bottom; }
  public struct POINT { public int x,y; }
}
'@
[void][PoeWindow]::SetProcessDPIAware()
$h=[PoeWindow]::GetForegroundWindow()
[uint32]$owner=0
[void][PoeWindow]::GetWindowThreadProcessId($h,[ref]$owner)
$game=Get-Process -Id $owner
if($game.ProcessName -notmatch '^PathOfExile(Steam)?(_x64)?$|^PathOfExile2(Steam)?(_x64)?$' -or $game.MainWindowTitle -notmatch '^Path of Exile 2\b' -or $game.MainWindowHandle -ne $h){throw 'PoE 2 must be in front'}
$r=New-Object PoeWindow+RECT
$p=New-Object PoeWindow+POINT
if(![PoeWindow]::GetClientRect($h,[ref]$r) -or ![PoeWindow]::ClientToScreen($h,[ref]$p)){throw 'Window bounds unavailable'}
if($r.right -lt 320 -or $r.bottom -lt 200 -or $r.right -gt 3840 -or $r.bottom -gt 2160){throw 'Unsupported window size'}
$b=New-Object Drawing.Bitmap($r.right,$r.bottom)
$g=[Drawing.Graphics]::FromImage($b)
$m=New-Object IO.MemoryStream
try {
 if([PoeWindow]::GetForegroundWindow() -ne $h){throw 'Focus changed'}
 $g.CopyFromScreen($p.x,$p.y,0,0,$b.Size)
 if([PoeWindow]::GetForegroundWindow() -ne $h){throw 'Focus changed'}
 $b.Save($m,[Drawing.Imaging.ImageFormat]::Png)
 [Convert]::ToBase64String($m.ToArray())
} finally {
 $g.Dispose(); $b.Dispose(); $m.Dispose()
 while([PoeWindow]::GetAsyncKeyState(0x49) -lt 0){Start-Sleep -Milliseconds 40}
}
`;
export async function inspectPoeWindow(signal:AbortSignal):Promise<BackseatDetail>{
  if(process.platform!=='win32')throw Error('Windows required');
  const {nativeImage}=await import('electron');
  const {stdout}=await promisify(execFile)(join(process.env.SystemRoot??'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe'),
    ['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,timeout:10000,maxBuffer:50_000_000,signal});
  const image=nativeImage.createFromBuffer(Buffer.from(stdout.trim(),'base64'));
  if(image.isEmpty())throw Error('Empty PoE view');
  const {width:sourceWidth,height:sourceHeight}=image.getSize();
  const {width,height,tiles}=buddyDetailPlan(sourceWidth,sourceHeight,true);
  const capturedAt=Date.now();
  const jpeg=(img:Electron.NativeImage)=>'data:image/jpeg;base64,'+img.toJPEG(88).toString('base64');
  return {frozen:true,sourceWidth,sourceHeight,width,height,capturedAt,dataUrl:jpeg(image.resize({width,height})),
    tiles:tiles.map(r=>({...r,capturedAt,dataUrl:jpeg(image.crop(r))}))};
}
