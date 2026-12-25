(()=>{'use strict';
 const $=id=>document.getElementById(id);
 const levels=[
  {title:'ТИХИЙ ЗАПУСК',task:'Одно точное нажатие. Начни с тихого звука.',kind:'tap',count:1,time:5,volume:.10},
  {title:'НАБЕРИ ДАВЛЕНИЕ',task:'Сделай три быстрых нажатия за четыре секунды.',kind:'tap',count:3,time:4,volume:.20},
  {title:'ПОЙМАЙ РИТМ',task:'Сделай четыре нажатия с ровным интервалом: от 0,3 до 0,9 секунды.',kind:'rhythm',count:4,time:5,volume:.31},
  {title:'УДЕРЖИ КЛАПАН',task:'Зажми кнопку на 1,2–1,8 секунды и отпусти.',kind:'hold',count:1,time:6,min:1200,max:1800,volume:.43},
  {title:'ДВОЙНАЯ ВОЛНА',task:'Дважды удержи кнопку по 0,6–1,1 секунды.',kind:'doubleHold',count:2,time:7,min:600,max:1100,volume:.55},
  {title:'ТУРБО-ЗАРЯД',task:'Сделай шесть чётких нажатий за 3,5 секунды.',kind:'tap',count:6,time:4,volume:.68},
  {title:'КОРОЛЬ ОТРЫЖКИ',task:'Финал! Семь быстрых нажатий за 3,5 секунды. Покажи максимум.',kind:'tap',count:7,time:4,volume:.82}
 ];
 const STORE='bc_burp_game_progress_v1';
 let unlocked=1,level=1,running=false,progress=0,events=[],timer=0,holdStarted=0,audioContext=null;
 try{const saved=JSON.parse(localStorage.getItem(STORE)||'{}');unlocked=Math.max(1,Math.min(7,Number(saved.unlocked)||1));level=unlocked}catch(_){}
 const start=$('burpStart'),action=$('burpAction'),next=$('burpNext'),feedback=$('burpFeedback');
 if(!start||!action||!next||!feedback)return;
 const current=()=>levels[level-1],volume=()=>current().volume;
 const setFeedback=(text,type='')=>{feedback.textContent=text;feedback.className='burp-game-feedback'+(type?' '+type:'')};
 function paint(){
  const item=current(),percent=Math.round(item.volume*100);
  $('burpLevelLabel').textContent='УРОВЕНЬ '+level+' / 7';
  $('burpSoundLevel').textContent='ГРОМКОСТЬ '+percent+'%';
  $('burpVolumeFill').style.width=percent+'%';
  $('burpTaskTitle').textContent=item.title;
  $('burpTaskText').textContent=item.task;
  $('burpProgressText').textContent=progress+' / '+item.count;
  $('burpProgressFill').style.width=(progress/item.count*100)+'%';
  action.textContent=item.kind==='hold'||item.kind==='doubleHold'?'ЗАЖАТЬ И ОТПУСТИТЬ':'РЫГНУТЬ';
  action.disabled=!running;
  start.disabled=running;
  start.textContent=running?'ЗАДАНИЕ ИДЁТ…':'НАЧАТЬ ЗАДАНИЕ';
 }
 function stopTimer(){if(timer){clearTimeout(timer);timer=0}}
 function persist(){try{localStorage.setItem(STORE,JSON.stringify({unlocked,level:Math.min(level,unlocked)}))}catch(_){}}
 function makeBurp(){
  const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return;
  try{
   if(!audioContext)audioContext=new Audio();
   const ctx=audioContext,now=ctx.currentTime,master=ctx.createGain(),filter=ctx.createBiquadFilter(),osc=ctx.createOscillator(),sub=ctx.createOscillator(),subGain=ctx.createGain();
   const loudness=volume();master.gain.setValueAtTime(.0001,now);master.gain.exponentialRampToValueAtTime(loudness,now+.025);master.gain.exponentialRampToValueAtTime(.0001,now+.72);
   filter.type='lowpass';filter.frequency.setValueAtTime(420,now);filter.frequency.exponentialRampToValueAtTime(115,now+.68);filter.Q.value=1.2;
   osc.type='sawtooth';osc.frequency.setValueAtTime(118-level*4,now);osc.frequency.exponentialRampToValueAtTime(43,now+.62);
   sub.type='sine';sub.frequency.setValueAtTime(58,now);sub.frequency.exponentialRampToValueAtTime(32,now+.65);subGain.gain.value=.45;
   osc.connect(filter);sub.connect(subGain);subGain.connect(filter);filter.connect(master);master.connect(ctx.destination);
   osc.start(now);sub.start(now);osc.stop(now+.74);sub.stop(now+.74);
  }catch(error){console.warn('[BLOODCHAOS BURP] Audio effect unavailable',error)}
 }
 function fail(message){
  if(!running)return;running=false;stopTimer();holdStarted=0;progress=0;events=[];setFeedback(message||'Не получилось. Попробуй ещё раз — уровень не потерян.','fail');paint();
 }
 function complete(){
  if(!running)return;running=false;stopTimer();holdStarted=0;makeBurp();unlocked=Math.max(unlocked,Math.min(7,level+1));persist();next.classList.remove('hidden');next.textContent=level===7?'ПОВТОРИТЬ 7 УРОВЕНЬ':'ОТКРЫТЬ УРОВЕНЬ '+(level+1);setFeedback(level===7?'СЕДЬМОЙ УРОВЕНЬ ПРОЙДЕН! ТЫ КОРОЛЬ ОТРЫЖКИ.':'Задание выполнено! Звук стал громче. Следующий уровень открыт.','success');paint();
 }
 function addTap(){
  if(!running||current().kind==='hold'||current().kind==='doubleHold')return;
  const now=performance.now(),item=current();
  if(item.kind==='rhythm'&&events.length){const gap=now-events[events.length-1];if(gap<300)return;if(gap>900){fail('Сбился ритм. Начни задание заново.');return}}
  if(item.kind==='tap'&&events.length&&now-events[0]>item.time*1000){fail('Время вышло. Попробуй ещё раз.');return}
  events.push(now);progress=events.length;$('burpProgressText').textContent=progress+' / '+item.count;$('burpProgressFill').style.width=(progress/item.count*100)+'%';
  if(progress>=item.count)complete();
 }
 function startChallenge(){
  stopTimer();running=true;progress=0;events=[];holdStarted=0;next.classList.add('hidden');setFeedback('Поехали! Выполни задание до окончания времени.');paint();timer=setTimeout(()=>fail('Время вышло. Нажми «Начать задание» и попробуй снова.'),current().time*1000);
 }
 function holdDown(event){
  if(!running||!(current().kind==='hold'||current().kind==='doubleHold'))return;
  event.preventDefault();if(holdStarted)return;holdStarted=performance.now();action.classList.add('is-holding');
 }
 function holdUp(event){
  if(!running||!holdStarted)return;
  event.preventDefault();const duration=performance.now()-holdStarted;holdStarted=0;action.classList.remove('is-holding');
  const item=current();if(duration<item.min){setFeedback('Нужно удерживать чуть дольше. Попробуй ещё раз.');return}
  if(duration>item.max){fail('Передержал! Начни задание заново.');return}
  progress++;$('burpProgressText').textContent=progress+' / '+item.count;$('burpProgressFill').style.width=(progress/item.count*100)+'%';
  if(progress>=item.count)complete();else setFeedback('Отлично! Осталось '+(item.count-progress)+'.');
 }
 start.addEventListener('click',startChallenge);
 action.addEventListener('click',()=>{if(current().kind==='tap'||current().kind==='rhythm')addTap()});
 action.addEventListener('pointerdown',holdDown);
 action.addEventListener('pointerup',holdUp);
 action.addEventListener('pointercancel',holdUp);
 next.addEventListener('click',()=>{
  if(level===7){progress=0;paint();startChallenge();return}
  level=Math.min(7,unlocked);progress=0;events=[];next.classList.add('hidden');persist();paint();setFeedback('Новый уровень открыт. Звук станет громче после следующего задания.');
 });
 paint();setFeedback('Пройди задание, чтобы открыть следующий уровень.');
})();