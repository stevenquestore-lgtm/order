/* BLOODCHAOS · HIKARI VOICE · dynamic AI speech only; prerecorded cue pack removed */
(function(){
 'use strict';
 let dynamicAudio=null,dynamicObjectUrl=null,dynamicToken=0;
 const voiceEnabled=()=>{try{return JSON.parse(localStorage.getItem('bc_tank_pet_local_v1')||'{}').voiceEnabled!==false}catch(e){return true}};
 function stop(){
  dynamicToken++;
  try{window.HikariVRM&&window.HikariVRM.stopSpeaking()}catch(e){}
  if(dynamicAudio){try{dynamicAudio.pause();dynamicAudio.onended=null;dynamicAudio.onerror=null}catch(e){}dynamicAudio=null}
  if(dynamicObjectUrl){try{URL.revokeObjectURL(dynamicObjectUrl)}catch(e){}dynamicObjectUrl=null}
  try{if(window.speechSynthesis)window.speechSynthesis.cancel()}catch(e){}
 }
 function fallback(line){
  const text=String(line||'').trim();if(!text)return false;
  try{
   if(window.BloodChaos&&typeof window.BloodChaos.speak==='function'){window.BloodChaos.speak(text);return true}
  }catch(e){}
  try{
   if(typeof window.BloodPetSpeak==='function'){window.BloodPetSpeak(text);return true}
  }catch(e){}
  try{
   if(!('speechSynthesis'in window)||typeof SpeechSynthesisUtterance==='undefined')return false;
   const u=new SpeechSynthesisUtterance(text);u.lang='ru-RU';u.rate=.94;u.pitch=1.08;u.volume=1;
   u.onstart=()=>{try{window.HikariVRM&&window.HikariVRM.speak(Math.max(1200,Math.min(30000,text.length*58)))}catch(e){}};
   u.onend=u.onerror=()=>{try{window.HikariVRM&&window.HikariVRM.stopSpeaking()}catch(e){}};
   window.speechSynthesis.speak(u);return true;
  }catch(e){return false}
 }
 async function speakDynamic(line,element,emotion){
  const text=String(line||'').trim().slice(0,3000);if(!text||!voiceEnabled())return false;
  const cfg=window.BC_SUPABASE_CONFIG;
  if(!cfg||!cfg.url||!cfg.key){fallback(text);return false}
  stop();const token=++dynamicToken;
  try{
   const response=await fetch(cfg.url.replace(/\/$/,'')+'/functions/v1/hikari-tts',{method:'POST',headers:{'apikey':cfg.key,'Content-Type':'application/json'},body:JSON.stringify({text,mood:emotion||''})});
   if(!response.ok){let detail='';try{const payload=await response.json();detail=payload.error||''}catch(e){}throw new Error(detail||('TTS HTTP '+response.status))}
   const blob=await response.blob();if(!blob||blob.size<1000||!String(blob.type||'').toLowerCase().startsWith('audio/'))throw new Error('TTS returned an invalid audio file');
   if(token!==dynamicToken)return false;
   dynamicObjectUrl=URL.createObjectURL(blob);dynamicAudio=new Audio(dynamicObjectUrl);dynamicAudio.preload='auto';
   dynamicAudio.onplay=()=>{try{window.HikariVRM&&window.HikariVRM.speak(Math.max(1200,Math.min(30000,text.length*58)))}catch(e){}};
   const cleanup=()=>{try{window.HikariVRM&&window.HikariVRM.stopSpeaking()}catch(e){}if(dynamicObjectUrl){try{URL.revokeObjectURL(dynamicObjectUrl)}catch(e){}dynamicObjectUrl=null}dynamicAudio=null};
   dynamicAudio.onended=cleanup;dynamicAudio.onerror=cleanup;
   const started=dynamicAudio.play();if(started&&typeof started.then==='function')await started;
   if(element)element.textContent=text;
   return true;
  }catch(error){
   if(token!==dynamicToken)return false;
   if(dynamicAudio){try{dynamicAudio.pause()}catch(e){}dynamicAudio=null}
   if(dynamicObjectUrl){try{URL.revokeObjectURL(dynamicObjectUrl)}catch(e){}dynamicObjectUrl=null}
   console.warn('[Hikari] Dynamic Speechify voice unavailable; using device speech fallback:',error);
   fallback(text);return false;
  }
 }
 function speak(){return false}
 function preview(){return false}
 window.HikariVoice={speak,speakDynamic,preview,stop,get count(){return 0},get voice(){return 'Speechify · Russian female dynamic voice'},get cues(){return []}};
})();