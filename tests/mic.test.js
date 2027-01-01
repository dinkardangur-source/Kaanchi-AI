import test from 'node:test';
import assert from 'node:assert/strict';
import {requestMicAccess} from '../dist/mic.js';
test('microphone preflight requests audio only and stops all probe tracks',async()=>{
 let stopped=0;let options;
 assert.equal(await requestMicAccess({getUserMedia:async opt=>{options=opt;return {getTracks:()=>[{stop(){stopped++}},{stop(){stopped++}}]}}}),true);
 assert.deepEqual(options,{audio:true,video:false});assert.equal(stopped,2);
});
test('denied/unavailable microphone is not treated as successful',async()=>{
 await assert.rejects(requestMicAccess(null),{name:'NotSupportedError'});
 await assert.rejects(requestMicAccess({getUserMedia:async()=>{throw Object.assign(new Error('denied'),{name:'NotAllowedError'})}}),{name:'NotAllowedError'});
});
