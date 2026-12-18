/* BLOODCHAOS · HIKARI VOICE · HeyGen Alisa TTS only; no reserve voice */
(function(){
 'use strict';
 let dynamicAudio=null,dynamicObjectUrl=null,dynamicToken=0,playbackStateCallback=null;
 let dynamicRequestController=null,dynamicPlaybackCancel=null,dynamicWaitCancel=null;
 function notifyPlaybackState(value){try{if(typeof playbackStateCallback==='function')playbackStateCallback(!!value)}catch(e){}}
 const voiceEnabled=()=>{try{return JSON.parse(localStorage.getItem('bc_tank_pet_local_v1')||'{}').voiceEnabled!==false}catch(e){return true}};
 const diag=(event,details={})=>{try{window.BloodChaosDiagnostics?.log(event,details)}catch(e){}};
 function wait(ms){
  return new Promise(resolve=>{
   let settled=false;
   const finish=()=>{if(settled)return;settled=true;if(dynamicWaitCancel===finish)dynamicWaitCancel=null;clearTimeout(timer);resolve()};
   const timer=setTimeout(finish,ms);
   dynamicWaitCancel=finish;
  });
 }
 function releaseDynamicAudio(){
  if(dynamicAudio){
   try{dynamicAudio.pause();dynamicAudio.onplay=null;dynamicAudio.onended=null;dynamicAudio.onerror=null;dynamicAudio.removeAttribute('src');dynamicAudio.load()}catch(e){}
   dynamicAudio=null;
  }
  if(dynamicObjectUrl){try{URL.revokeObjectURL(dynamicObjectUrl)}catch(e){}dynamicObjectUrl=null}
 }
 function resumeTikBloodIfVisible(){try{window.BCTikBloodResume&&window.BCTikBloodResume()}catch(e){}}
 function stop(resumeFeed=true){
  dynamicToken++;
  if(dynamicRequestController){try{dynamicRequestController.abort()}catch(e){}dynamicRequestController=null}
  if(dynamicWaitCancel){const cancel=dynamicWaitCancel;dynamicWaitCancel=null;cancel()}
  if(dynamicPlaybackCancel){const cancel=dynamicPlaybackCancel;dynamicPlaybackCancel=null;cancel()}
  notifyPlaybackState(false);
  try{window.HikariVRM&&window.HikariVRM.stopSpeaking()}catch(e){}
  releaseDynamicAudio();
  if(resumeFeed)resumeTikBloodIfVisible();
 }
 async function speakDynamic(line,element,emotion,onPlaybackState){
  const text=String(line||'').trim().slice(0,3000);if(!text||!voiceEnabled())return false;
  const cfg=window.BC_SUPABASE_CONFIG;
  if(!cfg||!cfg.url||!cfg.key){console.warn('[Hikari] TTS configuration is missing');return false}
  stop(false);try{window.BCTikBloodCleanup&&window.BCTikBloodCleanup()}catch(e){}playbackStateCallback=typeof onPlaybackState==='function'?onPlaybackState:null;const token=++dynamicToken;let lastError=null;
  for(let attempt=1;attempt<=3;attempt++){
   if(token!==dynamicToken)return false;
   const requestStartedAt=Date.now();let responseStatus=0;
   try{
    if(attempt>1){await wait(attempt===2?700:1600);if(token!==dynamicToken)return false}
    const requestController=new AbortController();dynamicRequestController=requestController;
    const requestTimer=setTimeout(()=>requestController.abort(),25000);
    let response,blob;
    try{
     response=await fetch(cfg.url.replace(/\/$/,'')+'/functions/v1/hikari-tts',{
      method:'POST',headers:{'apikey':cfg.key,'Content-Type':'application/json'},
      body:JSON.stringify({text,mood:emotion||''}),cache:'no-store',signal:requestController.signal
     });
     responseStatus=response.status;
     if(!response.ok){let detail='';try{const payload=await response.json();detail=payload.error||''}catch(e){}throw new Error(detail||('TTS HTTP '+response.status))}
     blob=await response.blob();
     diag('hikari.tts.response',{attempt,status:response.status,duration_ms:Date.now()-requestStartedAt,bytes:blob?.size||0,mime:['audio/mpeg','audio/wav','audio/ogg','audio/webm'].includes(String(blob?.type||'').toLowerCase())?String(blob.type).toLowerCase():'other'});
    }finally{
     clearTimeout(requestTimer);
     if(dynamicRequestController===requestController)dynamicRequestController=null;
    }
    if(token!==dynamicToken)return false;
    if(!blob||blob.size<1000||!String(blob.type||'').toLowerCase().startsWith('audio/'))throw new Error('TTS вернул некорректный аудиофайл');
    dynamicObjectUrl=URL.createObjectURL(blob);
    const audio=new Audio(dynamicObjectUrl);dynamicAudio=audio;audio.preload='auto';
    const playback=new Promise((resolve,reject)=>{
     let settled=false;
     const finish=(error,cancelled=false)=>{
      if(settled)return;settled=true;notifyPlaybackState(false);clearTimeout(playbackTimer);
      if(dynamicPlaybackCancel===cancelPlayback)dynamicPlaybackCancel=null;
      if(cancelled)resolve(false);else if(error)reject(error);else resolve(true);
     };
     const cancelPlayback=()=>finish(null,true);
     dynamicPlaybackCancel=cancelPlayback;
     audio.onplay=()=>{notifyPlaybackState(true);try{window.HikariVRM&&window.HikariVRM.speak(Math.max(1200,Math.min(30000,text.length*58)))}catch(e){}};
     audio.onended=()=>finish();
     audio.onerror=()=>finish(new Error('Не удалось воспроизвести голос Хикари'));
     const playbackTimer=setTimeout(()=>finish(new Error('Воспроизведение голоса зависло')),Math.max(15000,text.length*180));
     const p=audio.play();if(p&&typeof p.then==='function')p.catch(finish);
    });
    const played=await playback;
    if(token!==dynamicToken)return false;
    if(!played)return false;
    notifyPlaybackState(false);
    try{window.HikariVRM&&window.HikariVRM.stopSpeaking()}catch(e){}
    releaseDynamicAudio();if(element)element.textContent=text;
    resumeTikBloodIfVisible();
    return true;
   }catch(error){
    diag('hikari.tts.failure',{attempt,status:responseStatus,duration_ms:Date.now()-requestStartedAt,error_name:['AbortError','TimeoutError','TypeError'].includes(error?.name)?error.name:'Error'});
    if(token!==dynamicToken)return false;
    lastError=error;
    releaseDynamicAudio();
    try{window.HikariVRM&&window.HikariVRM.stopSpeaking()}catch(e){}
    console.warn('[Hikari] Voice attempt '+attempt+'/3 failed:',error);
   }
  }
  if(token!==dynamicToken)return false;
  console.warn('[Hikari] HeyGen TTS unavailable after 3 attempts:',lastError);notifyPlaybackState(false);playbackStateCallback=null;resumeTikBloodIfVisible();
  return false;
 }
 function speak(){return false}
 function preview(){return false}
 window.HikariVoice={speak,speakDynamic,preview,stop,get count(){return 0},get voice(){return 'Хикари · HeyGen Alisa'},get cues(){return []}};
})();
