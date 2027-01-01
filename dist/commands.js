export const normalize = s => String(s??'').trim().toLowerCase().replace(/[?!।]+$/,'');
export function parseCommand(input){
 const raw=String(input??'').trim();const s=normalize(raw).replace(/[०-९]/g,c=>String(c.charCodeAt(0)-0x966));
 if(/^(what time is it|time|current time|tell me the time|अहिले कति बज्यो|समय|कति बज्यो)$/.test(s))return {action:'get_time',value:''};
 if(/^(show notes|list notes|my notes|नोट देखाऊ|नोटहरू देखाउनुहोस्|नोटहरू देखाऊ)$/.test(s))return {action:'show_notes',value:''};
 if(/^(cancel timer|stop timer|reset timer|टाइमर रोक|टाइमर रद्द गर)$/.test(s))return {action:'cancel_timer',value:''};
 const timer=s.match(/^(?:set (?:a )?timer for |start (?:a )?timer for |timer )([0-9]+(?:\.[0-9]+)?)\s*(minute|minutes|min|mins|second|seconds|sec|secs)?$/);
 if(timer)return {action:'set_timer',value:String(Number(timer[1]) * (/^(second|sec)/.test(timer[2]||'')?1:60))};
 const nepali=s.match(/^([0-9]+(?:\.[0-9]+)?)\s*(मिनेट|सेकेन्ड)(?:को)?\s*टाइमर(?: लगाऊ| राख| सेट गर)?$/);
 if(nepali)return {action:'set_timer',value:String(Number(nepali[1])*(nepali[2]==='मिनेट'?60:1))};
 const note=raw.match(/^(?:save note|take note|note|नोट|नोट राख)\s*[:：]\s*(.+)$/is);
 if(note)return {action:'save_note',value:note[1]};
 return null;
}
export function runCommand(action,value,env){
 switch(action){
 case 'get_time': return {ok:true,message:env.now().toLocaleString()};
 case 'set_timer':{const t=Number(value);if(!Number.isFinite(t)||!Number.isInteger(t)||t<1||t>7200)return {ok:false,message:'Choose a whole number of seconds from 1 to 7200.'};env.setTimer(t);return {ok:true,message:'Timer set for '+t+' seconds. It alerts while the app is open.'};}
 case 'cancel_timer':env.cancelTimer();return {ok:true,message:'Timer reset.'};
 case 'save_note':{const note=String(value??'').trim();if(!note||note.length>500)return {ok:false,message:'Enter a note of 1–500 characters.'};env.saveNote(note);return {ok:true,message:'Note saved on this device.'};}
 case 'show_notes':env.showNotes();return {ok:true,message:'Your notes are shown in the app.'};
 default:return {ok:false,message:'That action is not supported. Try time, timer, or notes.'};
 }
}
