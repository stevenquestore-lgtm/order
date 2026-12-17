(()=>{'use strict';
const root=document.getElementById('bcUnderground');if(!root)return;
const $=id=>document.getElementById(id);
const groups=[
 {id:'operations',label:'ОПЕРАЦИИ',icon:'01',head:'СЕКРЕТНЫЕ ОПЕРАЦИИ',ids:['bcUndergroundMissions']},
 {id:'bosses',label:'БОССЫ',icon:'02',head:'БОССЫ БУНКЕРА',ids:['bcUndergroundBossSection']},
 {id:'rooms',label:'КОМНАТЫ',icon:'03',head:'ЗАПЕЧАТАННЫЕ КОМНАТЫ',ids:['bcUndergroundRooms','bcUndergroundRoomExplorer']},
 {id:'story',label:'СЮЖЕТ',icon:'04',head:'СЮЖЕТНАЯ КАМПАНИЯ',ids:['bcUndergroundStory']},
 {id:'dossier',label:'ДОСЬЕ',icon:'05',head:'КОЛЛЕКЦИЯ И СЕКРЕТНАЯ КОНЦОВКА',extraHead:'СЕКРЕТНОЕ ДОСЬЕ',ids:['bcUndergroundSecretCodex','bcUndergroundDossier']}
];
const instructions={
 op01:['АРКАДА','Открой любой режим аркады и заверши одну сессию с подтверждённой наградой.','АРКАДА → ЛЮБОЙ РЕЖИМ'],
 op02:['БОЕВОЙ ТИР','Заверши три сессии боевого тира.','АРКАДА → БОЕВОЙ ТИР'],
 op03:['ТАКТИЧЕСКАЯ ВИКТОРИНА','Пройди три викторины. После выполнения откроется Шифровая комната.','АРКАДА → ВИКТОРИНА'],
 op04:['STEEL ARENA','Заверши одну подтверждённую операцию на Стальной арене.','STEEL ARENA'],
 op05:['STEEL ARENA','Набери 20 подтверждённых уничтожений в Steel Arena.','STEEL ARENA → БОЕВОЙ РЕЖИМ'],
 op06:['STEEL ARENA','Дойди до пятой подтверждённой волны. Откроется Запечатанный архив.','STEEL ARENA → ВЫЖИВАНИЕ / ВОЛНЫ'],
 op07:['STEEL ARENA · БОСС','Победи первого босса Steel Arena. После этого откроется Страж архива.','STEEL ARENA → БОССЫ'],
 op08:['АРКАДА','Заверши десять подтверждённых аркадных операций.','АРКАДА → ЛЮБОЙ РЕЖИМ'],
 op09:['STEEL ARENA · БОССЫ','Победи трёх подтверждённых боссов Steel Arena. Откроется Ядро бункера.','STEEL ARENA → БОССЫ'],
 op10:['ФИНАЛЬНЫЙ РУБЕЖ','Нужно одновременно: 5 побед Steel Arena, 5 побеждённых боссов и 20 аркадных сессий.','STEEL ARENA + АРКАДА']
};
function makeTabs(){
 if(root.querySelector('.bc-u2-tabs'))return;
 const hero=root.querySelector('.bc-underground-hero');if(!hero)return;
 const nav=document.createElement('nav');nav.className='bc-u2-tabs';nav.setAttribute('aria-label','Разделы BCOIN UNDERGROUND');
 nav.innerHTML=groups.map((g,i)=>'<button type="button" data-u2-tab="'+g.id+'" aria-selected="'+(i===0?'true':'false')+'"><small>'+g.icon+'</small><span>'+g.label+'</span></button>').join('');
 hero.after(nav);
 const panels=[];
 for(const group of groups){
  const panel=document.createElement('section');panel.className='bc-u2-panel';panel.dataset.u2Panel=group.id;
  const nodes=Array.from(root.children);
  const heading=nodes.find(n=>n.classList?.contains('bc-underground-section-head')&&n.textContent.includes(group.head));
  if(heading)panel.appendChild(heading);
  if(group.extraHead){const extra=nodes.find(n=>n.classList?.contains('bc-underground-section-head')&&n.textContent.includes(group.extraHead));if(extra)panel.appendChild(extra)}
  for(const id of group.ids){const node=$(id);if(node)panel.appendChild(node)}
  root.insertBefore(panel,root.querySelector('.bc-underground-foot')||null);panels.push(panel);
 }
 const foot=root.querySelector('.bc-underground-foot');if(foot)root.appendChild(foot);
 nav.addEventListener('click',e=>{
  const button=e.target.closest('[data-u2-tab]');if(!button)return;
  const target=button.dataset.u2Tab;
  nav.querySelectorAll('[data-u2-tab]').forEach(b=>b.setAttribute('aria-selected',b===button?'true':'false'));
  panels.forEach(p=>p.hidden=p.dataset.u2Panel!==target);
 });
 panels.forEach(p=>p.hidden=p.dataset.u2Panel!=='operations');
 nav.querySelector('[data-u2-tab="operations"]')?.classList.add('is-active');
 nav.addEventListener('click',()=>nav.querySelectorAll('[data-u2-tab]').forEach(b=>b.classList.toggle('is-active',b.getAttribute('aria-selected')==='true')));
}
function decorateMissions(){
 const host=$('bcUndergroundMissions');if(!host)return;
 const cards=Array.from(host.querySelectorAll('.bc-underground-mission'));
 if(!cards.length)return;
 let nextAssigned=false;
 cards.forEach((card,index)=>{
  if(card.dataset.u2Decorated==='1')return;
  card.dataset.u2Decorated='1';
  const id=(card.querySelector('[data-underground-claim]')?.getAttribute('data-underground-claim'))||'op'+String(index+1).padStart(2,'0');
  const info=instructions[id];if(!info)return;
  const claimed=card.classList.contains('is-claimed'),ready=card.classList.contains('is-ready');
  const next=!claimed&&!nextAssigned;if(next)nextAssigned=true;
  card.classList.add('bc-u2-operation');if(next)card.classList.add('is-next');
  const top=card.querySelector('.bc-underground-mission-top');
  if(top){const step=document.createElement('span');step.className='bc-u2-step';step.textContent=String(index+1).padStart(2,'0')+' / 10';top.prepend(step)}
  const story=card.querySelector('.bc-underground-story');
  const guide=document.createElement('div');guide.className='bc-u2-guide';
  guide.innerHTML='<small>ГДЕ ВЫПОЛНЯТЬ · '+info[0]+'</small><p>'+info[1]+'</p><b>'+info[2]+'</b>';
  if(story)story.after(guide);else card.appendChild(guide);
  const status=document.createElement('div');status.className='bc-u2-state '+(claimed?'is-done':ready?'is-ready':next?'is-next':'');
  status.textContent=claimed?'ЭТАП ЗАКРЫТ':ready?'МОЖНО ЗАБРАТЬ НАГРАДУ':next?'ТВОЯ СЛЕДУЮЩАЯ ЦЕЛЬ':'СЛЕДУЮЩИЙ ЭТАП';
  const action=card.querySelector('.bc-underground-claim');if(action)action.before(status);
 });
}
function observe(){
 makeTabs();decorateMissions();
 const host=$('bcUndergroundMissions');
 if(host&&!host.dataset.u2Observer){host.dataset.u2Observer='1';new MutationObserver(()=>decorateMissions()).observe(host,{childList:true,subtree:true})}
}
observe();
new MutationObserver(observe).observe(root,{childList:true,subtree:false});
window.addEventListener('bc:auth-state',()=>setTimeout(observe,80));
window.addEventListener('bc-view-changed',()=>setTimeout(observe,80));
})();