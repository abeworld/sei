import {execFile} from 'node:child_process';
import {join} from 'node:path';

// Fixed command. Only plain text crosses stdin. Never put the line in a command,
// a temp file or the sound device. Playback stays in Buddy's interruptible queue.
const script = String.raw`
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Speech
[Console]::InputEncoding=[Text.Encoding]::UTF8
$text=[Console]::In.ReadToEnd()
$voice=New-Object System.Speech.Synthesis.SpeechSynthesizer
$buffer=New-Object System.IO.MemoryStream
try {
  $lang=if($text -match '(?i)[éèàçùêôîœ]|\b(les|une|dans|avec|pour|ton|toi|tu|cette|suis|est|sur|avant|après|voici)\b'){'fr'}else{'en'}
  $choice=$voice.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.TwoLetterISOLanguageName -eq $lang } | Select-Object -First 1
  if($choice){$voice.SelectVoice($choice.VoiceInfo.Name)}
  $voice.SetOutputToWaveStream($buffer)
  $voice.Speak($text)
  $voice.SetOutputToNull()
  $output=[Console]::OpenStandardOutput()
  $buffer.WriteTo($output)
  $output.Flush()
} finally {
  $voice.Dispose()
  $buffer.Dispose()
}
`;

export function windowsVoice(text:string):Promise<ArrayBuffer>{
  const exe=join(process.env.SystemRoot??'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
  return new Promise((resolve,reject)=>{
    const failed=()=>reject(new Error('VOICE_WINDOWS_FAILED'));
    const child=execFile(exe,['-NoProfile','-NonInteractive','-Command',script],{
      windowsHide:true,timeout:8500,maxBuffer:12_000_000,encoding:'buffer',
    },(err,buf)=>{
      if(err||buf.length<=44||buf.toString('ascii',0,4)!=='RIFF'||buf.toString('ascii',8,12)!=='WAVE')return failed();
      resolve(Uint8Array.from(buf).buffer);
    });
    child.stdin?.on('error',failed);
    child.stdin?.end(text,'utf8');
  });
}

export type PoeSpeechContext={
  cooldown:{until:number;reason:string};
  active:()=>boolean;
  report:(state:string,reason:string)=>void;
  onChunk?:(chunk:ArrayBuffer)=>void;
  timing?:(stats:Record<string,number|boolean>)=>void;
  unsolicited?:boolean;
};

function category(error:unknown):string{
  const msg=error instanceof Error?error.message:'';
  const code=msg.match(/^VOICE_(QWEN_(?:WARMING|LOW_VRAM|NO_CUDA|FAILED|BUSY|TIMEOUT)|ELEVEN_QUOTA|ELEVEN_KEY_INVALID|NO_CREDITS|RATE_LIMITED|NO_SESSION|NEEDS_PAID_PLAN|NOT_IN_LIBRARY|NOT_CONFIGURED|PACK_MISSING|DISABLED|TIMEOUT)\b/);
  if(code)return code[1];
  const status=msg.match(/^VOICE_TTS_FAILED: status (\d{3})\b/);
  return status?'HTTP_'+status[1]:'TTS_FAILED';
}

// The configured voice gets first choice on each new call. Never retry a paid
// request for a failed clip. A late provider response cannot enqueue audio.
export async function poeSpeech(ctx:PoeSpeechContext,primary:(active:()=>boolean)=>Promise<ArrayBuffer>,local:()=>Promise<ArrayBuffer>,offline=false,started?:()=>boolean){
  const {cooldown,active,report}=ctx;
  if(!active())throw new Error('VOICE_STALE');
  if(offline||cooldown.until<=Date.now()){
    let timer:ReturnType<typeof setTimeout>|undefined;
    try{
      // Qwen has a per-job watchdog starting at dispatch. Time spent waiting
      // behind the preceding spoken sentence must not trigger a voice change.
      const request=primary(active);
      const data=offline ? await request : await Promise.race([request,new Promise<never>((_,reject)=>{
        timer=setTimeout(()=>reject(new Error('VOICE_TIMEOUT')),9000);
      })]);
      if(!data.byteLength)throw new Error('VOICE_TTS_FAILED');
      if(!active())throw new Error('VOICE_STALE');
      if(cooldown.reason)report('restored','OK');
      cooldown.until=0;
      cooldown.reason='';
      return data;
    }catch(error){
      if(!active() || (error instanceof Error && error.message==='VOICE_STALE'))throw error;
      const reason=category(error);
      if(reason==='DISABLED')throw error;
      cooldown.reason=reason;
      cooldown.until=offline?0:Date.now()+(/QUOTA|KEY_INVALID|NO_CREDITS|PAID_PLAN|NOT_IN_LIBRARY|NOT_CONFIGURED/.test(reason)?600_000:60_000);
      report('failed',reason);
      // Replaying the line in Windows would repeat words and mix WAV into MPEG.
      if(started?.())throw error;
    }finally{clearTimeout(timer);}
  }
  const reason=cooldown.reason;
  const data=await local().catch(()=>{
    if(active())report('fallback-failed',reason);
    throw new Error('VOICE_WINDOWS_FAILED');
  });
  if(!active())throw new Error('VOICE_STALE');
  report('windows',reason);
  return data;
}
