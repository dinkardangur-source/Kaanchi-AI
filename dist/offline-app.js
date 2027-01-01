import {parseCommand,runCommand} from './commands.js';
import {localReply,spokenReply} from './offline-logic.js';
import {parseDeviceCommand,requestDeviceAction,initializeDeviceTools} from './device.js';
const $=q=>document.querySelector(q);
const safeRead=(k,def)=>{try{return JSON.parse(localStorage.getItem(k))??def}catch{return def}};
const safeStore=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}};
let notes=safeRead('kaanchi-notes',[]);if(!Array.isArray(notes))notes=[];notes=notes.filter(n=>n&&typeof n.text==='string'&&typeof n.id==='string');
let deadline=safeRead('kaanchi-timer',0);if(!Number.isFinite(deadline))deadline=0;let timerWasActive=deadline>0;
function show(message){$('#result').textContent=message;}
function renderNotes(){
 const list=$('#notes-list');list.replaceChildren();
 for(const item of notes.slice().reverse()){
 const li=document.createElement('li'),span=document.createElement('span'),button=document.createElement('button');
 span.textContent=item.text;button.textContent='Remove';button.setAttribute('aria-label','Remove note');button.addEventListener('click',()=>{const updated=notes.filter(n=>n.id!==item.id);if(!safeStore('kaanchi-notes',updated)){show('Unable to update notes on this device.');return;}notes=updated;renderNotes();show('Note removed.');});li.append(span,button);list.append(li);
 }
 if(!notes.length){const li=document.createElement('li');li.textContent='No notes yet.';list.append(li);}
}
function tick(){
 const date=new Date();$('#clock').textContent=date.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'});$('#date').textContent=date.toLocaleDateString([], {weekday:'long',month:'long',day:'numeric'});
 let seconds=Math.max(0,Math.ceil((deadline-Date.now())/1000));$('#countdown').textContent=String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
 if(timerWasActive&&seconds===0){timerWasActive=false;deadline=0;safeStore('kaanchi-timer',0);show('Time is up! समय सकियो!');try{navigator.vibrate?.([150,100,150])}catch{}}
}
const env={now:()=>new Date(),setTimer(seconds){deadline=Date.now()+1000*seconds;timerWasActive=true;safeStore('kaanchi-timer',deadline);tick()},cancelTimer(){deadline=0;timerWasActive=false;safeStore('kaanchi-timer',0);tick()},saveNote(text){const updated=[...notes,{id:crypto.randomUUID?.()||String(Date.now())+'-'+Math.random(),text}];if(!safeStore('kaanchi-notes',updated))throw Error('Notes could not be saved on this device.');notes=updated;renderNotes();},showNotes(){renderNotes();$('#notes-list').scrollIntoView({block:'nearest',behavior:'smooth'})}};
function invoke(action,value){try{const result=runCommand(action,value,env);show(result.message);return result;}catch(e){const result={ok:false,message:e.message||'Could not complete the action.'};show(result.message);return result;}}
$('#timer-form').addEventListener('submit',e=>{e.preventDefault();invoke('set_timer',String(Math.round(Number($('#minutes').value)*60)))});
$('#cancel-timer').addEventListener('click',()=>invoke('cancel_timer',''));
$('#note-form').addEventListener('submit',e=>{e.preventDefault();if(invoke('save_note',$('#note').value).ok)$('#note').value='';});
const isNative=()=>Boolean(window.Capacitor?.isNativePlatform?.());
const speech=()=>{
 const cap=window.Capacitor;
 const plugin=cap?.Plugins?.OfflineSpeech;
 if(plugin && typeof plugin.listen==='function')return plugin;
 if(isNative()&&typeof cap?.nativePromise==='function'){
  return {listen:args=>cap.nativePromise('OfflineSpeech','listen',args),speak:args=>cap.nativePromise('OfflineSpeech','speak',args),stop:()=>cap.nativePromise('OfflineSpeech','stop',{})};
 }
 return null;
};
const language=()=>$('#offline-lang').value;
const voiceStatus=m=>{$('#offline-status').textContent=m;};
let listening=false, listenSequence=0;
$('#offline-lang').value=safeRead('kaanchi-offline-lang','ne-NP');
if(!['ne-NP','en-US'].includes(language()))$('#offline-lang').value='ne-NP';
$('#offline-lang').addEventListener('change',()=>safeStore('kaanchi-offline-lang',language()));
$('#offline-speaker').value=String(safeRead('kaanchi-model-speaker',0));
$('#offline-speaker').addEventListener('change',()=>safeStore('kaanchi-model-speaker',Number($('#offline-speaker').value)));

