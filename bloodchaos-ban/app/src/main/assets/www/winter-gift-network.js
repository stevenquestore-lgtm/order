(()=>{'use strict';
if(window.__BC_WINTER_GIFT_NETWORK__)return;window.__BC_WINTER_GIFT_NETWORK__=true;
const api=()=>window.BloodChaosWinterGiftNetworkAPI;
const layer=document.createElement('div');layer.id='bcWinterGiftNetworkLayer';layer.setAttribute('aria-live','polite');document.body.appendChild(layer);
const money=n=>new Intl.NumberFormat('ru-RU').format(Math.max(0,Number(n)||0));
const uuid=()=>window.crypto?.randomUUID?.()||'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=Math.random()*16|0;return(c==='x'?r:(r&3|8)).toString(16)});
const seen=new Set(),pendingCasinoSeen=new Set();let active=false,polling=false,lastEvent=null,casinoBusy=false;
function node(tag,cls,txt){const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n}
function showNetworkDrop(event){
 if(active||!event?.id||seen.has(event.id))return;
 const ends=Date.parse(event.endsAt);if(!Number.isFinite(ends)||ends<=Date.now())return;
 seen.add(event.id);active=true;lastEvent=event;
 const scene=node('section','bc-winter-network-scene');
 scene.innerHTML=`<div class="bc-winter-aurora" aria-hidden="true"><i></i><i></i><i></i></div><div class="bc-winter-stars" aria-hidden="true"></div><div class="bc-winter-network-top"><span>WINTER WONDER · LIVE DROP</span><b>ОБЩИЙ ПОДАРОК ДЛЯ ВСЕХ КОМАНДИРОВ</b></div><div class="bc-winter-scene-caption"><span>СЕВЕРНЫЙ ЭКСПРЕСС</span><b>ЗИМНЯЯ СКАЗКА НАЧИНАЕТСЯ</b></div><div class="bc-winter-globe-shell"><div class="bc-winter-globe"><div class="bc-winter-globe-sky"></div><div class="bc-winter-globe-moon"></div><div class="bc-winter-globe-mountains"></div><div class="bc-winter-globe-village"><i class="bc-house house-one"></i><i class="bc-house house-two"></i><i class="bc-house house-three"></i></div><div class="bc-winter-globe-pines"><i></i><i></i><i></i><i></i><i></i></div><div class="bc-winter-globe-ground"></div><div class="bc-winter-globe-rail"></div><div class="bc-winter-wagon"><span class="bc-winter-wagon-engine"><i></i><b></b></span><span class="bc-winter-wagon-cargo"><i>🎁</i><i>🎁</i></span><small>WINTER EXPRESS</small></div><div class="bc-winter-globe-snow snow-back"></div><div class="bc-winter-globe-snow snow-front"></div><div class="bc-winter-globe-glint"></div></div><div class="bc-winter-globe-neck"></div><div class="bc-winter-globe-base"><b>BLOODCHAOS</b><small>WINTER EXPRESS · 2026</small><span></span></div></div><div class="bc-winter-drop-hint">СЛЕДИ ЗА ПОЕЗДОМ · ПОДАРОК УЖЕ В ПУТИ</div>`;
 layer.replaceChildren(scene);
 const hint=scene.querySelector('.bc-winter-drop-hint');
 const wagon=scene.querySelector('.bc-winter-wagon');
 let giftVisible=false;
 const playMusic=()=>{if(!giftVisible)return;return window.BCPlayWinterEventMusic?.().then(ok=>{if(!ok)hint.textContent='НАЖМИ НА ВАГОН, ЧТОБЫ ВКЛЮЧИТЬ МУЗЫКУ'})};
 wagon.addEventListener('click',playMusic,{once:true});
 const giftDelay=3400;
 const dropTimer=setTimeout(()=>{
  if(!scene.isConnected)return;
  const gift=node('button','bc-winter-falling-gift','🎁');gift.type='button';gift.setAttribute('aria-label','Поймать общий новогодний подарок');
  scene.append(gift);
  giftVisible=true;
  playMusic();
  const decline=node('button','bc-winter-decline','ОТКАЗАТЬСЯ ОТ ПОДАРКА');
  decline.type='button';decline.addEventListener('click',()=>{
   window.BCStopWinterEventMusic?.();
   scene.classList.add('is-leaving');
   setTimeout(()=>{scene.remove();active=false},450);
  });
  scene.append(decline);
  gift.addEventListener('animationend',()=>{
   if(!gift.isConnected)return;
   gift.classList.remove('is-falling');gift.classList.add('is-landed');gift.innerHTML='<span>🎁</span><small>ПОЙМАТЬ ПОДАРОК</small>';
   hint.textContent='ПОДАРОК УПАЛ! НАЖМИ, ЧТОБЫ ЗАБРАТЬ СВОЙ БОНУС';
  },{once:true});
  gift.classList.add('is-falling');
  let caught=false;
  const catchGift=()=>{window.BCStopWinterEventMusic?.();
   if(caught||!gift.isConnected)return;caught=true;gift.disabled=true;gift.classList.add('is-caught');
   hint.textContent='ПОДАРОК ЗАКРЕПЛЯЕТСЯ ЗА ТВОИМ АККАУНТОМ…';
   const ctx=window.BCPrepareWinterEventSound?.()||null;
   Promise.resolve(window.BCOpenWinterGift?.(ctx,event.id)).finally(()=>{scene.remove();active=false});
  };
  gift.addEventListener('click',catchGift);
  gift.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();catchGift()}});
 },giftDelay);
 const lifetime=Math.max(1000,ends-Date.now());
 setTimeout(()=>{if(scene.isConnected){clearTimeout(dropTimer);window.BCStopWinterEventMusic?.();scene.classList.add('is-leaving');setTimeout(()=>scene.remove(),500)}active=false},lifetime);
}
// Do not poll or start the shared gift scene until the boot screen is gone and the commander is authenticated.
function appReadyForWinter(){
 return !document.hidden&&!!document.body&&!document.body.classList.contains('app-booting')&&!document.getElementById('bootScreen')&&!!window.BloodChaosAuth?.isAuthenticated;
}
async function poll(){
 if(polling||!appReadyForWinter()||!api()?.action)return;polling=true;
 try{
  const r=await api().action('sync');if(r?.error)throw r.error;
  const pending=r?.data?.pendingCasino;
  if(pending?.id&&!pendingCasinoSeen.has(pending.id)&&typeof window.BCOpenWinterGiftCasino==='function'){
   pendingCasinoSeen.add(pending.id);
   try{await window.BCOpenWinterGiftCasino(pending.id)}
   catch(error){pendingCasinoSeen.delete(pending.id);console.warn('[WINTER NETWORK] Pending casino recovery failed:',error)}
  }
  const event=r?.data?.event;
  if(event?.id&&appReadyForWinter()&&!document.getElementById('bcWinterCasino'))showNetworkDrop(event)
 }
 catch(e){console.warn('[WINTER NETWORK] Sync failed:',e)}
 finally{polling=false}
}
function closeWinterScene(){
 window.BCStopWinterEventMusic?.();
 layer.replaceChildren();active=false;
}
const pollTimer=setInterval(poll,3500);
window.addEventListener('focus',poll);
window.addEventListener('bc:auth-state',e=>{if(e.detail?.authenticated)poll();else closeWinterScene()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll();else window.BCStopWinterEventMusic?.()});
poll();

