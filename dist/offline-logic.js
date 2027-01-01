export function localReply(input,lang,now){
 const s=String(input??'').trim().toLowerCase().replace(/[?!।,]+$/,'');
 const ne=lang==='ne-NP';
 if(/^(hi|hello|hey|namaste|नमस्ते|नमस्कार)$/.test(s))return {ok:true,message:ne?'नमस्ते! म कान्छी हुँ। तपाईंलाई के सहयोग गरूँ?':'Hello! I am Kaanchi. How can I help?'};
 if(/^(what is your name|who are you|तिम्रो नाम के हो|तपाईंको नाम के हो|तिमी को हौ)$/.test(s))return {ok:true,message:ne?'मेरो नाम कान्छी एआई हो। म अफलाइन सहयोगी हुँ।':'I am Kaanchi AI, your offline assistant.'};
 if(/^(today|what is today|what is the date|date|आज कुन दिन हो|आज मिति कति हो|आजको मिति)$/.test(s))return {ok:true,message:now.toLocaleDateString(ne?'ne-NP':'en-US',{weekday:'long',year:'numeric',month:'long',day:'numeric'})};
 return {ok:false,message:ne?'म अहिले अफलाइन सामान्य कमाण्ड मात्र चलाउँछु। समय, टाइमर, नोट, क्यामेरा, वर्ड वा एक्सेल भन्नुहोस्।':'I can handle offline commands, not open-ended AI questions. Try time, timer, notes, camera, Word or Excel.'};
}
export function spokenReply(command,result,lang,now){
 if(lang!=='ne-NP'||!result.ok)return result.message;
 switch(command.action){case 'get_time':return 'अहिले '+now.toLocaleTimeString('ne-NP',{hour:'numeric',minute:'numeric'})+' बजेको छ।';case 'set_timer':return 'टाइमर '+command.value+' सेकेन्डको लागि राखियो।';case 'cancel_timer':return 'टाइमर रोकियो।';case 'save_note':return 'नोट सुरक्षित भयो।';case 'show_notes':return 'तपाईंका नोटहरू स्क्रिनमा देखिएका छन्।';default:return result.message;}
}
