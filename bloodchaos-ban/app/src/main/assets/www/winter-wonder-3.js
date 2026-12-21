/* BLOODCHAOS · WINTER WONDER 3.0 · tree progression, missions and styles */
(()=> {
 'use strict';
 const experience=document.querySelector('.tree-experience');
 const stage=document.querySelector('.tree-stage');
 if(!experience||!stage||document.getElementById('winterTree3Panel'))return;
 const $=id=>document.getElementById(id);
 const STORAGE='bc_tree_garage';
 const LEVELS=[0,1,3,5,8,12,17,23,30,40];
 const STYLES=[
  {id:'emerald',name:'ИЗУМРУД',level:1,desc:'Классическая ель'},
  {id:'gold',name:'РОСКОШЬ',level:3,desc:'Тёплое золотое сияние'},
  {id:'frost',name:'ЛЕДЯНАЯ',level:5,desc:'Северный иней'},
  {id:'crimson',name:'BLOOD',level:8,desc:'Багровая зимняя ночь'},
  {id:'neon',name:'АУРОРА',level:10,desc:'Полярная энергия'}
 ];
 const read=(key,fallback)=>{try{const v=JSON.parse(localStorage.getItem(key));return v&&typeof v==='object'?v:fallback}catch(e){return fallback}};
 const stats=()=>read('bc_arcade',{});
 let saved=read(STORAGE,{});
 const safeInt=v=>Number.isFinite(Number(v))?Math.max(0,Math.floor(Number(v))):0;
 const played=()=>safeInt(stats().played);
 const wins=()=>safeInt(stats().duelWins);
 const unlocked=()=>Array.isArray(saved.unlocked)?saved.unlocked:[];
 const equipped=()=>Array.isArray(saved.equipped)?saved.equipped:[];
 const save=()=>{try{localStorage.setItem(STORAGE,JSON.stringify(saved))}catch(e){}};
 const levelForGames=count=>{let level=1;for(let i=0;i<LEVELS.length;i++)if(count>=LEVELS[i])level=i+1;return level};
 const derived=levelForGames(played());
 saved.treeLevel=Math.max(1,Math.min(10,Math.max(safeInt(saved.treeLevel)||1,derived)));
 saved.treeMissions=saved.treeMissions&&typeof saved.treeMissions==='object'?saved.treeMissions:{};
 saved.treeStyles=Array.isArray(saved.treeStyles)?saved.treeStyles:[];
 STYLES.forEach(style=>{if(saved.treeLevel>=style.level&&!saved.treeStyles.includes(style.id))saved.treeStyles.push(style.id)});
 save();
 const panel=document.createElement('section');
 panel.id='winterTree3Panel';
 panel.className='winter-tree3-panel';
 panel.innerHTML=`
  <div class="winter-tree3-heading">
   <div><small>WINTER WONDER · TREE PROGRESSION</small><h3>РАЗВИТИЕ ЁЛКИ</h3></div>
   <span class="winter-tree3-level" id="winterTree3Level">УР. 1 / 10</span>
  </div>
  <div class="winter-tree3-progress"><i id="winterTree3Progress"></i></div>
  <div class="winter-tree3-progress-copy"><span id="winterTree3ProgressLabel">ПЕРВЫЙ СВЕТ</span><b id="winterTree3ProgressValue">0 / 1 БОЙ</b></div>
  <div class="winter-tree3-style-head"><b>АТМОСФЕРА ЁЛКИ</b><small>НОВЫЕ СТИЛИ ОТКРЫВАЮТСЯ С УРОВНЕМ</small></div>
  <div class="winter-tree3-styles" id="winterTree3Styles"></div>
  <div class="winter-tree3-mission-head"><b>ЗИМНИЕ ИСПЫТАНИЯ</b><small id="winterTree3MissionCount">0 / 4</small></div>
  <div class="winter-tree3-missions" id="winterTree3Missions"></div>
  <div class="winter-tree3-footer"><span id="winterTree3Status">ПРОГРЕСС СОХРАНЯЕТСЯ НА ЭТОМ УСТРОЙСТВЕ</span><button type="button" id="winterTree3Gifts">ОТКРЫТЬ ПОДАРКИ</button></div>`;
 const workshop=experience.querySelector('.tree-workshop');
 if(workshop)workshop.insertAdjacentElement('afterend',panel);else experience.appendChild(panel);
 const missions=[
  {id:'first_light',title:'ПЕРВЫЙ СВЕТ',desc:'Сыграй первый бой',goal:1,value:()=>played(),reward:'Открывает развитие ёлки'},
  {id:'winter_victory',title:'ЗИМНЯЯ ПОБЕДА',desc:'Одержи 3 победы',goal:3,value:()=>wins(),reward:'Знак зимнего командира'},
  {id:'decorator',title:'МАСТЕР УКРАШЕНИЙ',desc:'Установи 3 украшения одновременно',goal:3,value:()=>equipped().length,reward:'Особая отметка коллекционера'},
  {id:'collector',title:'ХРАНИТЕЛЬ КОЛЛЕКЦИИ',desc:'Открой 10 украшений',goal:10,value:()=>unlocked().length,reward:'Секретный статус коллекции'}
 ];
 const styleName=id=>(STYLES.find(s=>s.id===id)||STYLES[0]).name;
 function applyStyle(id){
  saved=read(STORAGE,{});
  const style=STYLES.find(s=>s.id===id);
  if(!style||saved.treeLevel<style.level)return;
  saved.treeStyle=id;
  save();
  if(typeof window.BloodChaosTreeSetColor==='function')window.BloodChaosTreeSetColor(id);
  stage.dataset.winterStyle=id;
  stage.classList.remove('winter-tree-style-emerald','winter-tree-style-gold','winter-tree-style-frost','winter-tree-style-crimson','winter-tree-style-neon');
  stage.classList.add('winter-tree-style-'+id);
  document.querySelectorAll('[data-winter-tree-style]').forEach(button=>{
   const active=button.dataset.winterTreeStyle===id;
   button.classList.toggle('active',active);
   button.setAttribute('aria-pressed',active?'true':'false');
  });
  const status=$('winterTree3Status');
  if(status)status.textContent='АКТИВНЫЙ СТИЛЬ: '+styleName(id);
 }
 function render(){
  saved=read(STORAGE,{});
  saved.treeMissions=saved.treeMissions&&typeof saved.treeMissions==='object'?saved.treeMissions:{};
  saved.treeStyles=Array.isArray(saved.treeStyles)?saved.treeStyles:[];
  const count=played(),level=Math.max(1,Math.min(10,Math.max(safeInt(saved.treeLevel)||1,levelForGames(count))));
  saved.treeLevel=level;
  STYLES.forEach(style=>{if(level>=style.level&&!saved.treeStyles.includes(style.id))saved.treeStyles.push(style.id)});
  const currentThreshold=LEVELS[level-1]||0,nextThreshold=LEVELS[level]??currentThreshold;
  const ratio=level===10?100:Math.max(0,Math.min(100,(count-currentThreshold)/Math.max(1,nextThreshold-currentThreshold)*100));
  $('winterTree3Level').textContent='УР. '+level+' / 10';
  $('winterTree3Progress').style.width=ratio+'%';
  $('winterTree3ProgressLabel').textContent=level===10?'ЛЕГЕНДАРНАЯ ЁЛКА':'ДО СЛЕДУЮЩЕГО УРОВНЯ';
  $('winterTree3ProgressValue').textContent=level===10?'МАКСИМАЛЬНЫЙ УРОВЕНЬ':count+' / '+nextThreshold+' БОЁВ';
  $('winterTree3Styles').innerHTML=STYLES.map(style=>{
   const open=level>=style.level,active=(saved.treeStyle||'emerald')===style.id;
   return '<button type="button" class="winter-tree3-style '+(open?'':'locked')+' '+(active?'active':'')+'" data-winter-tree-style="'+style.id+'" '+(open?'':'disabled')+' aria-pressed="'+(active?'true':'false')+'"><i class="winter-tree3-swatch '+style.id+'"></i><b>'+style.name+'</b><small>'+(open?style.desc:'ОТКРОЕТСЯ НА УР. '+style.level)+'</small></button>';
  }).join('');
  const completed=missions.filter(m=>m.value()>=m.goal).length;
  $('winterTree3MissionCount').textContent=completed+' / '+missions.length;
  $('winterTree3Missions').innerHTML=missions.map(m=>{
   const value=Math.min(m.goal,m.value()),done=value>=m.goal;
   if(done&&!saved.treeMissions[m.id])saved.treeMissions[m.id]=true;
   return '<article class="winter-tree3-mission '+(done?'complete':'')+'"><span class="winter-tree3-mission-mark">'+(done?'✓':'✧')+'</span><div><b>'+m.title+'</b><small>'+m.desc+'</small><em>'+m.reward+'</em></div><strong>'+value+' / '+m.goal+'</strong></article>';
  }).join('');
  save();
  const active=saved.treeStyle||'emerald';
  if(typeof window.BloodChaosTreeSetColor==='function')window.BloodChaosTreeSetColor(active);
  stage.dataset.winterStyle=active;
  stage.classList.add('winter-tree-style-'+active);
 }
 $('winterTree3Styles').addEventListener('click',event=>{
  const button=event.target.closest('[data-winter-tree-style]');
  if(button&&!button.disabled)applyStyle(button.dataset.winterTreeStyle);
 });
 $('winterTree3Gifts').addEventListener('click',()=>{
  const target=document.querySelector('[data-winter-gifts],.bc-ny-album-button,#winterWonderCollection,#winterGiftButton,#newYearGiftButton');
  if(target){target.click();return}
  const gift=document.querySelector('.gift,[data-open-gift],#gift');
  if(gift){gift.click();return}
  const status=$('winterTree3Status');
  status.textContent='ПОДАРКИ И ЗИМНИЙ АЛЬБОМ ДОСТУПНЫ В РАЗДЕЛЕ WINTER WONDER';
 });
 window.addEventListener('storage',render);
 window.addEventListener('focus',render);
 window.addEventListener('bc-tree-3d-change',render);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)render()});
 render();
})();