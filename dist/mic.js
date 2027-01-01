// The preflight is user-triggered, audio-only and never retains media.
export async function requestMicAccess(mediaDevices){
 if(!mediaDevices?.getUserMedia)throw Object.assign(new Error('Media capture unavailable'),{name:'NotSupportedError'});
 const stream=await mediaDevices.getUserMedia({audio:true,video:false});
 try{return true;}finally{for(const track of stream.getTracks())track.stop();}
}
