/* BLOODCHAOS · HIKARI VOICE · HeyGen Alisa TTS only; no reserve voice */
(function(){
 'use strict';
 let dynamicAudio=null,dynamicObjectUrl=null,dynamicToken=0,playbackStateCallback=null;
 function notifyPlaybackState(value){try{if(typeof playbackStateCallback==='function')playbackStateCallback(!!value)}catch(e){}}
 const voiceEnabled=()=>{try{return JSON.parse(localStorage.getItem('bc_tank_pet_local_v1')||'{}').voiceEnabled!==false}catch(e){return true}};
 const diag=(event,details={})=>{try{window.dispatchEvent(new CustomEvent('bc:diagnostic',{detail:{event,details}}))}catch(e){}};
 const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 function stop(){
  dynamicToken++;notifyPlaybackState(false);
  try{window.HikariVRM&&window.HikariVRM.stopSpeaking()}catch(e){}
  if(dynamicAudio){try{dynamicAudio.pause();dynamicAudio.onended=null;dynamicAudio.onerror=null}catch(e){}dynamicAudio=null}
  if(dynamicObjectUrl){try{URL.revokeObjectURL(dynamicObjectUrl)}catch(e){}dynamicObjectUrl=null}
 }
 async function speakDynamic(line,element,emotion,onPlaybackState){
  const text=String(line||'').trim().slice(0,3000);if(!text||!voiceEnabled())return false;
  const cfg=window.BC_SUPABASE_CONFIG;
  if(!cfg||!cfg.url||!cfg.key){console.warn('[Hikari] TTS configuration is missing');return false}
  stop();playbackStateCallback=typeof onPlaybackState==='function'?onPlaybackState:null;const token=++dynamicToken;let lastError=null;
  for(let attempt=1;attempt<=3;attempt++){
   if(token!==dynamicToken)return false;
   let requestStartedAt=0,responseStatus=0;
   try{
    requestStartedAt=Date.now();responseStatus=0;
    diag('hikari.tts_request.started',{attempt});
    if(attempt>1)await wait(attempt===2?700:1600);
    const response=await fetch(cfg.url.replace(/\/$/,'')+'/functions/v1/hikari-tts',{
     method:'POST',headers:{'apikey':cfg.key,'Content-Type':'application/json'},
     body:JSON.stringify({text,mood:emotion||''}),cache:'no-store'
    });
    responseStatus=response.status;
    diag('hikari.tts_request.response',{attempt,status:response.status,duration_ms:Date.now()-requestStartedAt});
    if(!response.ok){let detail='';try{const payload=await response.json();detail=payload.error||''}catch(e){}throw new Error(detail||('TTS HTTP '+response.status))}
    const blob=await response.blob();
    diag('hikari.tts_request.audio_received',{attempt,duration_ms:Date.now()-requestStartedAt,bytes:blob?.size||0,mime:String(blob?.type||'').slice(0,40)});
    if(!blob||blob.size<1000||!String(blob.type||'').toLowerCase().startsWith('audio/'))throw new Error('TTS вернул некорректный аудиофайл');
    if(token!==dynamicToken)return false;
    dynamicObjectUrl=URL.createObjectURL(blob);
    const audio=new Audio(dynamicObjectUrl);dynamicAudio=audio;audio.preload='auto';
    const playback=new Promise((resolve,reject)=>{
     let settled=false;const finish=(error)=>{if(settled)return;settled=true;notifyPlaybackState(false);clearTimeout(playbackTimer);error?reject(error):resolve(true)};
     audio.onplay=()=>{diag('hikari.tts_playback.started',{attempt});notifyPlaybackState(true);try{window.HikariVRM&&window.HikariVRM.speak(Math.max(1200,Math.min(30000,text.length*58)))}catch(e){}};
     audio.onended=()=>{diag('hikari.tts_playback.ended',{attempt});finish()};
     audio.onerror=()=>finish(new Error('Не удалось воспроизвести голос Хикари'));
     const playbackTimer=setTimeout(()=>finish(new Error('Воспроизведение голоса зависло')),Math.max(15000,text.length*180));
     const p=audio.play();if(p&&typeof p.then==='function')p.catch(finish);
    });
    await playback;
    if(token!==dynamicToken)return false;
    notifyPlaybackState(false);
    try{window.HikariVRM&&window.HikariVRM.stopSpeaking()}catch(e){}
    if(dynamicObjectUrl){URL.revokeObjectURL(dynamicObjectUrl);dynamicObjectUrl=null}
    dynamicAudio=null;if(element)element.textContent=text;
    return true;
   }catch(error){
    diag('hikari.tts_request.failed',{attempt,status:responseStatus,duration_ms:typeof requestStartedAt==='number'?Date.now()-requestStartedAt:0,name:error?.name||'Error'});
    lastError=error;
    if(dynamicAudio){try{dynamicAudio.pause()}catch(e){}dynamicAudio=null}
    if(dynamicObjectUrl){try{URL.revokeObjectURL(dynamicObjectUrl)}catch(e){}dynamicObjectUrl=null}
    try{window.HikariVRM&&window.HikariVRM.stopSpeaking()}catch(e){}
    console.warn('[Hikari] Voice attempt '+attempt+'/3 failed:',error);
   }
  }
  console.warn('[Hikari] HeyGen TTS unavailable after 3 attempts:',lastError);notifyPlaybackState(false);playbackStateCallback=null;
  return false;
 }
 function speak(){return false}
 function preview(){return false}
 window.HikariVoice={speak,speakDynamic,preview,stop,get count(){return 0},get voice(){return 'Хикари · HeyGen Alisa'},get cues(){return []}};
})();