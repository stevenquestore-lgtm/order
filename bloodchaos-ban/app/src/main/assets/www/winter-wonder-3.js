/* BLOODCHAOS · WINTER WONDER 3.1 · free tree styles + one-shot daily riddle */
(()=>{'use strict';
 const experience=document.querySelector('.tree-experience');
 const stage=document.querySelector('.tree-stage');
 if(!experience||!stage||document.getElementById('winterTree3Panel'))return;
 const $=id=>document.getElementById(id);
 const STORAGE='bc_tree_garage';
 const STYLES=[
  {id:'emerald',name:'ИЗУМРУД',desc:'Классическая ель'},
  {id:'gold',name:'РОСКОШЬ',desc:'Тёплое золотое сияние'},
  {id:'frost',name:'ЛЕДЯНАЯ',desc:'Северный иней'},
  {id:'crimson',name:'BLOOD',desc:'Багровая зимняя ночь'},
  {id:'neon',name:'АУРОРА',desc:'Полярная энергия'}
 ];
 const read=()=>{try{const v=JSON.parse(localStorage.getItem(STORAGE)||'{}');return v&&typeof v==='object'?v:{}}catch(e){return{}}};
 let saved=read();
 const save=()=>{try{localStorage.setItem(STORAGE,JSON.stringify(saved))}catch(e){}};
 const panel=document.createElement('section');panel.id='winterTree3Panel';panel.className='winter-tree3-panel';
 panel.innerHTML=`
  <div class="winter-tree3-heading"><div><small>WINTER WONDER · CUSTOM TREE</small><h3>ТВОЯ НОВОГОДНЯЯ ЁЛКА</h3></div><span class="winter-tree3-free">ВСЁ БЕСПЛАТНО</span></div>
  <p class="winter-tree3-intro">Выбирай оформление, игрушки и украшения в мастерской. Все стили доступны сразу — без покупок, уровней и заданий.</p>
  <div class="winter-tree3-style-head"><b>СТИЛЬ ЁЛКИ</b><small>ВЫБИРАЙ И МЕНЯЙ В ЛЮБОЙ МОМЕНТ</small></div>
  <div class="winter-tree3-styles" id="winterTree3Styles"></div>
  <div class="winter-riddle-card" id="winterRiddleCard">
   <div class="winter-riddle-kicker">✦ ИСПЫТАНИЕ РАЗУМА · WINTER WONDER</div><h3>ЗАГАДКА ДНЯ</h3>
   <p class="winter-riddle-copy" id="winterRiddleQuestion">Загружаем загадку…</p>
   <div class="winter-riddle-answer"><input id="winterRiddleAnswer" type="text" maxlength="80" autocomplete="off" placeholder="Твой единственный ответ"><button type="button" id="winterRiddleSubmit">ОТВЕТИТЬ</button></div>
   <div class="winter-riddle-status" id="winterRiddleStatus">Одна попытка. Верный ответ принесёт 50 BCOIN.</div>
   <div class="winter-riddle-reward">НАГРАДА <b>+50 BCOIN</b></div>
  </div>
  <div class="winter-tree3-footer"><span id="winterTree3Status">УКРАШЕНИЯ И СТИЛИ ДОСТУПНЫ БЕСПЛАТНО</span><button type="button" id="winterTree3Gifts">ОТКРЫТЬ ПОДАРКИ</button></div>
 `;
 const workshop=experience.querySelector('.tree-workshop');if(workshop)workshop.insertAdjacentElement('afterend',panel);else experience.appendChild(panel);
 function applyStyle(id){const style=STYLES.find(s=>s.id===id);if(!style)return;saved=read();saved.treeStyle=id;save();if(typeof window.BloodChaosTreeSetColor==='function')window.BloodChaosTreeSetColor(id);stage.dataset.winterStyle=id;stage.classList.remove(...STYLES.map(s=>'winter-tree-style-'+s.id));stage.classList.add('winter-tree-style-'+id);renderStyles();const status=$('winterTree3Status');if(status)status.textContent='АКТИВНЫЙ СТИЛЬ: '+style.name;}
 function renderStyles(){saved=read();const active=saved.treeStyle||'emerald';$('winterTree3Styles').innerHTML=STYLES.map(s=>'<button type="button" class="winter-tree3-style '+(active===s.id?'active':'')+'" data-winter-tree-style="'+s.id+'" aria-pressed="'+(active===s.id?'true':'false')+'"><i class="winter-tree3-swatch '+s.id+'"></i><b>'+s.name+'</b><small>'+s.desc+'</small><em>БЕСПЛАТНО</em></button>').join('');}
 $('winterTree3Styles').addEventListener('click',e=>{const b=e.target.closest('[data-winter-tree-style]');if(b)applyStyle(b.dataset.winterTreeStyle)});
 $('winterTree3Gifts').addEventListener('click',()=>{const target=document.querySelector('[data-winter-gifts],.bc-ny-album-button,#winterWonderCollection,#winterGiftButton,#newYearGiftButton');if(target){target.click();return}const status=$('winterTree3Status');status.textContent='ПОДАРКИ ДОСТУПНЫ В РАЗДЕЛЕ WINTER WONDER';});
 let riddleBusy=false;
 async function loadRiddle(){const q=$('winterRiddleQuestion'),s=$('winterRiddleStatus'),input=$('winterRiddleAnswer'),button=$('winterRiddleSubmit');if(!window.BloodChaosWinterRiddleAPI){q.textContent='Загадка временно недоступна.';s.textContent='Обнови приложение после подключения сервера загадок.';button.disabled=true;return;}if(!window.BloodChaosAuth?.isAuthenticated){q.textContent='Загадки доступны после входа в аккаунт.';s.textContent='Войди или зарегистрируйся, чтобы получить шанс на +50 BCOIN.';input.disabled=true;button.disabled=true;return;}button.disabled=true;s.textContent='Подключаемся к серверу…';try{const res=await window.BloodChaosWinterRiddleAPI.action('load');if(res?.error)throw res.error;const d=res?.data||{};q.textContent=d.question||'Загадка не найдена.';if(d.attempted){input.disabled=true;button.disabled=true;s.textContent=d.correct?'Верно! Награда +50 BCOIN уже начислена.':'Попытка использована. Сегодня второй попытки не будет.';s.classList.toggle('is-correct',!!d.correct);s.classList.toggle('is-wrong',!d.correct);}else{input.disabled=false;button.disabled=false;s.textContent='Одна попытка. Подумай внимательно — ответ изменить нельзя.';}}catch(err){s.textContent=err?.message||'Не удалось загрузить загадку. Попробуй позже.';button.disabled=true;}}
 async function submitRiddle(){if(riddleBusy)return;const input=$('winterRiddleAnswer'),button=$('winterRiddleSubmit'),status=$('winterRiddleStatus'),answer=String(input.value||'').trim();if(!answer)return; if(!window.BloodChaosAuth?.isAuthenticated){status.textContent='Сначала войди в аккаунт.';return;}riddleBusy=true;button.disabled=true;input.disabled=true;status.textContent='Проверяем ответ…';try{const res=await window.BloodChaosWinterRiddleAPI.action('answer',answer);if(res?.error)throw res.error;const d=res?.data||{};if(d.alreadyAttempted){status.textContent=d.correct?'Эта загадка уже решена. +50 BCOIN начислены.':'Попытка уже использована. Сегодня больше ответить нельзя.';return;}status.textContent=d.correct?'БЛЕСТЯЩЕ! Ответ верный — +50 BCOIN начислены.':'Неверно. Попытка сгорела. Следующая загадка появится завтра.';status.classList.toggle('is-correct',!!d.correct);status.classList.toggle('is-wrong',!d.correct);$('winterRiddleCard').classList.add(d.correct?'riddle-won':'riddle-lost');}catch(err){input.disabled=false;button.disabled=false;status.textContent=err?.message||'Не удалось отправить ответ. Попробуй ещё раз.';}finally{riddleBusy=false;}}
 $('winterRiddleSubmit').addEventListener('click',submitRiddle);$('winterRiddleAnswer').addEventListener('keydown',e=>{if(e.key==='Enter')submitRiddle()});
 window.addEventListener('bc:auth-state',loadRiddle);window.addEventListener('focus',()=>{renderStyles();loadRiddle()});
 renderStyles();applyStyle(saved.treeStyle||'emerald');loadRiddle();
})();
