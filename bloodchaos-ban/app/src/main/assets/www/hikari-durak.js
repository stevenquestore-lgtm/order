(()=>{'use strict';
const $=id=>document.getElementById(id);
const launch=$('hikariDurakLaunch'),overlay=$('hikariDurakOverlay');
if(!launch||!overlay)return;
const cardHost=$('hikariDurakHand'),tableHost=$('hikariDurakTable'),message=$('hikariDurakMessage');
const suits=['♠','♥','♦','♣'],ranks=['6','7','8','9','10','J','Q','K','A'];
const modeNames={podkidnoy:'ПОДКИДНОЙ',perevodnoy:'ПЕРЕВОДНОЙ',potainoy:'ПОТАЙНОЙ'};
let sessionId='',game=null,busy=false,selectedMode='podkidnoy',transferSelectMode=false,lastSpokenLine='',voiceCurrentLine='',voiceQueue=[],voiceBusy=false,closed=true;
const key=()=> 'bc_hikari_durak_session_'+String(window.BloodChaosAuth?.userId||'guest');
const modeKey=()=>key()+'_mode';
const startRequestKey=()=>key()+'_start_request';
const uuid=()=>{try{return crypto.randomUUID()}catch(e){return 'durak-'+Date.now()+'-'+Math.random().toString(16).slice(2)}};
const cardInfo=id=>({suit:Math.floor(Number(id)/9),rank:Number(id)%9,label:ranks[Number(id)%9],symbol:suits[Math.floor(Number(id)/9)],red:[1,2].includes(Math.floor(Number(id)/9))});
const cardNode=(id,small=false)=>{const c=cardInfo(id),b=document.createElement('button');b.type='button';b.className='hd-card'+(c.red?' is-red':'')+(small?' is-small':'');b.dataset.card=id;b.setAttribute('aria-label',c.label+' '+c.symbol);b.innerHTML='<span class="hd-card-corner">'+c.label+'<br>'+c.symbol+'</span><span class="hd-card-center">'+c.symbol+'</span><span class="hd-card-bottom">'+c.label+'</span>';return b};
function canBeat(card,attack,trump){if(attack===undefined||attack===null||trump===undefined||trump===null)return false;const a=cardInfo(attack),c=cardInfo(card);return(c.suit===a.suit&&c.rank>a.rank)||(c.suit===Number(trump)&&a.suit!==Number(trump))||(c.suit===Number(trump)&&a.suit===Number(trump)&&c.rank>a.rank)}
function speak(line){
 if(!line||line===lastSpokenLine)return;
 lastSpokenLine=line;voiceQueue.push(line);
 if(voiceQueue.length>4)voiceQueue.shift();
 if(message)message.textContent=line;
 void drainVoiceQueue();
}
async function drainVoiceQueue(){
 if(voiceBusy)return;
 voiceBusy=true;
 try{
  while(voiceQueue.length){
   const line=voiceQueue.shift();voiceCurrentLine=line;
   if(message)message.textContent=line;
   const hikari=document.querySelector('.hd-hikari');
   hikari?.classList.add('is-reacting');
   window.setTimeout(()=>hikari?.classList.remove('is-reacting'),1100);
   try{await window.HikariVoice?.speakSequence?.(line,message,'excited')}catch(e){}
   voiceCurrentLine='';
  }
 }finally{voiceCurrentLine='';voiceBusy=false;if(voiceQueue.length)void drainVoiceQueue()}
}
const dialogue={
 start:[
  'Ну что, командир, без поддавков. Я уже присмотрела себе место победителя.',
  'Карты розданы. Сразу предупреждаю: я запоминаю достоинства на столе. А ты?',
  'Давай красиво. Только потом не обвиняй колоду — она сегодня ни при чём.',
  'О, новая партия! Сейчас проверим, кто из нас лучше считает карты.',
  'Я сегодня добрая. Но карты бить всё равно буду без жалости.',
  'Ставок нет, зато характер у меня боевой. Начинаем!',
  'Командир, не торопись. В Дураке одна лишняя карта иногда решает всё.'
 ],
 hikari_attack:[
  'Моя очередь. Лови первую — и не теряй остальные из виду.',
  'Проверим твою защиту. Я приготовила не одну карту.',
  'Принимай атаку. И да, я умею подкидывать — смотри на стол.',
  'Не отвлекайся, командир. Сейчас будет несколько вопросов подряд.',
  'Начинаю. Надеюсь, козыри ты не растратил раньше времени.',
  'Твоя оборона выглядит уверенно. Давай проверим на прочность.',
  'Так, я хожу. Карты на столе — твой ответ.'
 ],
 hikari_defended:[
  'Эту побила. Не думай, что следующая будет такой же простой.',
  'Есть чем крыть. Карту со стола убираем только после конца атаки.',
  'Хорошая попытка, но старшая карта нашлась.',
  'Отбилась. Считай, что это была разминка.',
  'Эта карта закрыта. Смотри на достоинство — можно подкинуть ещё.',
  'Не отдам тебе лёгкую победу. Следующую тоже проверю.',
  'Красивая атака, но у меня нашёлся ответ.'
 ],
 hikari_throwin:[
  'О, такое достоинство уже лежит? Тогда держи ещё одну!',
  'Подкидываю! Ты же не думал, что я буду сидеть тихо?',
  'На столе есть такая карта — значит, добавлю. Правила есть правила.',
  'Вот теперь интереснее. Ещё одна карта к твоей защите!',
  'Увидела совпадение и не удержалась. Лови!',
  'Не расслабляйся: я ещё могу подкинуть.',
  'А вот и добавка. Проверим, сколько у тебя защиты.'
 ],
 hikari_pickup:[
  'Ладно, этот стол забираю целиком. Но ход остаётся за тобой.',
  'Убедил. Забираю всё, включая отбитые карты. Зато теперь у меня выбор.',
  'Не нашла чем крыть — беру карты. Такое тоже бывает, не зазнавайся.',
  'Вся атака ко мне. Ты сохранил инициативу, но рука у меня потолстела.',
  'Ай, тут не хватило защиты. Забираю стол и продолжаем.',
  'Да, беру. Но это не капитуляция — у меня ещё есть план.'
 ],
 player_defended:[
  'Так, отбился. Признаю: защита была аккуратной.',
  'Хорошо сыграно! Но я ещё не закончила подкидывать.',
  'Карта закрыта. Не спеши радоваться — партия продолжается.',
  'Вот это уже похоже на тактику. Ладно, принимаю.',
  'Отлично отбился. Запомню этот ход.',
  'Умеешь защищаться, командир. Теперь посмотрим, как атакуешь.'
 ],
 player_transfer:[
  'Перевод принят? Ну надо же, ты решил вернуть мне мой же подарок!',
  'Ого, переводной! Теперь мне придётся отбиваться от собственной атаки.',
  'Хитро. Перевёл на меня — ладно, принимаю вызов.',
  'Вот это поворот. Карта того же достоинства меняет направление атаки!'
 ],
 hikari_transfer:[
  'А я перевожу обратно! Не думай, что только ты знаешь этот трюк.',
  'Перевод! Теперь защищай уже весь комплект.',
  'Одинаковое достоинство? Отлично, отправляю атаку обратно тебе.',
  'Ха, переводной работает в обе стороны. Твой ответ!'
 ],
 win:[
  'Есть! Сегодня победа моя. Но реванш не отменяется — я уже хочу вторую партию.',
  'Победа! Не расстраивайся, командир. Я просто очень хорошо тасовала… мысленно.',
  'Ну всё, карты сказали своё слово. Спасибо за партию!',
  'Я выиграла! И да, это была стратегия, а не везение. Почти.',
  'Партия за мной. Но ты заставил меня попотеть — уважаю.',
  'Вот это финал! Сохрани силы, я готова к реваншу.'
 ],
 lose:[
  'Ладно, сегодня ты сильнее. Забирай победу — но я уже анализирую реванш.',
  'Признаю поражение. Но в следующий раз я не оставлю тебе столько козырей.',
  'Красиво сыграно! Ты заслужил эту победу. Ещё одну?',
  'Вот это партия. Сегодня командир меня переиграл — без оправданий.',
  'Сдаюсь! Но только до следующей раздачи.',
  'Хорошая тактика. Я запомнила твои приёмы — берегись в реванше.'
 ]
};
function sayFor(type){
 const list=dialogue[type]||[];
 if(!list.length)return;
 const candidates=list.filter(line=>line!==lastSpokenLine&&line!==voiceCurrentLine&&!voiceQueue.includes(line));
 const pool=candidates.length?candidates:list;
 speak(pool[Math.floor(Math.random()*pool.length)]);
}
function speakEvent(event){
 const map={start:'start',hikari_attack:'hikari_attack',hikari_defended:'hikari_defended',hikari_throwin:'hikari_throwin',hikari_pickup:'hikari_pickup',player_defended:'player_defended',player_transfer:'player_transfer',hikari_transfer:'hikari_transfer',player_win:'lose',hikari_win:'win'};
 sayFor(map[event]||'');
}
function setStatus(text){const n=$('hikariDurakStatus');if(n)n.textContent=text}
function show(){overlay.classList.remove('hidden');document.body.classList.add('hikari-durak-open');closed=false}
function hide(){overlay.classList.add('hidden');document.body.classList.remove('hikari-durak-open');closed=true;transferSelectMode=false;voiceQueue=[];try{window.HikariVoice?.stop?.()}catch(e){}}
function setBusy(value){busy=!!value;overlay.classList.toggle('is-busy',busy);$('hikariDurakClose').disabled=busy}
function showLobby(){ $('hikariDurakLobby').classList.remove('hidden');$('hikariDurakMatch').classList.add('hidden');$('hikariDurakLogin').classList.add('hidden');$('hikariDurakResult').classList.add('hidden');}
function showMatch(){ $('hikariDurakLobby').classList.add('hidden');$('hikariDurakMatch').classList.remove('hidden');$('hikariDurakLogin').classList.add('hidden');$('hikariDurakResult').classList.add('hidden');}
function tableRanks(table){const out=[];(table||[]).forEach(entry=>{out.push(cardInfo(entry.attack).rank);if(entry.defense!==null&&entry.defense!==undefined)out.push(cardInfo(entry.defense).rank)});return out}
function hasCard(list,id){return Array.isArray(list)&&list.some(card=>Number(card)===Number(id))}
function canAttackCard(id){return hasCard(game?.legalAttackCards,id)}
function canDefendCard(id){return hasCard(game?.legalDefenseCards,id)}
function canTransferCard(id){return hasCard(game?.legalTransferCards,id)}
function paint(){
 if(!game)return;
 $('hikariDurakAiCount').textContent=String(game.aiHandCount??0);
 $('hikariDurakDeckCount').textContent=String(game.deckCount??0);
 $('hikariDurakTrump').textContent=game.trumpHidden?'?':suits[Number(game.trumpSuit)||0];
 $('hikariDurakTrumpLabel').textContent=game.trumpHidden?'КОЗЫРЬ СКРЫТ':'КОЗЫРЬ';
 $('hikariDurakMode').textContent=modeNames[game.mode]||'ПОДКИДНОЙ';
 $('hikariDurakTurn').textContent=game.phase==='player_attack'?'ТВОЯ АТАКА':'ТВОЯ ЗАЩИТА';
 if(game.phase==='player_attack'){
  $('hikariDurakHint').textContent=(game.table||[]).length
   ?'Хикари отбила карты. Подкидывай только совпадающее достоинство или заверши атаку.'
   :'Выбери любую карту для начала атаки.';
 }else{
  $('hikariDurakHint').textContent=game.canFinishDefense
   ?'Все карты побиты. Нажми «Отбился», чтобы завершить защиту.'
   :'Побей первую открытую карту старшей той же масти или козырем. Либо забери весь стол.';
 }
 if(transferSelectMode)$('hikariDurakHint').textContent='Выбери карту того же достоинства, чтобы перевести всю атаку обратно.';
 message.textContent=game.message||'Хикари ждёт твоего хода.';
 cardHost.replaceChildren();
 (game.playerHand||[]).forEach(id=>{
  const card=cardNode(id),legalAttack=canAttackCard(id),legalDefense=canDefendCard(id),legalTransfer=canTransferCard(id);
  const playable=transferSelectMode?legalTransfer:(game.phase==='player_attack'?legalAttack:legalDefense);
  card.disabled=busy||!playable;
  if(playable)card.classList.add(transferSelectMode?'is-transferable':'is-playable');
  card.addEventListener('click',()=>{if(transferSelectMode){transferSelectMode=false;move('transfer',{card:id});return}move(game.phase==='player_attack'?'attack':'defend',{card:id})});
  cardHost.appendChild(card);
 });
 tableHost.replaceChildren();
 if((game.table||[]).length){
  game.table.forEach((entry,index)=>{
   const pair=document.createElement('div');pair.className='hd-pair '+(entry.defense===null||entry.defense===undefined?'is-open':'is-covered');
   const label=document.createElement('span');label.className='hd-pair-index';label.textContent='АТАКА '+(index+1);pair.appendChild(label);
   pair.appendChild(cardNode(entry.attack,true));
   if(entry.defense!==null&&entry.defense!==undefined)pair.appendChild(cardNode(entry.defense,true));
   else{const slot=document.createElement('div');slot.className='hd-open-slot';slot.textContent='ЖДЁТ ОТБОЯ';pair.appendChild(slot)}
   tableHost.appendChild(pair);
  });
 }else{const empty=document.createElement('div');empty.className='hd-table-empty';empty.textContent='СТОЛ ОЖИДАЕТ ХОД';tableHost.appendChild(empty)}
 const canAttack=game.phase==='player_attack';
 $('hikariDurakFinishAttack').hidden=!(canAttack&&game.canFinish);
 $('hikariDurakFinishDefense').hidden=!game.canFinishDefense;
 $('hikariDurakPickup').hidden=!game.canPickup;
 $('hikariDurakTransfer').hidden=!game.canTransfer;
 $('hikariDurakTransfer').textContent=transferSelectMode?'ОТМЕНА ПЕРЕВОДА':'ПЕРЕВЕСТИ АТАКУ';
 $('hikariDurakTransfer').disabled=busy;
 $('hikariDurakFinishAttack').disabled=busy;
 $('hikariDurakFinishDefense').disabled=busy;
 $('hikariDurakPickup').disabled=busy;
 $('hikariDurakMoveLabel').textContent=transferSelectMode?'ВЫБЕРИ КАРТУ ДЛЯ ПЕРЕВОДА':canAttack?'ВЫБЕРИ КАРТУ ДЛЯ АТАКИ':'ВЫБЕРИ КАРТУ ДЛЯ ОТБОЯ';
 overlay.classList.toggle('is-busy',busy);
}
function finish(result){
 const win=result.winner==='player',reward=Number(result.reward_bc)||0;
 $('hikariDurakResultTitle').textContent=win?'ТЫ ПОБЕДИЛ!':'ХИКАРИ ПОБЕДИЛА';
 $('hikariDurakResultText').textContent=win?(reward>0?'Хикари признаёт поражение. Тебе начислено '+reward+' BC в общий кошелёк.':result.reward_reason==='daily_cap'?'Победа! Три награждаемые победы на сегодня уже получены. Завтра награды обновятся.':'Победа! Партия завершена. Для защиты от накрутки сервер проверяет длительность и количество ходов.'):'На этот раз Хикари оказалась хитрее. Посмотри, где можно было сохранить козыри, и бери реванш.';
 $('hikariDurakReward').textContent=reward>0?'+'+reward+' BC':'0 BC';
 $('hikariDurakResult').classList.remove('hidden');
 setStatus('ПАРТИЯ ЗАВЕРШЕНА');
 try{localStorage.removeItem(key());localStorage.removeItem(startRequestKey())}catch(e){}
 window.dispatchEvent(new Event('bc:coins-updated'));window.dispatchEvent(new Event('bc:commander-rating-updated'));
 speakEvent(win?'player_win':'hikari_win');sessionId='';game=null;transferSelectMode=false;
}
async function call(action,payload={},requestId=uuid()){
 const api=window.BloodChaosDurakAPI;if(!api?.action)throw new Error('Сервис игры ещё не подключён.');
 const response=await api.action(action,{...(payload||{}),...(sessionId?{session_id:sessionId}:{})},requestId);
 if(response?.error)throw new Error(response.error.message||'Не удалось связаться с сервером.');
 return response?.data||{};
}
async function move(action,payload){
 if(busy||!sessionId||!game)return;
 setBusy(true);setStatus('ХИКАРИ ОБДУМЫВАЕТ ХОД…');
 try{
  const result=await call(action,payload);
  if(result.game)game=result.game;
  transferSelectMode=false;
  paint();
  if(result.winner){finish(result);return}
  speakEvent(game.event);
  setStatus(game.phase==='player_attack'?'ТВОЯ АТАКА':'ТВОЯ ЗАЩИТА');
 }catch(error){
  message.textContent=error.message||'Связь прервалась. Сверяем ход с сервером…';
  transferSelectMode=false;
  try{const recovered=await call('load',{session_id:sessionId,client_version:2});if(recovered.game){game=recovered.game;paint();if(recovered.winner)finish(recovered);else setStatus('ПАРТИЯ СИНХРОНИЗИРОВАНА')}}catch(syncError){setStatus('НЕТ СВЯЗИ · ПАРТИЯ СОХРАНЕНА')}
 }
 finally{setBusy(false);paint()}
}
async function start(){
 if(busy)return;
 if(!window.BloodChaosAuth?.isAuthenticated){show();$('hikariDurakLogin').classList.remove('hidden');setStatus('НУЖЕН АККАУНТ');return}
 show();$('hikariDurakLogin').classList.add('hidden');$('hikariDurakResult').classList.add('hidden');showMatch();setBusy(true);setStatus('РАЗДАЁМ КАРТЫ…');
 try{
  let saved='';try{saved=localStorage.getItem(key())||''}catch(e){}
  let result=saved?await call('load',{session_id:saved,client_version:2}):null;
  if(result?.status==='completed'&&result.winner){sessionId=saved;finish(result);return}
  if(!result||result.status!=='active'||!result.game){
   let startId='';try{startId=localStorage.getItem(startRequestKey())||''}catch(e){}
   if(!startId){startId=uuid();try{localStorage.setItem(startRequestKey(),startId)}catch(e){}}
   result=await call('start',{mode:selectedMode},startId);
   try{localStorage.removeItem(startRequestKey())}catch(e){}
  }
  sessionId=result.session_id||saved;
  if(!sessionId)throw new Error('Сервер не создал игровую сессию.');
  game=result.game;
  try{localStorage.setItem(key(),sessionId)}catch(e){}
  selectedMode=game.mode||selectedMode;
  try{localStorage.setItem(modeKey(),selectedMode)}catch(e){}
  transferSelectMode=false;paint();setStatus(game.phase==='player_attack'?'ТВОЯ АТАКА':'ТВОЯ ЗАЩИТА');
  speakEvent(game.event==='start'?'start':game.event);
 }catch(error){showLobby();message.textContent=error.message||'Не удалось начать партию.';setStatus('ОШИБКА ПОДКЛЮЧЕНИЯ')}
 finally{setBusy(false);paint()}
}
function openLobby(){
 show();$('hikariDurakLogin').classList.add('hidden');
 if(!window.BloodChaosAuth?.isAuthenticated){showLobby();$('hikariDurakLogin').classList.remove('hidden');setStatus('НУЖЕН АККАУНТ');return}
 let saved='';try{saved=localStorage.getItem(key())||''}catch(e){}
 if(game||saved){void start();return}
 showLobby();setStatus('ВЫБЕРИ РЕЖИМ');
}
function close(){if(busy)return;transferSelectMode=false;hide();if(game)setStatus('ПАРТИЯ СОХРАНЕНА · МОЖНО ВЕРНУТЬСЯ')}
launch.addEventListener('click',openLobby);
$('hikariDurakClose').addEventListener('click',close);
$('hikariDurakStart').addEventListener('click',start);
$('hikariDurakFinishAttack').addEventListener('click',()=>move('finish_attack'));
$('hikariDurakFinishDefense').addEventListener('click',()=>move('finish_defense'));
$('hikariDurakPickup').addEventListener('click',()=>move('pickup'));
$('hikariDurakTransfer').addEventListener('click',()=>{if(busy||!game?.canTransfer)return;transferSelectMode=!transferSelectMode;paint()});
$('hikariDurakRestart').addEventListener('click',()=>{if(busy)return;sessionId='';game=null;transferSelectMode=false;try{localStorage.removeItem(key())}catch(e){}$('hikariDurakResult').classList.add('hidden');showLobby();setStatus('ВЫБЕРИ РЕЖИМ ДЛЯ РЕВАНША')});
document.querySelectorAll('#hikariDurakModes [data-durak-mode]').forEach(button=>button.addEventListener('click',()=>{
 if(busy||game)return;
 selectedMode=button.dataset.durakMode||'podkidnoy';
 try{localStorage.setItem(modeKey(),selectedMode)}catch(e){}
 document.querySelectorAll('#hikariDurakModes [data-durak-mode]').forEach(item=>{const active=item===button;item.classList.toggle('is-selected',active);item.setAttribute('aria-pressed',String(active))});
}));
try{const savedMode=localStorage.getItem(modeKey());if(savedMode&&modeNames[savedMode])selectedMode=savedMode}catch(e){}
document.querySelectorAll('#hikariDurakModes [data-durak-mode]').forEach(button=>{const active=button.dataset.durakMode===selectedMode;button.classList.toggle('is-selected',active);button.setAttribute('aria-pressed',String(active))});
$('hikariDurakLoginButton').addEventListener('click',()=>{hide();document.querySelector('[data-tab="profile"]')?.click()});
window.addEventListener('bc:auth-state',()=>{if(!overlay.classList.contains('hidden')&&!window.BloodChaosAuth?.isAuthenticated){sessionId='';game=null;showLobby();$('hikariDurakLogin').classList.remove('hidden');message.textContent='Сессия аккаунта завершена. Войди снова, чтобы продолжить.';setStatus('НУЖЕН ВХОД')}});
})();