$('#offline-auto-speak').checked=safeRead('kaanchi-offline-speak',true);
$('#offline-auto-speak').addEventListener('change',()=>safeStore('kaanchi-offline-speak',$('#offline-auto-speak').checked));
async function speak(message){
 if(!message)return;
 voiceStatus('Preparing offline voice…');
 if(!isNative()||!speech()){voiceStatus('Offline device speech requires the Android app. Text replies remain available.');return;}
 try{await speech().speak({text:message.slice(0,800),language:language(),speaker:Number($('#offline-speaker').value)||0});voiceStatus('Voice generated. Check media volume if you cannot hear it.');}
 catch(e){voiceStatus(e?.message||'Speaker error. Try the native VOICE TEST button.');}
}
let lastSpoken='';
function runInput(input,fromVoice=false){
 const text=String(input??'').trim();
 if(!text)return;
 const c=parseCommand(text);
 let result,sp;
 if(c){result=invoke(c.action,c.value);sp=spokenReply(c,result,language(),env.now());}
 else{
  const device=parseDeviceCommand(text);
  if(device){result=requestDeviceAction(device.action,device.title,device.value);sp=language()==='ne-NP'?'कृपया स्क्रिनमा देखिएको काम पुष्टि गर्नुहोस्।':result.message;show(result.message);}
  else{result=localReply(text,language(),env.now());show(result.message);sp=result.message;}
 }
 lastSpoken=sp||result.message;
 if($('#offline-auto-speak').checked)speak(lastSpoken);
}
$('#command-form').addEventListener('submit',e=>{e.preventDefault();runInput($('#command').value);});
document.querySelectorAll('[data-command]').forEach(b=>b.addEventListener('click',()=>{$('#command').value=b.dataset.command;$('#command').focus()}));
$('#offline-listen').addEventListener('click',async()=>{
 if(listening)return;
 voiceStatus('Preparing microphone…');
 if(!isNative()||!speech()){voiceStatus('Native voice bridge unavailable. Tap the Android VOICE TEST button.');return;}
 listening=true;const seq=++listenSequence;$('#offline-listen').disabled=true;voiceStatus('Preparing bundled speech model… wait for Listening.');
 const watchdog=setTimeout(()=>{if(seq===listenSequence&&listening)voiceStatus('Still waiting for the model / microphone. Tap Stop or use VOICE TEST.');},20000);
 try{const result=await speech().listen({language:language()});if(seq!==listenSequence)return;const text=String(result?.text??'').trim();
 if(!text){voiceStatus('No speech recognized. Try again or type.');return;}
 $('#command').value=text.slice(0,550);voiceStatus('Heard: '+text+' — review and tap Run.');$('#command').scrollIntoView({block:'center',behavior:'smooth'});
 }catch(e){if(seq===listenSequence)voiceStatus(e?.message||'Offline speech unavailable. Try VOICE TEST.');}
 finally{clearTimeout(watchdog);if(seq===listenSequence){listening=false;$('#offline-listen').disabled=false;}}
});
$('#offline-stop').addEventListener('click',async()=>{listenSequence++;listening=false;$('#offline-listen').disabled=false;voiceStatus('Stopping voice…');try{await speech()?.stop();voiceStatus('Stopped.');}catch(e){voiceStatus(e?.message||'Voice stop unavailable.');} $('#offline-audio').pause();});
$('#offline-speak').addEventListener('click',()=>speak(lastSpoken||$('#result').textContent));
function audioDb(){return new Promise((resolve,reject)=>{const r=indexedDB.open('kaanchi-offline-audio',1);r.onupgradeneeded=()=>r.result.createObjectStore('clips');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
async function clipOp(mode,value){const db=await audioDb();try{return await new Promise((resolve,reject)=>{const tx=db.transaction('clips',mode);const store=tx.objectStore('clips');const req=mode==='readonly'?store.get('recording'):value===null?store.delete('recording'):store.put(value,'recording');let result;req.onsuccess=()=>result=req.result;tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});}finally{db.close();}}
let audioURL=null;function showClip(clip){const player=$('#offline-audio');if(audioURL)URL.revokeObjectURL(audioURL);audioURL=null;player.pause();player.removeAttribute('src');player.hidden=true;if(!clip?.blob){$('#offline-audio-status').textContent='No recording imported.';return;}audioURL=URL.createObjectURL(clip.blob);player.src=audioURL;player.hidden=false;$('#offline-audio-status').textContent='Saved on this device: '+clip.name;}
$('#offline-audio-file').addEventListener('change',async e=>{const file=e.target.files[0];if(!file)return;if(!/\.mp3$/i.test(file.name)||file.size>25*1024*1024){$('#offline-audio-status').textContent='Select an MP3 up to 25 MB.';return;}const clip={name:file.name,blob:file};try{await clipOp('readwrite',clip);showClip(clip);}catch{$('#offline-audio-status').textContent='Could not save this recording. Playback is available for this session.';showClip(clip);}});
$('#offline-audio-remove').addEventListener('click',async()=>{try{await clipOp('readwrite',null);showClip(null);$('#offline-audio-file').value='';}catch{$('#offline-audio-status').textContent='Unable to remove saved clip.';}});
clipOp('readonly').then(showClip).catch(()=>{$('#offline-audio-status').textContent='Local recording storage unavailable.';});
$('#connection').textContent='Offline • phone only';
// Voice controls are registered before optional listener or device features.
document.documentElement.dataset.kaanchiReady='true';
voiceStatus(isNative()?'Ready. Tap Listen or native VOICE TEST.':'Offline Android voice requires the installed APK.');
try {
 const plugin=speech();
 if(isNative()&&typeof plugin?.addListener==='function'){
  Promise.resolve(plugin.addListener('voiceProgress',event=>{if(event?.message)voiceStatus(event.message);})).catch(()=>{});
 }
}catch(e){voiceStatus('Voice events unavailable; Listen and VOICE TEST still work.');}
try{initializeDeviceTools();}catch(e){show('Device tools could not initialize: '+(e?.message||e));}
renderNotes();tick();setInterval(tick,1000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick();else{try{speech()?.stop();}catch{}$('#offline-audio').pause();}});
