(()=>{'use strict';
if(window.__BC_NEW_YEAR_EVENTS__)return;window.__BC_NEW_YEAR_EVENTS__=true;
const root=document.createElement('div');root.id='bcNewYearEvents';root.setAttribute('aria-live','polite');document.body.appendChild(root);
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const jokes=[
'ДЕД МОРОЗ ПРОВЕРИЛ ТВОЁ ПОВЕДЕНИЕ И РЕШИЛ НЕ ПОРТИТЬ СЕБЕ ПРАЗДНИК 😂',
'СНЕГУРОЧКА СКАЗАЛА: В ЭТОМ ГОДУ ТЫ БЫЛ ХОРОШИМ… НО ЭТО НЕ ТОЧНО 😏',
'ДЕД МОРОЗ ЗАШЁЛ В BLOODCHAOS И СРАЗУ ПОПРОСИЛ БРОНЕЖИЛЕТ 🎅',
'С НОВЫМ ГОДОМ! ЖЕЛАЮ, ЧТОБЫ ЛАГАЛО ТОЛЬКО ПРОШЛОЕ 😂',
'ДЕД МОРОЗ: «Я ТЕБЕ ПОДАРОК ПРИНЁС». ТЫ: «А ЧЕК ЕСТЬ?» 🎁',
'СНЕГУРОЧКА УВИДЕЛА ТВОЙ СПИСОК ЖЕЛАНИЙ И ВЫЗВАЛА ПОДКРЕПЛЕНИЕ ☃️',
'ПОД ЁЛКОЙ ЛЕЖАЛ ПОДАРОК. ОКАЗАЛОСЬ, ЭТО ДЕД МОРОЗ УСНУЛ 🎄',
'ДЕД МОРОЗ СКАЗАЛ: НЕ БУХТИ, Я И ТАК НА ОЛЕНЯХ ЕЛЕ ДОЕХАЛ 🦌',
'НОВОГОДНИЙ БОНУС: +100 К НАСТРОЕНИЮ И -200 К СЕРЬЁЗНОСТИ 🤡',
'СНЕГУРОЧКА ПЕРЕДАЛА: ПУСТЬ В НОВОМ ГОДУ ДРОПАЕТ, А НЕ ЛАГАЕТ ✨',
'ДЕД МОРОЗ ПЕРЕПУТАЛ МЕШКИ. ТЕБЕ ДОСТАЛСЯ ЕГО СПИСОК ДОЛГОВ 📜',
'ЖЕЛАЮ В НОВОМ ГОДУ ЛУТА БОЛЬШЕ, ЧЕМ У ДЕДА МОРОЗА В МЕШКЕ 💎',
'САНТА УВИДЕЛ ТВОЙ ОНЛАЙН И СПРОСИЛ: «ТЫ ВООБЩЕ СПИШЬ?» 🌙',
'СНЕГУРОЧКА ГОВОРИТ: НЕ ТРОГАЙ ЁЛКУ, ОНА УЖЕ ВИДЕЛА ВСЁ 🎄',
'ДЕД МОРОЗ ПРИНЁС ПОДАРОК, НО ОЛЕНЬ СЪЕЛ ИНСТРУКЦИЮ 🦌',
'ПУСТЬ В НОВОМ ГОДУ БУДЕТ МЕНЬШЕ БАНОВ И БОЛЬШЕ ЛЕГЕНДАРОК 🔥',
'ДЕД МОРОЗ: «ЧТО ТЕБЕ ПОДАРИТЬ?» — «НОРМАЛЬНЫЙ ПИНГ!» 📡',
'СНЕГУРОЧКА ПОЖЕЛАЛА ТЕБЕ КРИТИЧЕСКИЙ УРОН ПО ВСЕМ ПРОБЛЕМАМ 💥',
'ЭТО НЕ СНЕЖИНКА. ЭТО ДЕД МОРОЗ УРОНИЛ СВОЙ ПОСЛЕДНИЙ НЕРВ 🤣',
'С НОВЫМ ГОДОМ! ПУСТЬ ВСЕ ТВОИ «ЩАС ПОСЛЕДНИЙ МАТЧ» БУДУТ ПОСЛЕДНИМИ!'
];
const santaLooks=[
{face:'🎅🏻',line:'ДЕД МОРОЗ С ПОДАРКОМ!',weight:50},
{face:'🎅🏿',line:'ТЁМНЫЙ ДЕД МОРОЗ ВЫШЕЛ НА ОХОТУ!',weight:20},
{face:'🧑🏻‍🎄',line:'САНТА ВЕЗЁТ СЮРПРИЗ!',weight:15},
{face:'🎅🏻✨',line:'ЗОЛОТОЙ ДЕД МОРОЗ!',weight:10},
{face:'🎅🏻👑',line:'ЛЕГЕНДАРНЫЙ ДЕД МОРОЗ!',weight:5}
];
function weighted(list){let n=Math.random()*list.reduce((s,x)=>s+x.weight,0);for(const x of list){if(n<x.weight)return x;n-=x.weight}return list[0]}
function toast(message){const node=document.createElement('div');node.className='bc-ny-toast';node.textContent=message;root.appendChild(node);setTimeout(()=>node.remove(),4500)}
let audioContext=null;
function prepareOpenSound(){try{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return null;if(!audioContext)audioContext=new AC();if(audioContext.state==='suspended')audioContext.resume().catch(()=>{});return audioContext}catch(e){return null}}
function playOpenSound(ctx){if(!ctx)return;try{const now=ctx.currentTime,master=ctx.createGain();master.gain.setValueAtTime(.0001,now);master.gain.exponentialRampToValueAtTime(.35,now+.025);master.gain.exponentialRampToValueAtTime(.0001,now+.65);master.connect(ctx.destination);[660,880,1174].forEach((hz,i)=>{const o=ctx.createOscillator(),g=ctx.createGain();o.type='triangle';o.frequency.setValueAtTime(hz,now+i*.075);g.gain.setValueAtTime(.0001,now+i*.075);g.gain.exponentialRampToValueAtTime(.22,now+i*.075+.018);g.gain.exponentialRampToValueAtTime(.0001,now+i*.075+.22);o.connect(g);g.connect(master);o.start(now+i*.075);o.stop(now+i*.075+.24)});const length=Math.floor(ctx.sampleRate*.18),buffer=ctx.createBuffer(1,length,ctx.sampleRate),data=buffer.getChannelData(0);for(let i=0;i<length;i++)data[i]=(Math.random()*2-1)*(1-i/length);const noise=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),ng=ctx.createGain();noise.buffer=buffer;filter.type='highpass';filter.frequency.value=1800;ng.gain.setValueAtTime(.0001,now);ng.gain.exponentialRampToValueAtTime(.12,now+.012);ng.gain.exponentialRampToValueAtTime(.0001,now+.16);noise.connect(filter);filter.connect(ng);ng.connect(master);noise.start(now);noise.stop(now+.18)}catch(e){}}
let musicManifest=null,lastTrack='';
async function randomTrack(){if(!musicManifest){const response=await fetch(new URL('music/tracks/manifest.json',document.baseURI).href,{cache:'force-cache'});if(!response.ok)throw new Error('Музыкальная библиотека недоступна');const data=await response.json();musicManifest=Array.isArray(data)?data.filter(x=>typeof x==='string'&&x.toLowerCase().endsWith('.mp3')):[]}if(!musicManifest.length)throw new Error('В библиотеке нет треков');const pool=musicManifest.filter(x=>x!==lastTrack),track=pool[Math.floor(Math.random()*pool.length)]||musicManifest[0];lastTrack=track;return track}
function pickReward(){const roll=Math.random();if(roll<.02)return{type:'track',rarity:'legendary',text:'ЛЕГЕНДАРНЫЙ ЗОЛОТОЙ ДРОП! ТЕБЕ ДОСТАЛСЯ РЕДКИЙ ТРЕК!',icon:'👑🎵'};if(roll<.12)return{type:'track',rarity:'rare',text:'СНЕГУРОЧКА ПОДАРИЛА ТЕБЕ РЕДКИЙ ТРЕК!',icon:'🎵'};return{type:'meme',rarity:'common',text:jokes[Math.floor(Math.random()*jokes.length)],icon:'🎁'}}
async function openGift(){const ctx=prepareOpenSound(),modal=document.createElement('div');modal.className='bc-ny-modal';modal.innerHTML='<div class="bc-ny-card"><div class="bc-ny-card-icon bc-ny-box-opening">🎁</div><small>НОВОГОДНИЙ ПОДАРОК BLOODCHAOS</small><b class="bc-ny-result">КОРОБКА ОТКРЫВАЕТСЯ…</b><span class="bc-ny-weight">2 сек.</span><button type="button" disabled>ОТКРЫВАЕМ…</button></div>';root.appendChild(modal);const timer=modal.querySelector('.bc-ny-weight'),button=modal.querySelector('button');for(let n=2;n>0;n--){timer.textContent=n+' сек.';await wait(1000)}playOpenSound(ctx);modal.querySelector('.bc-ny-card-icon').textContent='🎉';modal.querySelector('.bc-ny-card-icon').classList.remove('bc-ny-box-opening');const reward=pickReward(),card=modal.querySelector('.bc-ny-card'),icon=modal.querySelector('.bc-ny-card-icon');modal.querySelector('.bc-ny-result').textContent=reward.text;icon.textContent=reward.icon;card.classList.toggle('bc-ny-card-rare',reward.rarity==='rare');card.classList.toggle('bc-ny-card-legendary',reward.rarity==='legendary');timer.textContent=reward.rarity==='legendary'?'ЛЕГЕНДАРНЫЙ ДРОП · 2%':reward.rarity==='rare'?'РЕДКИЙ ДРОП · 10%':'ОБЫЧНЫЙ НОВОГОДНИЙ ПОДАРОК';button.disabled=false;button.textContent=reward.rarity==='legendary'?'ЗАБРАТЬ ЛЕГЕНДАРНЫЙ ТРЕК':reward.rarity==='rare'?'ЗАБРАТЬ РЕДКИЙ ТРЕК':'КЛАСС!';button.addEventListener('click',async()=>{if(reward.type==='track'){button.disabled=true;button.textContent='ЗАГРУЖАЮ…';try{const track=await randomTrack();if(typeof window.BloodChaosPlayGiftTrack!=='function'||!await window.BloodChaosPlayGiftTrack(track))throw new Error('Плеер не готов');modal.remove();toast((reward.rarity==='legendary'?'👑 ЛЕГЕНДАРНЫЙ ДРОП: ':'🎵 РЕДКИЙ ПОДАРОК: ')+track.replace(/\.mp3$/i,''));return}catch(e){button.disabled=false;button.textContent='ПОВТОРИТЬ';toast('Не удалось запустить трек. Проверь BLOOD MUSIC.');return}}modal.remove()});modal.addEventListener('click',e=>{if(e.target===modal)modal.remove()})}
let visitorActive=false;
const DROP_MIN_MS=60_000;
const DROP_MAX_MS=180_000;
const GIFT_PICKUP_MS=8_000;
function scheduleNextDrop(delay=DROP_MIN_MS+Math.random()*(DROP_MAX_MS-DROP_MIN_MS)){
 setTimeout(()=>{
  if(document.hidden){scheduleNextDrop(20_000);return}
  makeGift(Math.random()<.5?'santa':'maiden');
 },delay);
}
function makeGift(visitor){
 if(visitorActive)return;
 visitorActive=true;
 const x=7+Math.random()*82,node=document.createElement('div');
 node.className='bc-ny-faller bc-ny-santa bc-ny-santa-falling';
 node.style.left=x+'vw';
 const look=visitor==='santa'?weighted(santaLooks):{face:'❄️👸🏻',line:'СНЕГУРОЧКА С ПОДАРКОМ!'};
 node.innerHTML='<span>'+look.face+' 🎁</span><small>'+look.line+'</small>';
 root.appendChild(node);
 node.addEventListener('animationend',()=>{
  if(!node.isConnected)return;
  node.className='bc-ny-faller bc-ny-gift bc-ny-gift-landed'+(visitor==='maiden'?' bc-ny-gift-snow':'');
  node.innerHTML='<span>🎁</span><small>ПОДАРОК · НАЖМИ БЫСТРЕЕ!</small>';
  node.setAttribute('role','button');node.setAttribute('aria-label','Открыть новогодний подарок');node.tabIndex=0;
  let opened=false;
  const open=()=>{
   if(opened||!node.isConnected)return;
   opened=true;node.remove();visitorActive=false;
   openGift();scheduleNextDrop();
  };
  node.addEventListener('click',open);
  node.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open()}});
  setTimeout(()=>{
   if(node.isConnected){node.remove();visitorActive=false;scheduleNextDrop()}
  },GIFT_PICKUP_MS);
 },{once:true});
}
scheduleNextDrop(30_000+Math.random()*30_000);
})();