function casinoPanel(){let panel=document.getElementById('bcWinterCasino');if(panel)panel.remove();panel=node('div','bc-winter-casino');panel.id='bcWinterCasino';document.body.append(panel);return panel}
window.BCOpenWinterGiftCasino=async eventId=>{
 if(casinoBusy)return;const network=api();if(!network?.action)throw new Error('Сеть зимнего казино недоступна.');
 casinoBusy=true;
 try{
  const result=await network.action('casino_start',eventId);if(result?.error)throw result.error;const run=result?.data;if(run&&!run.replayed)window.dispatchEvent(new Event('bc:coins-updated'));if(!run?.runId)throw new Error('Сервер не открыл раунд.');
  const panel=casinoPanel();
  let pendingRollRequestId=null;
  const render=()=>{
   panel.replaceChildren();const card=node('section','bc-winter-casino-card');
   card.append(node('small','bc-winter-casino-kicker','WINTER EXPRESS · RISK TABLE'));
   card.append(node('h2','','ЗИМНЕЕ КАЗИНО'));
   card.append(node('p','bc-winter-casino-rule','50% — пройти дальше и ×2 · 30% — сжечь банк · 20% — умножить банк на ×5'));
   card.append(node('div','bc-winter-casino-bank',money(run.bank)+' BC'));
   card.append(node('div','bc-winter-casino-round','РАУНД '+run.rounds+' · СТАВКА '+money(run.stake)+' BC'));
   const status=node('p','bc-winter-casino-status',run.status==='lost'?'БАНК СГОРЕЛ':run.status==='cashed_out'?'ВЫИГРЫШ УЖЕ ЗАБРАН':'МОЖНО ИДТИ ДАЛЬШЕ ИЛИ ЗАБРАТЬ БАНК');
   card.append(status);
   if(run.status!=='lost'&&run.status!=='cashed_out'){
    const roll=node('button','bc-winter-casino-roll','🎲 ИСПЫТАТЬ УДАЧУ');roll.type='button';roll.disabled=false;roll.addEventListener('click',async()=>{if(casinoBusy||run.status!=='open')return;roll.disabled=true;roll.textContent='КУБИКИ БРОШЕНЫ…';status.textContent='СЕРВЕР ПРОВЕРЯЕТ РЕЗУЛЬТАТ…';casinoBusy=true;try{const requestId=pendingRollRequestId||(pendingRollRequestId=uuid());const r=await network.action('casino_roll',null,requestId,run.runId);if(r?.error)throw r.error;pendingRollRequestId=null;const data=r?.data||{};run.bank=Number(data.bank??0);run.rounds=Number(data.rounds??(run.rounds+1));run.status=data.status||'open';status.textContent=data.result==='burn'?'💥 НЕУДАЧА · ВЕСЬ БАНК СГОРЕЛ':data.result==='x5'?'👑 ДЖЕКПОТ · БАНК УМНОЖЕН НА ×5':data.result==='x2'?'❄️ УСПЕХ · БАНК УДВОЕН ×2':'❄️ ПРОХОД УСПЕШЕН';setTimeout(render,500)}catch(e){status.textContent=e?.message||'Ошибка раунда · попробуй ещё раз';roll.disabled=false;roll.textContent='🎲 ПОВТОРИТЬ БРОСОК'}finally{casinoBusy=false}});
    card.append(roll);
    if(Number(run.bank)>0){const cash=node('button','bc-winter-casino-cash','ЗАБРАТЬ '+money(run.bank)+' BC');cash.type='button';cash.addEventListener('click',async()=>{if(casinoBusy||run.status!=='open')return;cash.disabled=true;cash.textContent='ЗАЧИСЛЯЕМ…';status.textContent='ЗАЧИСЛЯЕМ ВЫИГРЫШ…';casinoBusy=true;try{const r=await network.action('casino_cashout',null,null,run.runId);if(r?.error)throw r.error;run.status='cashed_out';run.bank=Number(r?.data?.paid??run.bank);window.dispatchEvent(new Event('bc:coins-updated'));status.textContent='ВЫИГРЫШ ЗАЧИСЛЕН НА БАЛАНС';cash.textContent='ГОТОВО';setTimeout(()=>panel.remove(),1200)}catch(e){status.textContent=e?.message||'Не удалось забрать банк';cash.disabled=false;cash.textContent='ПОВТОРИТЬ ВЫВОД'}finally{casinoBusy=false}});card.append(cash)}
   }else{card.append(node('b','bc-winter-casino-ended',run.status==='lost'?'30% · БАНК СГОРЕЛ':'ВЫИГРЫШ УЖЕ ЗАБРАН'))}
   const close=node('button','bc-winter-casino-close','ЗАКРЫТЬ');close.addEventListener('click',()=>panel.remove());card.append(close);panel.append(card);
  };render();return run;
 }finally{casinoBusy=false}
};
window.addEventListener('pagehide',()=>clearInterval(pollTimer));
})();
// Recover a previously confirmed gift before presenting another shared drop.

// Winter casino: a 50% pass now doubles the current bank.
