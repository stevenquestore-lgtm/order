/* BLOODCHAOS · WINTER WONDER · seasonal tree styles */
(()=>{'use strict';
 const experience=document.querySelector('.tree-experience'),stage=document.querySelector('.tree-stage');
 if(!experience||!stage||document.getElementById('winterTree3Panel'))return;
 const $=id=>document.getElementById(id),STORAGE='bc_tree_garage';
 const STYLES=[{id:'emerald',name:'ИЗУМРУД',desc:'Классическая ель'},{id:'gold',name:'РОСКОШЬ',desc:'Тёплое золотое сияние'},{id:'frost',name:'ЛЕДЯНАЯ',desc:'Северный иней'},{id:'crimson',name:'BLOOD',desc:'Багровая зимняя ночь'},{id:'neon',name:'АУРОРА',desc:'Полярная энергия'}];
 const read=()=>{try{const v=JSON.parse(localStorage.getItem(STORAGE)||'{}');return v&&typeof v==='object'?v:{}}catch(e){return{}}};
 let saved=read();
 const save=()=>{try{localStorage.setItem(STORAGE,JSON.stringify(saved))}catch(e){}};
 const panel=document.createElement('section');panel.id='winterTree3Panel';panel.className='winter-tree3-panel';
 panel.innerHTML=`
  <div class="winter-tree3-heading"><div><small>WINTER WONDER · CUSTOM TREE</small><h3>ТВОЯ НОВОГОДНЯЯ ЁЛКА</h3></div><span class="winter-tree3-free">ВСЁ БЕСПЛАТНО</span></div>
  <p class="winter-tree3-intro">Выбирай оформление, игрушки и украшения в мастерской. Все стили доступны сразу — без покупок, уровней и заданий.</p>
  <div class="winter-tree3-style-head"><b>СТИЛЬ ЁЛКИ</b><small>ВЫБИРАЙ И МЕНЯЙ В ЛЮБОЙ МОМЕНТ</small></div>
  <div class="winter-tree3-styles" id="winterTree3Styles"></div>
  <div class="winter-tree3-footer"><span id="winterTree3Status">УКРАШЕНИЯ И СТИЛИ ДОСТУПНЫ БЕСПЛАТНО</span><button type="button" id="winterTree3Gifts">ОТКРЫТЬ ПОДАРКИ</button></div>`;
 const workshop=experience.querySelector('.tree-workshop');if(workshop)workshop.insertAdjacentElement('afterend',panel);else experience.appendChild(panel);
 function applyStyle(id){const style=STYLES.find(s=>s.id===id);if(!style)return;saved=read();saved.treeStyle=id;save();if(typeof window.BloodChaosTreeSetColor==='function')window.BloodChaosTreeSetColor(id);stage.dataset.winterStyle=id;stage.classList.remove(...STYLES.map(s=>'winter-tree-style-'+s.id));stage.classList.add('winter-tree-style-'+id);renderStyles();const status=$('winterTree3Status');if(status)status.textContent='АКТИВНЫЙ СТИЛЬ: '+style.name;}
 function renderStyles(){saved=read();const active=saved.treeStyle||'emerald';$('winterTree3Styles').innerHTML=STYLES.map(s=>'<button type="button" class="winter-tree3-style '+(active===s.id?'active':'')+'" data-winter-tree-style="'+s.id+'" aria-pressed="'+(active===s.id?'true':'false')+'"><i class="winter-tree3-swatch '+s.id+'"></i><b>'+s.name+'</b><small>'+s.desc+'</small><em>БЕСПЛАТНО</em></button>').join('');}
 $('winterTree3Styles').addEventListener('click',e=>{const b=e.target.closest('[data-winter-tree-style]');if(b)applyStyle(b.dataset.winterTreeStyle)});
 $('winterTree3Gifts').addEventListener('click',()=>{const target=document.querySelector('[data-winter-gifts],.bc-ny-album-button,#winterWonderCollection,#winterGiftButton,#newYearGiftButton');if(target){target.click();return}const status=$('winterTree3Status');status.textContent='ПОДАРКИ ДОСТУПНЫ В РАЗДЕЛЕ WINTER WONDER';});
 window.addEventListener('focus',renderStyles);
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
 renderStyles();applyStyle(saved.treeStyle||'emerald');
})();