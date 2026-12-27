/* BLOODCHAOS · HIKARI VOICE · Speechify multi-voice TTS only; no reserve voice */
(function(){
 'use strict';
 let dynamicAudio=null,dynamicObjectUrl=null,dynamicToken=0,sequenceToken=0,playbackStateCallback=null;
 let dynamicRequestController=null,dynamicPlaybackCancel=null,dynamicWaitCancel=null;
 let voiceCatalog=[],defaultVoiceId='',selectedVoiceId='',voiceCatalogPromise=null;
 const VOICE_STORAGE_KEY='bc_hikari_voice_v1';
 const selectedVoice=()=>voiceCatalog.find(voice=>voice.id===selectedVoiceId)||voiceCatalog.find(voice=>voice.id===defaultVoiceId)||voiceCatalog[0]||null;
 function renderVoicePicker(){
  const select=document.getElementById('hikariVoiceSelect'),button=document.getElementById('hikariVoicePreview'),status=document.getElementById('hikariVoicePickerStatus');
  if(!select)return;
  select.replaceChildren();
  for(const voice of voiceCatalog){const option=document.createElement('option');option.value=voice.id;option.textContent=(voice.display_name||'Голос Хикари')+(Array.isArray(voice.tags)&&voice.tags.length?' · '+voice.tags.slice(0,2).join(', '):'');select.appendChild(option)}
  select.disabled=!voiceCatalog.length;
  if(selectedVoiceId)select.value=selectedVoiceId;
  if(button)button.disabled=!voiceCatalog.length;
  if(status)status.textContent=voiceCatalog.length?'Голос сохранится на этом устройстве · '+voiceCatalog.length+' вариантов':'Голоса временно недоступны · используется голос по умолчанию';
  const retry=document.getElementById('hikariVoiceRetry');if(retry)retry.hidden=!!voiceCatalog.length;
 }
 function setVoice(id){
  const voice=voiceCatalog.find(item=>item.id===id);if(!voice)return false;
  selectedVoiceId=voice.id;try{localStorage.setItem(VOICE_STORAGE_KEY,voice.id)}catch(e){}
  const select=document.getElementById('hikariVoiceSelect');if(select&&select.value!==voice.id)select.value=voice.id;
  const status=document.getElementById('hikariVoicePickerStatus');if(status)status.textContent='Выбран голос: '+(voice.display_name||'Хикари')+' · сохранено на устройстве';
  return true;
 }
 async function fetchVoiceCatalog(url){
  let lastError=null;
  for(let attempt=1;attempt<=3;attempt++){
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
   try{
    const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'list_voices'}),cache:'no-store',signal:controller.signal});
    if(response.ok)return response;
    const error=new Error('HTTP '+response.status);error.retryable=response.status!==503&&(response.status===408||response.status===425||response.status===429||response.status>=500);
    if(!error.retryable)throw error;
    lastError=error;
   }catch(error){
    lastError=error;
    const retryable=error?.retryable===true||error instanceof TypeError||error?.name==='AbortError';
    if(!retryable||attempt===3)throw error;
   }finally{clearTimeout(timer)}
   if(attempt<3)await wait(attempt===1?450:1000);
  }
  throw lastError||new Error('Каталог голосов недоступен');
 }
 async function loadVoices(force=false){
  if(voiceCatalogPromise&&!force)return voiceCatalogPromise;
  if(!canUseNetwork())return false;
  voiceCatalogPromise=(async()=>{
   try{
    const response=await fetchVoiceCatalog('https://bloodchaos-api-production.up.railway.app/api/hikari/tts');
    if(!response.ok)throw new Error('HTTP '+response.status);
    const payload=await response.json();
    const voices=Array.isArray(payload.voices)?payload.voices.filter(voice=>voice&&typeof voice.id==='string'&&typeof voice.display_name==='string'):[];
    if(!voices.length)throw new Error('Каталог голосов пуст');
    voiceCatalog=voices;defaultVoiceId=typeof payload.defaultVoiceId==='string'?payload.defaultVoiceId:voices[0].id;
    let saved='';try{saved=localStorage.getItem(VOICE_STORAGE_KEY)||''}catch(e){}
    selectedVoiceId=voices.some(voice=>voice.id===saved)?saved:(voices.some(voice=>voice.id===defaultVoiceId)?defaultVoiceId:voices[0].id);
    renderVoicePicker();return true;
   }catch(error){voiceCatalogPromise=null;console.warn('[Hikari] Не удалось загрузить каталог голосов:',error);renderVoicePicker();return false}
  })();
  return voiceCatalogPromise;
 }

 function notifyPlaybackState(value){try{if(typeof playbackStateCallback==='function')playbackStateCallback(!!value)}catch(e){}}
 const voiceEnabled=()=>{try{return JSON.parse(localStorage.getItem('bc_tank_pet_local_v1')||'{}').voiceEnabled!==false}catch(e){return true}};
 const diag=(event,details={})=>{try{window.BloodChaosDiagnostics?.log(event,details)}catch(e){}};
 function canUseNetwork(){
  try{
   const native=window.BloodChaos;
   if(native&&typeof native.networkStatus==='function'){
    const status=JSON.parse(native.networkStatus()||'{}');
    if(typeof status.internet==='boolean')return status.internet;
    if(typeof status.online==='boolean')return status.online;
   }
  }catch(error){}
  return typeof navigator==='undefined'||navigator.onLine!==false;
 }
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
 function stop(resumeFeed=true,preserveSequence=false){
  dynamicToken++;
  if(!preserveSequence)sequenceToken++;
  if(dynamicRequestController){try{dynamicRequestController.abort()}catch(e){}dynamicRequestController=null}
  if(dynamicWaitCancel){const cancel=dynamicWaitCancel;dynamicWaitCancel=null;cancel()}
  if(dynamicPlaybackCancel){const cancel=dynamicPlaybackCancel;dynamicPlaybackCancel=null;cancel()}
  notifyPlaybackState(false);
  try{window.HikariVRM&&window.HikariVRM.stopSpeaking()}catch(e){}
  releaseDynamicAudio();
  if(resumeFeed)resumeTikBloodIfVisible();
 }
 function splitSpeech(line,maxLength=260){
  const text=String(line||'').replace(/\s+/g,' ').trim().slice(0,3000);
  const limit=Math.max(80,Math.min(260,Number(maxLength)||260));
  if(!text)return [];
  const sentences=text.match(/[^.!?…]+[.!?…]+|[^.!?…]+$/gu)||[text];
  const chunks=[];let current='';
  const appendLong=part=>{
   const words=part.split(/\s+/);let piece='';
   for(const word of words){
    if(word.length>limit){
     if(piece){chunks.push(piece);piece=''}
     for(let i=0;i<word.length;i+=limit)chunks.push(word.slice(i,i+limit));
     continue;
    }
    if(piece&&piece.length+1+word.length>limit){chunks.push(piece);piece=word}
    else piece+=(piece?' ':'')+word;
   }
   if(piece)chunks.push(piece);
  };
  for(const sentence of sentences){
   const part=sentence.trim();if(!part)continue;
   if(part.length>limit){
    if(current){chunks.push(current);current=''}
    appendLong(part);continue;
   }
   if(current&&current.length+1+part.length>limit){chunks.push(current);current=part}
   else current+=(current?' ':'')+part;
  }
  if(current)chunks.push(current);
  return chunks;
 }
 async function speakDynamic(line,element,emotion,onPlaybackState,options={}){
  const settings=options&&typeof options==='object'?options:{};
  const text=String(line||'').trim().slice(0,3000);if(!text||!voiceEnabled())return false;
  if(!canUseNetwork()){diag('hikari.tts.offline');return false;}
  const ttsEndpoint='https://bloodchaos-api-production.up.railway.app/api/hikari/tts';
  stop(false,settings.fromSequence===true);if(!settings.fromSequence){try{window.BCTikBloodCleanup&&window.BCTikBloodCleanup()}catch(e){}}playbackStateCallback=typeof onPlaybackState==='function'?onPlaybackState:null;const token=++dynamicToken;let lastError=null;
  for(let attempt=1;attempt<=3;attempt++){
   if(token!==dynamicToken)return false;
   const requestStartedAt=Date.now();let responseStatus=0;
   try{
    if(attempt>1){await wait(attempt===2?700:1600);if(token!==dynamicToken)return false}
    const requestController=new AbortController();dynamicRequestController=requestController;
    const requestTimer=setTimeout(()=>requestController.abort(),25000);
    let response,blob;
    try{
     response=await fetch(ttsEndpoint,{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({text,mood:emotion||'',voiceId:settings.voiceId||selectedVoiceId||undefined}),cache:'no-store',signal:requestController.signal
     });
     responseStatus=response.status;
     if(!response.ok){let detail='';try{const payload=await response.json();detail=payload.error||''}catch(e){}const error=new Error(detail||('TTS HTTP '+response.status));error.retryable=response.status>=500||response.status===408;throw error}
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
    releaseDynamicAudio();if(element&&!settings.preserveElement)element.textContent=text;
    if(!settings.keepFeedPaused)resumeTikBloodIfVisible();
    return true;
   }catch(error){
    diag('hikari.tts.failure',{attempt,status:responseStatus,duration_ms:Date.now()-requestStartedAt,error_name:['AbortError','TimeoutError','TypeError'].includes(error?.name)?error.name:'Error'});
    if(token!==dynamicToken)return false;
    lastError=error;
    releaseDynamicAudio();
    try{window.HikariVRM&&window.HikariVRM.stopSpeaking()}catch(e){}
    console.warn('[Hikari] Voice attempt '+attempt+'/3 failed:',error);
    if(error&&error.retryable===false)break;
   }
  }
  if(token!==dynamicToken)return false;
  console.warn('[Hikari] Speechify TTS unavailable after '+(lastError&&lastError.retryable===false?'a non-retryable response':'3 attempts')+':',lastError);notifyPlaybackState(false);playbackStateCallback=null;if(!settings.keepFeedPaused)resumeTikBloodIfVisible();
  return false;
 }
 async function speakSequence(line,element,emotion,onPlaybackState){
  const chunks=splitSpeech(line,260);if(!chunks.length||!voiceEnabled())return false;
  stop(false);const token=++sequenceToken;try{window.BCTikBloodCleanup&&window.BCTikBloodCleanup()}catch(e){}
  try{
   for(let index=0;index<chunks.length;index++){
    if(token!==sequenceToken)return false;
    const played=await speakDynamic(chunks[index],element,emotion,onPlaybackState,{fromSequence:true,keepFeedPaused:true,preserveElement:true});
    if(!played||token!==sequenceToken){
     if(index===0&&token===sequenceToken&&window.BloodChaos&&typeof window.BloodChaos.speak==='function'){
      try{
       window.BloodChaos.speak(String(line||'').trim().slice(0,2500));
       if(element)element.textContent=String(line||'').trim();
       diag('hikari.tts.native_fallback',{reason:'online_tts_unavailable'});
       return true;
      }catch(error){diag('hikari.tts.native_fallback_failed',{error_name:error?.name||'Error'})}
     }
     return false;
    }
    if(index<chunks.length-1)await wait(180);
   }
   return true;
  }finally{
   if(token===sequenceToken){notifyPlaybackState(false);playbackStateCallback=null;try{window.HikariVRM&&window.HikariVRM.stopSpeaking()}catch(e){}resumeTikBloodIfVisible()}
  }
 }
 async function preview(voiceId){
  const voice=voiceCatalog.find(item=>item.id===(voiceId||selectedVoiceId));if(!voice||!voiceEnabled())return false;
  if(!voice.preview_audio)return speakDynamic('Привет, командир. Я Хикари. Рада тебя слышать.',document.getElementById('petSpeech'),'',null,{voiceId:voice.id,preserveElement:true});
  stop(false);const token=++dynamicToken;
  return new Promise(resolve=>{
   let settled=false;const audio=new Audio(voice.preview_audio);dynamicAudio=audio;audio.preload='auto';
   const finish=ok=>{if(settled)return;settled=true;clearTimeout(timer);if(dynamicPlaybackCancel===cancel)dynamicPlaybackCancel=null;notifyPlaybackState(false);try{window.HikariVRM&&window.HikariVRM.stopSpeaking()}catch(e){}releaseDynamicAudio();resumeTikBloodIfVisible();resolve(!!ok)};
   const cancel=()=>finish(false);dynamicPlaybackCancel=cancel;
   const timer=setTimeout(()=>finish(false),25000);
   audio.onplay=()=>{notifyPlaybackState(true);try{window.HikariVRM&&window.HikariVRM.speak(2600)}catch(e){}};
   audio.onended=()=>finish(true);audio.onerror=()=>finish(false);
   const result=audio.play();if(result&&typeof result.then==='function')result.catch(()=>finish(false));
   if(token!==dynamicToken)finish(false);
  });
 }
 function initVoicePicker(){
  if(typeof document==='undefined'||typeof document.getElementById!=='function')return;
  const select=document.getElementById('hikariVoiceSelect'),button=document.getElementById('hikariVoicePreview'),retry=document.getElementById('hikariVoiceRetry');if(!select)return;
  select.addEventListener('change',()=>setVoice(select.value));
  if(button)button.addEventListener('click',async()=>{if(button.disabled)return;button.disabled=true;const original=button.textContent;button.textContent='СЛУШАЕМ…';try{const ok=await preview(select.value);button.textContent=ok?'ПОВТОРИТЬ':'ПОПРОБОВАТЬ ЕЩЁ';}finally{button.disabled=false;if(button.textContent==='СЛУШАЕМ…')button.textContent=original}});
  if(retry)retry.addEventListener('click',async()=>{retry.disabled=true;retry.textContent='ПОДКЛЮЧАЕМСЯ…';await loadVoices(true);retry.disabled=false;retry.textContent='↻ ПОВТОРИТЬ ЗАГРУЗКУ ГОЛОСОВ'});
  const retryIfNeeded=()=>{if(!voiceCatalog.length&&canUseNetwork())void loadVoices(true)};
  void loadVoices();window.addEventListener('online',retryIfNeeded);window.addEventListener('bc:native-network',event=>{if(event.detail?.internet===true||event.detail?.online===true)retryIfNeeded()});window.addEventListener('focus',retryIfNeeded);window.addEventListener('bc:auth-state',retryIfNeeded);document.addEventListener('visibilitychange',()=>{if(!document.hidden)retryIfNeeded()});
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initVoicePicker,{once:true});else initVoicePicker();
 function speak(){return false}
 window.HikariVoice={speak,speakDynamic,speakSequence,splitSpeech,preview,setVoice,loadVoices,stop,get count(){return 0},get voice(){return 'Хикари · '+(selectedVoice()?.display_name||'голос по умолчанию')},get voiceId(){return selectedVoiceId||defaultVoiceId},get voices(){return voiceCatalog.map(voice=>({...voice}))},get cues(){return []}};
})();
