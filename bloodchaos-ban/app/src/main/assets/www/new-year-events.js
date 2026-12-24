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
function playTone(ctx,hz,start,duration,volume=.12,type='sine',endHz=null){const o=ctx.createOscillator(),g=ctx.createGain();o.type=type;o.frequency.setValueAtTime(hz,start);if(endHz)o.frequency.exponentialRampToValueAtTime(endHz,start+duration);g.gain.setValueAtTime(.0001,start);g.gain.exponentialRampToValueAtTime(volume,start+.025);g.gain.exponentialRampToValueAtTime(.0001,start+duration);o.connect(g);g.connect(ctx.destination);o.start(start);o.stop(start+duration+.03)}
function playChime(ctx,legendary=false){if(!ctx)return;try{const t=ctx.currentTime;[1046,1318,1567,2093].forEach((hz,i)=>playTone(ctx,hz,t+i*.09,.48,legendary?.14:.085,'sine'));if(legendary)[523,784,1046].forEach((hz,i)=>playTone(ctx,hz,t+.42+i*.12,.72,.12,'triangle'))}catch(e){}}
function playCharacterTheme(ctx,kind='santa'){if(!ctx)return;try{const t=ctx.currentTime;const themes={santa:{notes:[523,659,784,1046,784,659],step:.13,wave:'triangle',bass:130},maiden:{notes:[784,988,1174,1567,1174,988],step:.16,wave:'sine',bass:196},courier:{notes:[392,311,392,466,622,466],step:.19,wave:'triangle',bass:98}};const theme=themes[kind]||themes.santa;playTone(ctx,theme.bass,t,.95,.085,'sine',theme.bass/2);theme.notes.forEach((hz,i)=>{playTone(ctx,hz,t+i*theme.step,.38,.075,theme.wave,hz*1.012);if(i===0||i===3)playTone(ctx,hz*1.5,t+i*theme.step,.32,.035,'sine')})}catch(e){}}
function playOpenSound(ctx,rarity='common'){if(!ctx)return;try{const t=ctx.currentTime,legendary=rarity==='legendary'||rarity==='mythic';playTone(ctx,110,t,.9,.16,'sine',55);playTone(ctx,440,t+.16,.5,.055,'triangle',880);playTone(ctx,660,t+.36,.55,.07,'sine',1320);playTone(ctx,880,t+.58,.7,.09,'triangle',1760);const len=Math.floor(ctx.sampleRate*.42),buf=ctx.createBuffer(1,len,ctx.sampleRate),d=buf.getChannelData(0);for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*(1-i/len);const src=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();src.buffer=buf;filter.type='lowpass';filter.frequency.setValueAtTime(900,t);filter.frequency.exponentialRampToValueAtTime(6500,t+.34);gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(legendary?.22:.12,t+.08);gain.gain.exponentialRampToValueAtTime(.0001,t+.43);src.connect(filter);filter.connect(gain);gain.connect(ctx.destination);src.start(t);src.stop(t+.44);playChime(ctx,legendary)}catch(e){}}
let musicManifest=null,lastTrack='';
async function randomTrack(){if(!musicManifest){const data=window.BloodChaosMusicPack?await window.BloodChaosMusicPack.loadManifest():await (async()=>{const response=await fetch(new URL('music/manifest.json',document.baseURI).href,{cache:'force-cache'});if(!response.ok)throw new Error('Музыкальная библиотека недоступна');return response.json()})();musicManifest=Array.isArray(data)?data.filter(x=>typeof x==='string'&&/\.(mp3|m4a)$/i.test(x)):[]}if(!musicManifest.length)throw new Error('В библиотеке нет треков');const pool=musicManifest.filter(x=>x!==lastTrack),track=pool[Math.floor(Math.random()*pool.length)]||musicManifest[0];lastTrack=track;return track}
window.addEventListener('bc:music-pack-updated',()=>{musicManifest=null;lastTrack=''});
const winterRewards=[
 {type:'meme',rarity:'common',weight:70,icon:'🎁',text:'ОБЫЧНЫЙ ПОДАРОК: '+jokes[0]},
 {type:'track',rarity:'rare',weight:20,icon:'🎵',text:'РЕДКИЙ МУЗЫКАЛЬНЫЙ ДРОП!'},
 {type:'cosmetic',rarity:'epic',weight:7,icon:'💠',text:'ЭПИЧЕСКАЯ НАХОДКА: ЛЕДЯНАЯ ЭМБЛЕМА'},
 {type:'track',rarity:'legendary',weight:2.5,icon:'👑🎵',text:'ЛЕГЕНДАРНЫЙ ЗОЛОТОЙ ДРОП!'},
 {type:'cosmetic',rarity:'mythic',weight:.5,icon:'🌌',text:'МИФИЧЕСКАЯ НАХОДКА: СЕРДЦЕ ЗИМЫ'}
];
function pickReward(){let n=Math.random()*100;for(const reward of winterRewards){if(n<reward.weight)return{...reward};n-=reward.weight}return{...winterRewards[0]}}
function openGiftAuthGate(context='gift'){
 const modal=document.createElement('div');modal.className='bc-ny-modal';modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');modal.setAttribute('aria-label','Вход для получения подарка');
 modal.innerHTML='<div class="bc-ny-card bc-ny-auth-card"><div class="bc-ny-globe-wrap"><img class="bc-ny-snow-globe" src="assets/bcoin/snow-globe.svg" alt="Новогодний подарок"></div><small>НОВОГОДНЕЕ ЧУДО · BLOODCHAOS</small><b class="bc-ny-result">ПОДАРОК ЖДЁТ СВОЕГО КОМАНДИРА</b><span class="bc-ny-weight">Чтобы получить и сохранить награду, сначала войди в аккаунт или зарегистрируйся. Подарки привязываются к аккаунту командира.</span><button type="button" class="bc-ny-auth-register">ЗАРЕГИСТРИРОВАТЬСЯ</button><button type="button" class="bc-ny-auth-login">УЖЕ ЕСТЬ АККАУНТ · ВОЙТИ</button><button type="button" class="bc-ny-auth-close">ПОЗЖЕ</button></div>';
 const resultTitle=modal.querySelector('.bc-ny-result'),resultText=modal.querySelector('.bc-ny-weight');
 if(context==='contest'){
  modal.setAttribute('aria-label','Регистрация для участия в новогоднем конкурсе');
  resultTitle.textContent='УЧАСТИЕ ТОЛЬКО ДЛЯ ЗАРЕГИСТРИРОВАННЫХ';
  resultText.textContent='Чтобы участвовать в новогоднем конкурсе и претендовать на один из пяти подарков, сначала зарегистрируй аккаунт. Уже есть аккаунт? Просто войди. После входа вернись к конкурсу — он будет доступен.';
 }else if(context==='album'||context==='collection'){
  modal.setAttribute('aria-label','Вход для сохранения зимней коллекции');
  resultTitle.textContent='ЗИМНЯЯ КОЛЛЕКЦИЯ ЖДЁТ ТЕБЯ';
  resultText.textContent='Гостям доступны все праздничные активности и просмотр коллекции. Войди или зарегистрируйся, чтобы сохранять личные находки, прогресс и награды.';
 }
 root.appendChild(modal);
 const goOnline=(register)=>{
  modal.remove();
  const tab=document.querySelector('.tab[data-tab="online"]');
  if(tab)tab.click();
  window.setTimeout(()=>{
   const email=document.getElementById('authEmail'),password=document.getElementById('authPassword'),username=document.getElementById('authUsername'),status=document.getElementById('authStatus');
   if(status)status.textContent=register?'Для регистрации заполни email, пароль и игровой ник, затем нажми «РЕГИСТРАЦИЯ».':'Введи email и пароль, затем нажми «ВОЙТИ».';
   if(email)email.focus();
   if(register&&username)username.setAttribute('aria-label','Игровой ник для регистрации');
   if(!register&&password)password.setAttribute('autocomplete','current-password');
  },220);
 };
 modal.querySelector('.bc-ny-auth-register').addEventListener('click',()=>goOnline(true));
 modal.querySelector('.bc-ny-auth-login').addEventListener('click',()=>goOnline(false));
 modal.querySelector('.bc-ny-auth-close').addEventListener('click',()=>modal.remove());
 modal.addEventListener('click',event=>{if(event.target===modal)modal.remove()});
}
window.BCOpenWinterAuthGate=openGiftAuthGate;
function makeGiftRequestId(){
 const c=window.crypto||null;
 if(c&&typeof c.randomUUID==='function')return c.randomUUID();
 const bytes=new Uint8Array(16);
 if(c&&typeof c.getRandomValues==='function')c.getRandomValues(bytes);
 else for(let i=0;i<16;i++)bytes[i]=Math.floor(Math.random()*256);
 bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
 return [...bytes].map((b,i)=>([4,6,8,10].includes(i)?'-':'')+b.toString(16).padStart(2,'0')).join('');
}
function getPendingGiftRequestId(userId){
 const key='bc_winter_wonder_pending_claim:'+String(userId);
 try{const saved=localStorage.getItem(key);if(saved&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(saved))return saved}catch(e){}
 const id=makeGiftRequestId();
 try{localStorage.setItem(key,id)}catch(e){}
 return id;
}
function clearPendingGiftRequestId(userId,id){
 const key='bc_winter_wonder_pending_claim:'+String(userId);
 try{if(localStorage.getItem(key)===id)localStorage.removeItem(key)}catch(e){}
}
function requestGiftClaim(requestId){
 const api=window.BloodChaosWinterWonderAPI;
 const network=window.BloodChaosWinterGiftNetworkAPI;
 if(!network?.action&&!api?.action)return Promise.reject(new Error('Праздничный сервер ещё не подключён.'));
 return new Promise((resolve,reject)=>{
  let settled=false;
  const timer=setTimeout(()=>{if(!settled){settled=true;reject(new Error('Сервер долго не отвечает. Запрос сохранён — нажми «Повторить проверку».'))}},15000);
  Promise.resolve().then(()=>network?.action?network.action('claim',requestId):api.action('claim',requestId)).then(result=>{
   if(settled)return;settled=true;clearTimeout(timer);resolve(result);
  },error=>{
   if(settled)return;settled=true;clearTimeout(timer);reject(error);
  });
 });
}
async function openGift(ctx,eventId=null){
 const auth=window.BloodChaosAuth;
 if(!auth?.isAuthenticated||!auth?.userId){openGiftAuthGate();return}
 const claimUserId=String(auth.userId);
 const modal=document.createElement('div');modal.className='bc-ny-modal';
 modal.innerHTML='<div class="bc-ny-card bc-ny-card-opening"><div class="bc-ny-globe-wrap"><div class="bc-ny-globe-aura"></div><img class="bc-ny-snow-globe" src="assets/bcoin/snow-globe.svg" alt="Снежный шар BLOODCHAOS"><div class="bc-ny-globe-snow" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div></div><small>НОВОГОДНЕЕ ЧУДО · BLOODCHAOS</small><b class="bc-ny-result">ВНУТРИ ШАРА ЧТО-ТО ПРОСЫПАЕТСЯ…</b><span class="bc-ny-weight">СНЕГ ЗАКРУЖИЛСЯ · ГОТОВИМ ПОДАРОК</span><button type="button" disabled>ОТКРЫВАЕМ…</button></div>';
 root.appendChild(modal);
 const card=modal.querySelector('.bc-ny-card'),globe=modal.querySelector('.bc-ny-snow-globe'),timer=modal.querySelector('.bc-ny-weight'),button=modal.querySelector('button');
 if(!eventId){
  await wait(650);card.classList.add('bc-ny-card-shaking');timer.textContent='МАГИЯ НАБИРАЕТ СИЛУ…';
  await wait(850);globe.classList.add('bc-ny-globe-bright');timer.textContent='ЕЩЁ ОДНО МГНОВЕНИЕ…';
  await wait(700);
 }else{
  timer.textContent='ПОДАРОК ПОДТВЕРЖДАЕТСЯ · ГОТОВИМ КАЗИНО…';
 }
 let serverReward=null,requestId=null,boxCode=null;
 try{
  if(String(window.BloodChaosAuth?.userId||'')!==claimUserId){modal.remove();openGiftAuthGate();return}
  requestId=eventId||getPendingGiftRequestId(claimUserId);
  const response=await requestGiftClaim(requestId);
  if(response?.error)throw response.error;
  serverReward=response?.data;
  if(!serverReward?.claimed)throw new Error('Сервер не подтвердил награду.');
  if(String(window.BloodChaosAuth?.userId||'')!==claimUserId)throw new Error('Аккаунт изменился во время получения подарка. Вернись в исходный аккаунт и повтори проверку.');
  clearPendingGiftRequestId(claimUserId,requestId);
  window.dispatchEvent(new CustomEvent('bc:game-event',{detail:{type:'winter_gift_claimed',label:String(serverReward.title||'Новогодний подарок')}}));window.dispatchEvent(new Event('bc:coins-updated'));
 }catch(error){
  const authNow=window.BloodChaosAuth;
  const errorText=String(error?.message||error||'').toLowerCase();
  if(!authNow?.isAuthenticated||String(authNow.userId||'')!==claimUserId||/jwt|auth session|not authenticated|войд[ие]|аккаунт|unauthori[sz]ed|invalid token/.test(errorText)){
   modal.remove();openGiftAuthGate();return;
  }
  timer.textContent='НЕ УДАЛОСЬ ПОДТВЕРДИТЬ ПОДАРОК';
  button.disabled=false;button.textContent='ПОВТОРИТЬ ПРОВЕРКУ';
  button.onclick=async()=>{
   button.disabled=true;button.textContent='ПРОВЕРЯЮ…';
   try{
    if(String(window.BloodChaosAuth?.userId||'')!==claimUserId)throw new Error('Сменился аккаунт. Вернись в исходный аккаунт для проверки подарка.');
    const retry=await requestGiftClaim(requestId);
    if(retry?.error)throw retry.error;
    const confirmed=retry?.data;
    if(!confirmed?.claimed)throw new Error('Сервер пока не подтвердил награду.');
    if(String(window.BloodChaosAuth?.userId||'')!==claimUserId)throw new Error('Аккаунт изменился во время проверки подарка.');
    clearPendingGiftRequestId(claimUserId,requestId);
    window.dispatchEvent(new CustomEvent('bc:game-event',{detail:{type:'winter_gift_claimed',label:String(confirmed.title||'Новогодний подарок')}}));window.dispatchEvent(new Event('bc:coins-updated'));
    const amount=Math.max(0,Number(confirmed.bcoin)||0);
    modal.querySelector('.bc-ny-result').textContent=(confirmed.title||'Новогодний подарок')+' · +'+amount+' BCOIN'+(confirmed.boxId?' · 📦 '+(confirmed.boxTitle||confirmed.boxId):'');
    toast('❄️ Подарок подтверждён. Награда сохранена в аккаунте.');
    if(window.BloodChaosWinterCompletionRefresh)window.BloodChaosWinterCompletionRefresh();
    const openConfirmedCasino=async()=>{
     button.disabled=true;button.textContent='ОТКРЫВАЕМ КАЗИНО…';
     timer.textContent='ПОДАРОК ПОДТВЕРЖДЁН · ВОССТАНАВЛИВАЕМ ИГРОВОЙ РАУНД…';
     try{
      if(typeof window.BCOpenWinterGiftCasino!=='function')throw new Error('Казино ещё загружается. Нажми повторить.');
      await window.BCOpenWinterGiftCasino(eventId);
      modal.remove();
     }catch(casinoError){
      timer.textContent=casinoError?.message||'ПОДАРОК СОХРАНЁН · НЕ УДАЛОСЬ ОТКРЫТЬ КАЗИНО';
      button.disabled=false;button.textContent='ПОВТОРИТЬ ОТКРЫТИЕ КАЗИНО';
      button.onclick=openConfirmedCasino;
      console.warn('[WINTER WONDER] Casino recovery failed:',casinoError);
     }
    };
    if(eventId&&amount>0)await openConfirmedCasino();
    else{
     timer.textContent='ПОДАРОК ПОДТВЕРЖДЁН СЕРВЕРОМ';
     button.disabled=false;button.textContent='ЗАКРЫТЬ';
     button.onclick=()=>modal.remove();
    }
   }catch(retryError){
    const retryAuth=window.BloodChaosAuth;
    const retryText=String(retryError?.message||retryError||'').toLowerCase();
    if(!retryAuth?.isAuthenticated||String(retryAuth.userId||'')!==claimUserId||/jwt|auth session|not authenticated|войд[ие]|аккаунт|unauthori[sz]ed|invalid token/.test(retryText)){
     modal.remove();openGiftAuthGate();return;
    }
    timer.textContent='ПРОВЕРКА ПОКА НЕ ПРОШЛА · НАГРАДА НЕ ПОТЕРЯНА';
    button.disabled=false;button.textContent='ПОВТОРИТЬ ПРОВЕРКУ';
    console.warn('[WINTER WONDER] Gift retry failed:',retryError);
   }
  };
  console.warn('[WINTER WONDER]',error);return;
 }
 boxCode=serverReward.boxId||null;
 const rarity=serverReward.rarity;
 const amount=Math.max(0,Number(serverReward.bcoin)||0);
 const reward={rarity,type:'coins',
  icon:({common:'🎁',rare:'❄️',epic:'💎',legendary:'👑',mythic:'🌌',none:'🧊'}[rarity]||'🎁'),
  text:(serverReward.title||'Зимний подарок')+(amount>0?' · +'+amount+' BCOIN':' · БЕЗ BCOIN'),bcoin:amount};
 if(boxCode)reward.boxCode=boxCode;
 playOpenSound(ctx,reward.rarity);
 card.classList.remove('bc-ny-card-opening','bc-ny-card-shaking');card.classList.add('bc-ny-card-reveal');
 const globeWrap=modal.querySelector('.bc-ny-globe-wrap');globeWrap.classList.add('bc-ny-globe-burst');
 globeWrap.insertAdjacentHTML('beforeend','<div class="bc-ny-globe-reward">'+reward.icon+'</div>');
 modal.querySelector('.bc-ny-result').textContent=reward.text+(boxCode?' · 📦 '+(serverReward.boxTitle||boxCode):'');
 card.classList.toggle('bc-ny-card-rare',reward.rarity==='rare');
 card.classList.toggle('bc-ny-card-legendary',reward.rarity==='legendary'||reward.rarity==='mythic');
 card.classList.toggle('bc-ny-card-epic',reward.rarity==='epic');
 timer.textContent=({common:'🎁 50 BCOIN · 20%',rare:'❄️ 100 BCOIN · 25%',epic:'💎 200 BCOIN · 10%',legendary:'👑 300 BCOIN · 5%',mythic:'🌌 777 BCOIN · 10%',none:'🧊 БЕЗ BCOIN · 30%'}[reward.rarity]||'НОВОГОДНИЙ ПОДАРОК');
 if(eventId&&reward.bcoin>0){
  button.disabled=true;button.textContent='ПЕРЕХОДИМ В КАЗИНО…';
  timer.textContent='НАГРАДА ПОДТВЕРЖДЕНА · ОТКРЫВАЕМ КАЗИНО';
  const launchCasino=async()=>{
   button.disabled=true;button.textContent='ОТКРЫВАЕМ КАЗИНО…';
   try{
    if(typeof window.BCOpenWinterGiftCasino!=='function')throw new Error('Казино ещё загружается.');
    await window.BCOpenWinterGiftCasino(eventId);
    modal.remove();
   }catch(err){
    timer.textContent=err?.message||'НЕ УДАЛОСЬ ОТКРЫТЬ КАЗИНО';
    button.disabled=false;button.textContent='ПОВТОРИТЬ ОТКРЫТИЕ КАЗИНО';
    button.onclick=launchCasino;
   }
  };
  await launchCasino();
  return;
 }
 button.disabled=false;button.textContent='ЗАКРЫТЬ ПОДАРОК';
 button.onclick=()=>{modal.remove();toast(reward.bcoin>0?'❄️ Получено '+reward.bcoin+' BCoin! Награда сохранена в аккаунте.':'🧊 В этот раз подарок без BCoin. Следующий дроп уже скоро!');if(window.BloodChaosWinterCompletionRefresh)window.BloodChaosWinterCompletionRefresh();};
 if(eventId&&reward.bcoin<=0){
  const note=document.createElement('p');note.className='bc-ny-weight';note.textContent='В этом подарке не выпал BCoin, поэтому ставка для казино отсутствует. Лови следующий общий подарок.';card.append(note);
 }
 modal.addEventListener('click',e=>{if(e.target===modal&&!button.disabled)modal.remove()});
}
window.BCOpenWinterGift=(ctx,eventId)=>openGift(ctx,eventId);
window.BCPrepareWinterEventSound=prepareOpenSound;
let winterGiftMusicStartTimer=null,winterGiftMusicStopTimer=null,winterGiftMusicResolve=null,winterGiftMusicTrack='Zvenit_yanvarskaya_vyuga_remix.mp3';
window.BCStopWinterEventMusic=()=>{
 if(winterGiftMusicStartTimer){clearTimeout(winterGiftMusicStartTimer);winterGiftMusicStartTimer=null}
 if(winterGiftMusicStopTimer){clearTimeout(winterGiftMusicStopTimer);winterGiftMusicStopTimer=null}
 if(winterGiftMusicResolve){winterGiftMusicResolve(false);winterGiftMusicResolve=null}
 try{
  if(typeof window.BloodChaosStopGiftTrack==='function')window.BloodChaosStopGiftTrack(winterGiftMusicTrack);
  document.querySelectorAll('audio').forEach(audio=>{
   const source=String(audio.currentSrc||audio.src||'');
   if(source.includes(winterGiftMusicTrack)){audio.pause();try{audio.currentTime=0}catch(e){}}
  });
 }catch(error){console.warn('[WINTER WONDER] Could not stop wagon music',error)}
};
window.BCPlayWinterEventMusic=()=>{
 window.BCStopWinterEventMusic();
 prepareOpenSound();
 if(typeof window.BloodChaosPlayGiftTrack!=='function')return Promise.resolve(false);
 return new Promise(resolve=>{
  winterGiftMusicResolve=resolve;
  winterGiftMusicStartTimer=setTimeout(async()=>{
   winterGiftMusicStartTimer=null;winterGiftMusicResolve=null;
   try{
    const started=await window.BloodChaosPlayGiftTrack(winterGiftMusicTrack);
    if(started)winterGiftMusicStopTimer=setTimeout(()=>window.BCStopWinterEventMusic(),30_000);
    resolve(started);
   }catch(error){console.warn('[WINTER WONDER] Wagon music unavailable',error);resolve(false)}
  },10_000);
 });
};
let visitorActive=false;
const DROP_MIN_MS=60_000;
const DROP_MAX_MS=180_000;
const GIFT_PICKUP_MS=8_000;
function scheduleNextDrop(delay=DROP_MIN_MS+Math.random()*(DROP_MAX_MS-DROP_MIN_MS)){
 setTimeout(()=>{
  if(document.hidden){scheduleNextDrop(20_000);return}
  const roll=Math.random();makeGift(roll<.44?'santa':roll<.88?'maiden':'courier');
 },delay);
}
function makeGift(visitor){if(visitorActive)return;
 visitorActive=true;
 const x=7+Math.random()*82,node=document.createElement('div');
 node.className='bc-ny-faller bc-ny-santa bc-ny-santa-falling';
 node.style.left=x+'vw';
 const look=visitor==='santa'?weighted(santaLooks):visitor==='maiden'?{face:'❄️👸🏻',line:'СНЕГУРОЧКА С ПОДАРКОМ!'}:{face:'🧥🌙',line:'ТАЙНЫЙ ЗИМНИЙ КУРЬЕР!'};
 node.innerHTML='<span>'+look.face+' 🎁</span><small>'+look.line+'</small>';
 root.appendChild(node);
 node.addEventListener('animationend',()=>{
  if(!node.isConnected)return;
  node.className='bc-ny-faller bc-ny-gift bc-ny-gift-landed'+(visitor==='maiden'?' bc-ny-gift-snow':visitor==='courier'?' bc-ny-gift-mythic':'');
  node.innerHTML='<span>🎁</span><small>ПОДАРОК · НАЖМИ БЫСТРЕЕ!</small>';
  node.setAttribute('role','button');node.setAttribute('aria-label','Открыть новогодний подарок');node.tabIndex=0;
  let opened=false;
  const open=()=>{
   if(opened||!node.isConnected)return;
   opened=true;node.remove();visitorActive=false;
   const ctx=prepareOpenSound();playCharacterTheme(ctx,visitor);openGift(ctx);scheduleNextDrop();
  };
  node.addEventListener('click',open);
  node.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open()}});
  setTimeout(()=>{
   if(node.isConnected){node.remove();visitorActive=false;scheduleNextDrop()}
  },GIFT_PICKUP_MS);
 },{once:true});
}
function openGuestAlbumPreview(){
 const panel=document.createElement('div');panel.className='bc-ny-modal';
 const card=document.createElement('section');card.className='bc-ny-card bc-ny-album-card';
 const all=[['🌌','Северное сияние'],['💎','Ледяной кристалл'],['🎅','Мешок Санты'],['👑','Снежная королева'],['✨','Золотой час'],['🌙','Полночь'],['🍬','Мятный сюрприз'],['🦌','Олений след'],['⭐','Рождественская звезда'],['❤️','Сердце зимы']];
 card.append(Object.assign(document.createElement('small'),{textContent:'WINTER WONDER 2.2 · ГОСТЕВОЙ РЕЖИМ'}));
 card.append(Object.assign(document.createElement('h3'),{textContent:'АЛЬБОМ НАХОДОК'}));
 card.append(Object.assign(document.createElement('b'),{textContent:'10 праздничных коробок доступны для просмотра'}));
 const grid=document.createElement('div');grid.className='bc-ny-box-grid';
 all.forEach(([icon,name])=>{const tile=document.createElement('div');tile.className='bc-ny-box-tile is-locked';const mark=document.createElement('span');mark.textContent=icon;const title=document.createElement('b');title.textContent='Коробка «'+name+'»';const note=document.createElement('small');note.textContent='ЛИЧНАЯ НАХОДКА ПОСЛЕ ВХОДА';tile.append(mark,title,note);grid.append(tile)});
 card.append(grid);
 const note=document.createElement('p');note.textContent='Лови подарки, встречай персонажей, слушай музыку и смотри праздничные активности без аккаунта. История находок и личная коллекция сохраняются после входа.';
 card.append(note);
 const register=document.createElement('button');register.textContent='ЗАРЕГИСТРИРОВАТЬСЯ';register.addEventListener('click',()=>{panel.remove();openGiftAuthGate('album')});
 const login=document.createElement('button');login.textContent='УЖЕ ЕСТЬ АККАУНТ · ВОЙТИ';login.addEventListener('click',()=>{panel.remove();openGiftAuthGate('album')});
 const close=document.createElement('button');close.textContent='ЗАКРЫТЬ';close.addEventListener('click',()=>panel.remove());
 card.append(register,login,close);panel.append(card);root.append(panel);
}
const albumButton=document.createElement('button');
albumButton.type='button';albumButton.className='bc-ny-album-button';albumButton.textContent='❄️ АЛЬБОМ НАХОДОК';albumButton.setAttribute('aria-label','Открыть альбом новогодних находок и коллекцию из десяти коробок');
albumButton.addEventListener('click',async()=>{
 if(!window.BloodChaosAuth?.isAuthenticated||!window.BloodChaosAuth?.userId){openGuestAlbumPreview();return}
 try{
  const result=await window.BloodChaosWinterWonderAPI.action('load');
  if(result?.error)throw result.error;
  const data=result?.data||{},items=Array.isArray(data.album)?data.album:[];
  try{const collection=await window.BloodChaosWinterCollectionAPI.action('load');const c=collection?.data||{};data.boxes=(Array.isArray(c.boxes)?c.boxes:[]).map(x=>({id:x.code}));data.boxCount=Number(c.uniqueBoxes||0);const ev=Array.isArray(c.events)?c.events:[];data.activeEvent=ev.find(x=>x.active)||null;data.nextEvent=ev.find(x=>!x.active)||null;}catch(e){}
  const panel=document.createElement('div');panel.className='bc-ny-modal';
  const safe=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const rows=items.length?items.map(x=>'<li><b>'+safe(String(x.rarity||'').toUpperCase())+'</b> · '+safe(x.title||'Награда')+' · +'+Number(x.bcoin||0)+' BCoin'+(x.boxId?' · 📦 '+safe(x.boxId):'')+'</li>').join(''):'<li>Пока нет найденных подарков. Поймай первый!</li>';
  const allBoxes=[['aurora','Коробка «Северное сияние»','🌌'],['frost','Коробка «Ледяной кристалл»','💎'],['santa','Коробка «Мешок Санты»','🎅'],['snow_maiden','Коробка «Снежная королева»','👑'],['golden','Коробка «Золотой час»','✨'],['midnight','Коробка «Полночь»','🌙'],['candy','Коробка «Мятный сюрприз»','🍬'],['reindeer','Коробка «Олений след»','🦌'],['star','Коробка «Рождественская звезда»','⭐'],['heart','Коробка «Сердце зимы»','❤️']];
  const owned=new Set((Array.isArray(data.boxes)?data.boxes:[]).map(x=>x.id));
  const boxTiles=allBoxes.map(([id,title,icon],i)=>'<div class="bc-ny-box-tile '+(owned.has(id)?'is-found':'is-locked')+'"><span>'+(owned.has(id)?icon:'🔒')+'</span><b>'+(owned.has(id)?title:'СЕКРЕТНАЯ КОРОБКА '+(i+1))+'</b><small>'+(owned.has(id)?'НАЙДЕНА':'ЕЩЁ НЕ НАЙДЕНА')+'</small></div>').join('');
  const event=data.activeEvent?('АКТИВНО: '+safe(data.activeEvent.title)+' · БОНУС +'+Number(data.activeEvent.bonus||0)+' BCOIN · ДО '+new Date(data.activeEvent.endsAt).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit',timeZone:'UTC'})+' UTC'):data.nextEvent?('СЛЕДУЮЩЕЕ: '+safe(data.nextEvent.title)+' · '+new Date(data.nextEvent.startsAt).toLocaleString('ru-RU',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',timeZone:'UTC'})+' UTC'):'Праздничное расписание завершено';
  panel.innerHTML='<div class="bc-ny-card bc-ny-album-card"><small>WINTER WONDER 2.0</small><h3>АЛЬБОМ КОМАНДИРА</h3><b>Находок: '+Number(data.totalClaims||0)+' · Баланс: '+Number(data.balance||0)+' BCoin</b><div class="bc-ny-event-banner">❄️ '+event+'</div><h4>КОЛЛЕКЦИЯ КОРОБОК · '+Number(data.boxCount||0)+' / 10</h4><div class="bc-ny-box-grid">'+boxTiles+'</div><h4>ИСТОРИЯ ПОДАРКОВ</h4><ul>'+rows+'</ul><button type="button">ЗАКРЫТЬ</button></div>';
  panel.querySelector('button').addEventListener('click',()=>panel.remove());root.appendChild(panel);
 }catch(e){
  if(!window.BloodChaosAuth?.isAuthenticated||!window.BloodChaosAuth?.userId||/jwt|auth session|not authenticated|unauthori[sz]ed|invalid token/i.test(String(e?.message||e))){openGiftAuthGate('album');return}
  toast('Альбом временно не загрузился. Повтори попытку позже.');
 }
});
const winterTools=(()=>{
 let node=document.getElementById('bcWinterTools');
 if(!node){
  node=document.createElement('div');node.id='bcWinterTools';node.className='bc-winter-tools';node.setAttribute('aria-label','Зимняя коллекция и находки');
  const hero=document.querySelector('.hero');
  if(hero?.parentNode)hero.parentNode.insertBefore(node,hero.nextSibling);else root.appendChild(node);
 }
 return node;
})();
winterTools.appendChild(albumButton);
// Gift appearances are driven by the shared server event, never by per-device random timers.
})();
// Retry recovery resumes the same server-side winter casino round after a confirmed claim.

// Shared winter gift music: 10-second intro delay, 30 seconds of playback.

// Publish marker: shared gift interval is two minutes; delayed music is 10s + 30s.
