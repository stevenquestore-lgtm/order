(()=>{'use strict';
const $=id=>document.getElementById(id);
const launch=$('hikariDurakLaunch'),overlay=$('hikariDurakOverlay');
if(!launch||!overlay)return;
const cardHost=$('hikariDurakHand'),tableHost=$('hikariDurakTable'),message=$('hikariDurakMessage');
const suits=['♠','♥','♦','♣'],ranks=['6','7','8','9','10','J','Q','K','A'];
let sessionId='',game=null,busy=false,closed=false,voiceLastAt=0;
const key=()=> 'bc_hikari_durak_session_'+String(window.BloodChaosAuth?.userId||'guest');
const startRequestKey=()=>key()+'_start_request';
const uuid=()=>{try{return crypto.randomUUID()}catch(e){return 'durak-'+Date.now()+'-'+Math.random().toString(16).slice(2)}};
const cardInfo=id=>({suit:Math.floor(Number(id)/9),rank:Number(id)%9,label:ranks[Number(id)%9],symbol:suits[Math.floor(Number(id)/9)],red:[1,2].includes(Math.floor(Number(id)/9))});
const cardNode=(id,small=false)=>{const c=cardInfo(id),b=document.createElement('button');b.type='button';b.className='hd-card'+(c.red?' is-red':'')+(small?' is-small':'');b.dataset.card=id;b.setAttribute('aria-label',c.label+' '+c.symbol);b.innerHTML='<span class="hd-card-corner">'+c.label+'<br>'+c.symbol+'</span><span class="hd-card-center">'+c.symbol+'</span><span class="hd-card-bottom">'+c.label+'</span>';return b};
function speak(line){const now=Date.now();if(now-voiceLastAt<3500)return;voiceLastAt=now;try{window.HikariVoice?.speakSequence?.(line,$('petSpeech'),'excited')}catch(e){}}
const lines={
 start:['О, командир! Карты на стол. Только не говори потом, что я подглядывала.','Ну что, сыграем? Я сегодня в отличной форме. Почти как твой баланс BCoin после победы.'],
 attack:['Принимай подарочек! И не благодари.','Твой ход, командир. Посмотрим, что у тебя в рукаве.','Я бы на твоём месте подумала дважды… но ты же смелый.'],
 defend:['Ха! Эту атаку я переживу.','Красиво сыграно. Но рано праздновать!','Ого, вот это защита. Я запомнила.'],
 pickup:['Ладно-ладно, забираю. Но это ещё не конец!','Не самая приятная карта… зато у меня теперь больше вариантов.'],
 win:['Есть! Сегодня Хикари забирает победу. Не расстраивайся, реванш будет.','Победа! Я же говорила, что сегодня в форме.'],
 lose:['Командир, вот это партия! Ты меня переиграл. Забирай свои BCoin честно.','Ну всё, признаю поражение. Но только в этой партии!']
};
function sayFor(type){const a=lines[type]||[];if(a.length)speak(a[Math.floor(Math.random()*a.length)])}
function setStatus(text){const n=$('hikariDurakStatus');if(n)n.textContent=text}
function show(){overlay.classList.remove('hidden');document.body.classList.add('hikari-durak-open')}
function hide(){overlay.classList.add('hidden');document.body.classList.remove('hikari-durak-open')}
function setBusy(value){busy=!!value;overlay.classList.toggle('is-busy',busy);$('hikariDurakPickup').disabled=busy||game?.phase!=='player_defend';$('hikariDurakClose').disabled=busy}
function paint(){
 if(!game)return;
 $('hikariDurakAiCount').textContent=String(game.aiHandCount??0);
 $('hikariDurakDeckCount').textContent=String(game.deckCount??0);
 $('hikariDurakTrump').textContent=suits[Number(game.trumpSuit)||0];
 $('hikariDurakTurn').textContent=game.phase==='player_attack'?'ТВОЯ АТАКА':'ЗАЩИТА';
 $('hikariDurakHint').textContent=game.phase==='player_attack'?'Выбери карту, чтобы начать атаку.':'Побей карту старшей той же масти или козырем — либо забери её.';
 message.textContent=game.message||'Хикари ждёт твоего хода.';
 cardHost.replaceChildren();
 const canPlay=game.phase==='player_attack',canDefend=game.phase==='player_defend';
 (game.playerHand||[]).forEach(id=>{
  const card=cardNode(id);card.disabled=busy||(!canPlay&&!canDefend)||(canDefend&&!canBeat(id,game.table?.[0]?.attack,game.trumpSuit));
  card.addEventListener('click',()=>move(canPlay?'attack':'defend',{card:id}));
  cardHost.appendChild(card);
 });
 tableHost.replaceChildren();
 if(game.table?.length){const t=game.table[0];tableHost.appendChild(cardNode(t.attack,true));if(t.defense!==null&&t.defense!==undefined)tableHost.appendChild(cardNode(t.defense,true));else{const slot=document.createElement('div');slot.className='hd-open-slot';slot.textContent='АТАКА';tableHost.appendChild(slot)}}
 else{const empty=document.createElement('div');empty.className='hd-table-empty';empty.textContent='СТОЛ ОЖИДАЕТ ХОД';tableHost.appendChild(empty)}
 $('hikariDurakPickup').hidden=!canDefend;
 $('hikariDurakPickup').disabled=busy||!canDefend;
 $('hikariDurakPickup').textContent='ЗАБРАТЬ КАРТУ';
 $('hikariDurakMoveLabel').textContent=canPlay?'АТАКОВАТЬ':'ОТБИТЬСЯ';
}
function canBeat(card,attack,trump){if(attack===undefined||attack===null)return false;const a=cardInfo(attack),c=cardInfo(card);return(c.suit===a.suit&&c.rank>a.rank)||(c.suit===Number(trump)&&a.suit!==Number(trump))||(c.suit===Number(trump)&&a.suit===Number(trump)&&c.rank>a.rank)}
function finish(result){
 const win=result.winner==='player',reward=Number(result.reward_bc)||0;
 $('hikariDurakResultTitle').textContent=win?'ТЫ ПОБЕДИЛ!':'ХИКАРИ ПОБЕДИЛА';
 $('hikariDurakResultText').textContent=win?(reward>0?'Хикари признаёт поражение. Тебе начислено '+reward+' BCoin в общий кошелёк.':result.reward_reason==='daily_cap'?'Победа! Три награды на сегодня уже получены. Завтра Хикари снова приготовит призы.':'Победа! Сервер завершил партию, но она не прошла минимальную проверку длительности. Следующая победа сможет принести BCoin.'):'На этот раз Хикари оказалась хитрее. Сыграем ещё?';
 $('hikariDurakReward').textContent=reward>0?'+'+reward+' BC':'0 BC';
 $('hikariDurakResult').classList.remove('hidden');
 setStatus('ПАРТИЯ ЗАВЕРШЕНА');
 localStorage.removeItem(key());
 window.dispatchEvent(new Event('bc:coins-updated'));window.dispatchEvent(new Event('bc:commander-rating-updated'));
 sayFor(win?'win':'lose');
}
async function call(action,payload={},requestId=uuid()){
 const api=window.BloodChaosDurakAPI;if(!api?.action)throw new Error('Сервис игры ещё не подключён.');
 const response=await api.action(action,{...(payload||{}),...(sessionId?{session_id:sessionId}:{})},requestId);
 if(response?.error)throw new Error(response.error.message||'Не удалось связаться с сервером.');
 return response?.data||{};
}
async function move(action,payload){
 if(busy||!sessionId||!game)return;
 setBusy(true);setStatus('ХИКАРИ ДУМАЕТ…');
 try{
  const result=await call(action,payload);
  if(result.game)game=result.game;
  paint();
  if(action==='attack')sayFor('attack');else if(action==='defend')sayFor('defend');else sayFor('pickup');
  if(result.winner){finish(result);return}
  setStatus(game.phase==='player_attack'?'ТВОЙ ХОД':'ЗАЩИТА');
 }catch(error){
  message.textContent=error.message||'Связь прервалась. Сверяем ход с сервером…';
  try{const recovered=await call('load',{session_id:sessionId});if(recovered.game){game=recovered.game;paint();if(recovered.winner)finish(recovered);else setStatus('ПАРТИЯ СИНХРОНИЗИРОВАНА')}}catch(syncError){setStatus('НЕТ СВЯЗИ · ПАРТИЯ СОХРАНЕНА НА СЕРВЕРЕ')}
 }
 finally{setBusy(false);paint()}
}
async function start(){
 if(busy)return;
 if(!window.BloodChaosAuth?.isAuthenticated){show();$('hikariDurakLogin').classList.remove('hidden');setStatus('НУЖЕН АККАУНТ');return}
 show();$('hikariDurakLogin').classList.add('hidden');$('hikariDurakResult').classList.add('hidden');setBusy(true);setStatus('РАЗДАЁМ КАРТЫ…');
 try{
  let saved='';try{saved=localStorage.getItem(key())||''}catch(e){}
  let result=saved?await call('load',{session_id:saved}):null;
  if(result?.status==='completed'&&result.winner){sessionId=saved;finish(result);return}
  if(!result||result.status!=='active'||!result.game){
   let startId='';try{startId=localStorage.getItem(startRequestKey())||''}catch(e){}
   if(!startId){startId=uuid();try{localStorage.setItem(startRequestKey(),startId)}catch(e){}}
   result=await call('start',{},startId);
   try{localStorage.removeItem(startRequestKey())}catch(e){}
  }
  sessionId=result.session_id||saved;
  if(!sessionId)throw new Error('Сервер не создал игровую сессию.');
  game=result.game;
  try{localStorage.setItem(key(),sessionId)}catch(e){}
  paint();setStatus('ПАРТИЯ НАЧАЛАСЬ');sayFor('start');
 }catch(error){message.textContent=error.message||'Не удалось начать партию.';setStatus('ОШИБКА ПОДКЛЮЧЕНИЯ')}
 finally{setBusy(false);paint()}
}
async function close(){
 if(busy)return;
 if(sessionId&&game?.phase!=='finished'){
  setBusy(true);
  try{const result=await call('abandon');if(result?.ok){try{localStorage.removeItem(key());localStorage.removeItem(startRequestKey())}catch(e){}}}
  catch(e){message.textContent='Связь пропала. Партия сохранена — при следующем входе её можно продолжить.'}
 }
 sessionId='';game=null;
 if(!localStorage.getItem(startRequestKey())&&$('hikariDurakResult').classList.contains('hidden')&& !message.textContent.includes('Партия сохранена')){try{localStorage.removeItem(key())}catch(e){}}
 hide();setBusy(false);
}
launch.addEventListener('click',start);
$('hikariDurakClose').addEventListener('click',close);
$('hikariDurakPickup').addEventListener('click',()=>move('pickup'));
$('hikariDurakRestart').addEventListener('click',()=>{sessionId='';game=null;localStorage.removeItem(key());$('hikariDurakResult').classList.add('hidden');start()});
$('hikariDurakLoginButton').addEventListener('click',()=>{hide();document.querySelector('[data-tab="profile"]')?.click()});
window.addEventListener('bc:auth-state',()=>{if(!overlay.classList.contains('hidden')&&!window.BloodChaosAuth?.isAuthenticated){sessionId='';game=null;message.textContent='Сессия аккаунта завершена. Войди снова, чтобы продолжить.';setStatus('НУЖЕН ВХОД')}});
})();
