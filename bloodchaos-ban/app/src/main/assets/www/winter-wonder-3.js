/* BLOODCHAOS · WINTER WONDER · daily ten-riddle challenge and tree styles */
(()=>{'use strict';
 const experience=document.querySelector('.tree-experience'),stage=document.querySelector('.tree-stage');
 if(!experience||!stage||document.getElementById('winterTree3Panel'))return;
 const $=id=>document.getElementById(id),STORAGE='bc_tree_garage';
 const STYLES=[{id:'emerald',name:'ИЗУМРУД',desc:'Классическая ель'},{id:'gold',name:'РОСКОШЬ',desc:'Тёплое золотое сияние'},{id:'frost',name:'ЛЕДЯНАЯ',desc:'Северный иней'},{id:'crimson',name:'BLOOD',desc:'Багровая зимняя ночь'},{id:'neon',name:'АУРОРА',desc:'Полярная энергия'}];
 const read=()=>{try{const v=JSON.parse(localStorage.getItem(STORAGE)||'{}');return v&&typeof v==='object'?v:{}}catch(e){return{}}};
 let saved=read(),riddleBusy=false,riddleLoading=false,riddleLoaded=false,currentQuestionNumber=0;
 const save=()=>{try{localStorage.setItem(STORAGE,JSON.stringify(saved))}catch(e){}};
 const panel=document.createElement('section');panel.id='winterTree3Panel';panel.className='winter-tree3-panel';
 panel.innerHTML=`
  <div class="winter-tree3-heading"><div><small>WINTER WONDER · CUSTOM TREE</small><h3>ТВОЯ НОВОГОДНЯЯ ЁЛКА</h3></div><span class="winter-tree3-free">ВСЁ БЕСПЛАТНО</span></div>
  <p class="winter-tree3-intro">Выбирай оформление, игрушки и украшения в мастерской. Все стили доступны сразу — без покупок, уровней и заданий.</p>
  <div class="winter-riddle-card" id="winterRiddleCard">
   <div class="winter-riddle-kicker">✦ ЕЖЕДНЕВНОЕ ИСПЫТАНИЕ · WINTER WONDER</div>
   <div class="winter-riddle-title-row"><h3>ЗАГАДКИ ДНЯ</h3><b id="winterRiddleCounter">10 ЗАГАДОК</b></div>
   <div class="winter-riddle-progress"><i id="winterRiddleProgress"></i></div>
   <div class="winter-riddle-progress-copy"><span id="winterRiddleProgressText">0 / 10 ОТВЕТОВ</span><span id="winterRiddleRewardTotal">0 BCOIN</span></div>
   <div class="winter-riddle-number" id="winterRiddleNumber">ЗАГАДКА 1 ИЗ 10</div>
   <p class="winter-riddle-copy" id="winterRiddleQuestion">Загружаем первую загадку…</p>
   <div class="winter-riddle-answer"><input id="winterRiddleAnswer" type="text" maxlength="160" autocomplete="off" placeholder="Введи свой ответ"><button type="button" id="winterRiddleSubmit">ОТВЕТИТЬ</button></div>
   <div class="winter-riddle-status" id="winterRiddleStatus">За каждый правильный ответ — 50 BCOIN. Ошибка не мешает перейти к следующей загадке.</div>
   <div class="winter-riddle-reward">НАГРАДА ЗА ПРАВИЛЬНЫЙ ОТВЕТ <b>+50 BCOIN</b></div>
  </div>
  <div class="winter-tree3-style-head"><b>СТИЛЬ ЁЛКИ</b><small>ВЫБИРАЙ И МЕНЯЙ В ЛЮБОЙ МОМЕНТ</small></div>
  <div class="winter-tree3-styles" id="winterTree3Styles"></div>
  <div class="winter-tree3-footer"><span id="winterTree3Status">УКРАШЕНИЯ И СТИЛИ ДОСТУПНЫ БЕСПЛАТНО</span><button type="button" id="winterTree3Gifts">ОТКРЫТЬ ПОДАРКИ</button></div>`;
 const workshop=experience.querySelector('.tree-workshop');if(workshop)workshop.insertAdjacentElement('afterend',panel);else experience.appendChild(panel);
 const openDailyRiddles=()=>{const card=$('winterRiddleCard'),panel=$('winterTree3Panel'),status=$('winterRiddleStatus'),trigger=$('treeRiddleJump');if(!card){if(trigger)trigger.textContent='✦ ЗАГАДКИ ВРЕМЕННО НЕДОСТУПНЫ';return;}if(panel){panel.hidden=false;panel.style.display='block';}card.hidden=false;card.style.display='block';card.classList.remove('riddle-focus');void card.offsetWidth;card.classList.add('riddle-focus');card.scrollIntoView({behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'center'});if(status)status.textContent=riddleLoading?'Загружаем вопрос с сервера…':'Открываем загадки дня…';if(trigger)trigger.textContent=riddleLoading?'✦ ЗАГРУЖАЕМ ЗАГАДКИ…':'✦ ЗАГАДКИ ДНЯ';if(riddleLoading)return;if(riddleLoaded&&currentQuestionNumber)return;riddleLoaded=false;void loadRiddle();};window.BloodChaosOpenWinterRiddles=openDailyRiddles;const riddleJumpButton=$('treeRiddleJump');if(riddleJumpButton)riddleJumpButton.addEventListener('click',event=>{event.preventDefault();event.stopPropagation();openDailyRiddles();});
 function applyStyle(id){const style=STYLES.find(s=>s.id===id);if(!style)return;saved=read();saved.treeStyle=id;save();if(typeof window.BloodChaosTreeSetColor==='function')window.BloodChaosTreeSetColor(id);stage.dataset.winterStyle=id;stage.classList.remove(...STYLES.map(s=>'winter-tree-style-'+s.id));stage.classList.add('winter-tree-style-'+id);renderStyles();const status=$('winterTree3Status');if(status)status.textContent='АКТИВНЫЙ СТИЛЬ: '+style.name;}
 function renderStyles(){saved=read();const active=saved.treeStyle||'emerald';$('winterTree3Styles').innerHTML=STYLES.map(s=>'<button type="button" class="winter-tree3-style '+(active===s.id?'active':'')+'" data-winter-tree-style="'+s.id+'" aria-pressed="'+(active===s.id?'true':'false')+'"><i class="winter-tree3-swatch '+s.id+'"></i><b>'+s.name+'</b><small>'+s.desc+'</small><em>БЕСПЛАТНО</em></button>').join('');}
 $('winterTree3Styles').addEventListener('click',e=>{const b=e.target.closest('[data-winter-tree-style]');if(b)applyStyle(b.dataset.winterTreeStyle)});
 $('winterTree3Gifts').addEventListener('click',()=>{const target=document.querySelector('[data-winter-gifts],.bc-ny-album-button,#winterWonderCollection,#winterGiftButton,#newYearGiftButton');if(target){target.click();return}const status=$('winterTree3Status');status.textContent='ПОДАРКИ ДОСТУПНЫ В РАЗДЕЛЕ WINTER WONDER';});
 function updateProgress(data){const done=Math.max(0,Math.min(10,Number(data.completedCount)||0)),earned=Math.max(0,Number(data.bcoinAwarded)||0),jump=$('treeRiddleJump');if(jump)jump.textContent='✦ ЗАГАДКИ ДНЯ · '+done+'/10';$('winterRiddleProgress').style.width=(done*10)+'%';$('winterRiddleProgressText').textContent=done+' / 10 ОТВЕТОВ';$('winterRiddleRewardTotal').textContent=earned+' BCOIN';$('winterRiddleCounter').textContent=done===10?'10 / 10 ГОТОВО':(10-done)+' ОСТАЛОСЬ';}
 function showComplete(data){currentQuestionNumber=0;updateProgress(data);$('winterRiddleNumber').textContent='ЕЖЕДНЕВНЫЙ РАУНД ЗАВЕРШЁН';$('winterRiddleQuestion').textContent='Ты решил все 10 загадок на сегодня. Возвращайся завтра за новой серией!';$('winterRiddleAnswer').value='';$('winterRiddleAnswer').disabled=true;$('winterRiddleSubmit').disabled=true;$('winterRiddleSubmit').textContent='ВСЕ ЗАГАДКИ РЕШЕНЫ';$('winterRiddleStatus').textContent='Правильных ответов: '+(Number(data.correctCount)||0)+' из 10. Всего начислено: '+(Number(data.bcoinAwarded)||0)+' BCOIN.';$('winterRiddleStatus').classList.remove('is-wrong');$('winterRiddleStatus').classList.add('is-correct');$('winterRiddleCard').classList.add('riddle-won');$('winterRiddleCard').classList.remove('riddle-lost');}
 function withRiddleTimeout(promise,ms=12000){let timer=0;return Promise.race([Promise.resolve(promise),new Promise((_,reject)=>{timer=window.setTimeout(()=>reject(new Error('Сервер загадок не ответил за 12 секунд. Нажми «Повторить загрузку».')),ms)})]).finally(()=>window.clearTimeout(timer));}
 async function loadRiddle(){
  if(riddleLoading)return;riddleLoading=true;
  const q=$('winterRiddleQuestion'),s=$('winterRiddleStatus'),input=$('winterRiddleAnswer'),button=$('winterRiddleSubmit'),jump=$('treeRiddleJump');riddleLoaded=false;
  if(!window.BloodChaosWinterRiddleAPI){q.textContent='Загадки временно недоступны.';s.textContent='Не удалось подключить сервер загадок. Нажми «Загадки дня» ещё раз, чтобы повторить загрузку.';input.disabled=true;button.disabled=false;button.dataset.next='true';button.textContent='ПОВТОРИТЬ ЗАГРУЗКУ';if(jump)jump.textContent='✦ ПОВТОРИТЬ ЗАГРУЗКУ';riddleLoading=false;return;}
  // Auth/session can finish after this module loads. The RPC wrapper waits for it;
  // do not short-circuit here or the first tap can be lost during startup.
  button.disabled=true;button.textContent='ЗАГРУЖАЕМ…';s.textContent='Подключаемся к серверу…';
  try{const res=await withRiddleTimeout(window.BloodChaosWinterRiddleAPI.action('load'));if(res?.error)throw res.error;const d=res?.data||{};updateProgress(d);
   if(d.completed||Number(d.completedCount)>=10){riddleLoaded=true;showComplete(d);return;}
   currentQuestionNumber=Number(d.questionNumber)||0;if(!currentQuestionNumber||!d.question)throw new Error('Сервер не вернул следующую загадку. Нажми, чтобы повторить загрузку.');
   q.textContent=d.question;$('winterRiddleNumber').textContent='ЗАГАДКА '+currentQuestionNumber+' ИЗ 10';input.value='';input.disabled=false;button.disabled=false;button.dataset.next='false';button.textContent='ОТВЕТИТЬ';s.textContent='Одна попытка на эту загадку. Если ошибёшься — просто переходи к следующей.';s.classList.remove('is-correct','is-wrong');$('winterRiddleCard').classList.remove('riddle-won','riddle-lost');riddleLoaded=true;
  }catch(err){s.textContent=err?.message||'Не удалось загрузить загадку. Нажми «Загадки дня», чтобы повторить.';button.disabled=false;button.dataset.next='true';button.textContent='ПОВТОРИТЬ ЗАГРУЗКУ';if(jump)jump.textContent='✦ ПОВТОРИТЬ ЗАГРУЗКУ';input.disabled=true;}
  finally{riddleLoading=false;const trigger=$('treeRiddleJump');if(trigger&&riddleLoaded)trigger.textContent='✦ ЗАГАДКИ ДНЯ · '+Math.max(0,Math.min(10,Number($('winterRiddleProgressText')?.textContent?.match(/\d+/)?.[0])||0))+'/10';}
 }
 async function submitRiddle(){if(riddleBusy)return;const input=$('winterRiddleAnswer'),button=$('winterRiddleSubmit'),status=$('winterRiddleStatus');if(button.dataset.next==='true'){await loadRiddle();return;}const answer=String(input.value||'').trim();if(!answer)return;if(!window.BloodChaosAuth?.isAuthenticated){status.textContent='Сначала войди в аккаунт.';return;}if(!currentQuestionNumber){status.textContent='Сначала загрузи загадку.';return;}riddleBusy=true;button.disabled=true;input.disabled=true;button.textContent='ПРОВЕРЯЕМ…';status.textContent='Проверяем ответ на сервере…';try{const res=await window.BloodChaosWinterRiddleAPI.action('answer',answer,currentQuestionNumber);if(res?.error)throw res.error;const d=res?.data||{};updateProgress(d);if(d.alreadyCompleted||d.completed||Number(d.completedCount)>=10){showComplete(d);return;}const correct=!!d.correct;status.textContent=correct?'Верно! +50 BCOIN начислены. Можешь переходить к следующей загадке.':'Ответ неверный. Эта загадка засчитана — остальные загадки всё ещё доступны.';status.classList.toggle('is-correct',correct);status.classList.toggle('is-wrong',!correct);$('winterRiddleCard').classList.toggle('riddle-won',correct);$('winterRiddleCard').classList.toggle('riddle-lost',!correct);button.dataset.next='true';button.disabled=false;button.textContent='СЛЕДУЮЩАЯ ЗАГАДКА';}catch(err){input.disabled=false;button.disabled=false;button.textContent='ОТВЕТИТЬ';status.textContent=err?.message||'Не удалось отправить ответ. Попробуй ещё раз.';}finally{riddleBusy=false;}}
 $('winterRiddleSubmit').addEventListener('click',submitRiddle);$('winterRiddleAnswer').addEventListener('keydown',e=>{if(e.key==='Enter')submitRiddle()});window.addEventListener('bc:auth-state',event=>{if(event.detail?.authenticated&&!riddleLoaded&&!riddleLoading)void loadRiddle();});window.addEventListener('focus',renderStyles);
 const tips=[
  'ПРОФИЛЬ И СТАТИСТИКА — следи за процентом побед, средним уроном и эффективностью техники.',
  'УМНЫЕ ЦЕЛИ — поставь план на сессию: 5 боёв, 10 000 урона или 3 победы. Выбери цель под свой темп.',
  'БРОНЯ И ПРОБИТИЕ — учитывай углы брони, тип снаряда и уязвимые зоны противника.',
  'ТАКТИКА — занимай укрытия, играй от рельефа и не открывай борта под выстрел.',
  'КЛАНОВЫЙ ЦЕНТР — следи за составом, активностью и общими целями команды.',
  'ПОДБОР ТЕХНИКИ — сравнивай роль танка, мобильность, обзор, броню и разовый урон.',
  'МОДИФИКАЦИИ — используй только разрешённые правилами игры моды и проверяй источник перед установкой.'
 ];
 let tipIndex=0;const tipNode=$('treeMemeText');
 if(tipNode){window.setInterval(()=>{tipIndex=(tipIndex+1)%tips.length;tipNode.classList.add('tree-tip-changing');window.setTimeout(()=>{tipNode.textContent=tips[tipIndex];tipNode.classList.remove('tree-tip-changing')},180)},6500);}
 renderStyles();applyStyle(saved.treeStyle||'emerald');loadRiddle();
})();