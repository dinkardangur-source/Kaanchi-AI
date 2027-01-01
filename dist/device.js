import {makeWord,makeExcel,filename} from './office.js';
const actions={
 compose_message:{label:'Draft message',description:'Review and edit the message; nothing is sent automatically.',confirm:'Copy message',form:true,title:'Recipient / subject (optional)',body:'Message text'},
 open_folder:{label:'Open a folder',description:'Choose a folder or files using the device picker. Names are shown locally; no file content is sent to Kaanchi.',confirm:'Choose folder'},
 open_camera:{label:'Open camera',description:'Tap to grant camera permission and see a preview. The camera stops when you close this panel.',confirm:'Start camera'},
 take_photo:{label:'Take a photo',description:'Start the camera, review the preview, then tap Capture photo.',confirm:'Start camera'},
 open_image:{label:'Open image',description:'Select a picture from your device. It stays in this app and is not uploaded.',confirm:'Choose image'},
 open_word:{label:'Open Word',description:'Open Microsoft Word for the web. To use installed Word, download a .docx document and open it on your device.',link:'https://word.cloud.microsoft/',confirm:'Open Word online'},
 open_excel:{label:'Open Excel',description:'Open Microsoft Excel for the web. To use installed Excel, download a .xlsx spreadsheet and open it on your device.',link:'https://excel.cloud.microsoft/',confirm:'Open Excel online'},
 create_word:{label:'Create Word document',description:'Review the title and text, then download a genuine .docx file to open in Word.',confirm:'Download Word (.docx)',form:true,title:'Document title',body:'Document text'},
 create_excel:{label:'Create Excel spreadsheet',description:'Enter comma-separated rows. Download a genuine .xlsx file; all cells are safely stored as text.',confirm:'Download Excel (.xlsx)',form:true,title:'Spreadsheet title',body:'Rows, separated by commas and new lines'},
 create_image:{label:'Create simple image',description:'Make a downloadable PNG text card on this device. This is not AI image generation.',confirm:'Download text-card PNG',form:true,title:'Card title',body:'Card text'}
};
export const deviceActionNames=Object.keys(actions);
export function parseDeviceCommand(input){
 const raw=String(input??'').trim();const s=raw.toLowerCase().replace(/[?!।]+$/,'');
 const direct={'open folder':'open_folder','open a folder':'open_folder','open files':'open_folder','open camera':'open_camera','take photo':'take_photo','take a photo':'take_photo','open word':'open_word','open office word':'open_word','open excel':'open_excel','open office excel':'open_excel','open image':'open_image','open photo':'open_image','create message':'compose_message','write message':'compose_message','create word':'create_word','create excel':'create_excel','create image':'create_image','फोल्डर खोल':'open_folder','क्यामेरा खोल':'open_camera','फोटो खिच':'take_photo','म्यासेज लेख':'compose_message','वर्ड खोल':'open_word','एक्सेल खोल':'open_excel','फोटो खोल':'open_image'};
 if(direct[s])return {action:direct[s],title:'',value:''};
 const match=raw.match(/^(create (?:a )?message|write (?:a )?message|draft (?:a )?message|create (?:a )?word(?: document)?|create (?:an )?excel(?: spreadsheet)?|create (?:an )?image)\s*:\s*([\s\S]+)$/i);
 if(!match)return null;
 const prefix=match[1].toLowerCase();return {action:prefix.includes('message')?'compose_message':prefix.includes('word')?'create_word':prefix.includes('excel')?'create_excel':'create_image',title:'',value:match[2]};
}
const $=q=>document.querySelector(q);
let current='',stream=null,objectURL=null,cameraSequence=0;
function status(text){$('#device-status').textContent=text;}
function stopCamera(){cameraSequence++;if(stream){stream.getTracks().forEach(t=>t.stop());stream=null;}const video=$('#device-video');video.pause();video.srcObject=null;video.hidden=true;$('#capture-photo').hidden=true;}
function clearPreview(){stopCamera();if(objectURL){URL.revokeObjectURL(objectURL);objectURL=null;}$('#device-preview').removeAttribute('src');$('#device-preview').hidden=true;$('#device-download-photo').hidden=true;$('#device-files').replaceChildren();$('#device-files').hidden=true;}
async function download(data,name,mime){
 const blob=data instanceof Blob?data:new Blob([data],{type:mime});
 if(window.Capacitor?.isNativePlatform?.()){
  try{
   const plugins=window.Capacitor.Plugins;
   const base64=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=reject;reader.readAsDataURL(blob);});
   const safeName=String(name).replace(/[^\p{L}\p{N}._-]+/gu,'_').replace(/^\.+/,'')||'kaanchi-file';
   const result=await plugins.Filesystem.writeFile({path:'exports/'+Date.now()+'-'+safeName,data:base64,directory:'CACHE',recursive:true});
   await plugins.Share.share({title:'Kaanchi file',files:[result.uri],dialogTitle:'Choose where to save or open your file'});
   return true;
  }catch(e){status('File export cancelled or unavailable on this Android device.');return false;}
 }
 const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);return true;
}
function imagePreview(file){if(!file||!file.type.startsWith('image/')){status('No supported image selected.');return;}if(objectURL)URL.revokeObjectURL(objectURL);objectURL=URL.createObjectURL(file);const img=$('#device-preview');img.src=objectURL;img.hidden=false;status('Image opened locally.');}
function listNames(names){const list=$('#device-files');list.replaceChildren();for(const name of names.slice(0,100)){const li=document.createElement('li');li.textContent=name;list.append(li);}list.hidden=false;status(names.length?names.length>100?'Showing the first 100 entries.':'Showing '+names.length+' selected entries.':'The folder is empty.');}
async function folder(){
 try{
  if(typeof window.showDirectoryPicker==='function'){const h=await window.showDirectoryPicker({mode:'read'});const names=[];for await(const [name,entry] of h.entries()){names.push((entry.kind==='directory'?'Folder: ':'File: ')+name);if(names.length>100)break;}listNames(names);}
  else if('webkitdirectory' in $('#folder-input'))$('#folder-input').click();else $('#files-input').click();
 }catch(e){if(e.name==='AbortError'){status('Folder selection cancelled.');return;}status('Folder picker is unavailable: choose individual files instead.');$('#files-input').hidden=false;}
}
async function camera(){
 if(!navigator.mediaDevices?.getUserMedia){status('Live camera access is unavailable here. Use your device photo picker.');$('#photo-input').hidden=false;return;}
 const seq=++cameraSequence;status('Waiting for camera permission…');
 try{const next=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});if(seq!==cameraSequence||!$('#device-dialog').open){next.getTracks().forEach(t=>t.stop());return;}stream=next;const video=$('#device-video');video.srcObject=stream;video.hidden=false;await video.play();$('#capture-photo').hidden=false;status('Camera preview is on. Tap Capture photo when ready.');}
 catch(e){if(seq!==cameraSequence)return;status('Camera could not start. Allow permission or use the device photo picker.');$('#photo-input').hidden=false;stopCamera();}
}
function capture(){const video=$('#device-video');if(!video.videoWidth||!video.videoHeight||!stream){status('Camera preview is not ready.');return;}const seq=cameraSequence;const canvas=document.createElement('canvas');canvas.width=video.videoWidth;canvas.height=video.videoHeight;canvas.getContext('2d').drawImage(video,0,0);canvas.toBlob(blob=>{if(!blob||!$('#device-dialog').open||seq!==cameraSequence)return;if(objectURL)URL.revokeObjectURL(objectURL);objectURL=URL.createObjectURL(blob);const img=$('#device-preview');img.src=objectURL;img.hidden=false;const save=$('#device-download-photo');save.href=objectURL;save.download='kaanchi-photo-'+Date.now()+'.jpg';save.hidden=false;status('Photo captured locally. Download it to keep it.');stopCamera();},'image/jpeg',.9);}
function pictureCard(title,text){
 const canvas=document.createElement('canvas');canvas.width=1200;canvas.height=900;const c=canvas.getContext('2d');const g=c.createLinearGradient(0,0,1200,900);g.addColorStop(0,'#193c31');g.addColorStop(1,'#101b1b');c.fillStyle=g;c.fillRect(0,0,1200,900);
 c.fillStyle='#a4e5c2';c.font='bold 38px system-ui, sans-serif';c.fillText('KAANCHI AI',70,100);
 c.fillStyle='#f0f6ee';c.font='bold 50px system-ui, sans-serif';c.fillText(String(title||'Kaanchi AI').slice(0,45),70,200,1060);
 c.font='36px system-ui, sans-serif';let y=290,line='';for(const word of text.split(/\s+/)){if(c.measureText(line+' '+word).width>1060){c.fillText(line,70,y,1060);line=word;y+=50;if(y>810)break;}else line+=(line?' ':'')+word;}if(y<=810)c.fillText(line,70,y,1060);canvas.toBlob(blob=>{if(blob)download(blob,filename(title,'png'),'image/png');},'image/png');
}
export function requestDeviceAction(action,title='',value=''){
 const spec=actions[action];if(!spec)return {ok:false,message:'This device action is unavailable. Do not execute arbitrary device commands.'};
 if(typeof title!=='string'||typeof value!=='string'||title.length>150||value.length>20000)return {ok:false,message:'The title or content is too long.'};
 const offlineOffice=document.documentElement.dataset.offline==='true'&&Boolean(spec.link);const confirmText=offlineOffice?'Open installed Office app':spec.confirm;
 clearPreview();current=action;$('#device-title').textContent=spec.label;$('#device-description').textContent=offlineOffice?'Open the installed Microsoft Office app if available. If not, create a file and share it to a compatible app.':spec.description;$('#device-form').hidden=!spec.form;$('#device-name-label').textContent=spec.title||'Title';$('#device-value-label').textContent=spec.body||'Content';$('#device-name').value=title;$('#device-value').value=value;
 $('#device-confirm').textContent=confirmText;$('#device-confirm').hidden=false;$('#device-share').hidden=action!=='compose_message';$('#photo-input').hidden=true;$('#files-input').hidden=true;
 status('Ready for your review.');if(!$('#device-dialog').open)$('#device-dialog').showModal();
 return {ok:true,pending_confirmation:true,message:'Review '+spec.label+'. Tap '+confirmText+' to proceed; the action has not yet been completed.'};
}
export function initializeDeviceTools(){
 document.querySelectorAll('[data-device-action]').forEach(b=>b.addEventListener('click',()=>requestDeviceAction(b.dataset.deviceAction,'','')));
 $('#device-close').addEventListener('click',()=>$('#device-dialog').close());
 $('#device-dialog').addEventListener('close',clearPreview);
 $('#device-dialog').addEventListener('cancel',clearPreview);
 window.addEventListener('pagehide',stopCamera);
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&stream){stopCamera();status('Camera stopped while app was hidden.');}});
 $('#folder-input').addEventListener('change',e=>listNames([...e.target.files].slice(0,101).map(f=>f.webkitRelativePath||f.name)));
 $('#files-input').addEventListener('change',e=>listNames([...e.target.files].slice(0,101).map(f=>f.name)));
 $('#image-input').addEventListener('change',e=>imagePreview(e.target.files[0]));
 $('#device-download-photo').addEventListener('click',async e=>{if(!window.Capacitor?.isNativePlatform?.()||!objectURL)return;e.preventDefault();const name=e.currentTarget.download||'kaanchi-photo.jpg';try{const blob=await (await fetch(objectURL)).blob();await download(blob,name,blob.type);}catch{status('Unable to export this photo.');}});
 $('#photo-input').addEventListener('change',e=>{const f=e.target.files[0];imagePreview(f);if(f&&objectURL){const save=$('#device-download-photo');save.href=objectURL;save.download=f.name||'kaanchi-photo.jpg';save.hidden=false;}});
 $('#capture-photo').addEventListener('click',capture);
 $('#device-share').addEventListener('click',async()=>{const text=$('#device-value').value.trim();if(!text)return status('Write your message first.');try{if(window.Capacitor?.isNativePlatform?.()){await window.Capacitor.Plugins.Share.share({title:$('#device-name').value||'Message',text,dialogTitle:'Choose message destination'});status('Share sheet opened. Check the destination before sending.');}else if(navigator.share){await navigator.share({title:$('#device-name').value||'Message',text});status('Share sheet opened. Check the destination before sending.');}else status('Sharing is unavailable; use Copy message.');}catch(e){status(e.name==='AbortError'?'Sharing cancelled.':'Sharing unavailable; use Copy message.');}});
 $('#device-confirm').addEventListener('click',async()=>{
  const title=$('#device-name').value.trim(),value=$('#device-value').value.trim(),spec=actions[current];
  try{
   if(current==='compose_message'){if(!value)return status('Write your message first.');await navigator.clipboard.writeText(value);status('Message copied. You can paste it into your messaging app.');}
   else if(current==='open_folder')await folder();
   else if(current==='open_camera'||current==='take_photo'){if(stream){status('The camera preview is already on.');return;}await camera();}
   else if(current==='open_image'){$('#image-input').value='';$('#image-input').click();}
   else if(spec?.link){if(document.documentElement.dataset.offline==='true'){if(!window.Capacitor?.isNativePlatform?.())return status('Opening an installed Office app requires Android. Create a file to open locally.');await window.Capacitor.Plugins.OfflineSpeech.openOffice({app:current==='open_word'?'word':'excel'});status('Requested installed Office app.');}else{window.open(spec.link,'_blank','noopener,noreferrer');status('Microsoft’s web app was requested in a new tab. Sign in if necessary.');}}
   else if(current==='create_word'){if(!value)return status('Enter some document text first.');if(await download(makeWord(title||'Kaanchi document',value),filename(title||'Kaanchi document','docx'),'application/vnd.openxmlformats-officedocument.wordprocessingml.document'))status('Word file created. Check your downloads or selected app.');}
   else if(current==='create_excel'){if(!value)return status('Enter spreadsheet rows first.');if(await download(makeExcel(value),filename(title||'Kaanchi spreadsheet','xlsx'),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'))status('Excel file created. Check your downloads or selected app.');}
   else if(current==='create_image'){if(!value)return status('Enter card text first.');pictureCard(title,value);status('PNG text card created. Check your downloads.');}
  }catch(e){status('Could not complete this action: '+(e.message||'Permission or browser limitation.'));}
 });
}
