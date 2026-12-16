/* BLOODCHAOS · HIKARI VOICE · Speechify only, automatic retry; no reserve voice */
(function(){
 'use strict';
 let dynamicAudio=null,dynamicObjectUrl=null,dynamicToken=0;
 let petSpeechLastStartedAt=0;
 const voiceEnabled=()=>{try{return JSON.parse(localStorage.getItem('bc_tank_pet_local_v1')||'{}').voiceEnabled!==false}catch(e){return true}};
 const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 function browserFallback(text){
  return new Promise(resolve=>{
   if(!('speechSynthesis'in window)||typeof SpeechSynthesisUtterance==='undefined'){resolve(false);return}
   try{
    window.speechSynthesis.cancel();const utterance=new SpeechSynthesisUtterance(String(text||''));utterance.lang='ru-RU';utterance.rate=.94;utterance.pitch=1.08;utterance.volume=1;
    const voices=window.speechSynthesis.getVoices();const russian=voices.filter(v=>/^ru(-|$)/i.test(v.lang));utterance.voice=russian.find(v=>/female|жен/i.test(v.name))||russian[0]||null;
    let settled=false;const finish=ok=>{if(settled)return;settled=true;clearTimeout(playbackTimer);resolve(ok)};
    utterance.onstart=()=>{petSpeechLastStartedAt=Date.now()};utterance.onend=()=>finish(true);utterance.onerror=()=>finish(false);
    const playbackTimer=setTimeout(()=>{try{window.speechSynthesis.cancel()}catch(e){}finish(false)},Math.max(12000,String(text||'').length*125));
    window.speechSynthesis.speak(utterance);
   }catch(error){resolve(false)}
  });
 }
 function stop(){
  dynamicToken++;
  try{window.HikariVRM&&window.HikariVRM.stopSpeaking()}catch(e){}
  if(dynamicAudio){try{dynamicAudio.pause();dynamicAudio.onended=null;dynamicAudio.onerror=null}catch(e){}dynamicAudio=null}
  if(dynamicObjectUrl){try{URL.revokeObjectURL(dynamicObjectUrl)}catch(e){}dynamicObjectUrl=null}
 }
 async function speakDynamic(line,element,emotion){
  const text=String(line||'').trim().slice(0,3000);if(!text||!voiceEnabled())return false;
  const cfg=window.BC_SUPABASE_CONFIG;
  if(!cfg||!cfg.url||!cfg.key){console.warn('[Hikari] TTS configuration is missing');return false}
  stop();const token=++dynamicToken;let lastError=null;
  for(let attempt=1;attempt<=3;attempt++){
   if(token!==dynamicToken)return false;
   try{
    if(attempt>1)await wait(attempt===2?700:1600);
    const response=await fetch(cfg.url.replace(/\/$/,'')+'/functions/v1/hikari-tts',{
     method:'POST',headers:{'apikey':cfg.key,'Content-Type':'application/json'},
     body:JSON.stringify({text,mood:emotion||''}),cache:'no-store'
    });
    if(!response.ok){let detail='';try{const payload=await response.json();detail=payload.error||''}catch(e){}throw new Error(detail||('TTS HTTP '+response.status))}
    const blob=await response.blob();
    if(!blob||blob.size<1000||!String(blob.type||'').toLowerCase().startsWith('audio/'))throw new Error('TTS вернул некорректный аудиофайл');
    if(token!==dynamicToken)return false;
    dynamicObjectUrl=URL.createObjectURL(blob);
    const audio=new Audio(dynamicObjectUrl);dynamicAudio=audio;audio.preload='auto';
    audio.onplay=()=>{try{window.HikariVRM&&window.HikariVRM.speak(Math.max(1200,Math.min(30000,text.length*58)))}catch(e){}};
    const playback=new Promise((resolve,reject)=>{
     let settled=false;const finish=(error)=>{if(settled)return;settled=true;clearTimeout(playbackTimer);error?reject(error):resolve(true)};
     audio.onplay=()=>{petSpeechLastStartedAt=Date.now();try{window.HikariVRM&&window.HikariVRM.speak(Math.max(1200,Math.min(30000,text.length*58)))}catch(e){}};
     audio.onended=()=>finish();
     audio.onerror=()=>finish(new Error('Не удалось воспроизвести голос Хикари'));
     const playbackTimer=setTimeout(()=>finish(new Error('Воспроизведение голоса зависло')),Math.max(15000,text.length*180));
     const p=audio.play();if(p&&typeof p.then==='function')p.catch(finish);
    });
    await playback;
    if(token!==dynamicToken)return false;
    try{window.HikariVRM&&window.HikariVRM.stopSpeaking()}catch(e){}
    if(dynamicObjectUrl){URL.revokeObjectURL(dynamicObjectUrl);dynamicObjectUrl=null}
    dynamicAudio=null;if(element)element.textContent=text;
    return true;
   }catch(error){
    lastError=error;
    if(dynamicAudio){try{dynamicAudio.pause()}catch(e){}dynamicAudio=null}
    if(dynamicObjectUrl){try{URL.revokeObjectURL(dynamicObjectUrl)}catch(e){}dynamicObjectUrl=null}
    try{window.HikariVRM&&window.HikariVRM.stopSpeaking()}catch(e){}
    console.warn('[Hikari] Voice attempt '+attempt+'/3 failed:',error);
   }
  }
  console.warn('[Hikari] Speechify unavailable; using browser voice fallback:',lastError);
  const fallbackPlayed=await browserFallback(text);
  if(fallbackPlayed&&element)element.textContent=text;
  return fallbackPlayed;
 }
 function speak(){return false}
 function preview(){return false}
 window.HikariVoice={speak,speakDynamic,preview,stop,browserFallback,get petSpeechLastStartedAt(){return petSpeechLastStartedAt},get count(){return 0},get voice(){return 'Хикари · Speechify'},get cues(){return []}};
})();