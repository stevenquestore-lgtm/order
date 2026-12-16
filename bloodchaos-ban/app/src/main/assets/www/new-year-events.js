(()=>{'use strict';
if(window.__BC_NEW_YEAR_EVENTS__)return;window.__BC_NEW_YEAR_EVENTS__=true;
const styleId='bc-new-year-runtime-style';
const root=document.createElement('div');root.id='bcNewYearEvents';root.setAttribute('aria-live','polite');document.body.appendChild(root);
const results=[
 {weight:45,text:'ДЕД МОРОЗ ПОСМОТРЕЛ НА ТВОЙ СПИСОК И СКАЗАЛ: «НУ ТЫ И НАХАЛ!» 🎅',kind:'work'},
 {weight:25,text:'СНЕГУРОЧКА ПОДАРИЛА ТЕБЕ СЛУЧАЙНЫЙ ТРЕК! ВКЛЮЧАЙ И НАСЛАЖДАЙСЯ! ❄️🎵',kind:'track'},
 {weight:15,text:'ТЕБЕ ВЫПАЛА УЛЫБКА! ДРУГИХ ПОДАРКОВ ДЕД НЕ ВЗЯЛ — САМ ВСЁ СЪЕЛ 😂',kind:'clown'},
 {weight:8,text:'ДЕД МОРОЗ УШЁЛ НА ПЕРЕКУР. ПОПРОБУЙ ЕЩЁ РАЗ ПОЗЖЕ ☃️',kind:'services'},
 {weight:7,text:'ВОТ ЭТО ДА! ТЫ ВЫБИЛ РЕДКИЙ ПОДАРОК! ПИШИ ВЛАДЕЛЬЦУ ЗА ПРИЗОМ! 🏆',kind:'win'}
];
const pick=()=>{let n=Math.floor(Math.random()*100);for(const r of results){if(n<r.weight)return r;n-=r.weight}return results[0]};
function toast(message){const node=document.createElement('div');node.className='bc-ny-toast';node.textContent=message;root.appendChild(node);setTimeout(()=>node.remove(),3600)}
function showGiftResult(){const r=pick(),modal=document.createElement('div');modal.className='bc-ny-modal';modal.innerHTML='<div class="bc-ny-card"><div class="bc-ny-card-icon">🎁</div><small>НОВОГОДНИЙ ПОДАРОК BLOODCHAOS</small><b class="bc-ny-result"></b><span class="bc-ny-weight"></span><button type="button">ЗАКРЫТЬ</button></div>';modal.querySelector('.bc-ny-result').textContent=r.text;modal.querySelector('.bc-ny-weight').textContent='Шанс выпадения: '+r.weight+'%';modal.querySelector('button').addEventListener('click',()=>modal.remove());modal.addEventListener('click',e=>{if(e.target===modal)modal.remove()});root.appendChild(modal);if(r.kind==='track')catchSnowMaiden(document.createElement('div'))}
let giftDropActive=false;
function santaDrop(){
 if(giftDropActive||root.querySelector('.bc-ny-gift'))return;
 giftDropActive=true;
 const x=8+Math.random()*82,gift=document.createElement('button');
 gift.type='button';gift.className='bc-ny-faller bc-ny-gift bc-ny-gift-falling';
 gift.style.left=x+'vw';gift.innerHTML='<span>🎁</span><small>ОДИН ПОДАРОК · НАЖМИ</small>';
 const clear=()=>{gift.remove();giftDropActive=false};
 gift.addEventListener('click',()=>{clear();showGiftResult()},{once:true});
 root.appendChild(gift);
 gift.addEventListener('animationend',()=>{gift.classList.remove('bc-ny-gift-falling');gift.classList.add('bc-ny-gift-landed')},{once:true});
 setTimeout(()=>{if(gift.isConnected)clear()},25000);
}
let musicManifest=null,lastTrack='';
async function randomTrack(){if(!musicManifest){const response=await fetch('music/tracks/manifest.json',{cache:'force-cache'});if(!response.ok)throw new Error('Музыкальная библиотека недоступна');const data=await response.json();musicManifest=Array.isArray(data)?data.filter(x=>typeof x==='string'&&x.toLowerCase().endsWith('.mp3')):[]}if(!musicManifest.length)throw new Error('В библиотеке нет треков');const pool=musicManifest.filter(x=>x!==lastTrack),track=pool[Math.floor(Math.random()*pool.length)]||musicManifest[0];lastTrack=track;return track}
function speakSnowMaiden(){if(!('speechSynthesis'in window))return;try{window.speechSynthesis.cancel();const u=new SpeechSynthesisUtterance('Послушай, может понравится!');u.lang='ru-RU';u.rate=.96;const voices=window.speechSynthesis.getVoices();u.voice=voices.find(v=>/^ru/i.test(v.lang)&&/female|жен/i.test(v.name))||voices.find(v=>/^ru/i.test(v.lang))||null;window.speechSynthesis.speak(u)}catch(e){}}
async function catchSnowMaiden(node){node.remove();speakSnowMaiden();try{const track=await randomTrack();if(window.__bcBootAudio){window.__bcBootAudio.pause();window.__bcBootAudio=null}if(window.__bcNewYearAudio){window.__bcNewYearAudio.pause();window.__bcNewYearAudio.currentTime=0}const audio=new Audio('music/tracks/'+encodeURIComponent(track));audio.volume=.82;audio.preload='auto';window.__bcNewYearAudio=audio;await audio.play();toast('❄️ СНЕГУРОЧКА: ПОСЛУШАЙ, МОЖЕТ ПОНРАВИТСЯ! · '+track.replace(/\.mp3$/i,''))}catch(e){toast('❄️ СНЕГУРОЧКА: ПОСЛУШАЙ, МОЖЕТ ПОНРАВИТЬСЯ! Не удалось запустить трек — проверь музыку.')}}
function snowMaidenDrop(){const x=8+Math.random()*82,node=document.createElement('button');node.type='button';node.className='bc-ny-faller bc-ny-maiden';node.style.left=x+'vw';node.innerHTML='<span>❄️👸🏻</span><small>НАЖМИ НА МЕНЯ</small>';node.addEventListener('click',()=>catchSnowMaiden(node),{once:true});root.appendChild(node);node.addEventListener('animationend',()=>{node.classList.add('bc-ny-landed');setTimeout(()=>node.remove(),6500)},{once:true})}
setTimeout(santaDrop,60000);setInterval(santaDrop,60000);
setTimeout(snowMaidenDrop,120000);setInterval(snowMaidenDrop,120000);
})();