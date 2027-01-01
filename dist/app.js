import {parseCommand,runCommand} from './commands.js';
import {requestMicAccess} from './mic.js';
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
$('#command-form').addEventListener('submit',e=>{e.preventDefault();const c=parseCommand($('#command').value);if(!c){const device=parseDeviceCommand($('#command').value);if(device){const result=requestDeviceAction(device.action,device.title,device.value);show(result.message);return;}show('Try “Open camera”, “Create Word: …”, “What time is it?”, “Set a timer for 5 minutes”, “Save note: …”, “Show notes” or “Cancel timer”. For other questions, use the voice panel.');return;}invoke(c.action,c.value);});
document.querySelectorAll('[data-command]').forEach(b=>b.addEventListener('click',()=>{$('#command').value=b.dataset.command;$('#command').focus()}));
const widget=document.querySelector('elevenlabs-convai');
widget.addEventListener('elevenlabs-convai:call',event=>{
 event.detail.config.clientTools={...(event.detail.config.clientTools||{}),kaanchi_basic_command:({action,value})=>JSON.stringify(invoke(action,value)),kaanchi_device_command:({action,title,value})=>JSON.stringify(requestDeviceAction(action,title,value))};
});
const voiceAgent=$('#voice-agent'),fallback=$('#voice-fallback');
const validAgentId=id=>typeof id==='string' && /^agent_[A-Za-z0-9]{8,90}$/.test(id);
const nativeVoice=Boolean(window.Capacitor?.isNativePlatform?.());
let nativeAgent='',nativeSession=null,voiceBusy=false;
const nativeStatus=message=>{$('#android-voice-status').textContent=message;};
const nativeControls=(active,busy=false)=>{$('#android-voice-start').disabled=active||busy;$('#android-voice-stop').disabled=!active||busy;};
function enableVoice(id){
 if(!validAgentId(id))return;
 fallback.href='https://elevenlabs.io/app/talk-to?agent_id='+encodeURIComponent(id);fallback.hidden=false;
 if(nativeVoice){
  nativeAgent=id;$('#android-voice').hidden=false;widget.hidden=true;
  nativeStatus('Ready. Tap Allow microphone & talk to start.');
  return;
 }
 widget.setAttribute('agent-id',id);widget.hidden=false;
 const script=document.createElement('script');script.src='https://unpkg.com/@elevenlabs/convai-widget-embed';script.async=true;script.type='text/javascript';script.onerror=()=>show('The voice panel did not load. Reconnect to the internet or open the ElevenLabs link.');document.head.append(script);
}
async function stopNativeVoice(){
 if(!nativeSession)return;
 const session=nativeSession;nativeSession=null;
 try{await session.endSession();}catch{}
 nativeStatus('Conversation ended.');nativeControls(false);
}
$('#android-voice-start').addEventListener('click',async()=>{
 if(!nativeAgent||voiceBusy||nativeSession)return;
 voiceBusy=true;nativeControls(false,true);
 try{
  nativeStatus('Requesting Android microphone access…');
  await requestMicAccess(navigator.mediaDevices);
 }catch(error){
  nativeStatus('Microphone unavailable. Open Android Settings → Apps → Kaanchi AI Mic Test → Permissions → Microphone, allow while using, and turn on microphone access in Quick Settings. Then try again.');
  voiceBusy=false;nativeControls(false);return;
 }
 try{
  nativeStatus('Microphone allowed. Connecting to Kaanchi…');
  const {Conversation}=await import('./android-voice.bundle.js');
  nativeSession=await Conversation.startSession({agentId:nativeAgent,connectionType:'websocket',clientTools:{
    kaanchi_basic_command:({action,value})=>JSON.stringify(invoke(action,value)),
    kaanchi_device_command:({action,title,value})=>JSON.stringify(requestDeviceAction(action,title,value))
  },onConnect:()=>nativeStatus('Connected. बोल्नुहोस्!'),onDisconnect:()=>{nativeSession=null;nativeStatus('Conversation disconnected. Tap Talk to reconnect.');nativeControls(false);},onModeChange:({mode})=>nativeStatus(mode==='speaking'?'Kaanchi is speaking…':'Kaanchi is listening…'),onMessage:({message})=>{if(typeof message==='string')$('#android-voice-transcript').textContent=message;},onError:()=>nativeStatus('Voice connection interrupted. Check internet and your agent ID.')});
  nativeControls(true);
 }catch(error){nativeSession=null;nativeStatus('Microphone permission was granted, but voice connection failed. Check internet, agent ID and available voice credits.');nativeControls(false);}
 finally{voiceBusy=false;}
});
$('#android-voice-stop').addEventListener('click',stopNativeVoice);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&nativeSession)stopNativeVoice();});
window.addEventListener('pagehide',()=>{if(nativeSession)stopNativeVoice();});
$('#voice-setup').addEventListener('submit',e=>{e.preventDefault();const id=voiceAgent.value.trim();if(!validAgentId(id)){show('Enter an authorized ElevenLabs agent ID. Never paste an API key.');return;}if(!safeStore('kaanchi-voice-agent',id)){show('Voice settings could not be saved.');return;}location.reload();});
$('#voice-clear').addEventListener('click',()=>{safeStore('kaanchi-voice-agent','');location.reload();});
const savedAgent=safeRead('kaanchi-voice-agent','');if(validAgentId(savedAgent)){voiceAgent.value=savedAgent;enableVoice(savedAgent);}
let installEvent=null;window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvent=e;});window.addEventListener('appinstalled',()=>{installEvent=null;$('#install').textContent='Installed';});
const installHelp=$('#install-help');async function install(){if(installEvent){try{await installEvent.prompt();await installEvent.userChoice;}finally{installEvent=null;}}else installHelp.showModal();}
$('#install').addEventListener('click',install);$('#show-install').addEventListener('click',()=>installHelp.showModal());$('#close-help').addEventListener('click',()=>installHelp.close());
function connection(){$('#connection').textContent=navigator.onLine?'Online • voice available when connected':'Offline • local tools only';}window.addEventListener('online',connection);window.addEventListener('offline',connection);connection();
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
initializeDeviceTools();renderNotes();tick();setInterval(tick,1000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick()});
