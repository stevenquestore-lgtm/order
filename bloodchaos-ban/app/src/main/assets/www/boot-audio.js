/* BLOODCHAOS · stable entry soundtrack */
(()=>{'use strict';
 function start(){
  if(window.__bcBootAudio)return;
  const audio=new Audio();
  audio.preload='auto';audio.volume=1;audio.loop=false;audio.playbackRate=1;
  audio.src=new URL('music/tracks/'+encodeURIComponent('Da_budet_sneg (1).mp3'),document.baseURI).href;
  window.__bcBootAudio=audio;
  let stopped=false,cutoff=0;
  const retry=()=>{
   if(stopped||!audio.paused)return;
   audio.play().then(()=>{
    window.__bcBootAudioError='';
    if(!cutoff)cutoff=window.setTimeout(stop,20000);
   }).catch(error=>{window.__bcBootAudioError=String(error&&error.name||'playback_blocked')});
  };
  const stop=()=>{
   if(stopped)return;stopped=true;window.clearTimeout(cutoff);
   audio.pause();try{audio.currentTime=0}catch(e){}
   audio.removeAttribute('src');audio.load();
   document.removeEventListener('pointerdown',retry,true);
   document.removeEventListener('keydown',retry,true);
   if(window.__bcBootAudio===audio)window.__bcBootAudio=null;
  };
  audio.addEventListener('ended',stop,{once:true});
  audio.addEventListener('error',()=>{window.__bcBootAudioError='Не удалось прочитать музыкальный файл: '+(audio.error&&audio.error.code||'unknown')},{once:true});
  audio.load();retry();
  document.addEventListener('pointerdown',retry,{once:true,capture:true});
  document.addEventListener('keydown',retry,{once:true,capture:true});
  window.setTimeout(()=>{if(!stopped)stop()},20500);
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
