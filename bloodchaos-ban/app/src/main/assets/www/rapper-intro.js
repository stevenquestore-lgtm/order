/* BLOODCHAOS rapper intro: four timed meme cards before the app opens. */
(function(){
  'use strict';
  function start(){
    var boot=document.getElementById('bootScreen');
    var host=document.getElementById('bootSnoopFinale');
    if(!boot||!host)return;
    var slides=[
      {name:'SNOOP DOGG',tag:'THE GREEN ROOM',quote:'«Я сказал: расслабься… а вы уже заказали пиццу на весь район»',src:null,credit:'Snoop Dogg · Wikimedia Commons'},
      {name:'2PAC',tag:'THE REPLY',quote:'«Снуп, ты так долго выдыхал, что бит успел закончиться»',src:'https://commons.wikimedia.org/wiki/Special:FilePath/2Pac_in_1988_color.jpg',credit:'2Pac · Wikimedia Commons'},
      {name:'EMINEM',tag:'SLIM SHADY ENTERS',quote:'«Я зашёл на минуту — тут даже таймер завис от этого вайба»',src:'https://commons.wikimedia.org/wiki/Special:FilePath/Eminem.png',credit:'Eminem · Wikimedia Commons'},
      {name:'THE NOTORIOUS B.I.G.',tag:'FINAL BOSS · BIGGIE',quote:'«КТО ВЫЗВАЛ BIGGIE? Я ПРИНЁС БАСЫ — СОСЕДИ УЖЕ В РИТМЕ!»',src:'https://commons.wikimedia.org/wiki/Special:FilePath/The_Notorious_B.I.G._-_panoramio.jpg',credit:'The Notorious B.I.G. · Wikimedia Commons'}
    ];
    host.innerHTML='<div class="bc-rapper-intro" id="bcRapperIntro"><div class="bc-rapper-kicker">BLOODCHAOS PRESENTS · RAP LEGENDS</div><div class="bc-rapper-frame"><img class="bc-rapper-photo" id="bcRapperPhoto" alt=""><div class="bc-rapper-shade"></div><div class="bc-rapper-copy"><span class="bc-rapper-tag" id="bcRapperTag"></span><strong class="bc-rapper-name" id="bcRapperName"></strong><p class="bc-rapper-quote" id="bcRapperQuote"></p><small class="bc-rapper-credit" id="bcRapperCredit"></small></div></div><div class="bc-rapper-progress"><i id="bcRapperProgress"></i></div><div class="bc-rapper-footer">4 LEGENDS · 1 INTRO · BLOODCHAOS</div></div>';
    var photo=document.getElementById('bcRapperPhoto'),name=document.getElementById('bcRapperName'),tag=document.getElementById('bcRapperTag'),quote=document.getElementById('bcRapperQuote'),credit=document.getElementById('bcRapperCredit'),progress=document.getElementById('bcRapperProgress');
    var oldImage=document.getElementById('bootSnoopImage');
    if(oldImage&&window.BC_SNOOP_FINAL_BASE64)slides[0].src='data:image/webp;base64,'+window.BC_SNOOP_FINAL_BASE64;
    var index=0;
    function show(){
      var item=slides[index];
      photo.classList.remove('bc-photo-in');void photo.offsetWidth;
      photo.src=item.src||'';
      photo.alt=item.name;
      name.textContent=item.name;tag.textContent=item.tag;quote.textContent=item.quote;credit.textContent=item.credit;
      photo.classList.add('bc-photo-in');
      progress.style.width=((index+1)/slides.length*100)+'%';
      index++;
      if(index<slides.length)window.setTimeout(show,2450);
    }
    show();
    var countdown=document.getElementById('bootCountdown'),seconds=10;
    if(countdown)countdown.textContent=String(seconds);
    var tick=window.setInterval(function(){seconds=Math.max(0,seconds-1);if(countdown)countdown.textContent=String(seconds);if(seconds<=0)window.clearInterval(tick)},1000);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();