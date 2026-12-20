/* BLOOD EMPIRE cinematic boot sequence. Preserves the loading screen; no remote meme-card dependencies. */
(function(){
 'use strict';
 function start(){
  var boot=document.getElementById('bootScreen');
  var host=document.getElementById('bootSnoopFinale');
  if(!boot||!host)return;
  host.innerHTML='<section class="be-splash-panel" aria-label="BLOOD EMPIRE загрузка"><div class="be-splash-emblem" aria-hidden="true"><span>BC</span></div><div class="be-splash-kicker">BLOODCHAOS PRESENTS</div><h1 class="be-splash-title">BLOOD <em>EMPIRE</em></h1><p class="be-splash-subtitle">ИМПЕРИЯ ПРОБУЖДАЕТСЯ</p><div class="be-splash-divider"><i></i><span>✦</span><i></i></div><div class="be-splash-status" id="beSplashStatus">ВОССТАНАВЛИВАЕМ СВЯЗЬ С ИМПЕРИЕЙ</div><div class="be-splash-progress"><i id="beSplashProgress"></i></div><div class="be-splash-foot">COMMANDER NETWORK <span>·</span> EST. 2026</div></section>';
  var status=document.getElementById('beSplashStatus'),progress=document.getElementById('beSplashProgress');
  var stages=['ВОССТАНАВЛИВАЕМ СВЯЗЬ С ИМПЕРИЕЙ','ПРОВЕРЯЕМ СИСТЕМЫ КОМАНДИРА','ГОТОВИМ ШТАБ К РАБОТЕ','ИМПЕРИЯ ГОТОВА'];
  var countdown=document.getElementById('bootCountdown'),seconds=8,stage=0;
  if(countdown)countdown.textContent=String(seconds);
  if(progress)progress.style.width='8%';
  var tick=window.setInterval(function(){
   seconds=Math.max(0,seconds-1);
   if(countdown)countdown.textContent=String(seconds);
   var nextStage=Math.min(stages.length-1,Math.floor((8-seconds)/2));
   if(nextStage!==stage){stage=nextStage;if(status)status.textContent=stages[stage]}
   if(progress)progress.style.width=Math.min(100,((8-seconds)/8)*100)+'%';
   if(seconds<=0){window.clearInterval(tick);if(status)status.textContent=stages[3]}
  },1000);
  window.setTimeout(function(){
   window.clearInterval(tick);
   boot.classList.add('boot-screen-out');
   boot.setAttribute('aria-hidden','true');
   window.setTimeout(function(){boot.remove()},950);
  },8200);
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();