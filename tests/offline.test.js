import test from 'node:test';
import assert from 'node:assert/strict';
import {localReply,spokenReply} from '../dist/offline-logic.js';
import {readFileSync} from 'node:fs';
test('offline basic greeting, identity, unsupported chat',()=>{const now=new Date('2027-01-01T12:00:00Z');assert.equal(localReply('नमस्ते','ne-NP',now).ok,true);assert.equal(localReply('what is your name','en-US',now).ok,true);assert.equal(localReply('solve arbitrary question','en-US',now).ok,false);assert.match(spokenReply({action:'set_timer',value:'60'},{ok:true,message:'Timer set'},'ne-NP',now),/६०|60/);});
test('offline entry never loads provider script or API',()=>{for(const p of ['offline.html','offline-app.js','offline-logic.js'])assert.doesNotMatch(readFileSync(new URL('../dist/'+p,import.meta.url),'utf8'),/elevenlabs|unpkg|fetch\(|https?:\/\/|WebSocket/gi);});
