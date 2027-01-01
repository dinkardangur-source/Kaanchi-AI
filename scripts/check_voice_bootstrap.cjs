// Exercise the actual bundled UI when native event registration fails.
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const source=fs.readFileSync(process.argv[2],'utf8');
class Element {
 constructor(){this.listeners={};this.dataset={};this.value='';this.textContent='';}
 addEventListener(name,cb){(this.listeners[name]??=[]).push(cb);}
 async click(){for(const cb of this.listeners.click??[])await cb({preventDefault(){}});}
 append(){} replaceChildren(){} scrollIntoView(){} focus(){} pause(){} removeAttribute(){}
}
async function scenario(eventError){
 const elements=new Map(); const get=q=>{if(!elements.has(q))elements.set(q,new Element());return elements.get(q)};
 const document={querySelector:get,querySelectorAll:()=>[],documentElement:new Element(),createElement:()=>new Element(),addEventListener(){}};
 let heard=0;
 const window={Capacitor:{isNativePlatform:()=>true,Plugins:{OfflineSpeech:{
   addListener(){if(eventError)throw Error('simulated registration failure');return Promise.resolve({});},
   async listen(){heard++;return {text:'अहिले कति बज्यो'};},async speak(){},async stop(){},
 }}},addEventListener(){}};
 const localStorage={getItem:()=>null,setItem(){}};
 vm.runInNewContext(source,{document,window,localStorage,setTimeout:()=>0,clearTimeout(){},setInterval(){},console,TextEncoder,Uint8Array,DataView,URL,navigator:{},indexedDB:{open(){throw Error('unavailable in test');}},crypto:require('node:crypto').webcrypto});
 assert.equal(document.documentElement.dataset.kaanchiReady,'true');
 get('#offline-lang').value='ne-NP';
 await get('#offline-listen').click();
 assert.equal(heard,1); assert.equal(get('#command').value,'अहिले कति बज्यो');
 assert.match(get('#offline-status').textContent,/Heard:/);
}
(async()=>{await scenario(false);await scenario(true);console.log('Voice controls survive native listener registration error; normal and failed-listener clicks reach native bridge.');})().catch(e=>{console.error(e);process.exitCode=1;});
