(()=> {
 'use strict';
 window.BloodPetBrainActive = true;
 const STORE='bc_tank_pet_local_v1';
 const $=id=>document.getElementById(id);
 const now=()=>Date.now();
 const day=()=>new Date().toLocaleDateString('en-CA');
 const clamp=(n,min,max)=>Math.max(min,Math.min(max,Number(n)||0));
 let pet={};
 try{pet=Object.assign({},JSON.parse(localStorage.getItem(STORE)||'{}'))}catch(e){pet={}}
 const persist=()=>{try{localStorage.setItem(STORE,JSON.stringify(pet));return true}catch(e){return false}};
 const ensure=()=>{
  pet.brainDay=pet.brainDay||day();
  if(pet.brainDay!==day()){pet.brainDay=day();pet.brainDailyDecisions=0;pet.brainDailyInteractions=0}
  pet.brainDailyDecisions=Number(pet.brainDailyDecisions)||0;
  pet.brainDailyInteractions=Number(pet.brainDailyInteractions)||0;
  pet.brainTrust=clamp(pet.brainTrust,0,100);
  pet.memories=Array.isArray(pet.memories)?pet.memories:[];
  pet.brainMood=pet.brainMood||'НАСТОРОЖЕН';
  pet.brainGoal=pet.brainGoal||'ОХРАНА АНГАРА';
  pet.brainThought=pet.brainThought||'Сканирую ангар и жду приказа.';
 };
 ensure();
 const petPanel=document.querySelector('.pet-actions-grid');
 if(petPanel&&!$('petMemeButton')){const b=document.createElement('button');b.type='button';b.id='petMemeButton';b.className='pet-action pet-meme';b.innerHTML='<span>😂</span><b>МЕМ ДЛЯ ЭКИПАЖА</b><small>Случайная реплика · озвучить</small>';petPanel.appendChild(b);}
 const tankMemes=[
  'Командир, я не торможу. Я просто тактически долго думаю.',
  'Приказ понял. Выполнять буду красиво, но не обещаю быстро.',
  'Если я стою в кустах, значит это не кусты. Это маскировочная доктрина.',
  'Командир, враг обнаружен. Он тоже, кажется, обнаружил нас.',
  'Я маленький танк, но амбиции у меня на целый ангар.',
  'Сказали держать позицию. Я держу. Даже чай остыл.',
  'У меня броня крепкая, а вот терпение на перезарядке.',
  'Командир, предлагаю план: сначала победим, потом разберёмся как.',
  'Не называй меня игрушкой. Я боевой компаньон с карьерными планами.',
  'Враг думает, что мы отступаем. А мы просто выбираем красивый ракурс.',
  'Докладываю: гусеницы на месте, башня бодрая, настроение боевое.',
  'Командир, я бы пошутил про пробитие, но это уже слишком тонкий калибр.',
  'Мой любимый режим — когда командир рядом и никто не просит чистить гусеницы.',
  'Не переживай за меня. Я из стали. Почти весь.',
  'Тактическая пауза окончена. Можно снова делать вид, что всё под контролем.'
 ];
 $('petMemeButton')?.addEventListener('click',()=>{const line=pick(tankMemes);say(line,true);remember(line);animate('pet-speaking');setThought('Выдал экипажный мем и жду реакцию командира.','ЮМОР ЭКИПАЖА','ВЕСЁЛЫЙ');});
 const memeStyle=document.createElement('style');memeStyle.textContent='.pet-meme{border-color:#b99752!important;background:linear-gradient(135deg,#38291b,#15151b)!important}.pet-meme span{filter:drop-shadow(0 0 8px #f4c66d)}.pet-meme:active{transform:scale(.97)}.pet-brain-memory{margin-top:12px;padding:11px;border:1px solid rgba(201,164,91,.22);border-radius:12px;background:rgba(8,13,19,.42)}.pet-brain-memory-head{display:flex;justify-content:space-between;gap:8px;color:#d8bd82;font-size:10px;letter-spacing:.09em}.pet-brain-memory-head span{color:#91a2b7}.pet-brain-memory-item{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;padding:8px 0;border-bottom:1px solid rgba(255,255,255,.06);font-size:11px;line-height:1.4;color:#d8e0e9}.pet-brain-memory-item:last-child{border-bottom:0}.pet-brain-memory-item time{flex:none;color:#8292a5;font-size:10px}.pet-brain-memory #petBrainMemoryList>span{display:block;padding-top:8px;color:#8292a5;font-size:11px}';document.head.appendChild(memeStyle);
 const panel=document.querySelector('.pet-personality-panel');
 if(panel&&!$('petBrainCard')){
  const card=document.createElement('div');
  card.className='pet-brain-card';
  card.id='petBrainCard';
  card.innerHTML='<div class="pet-brain-top"><span>🧠 BLOOD PET INTELLIGENCE</span><b id="petBrainMode">АКТИВЕН · ЛОКАЛЬНЫЙ ИИ</b></div><p id="petBrainThought" aria-live="polite"></p><small id="petBrainGoal"></small><div class="pet-brain-memory"><div class="pet-brain-memory-head"><b>ПАМЯТЬ ЭКИПАЖА</b><span id="petBrainMemoryCount">0 / 8</span></div><div id="petBrainMemoryList" aria-live="polite"><span>Пока нет воспоминаний. Проведите время с питомцем.</span></div></div>';
  panel.appendChild(card);
 }
 const speakFallback=line=>{
  if(!('speechSynthesis' in window)||typeof SpeechSynthesisUtterance==='undefined')return false;
  try{
   const synth=window.speechSynthesis;
   synth.cancel();
   const u=new SpeechSynthesisUtterance(String(line));
   u.lang='ru-RU';u.rate=.94;u.pitch=.92;u.volume=1;
   const voices=synth.getVoices?synth.getVoices():[];
   const ru=voices.find(v=>/^ru([_-]|$)/i.test(v.lang||''));
   if(ru)u.voice=ru;
   synth.speak(u);
   return true;
  }catch(e){return false}
 };
 window.BloodPetSpeak=speakFallback;
 const say=(line,voice)=>{
  const speech=$('petSpeech');
  if(speech)speech.textContent=line;
  if(!voice||!pet.voiceEnabled)return;
  let nativeSpoken=false;
  try{if(window.BloodChaos&&typeof window.BloodChaos.speak==='function'){window.BloodChaos.speak(String(line));nativeSpoken=true}}catch(e){}
  if(!nativeSpoken)speakFallback(line);
 };
 const renderMemories=()=>{
  const list=$('petBrainMemoryList'),count=$('petBrainMemoryCount');
  if(count)count.textContent=pet.memories.length+' / 8';
  if(!list)return;
  if(!pet.memories.length){list.innerHTML='<span>Пока нет воспоминаний. Проведите время с питомцем.</span>';return;}
  list.innerHTML=pet.memories.slice(0,4).map(item=>{
   const stamp=Number(item.at),time=Number.isFinite(stamp)&&stamp>0?new Date(stamp).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'}):'';
   const line=String(item.text||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
   return '<div class="pet-brain-memory-item"><span>'+line+'</span><time>'+time+'</time></div>';
  }).join('');
 };
 const remember=line=>{
  pet.memories.unshift({text:String(line).slice(0,150),at:now()});
  pet.memories=pet.memories.slice(0,8);
  renderMemories();
 };
 const setThought=(thought,goal,mood)=>{
  pet.brainThought=thought;
  if(goal)pet.brainGoal=goal;
  if(mood)pet.brainMood=mood;
  const t=$('petBrainThought'),g=$('petBrainGoal'),m=$('petBrainMode');
  if(t)t.textContent=thought;
  if(g)g.textContent='ТЕКУЩАЯ ЦЕЛЬ: '+pet.brainGoal+' · НАСТРОЕНИЕ: '+pet.brainMood;
  if(m)m.textContent='АКТИВЕН · '+(pet.brainDailyDecisions||0)+' РЕШЕНИЙ СЕГОДНЯ';
 };
 const pick=a=>a[Math.floor(Math.random()*a.length)];
 const isOpen=()=>{const p=$('pet');return !!p&&!p.classList.contains('hidden')&&!document.hidden};
 const busy=()=>{
  const w=$('petTankWrap');if(!w)return true;
  return ['pet-playing','pet-dancing','pet-dance-spin','pet-dance-bounce','pet-dance-sway','pet-dance-turret','pet-tricking','pet-levelup','pet-speaking'].some(c=>w.classList.contains(c));
 };
 const animate=move=>{
  const w=$('petTankWrap');if(!w||busy())return;
  const idle=['pet-idle-look','pet-idle-breathe','pet-idle-curious','pet-idle-drive'];
  w.classList.remove(...idle);void w.offsetWidth;w.classList.add(move);
  window.setTimeout(()=>w.classList.remove(move),3300);
 };
 const decisions=[
  {goal:'ПАТРУЛЬ АНГАРА',mood:'БОЕВОЙ',thought:'Проверяю сектор и слежу, чтобы в ангаре всё было спокойно.',line:'Командир, проверил периметр. Всё чисто. Я держу ангар под контролем.',move:'pet-idle-drive',personalities:['brave','calm']},
  {goal:'ИССЛЕДОВАНИЕ',mood:'ЛЮБОПЫТНЫЙ',thought:'Изучаю детали ангара. Вдруг найду что-нибудь интересное?',line:'Командир, заметил кое-что интересное в ангаре. Надо будет изучить!',move:'pet-idle-curious',personalities:['playful','brave']},
  {goal:'ОТДЫХ',mood:'СПОКОЙНЫЙ',thought:'Немного отдыхаю, чтобы быть готовым к следующему выезду.',line:'Двигатель остывает, командир. Я немного передохну и снова буду готов.',move:'pet-idle-breathe',personalities:['calm','brave']},
  {goal:'ТРЕНИРОВКА',mood:'АЗАРТНЫЙ',thought:'Тренирую поворот башни и готовлю новый трюк.',line:'Я отрабатывал новый разворот башни. Как думаешь, получилось красиво?',move:'pet-idle-look',personalities:['playful']},
  {goal:'ОХРАНА КОМАНДИРА',mood:'ПРЕДАННЫЙ',thought:'Остаюсь рядом. Командир — мой главный приоритет.',line:'Я рядом, командир. Не переживай, я никуда не денусь.',move:'pet-idle-look',personalities:['calm']}
 ];
 const contextual=()=>{
  const live=window.BloodChaosPetState||{};
  const happiness=clamp(live.happiness,0,100),energy=clamp(live.energy,0,100),rations=Number(live.rations)||0;
  const last=Number(pet.brainLastInteractionAt)||0,away=last?now()-last:Infinity;
  if(energy<22)return {goal:'ВОССТАНОВЛЕНИЕ',mood:'УСТАЛ',thought:'Энергии мало. Берегу силы и не начинаю тяжёлую тренировку.',line:'Командир, двигатель немного устал. Дай мне передышку, скоро снова буду в строю.',move:'pet-idle-breathe'};
  if(happiness<30)return {goal:'ПОДНЯТЬ НАСТРОЕНИЕ',mood:'СКУЧАЮ',thought:'Мне не хватает общения с командиром. Жду совместного занятия.',line:'Командир, я немного загрустил. Может, поиграем или просто побудем вместе?',move:'pet-idle-look'};
  if(rations<10&&happiness<65)return {goal:'ЖДУ СНАБЖЕНИЕ',mood:'ТИХИЙ',thought:'Запасы пайков заканчиваются. Лучше напомнить об этом ненавязчиво.',line:'Небольшое сообщение со склада: пайков осталось мало. Но я справлюсь, командир!',move:'pet-idle-curious'};
  if(away>8*60*1000)return {goal:'ВСТРЕЧА КОМАНДИРА',mood:'РАДОСТНЫЙ',thought:'Командир давно не заходил. Готовлю приветствие.',line:'Командир! Наконец-то ты вернулся. Я уже успел соскучиться!',move:'pet-idle-curious'};
  const action=pet.brainLastAction;
  if(away<55000&&action){
   const replies={
    feed:{goal:'БЛАГОДАРНОСТЬ',mood:'ДОВОЛЬНЫЙ',thought:'Командир позаботился обо мне. Запоминаю этот момент.',line:'Спасибо за паёк, командир! С тобой мой экипаж всегда сытый.',move:'pet-idle-curious'},
    play:{goal:'СОВМЕСТНАЯ ИГРА',mood:'СЧАСТЛИВЫЙ',thought:'Мы только что играли вместе. Хочу повторить, когда восстановлю силы.',line:'Вот это была отличная игра! Запишу её в лучшие моменты нашего экипажа.',move:'pet-idle-drive'},
    dance:{goal:'ШОУ',mood:'ВОСТОРЖЕННЫЙ',thought:'Командир оценил мой танец. Надо придумать следующий номер.',line:'Признавайся, командир, мой танец заслужил аплодисменты?',move:'pet-dance-bounce'},
    patrol:{goal:'АНАЛИЗ ПАТРУЛЯ',mood:'СОСРЕДОТОЧЕННЫЙ',thought:'Обрабатываю результаты последнего патруля и запоминаю маршрут.',line:'Патруль завершён. Я уже запомнил этот маршрут — в следующий раз пройду быстрее.',move:'pet-idle-look'},
    trick:{goal:'НОВЫЙ ТРЮК',mood:'ГОРДЫЙ',thought:'Получилось выполнить трюк. Хочу показать ещё один.',line:'Видел мой трюк? Я тренировался, чтобы удивить именно тебя!',move:'pet-idle-curious'},
    gift:{goal:'БЛАГОДАРНОСТЬ',mood:'РАДОСТНЫЙ',thought:'Подарок от командира — важное воспоминание.',line:'Подарок от тебя? Буду хранить его как знак нашей дружбы!',move:'pet-idle-curious'}
   };
   if(replies[action])return replies[action];
  }
  if(happiness>80&&energy>55&&pet.personality==='playful')return {goal:'РАЗВЛЕЧЕНИЕ',mood:'ИГРИВЫЙ',thought:'Настроение отличное! Ищу повод устроить маленькое шоу.',line:'Командир, у меня отличное настроение! Может, устроим танцевальную паузу?',move:'pet-dance-bounce'};
  if(Number(live.bond)>=60&&Math.random()<.35)return {goal:'УКРЕПЛЕНИЕ СВЯЗИ',mood:'ПРЕДАННЫЙ',thought:'Наша связь стала крепкой. Я помню, сколько всего мы прошли вместе.',line:'Знаешь, командир, мы уже настоящая команда. Я горжусь тем, что служу рядом с тобой.',move:'pet-idle-look'};
  const options=decisions.filter(x=>!x.personalities||x.personalities.includes(pet.personality));
  return pick(options.length?options:decisions);
 };
 const decide=()=>{
  if(!isOpen()||busy())return;
  const cooldown=Number(pet.brainLastDecisionAt)||0;
  if(now()-cooldown<85000)return;
  if(Math.random()>.62)return;
  const d=contextual();
  pet.brainLastDecisionAt=now();pet.brainDailyDecisions++;
  pet.autonomousCount=(Number(pet.autonomousCount)||0)+1;
  const voiceAllowed=pet.voiceEnabled&&now()-(Number(pet.brainLastVoiceAt)||0)>190000;
  setThought(d.thought,d.goal,d.mood);
  animate(d.move);
  say(d.line,voiceAllowed);
  if(voiceAllowed)pet.brainLastVoiceAt=now();
  remember(d.line);
  persist();
  const status=$('petAutonomyStatus');
  if(status)status.textContent='Локальный интеллект активен · решений: '+pet.brainDailyDecisions+' · характер: '+(pet.personality==='playful'?'весёлый':pet.personality==='calm'?'спокойный':'боевой');
 };
 const noteInteraction=action=>{
  pet.brainLastAction=action;
  pet.brainLastInteractionAt=now();
  pet.brainDailyInteractions++;
  pet.brainTrust=clamp(pet.brainTrust+(action==='feed'||action==='play'?2:1),0,100);
  const thoughts={feed:'Командир покормил меня — это забота.',play:'Мы провели время вместе.',dance:'Командир посмотрел моё танцевальное шоу.',patrol:'Я вернулся с боевого патруля.',trick:'Я показал командиру новый трюк.',gift:'Командир сделал мне подарок.',secret:'Мы нашли маленький секрет ангара.',sing:'Я исполнил мелодию для командира.'};
  if(thoughts[action])remember(thoughts[action]);
  persist();
 };
 document.addEventListener('click',e=>{
  const b=e.target.closest('#petFeed,#petPlay,#petDance,#petPatrol,#petTrick,#petDailyGift,#petSecretEvent,#petSing,#petMemeButton');
  if(!b)return;
  const map={petFeed:'feed',petPlay:'play',petDance:'dance',petPatrol:'patrol',petTrick:'trick',petDailyGift:'gift',petSecretEvent:'secret',petSing:'sing',petMemeButton:'meme'};
  window.setTimeout(()=>{noteInteraction(map[b.id]||'other');setThought('Запоминаю действия командира и подстраиваю поведение под наш экипаж.',pet.brainGoal,pet.brainMood)},80);
 },true);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){ensure();persist()}});
 const update=()=>{if(!isOpen())return;ensure();setThought(pet.brainThought,pet.brainGoal,pet.brainMood);decide();};
 setThought(pet.brainThought,pet.brainGoal,pet.brainMood);
 renderMemories();
 if(!pet.brainLastInteractionAt)pet.brainLastInteractionAt=Number(pet.lastSeenAt)||now();
 persist();
 window.setInterval(update,18000);
 window.addEventListener('bc:xp-awarded',()=>{pet.brainLastAction='battle';pet.brainLastInteractionAt=now();remember('Командир получил боевой опыт. Я горжусь нашей командой!');persist()});
})();