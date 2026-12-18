(()=>{
 'use strict';
 const root=document.getElementById('bcoin-central');
 const dashboard=document.getElementById('bcCentralDashboard');
 if(!root||!dashboard||dashboard.dataset.navigationReady==='1')return;
 dashboard.dataset.navigationReady='1';
 const headings=[...dashboard.querySelectorAll('.bc-central-heading')];
 const heading=(needle)=>headings.find(node=>node.textContent.toLowerCase().includes(needle.toLowerCase()));
 function foldRange(start,end,id,title,description,open=false){
  if(!start||!end||start.parentNode!==end.parentNode)return null;
  const parent=start.parentNode,details=document.createElement('details');
  details.className='bc-central-fold';details.id=id;details.open=open;
  const summary=document.createElement('summary');summary.className='bc-central-fold-summary';
  const copy=document.createElement('span');copy.className='bc-central-fold-copy';
  const name=document.createElement('b');name.textContent=title;
  const sub=document.createElement('small');sub.textContent=description;
  const arrow=document.createElement('i');arrow.className='bc-central-fold-arrow';arrow.textContent='⌄';
  copy.append(name,sub);summary.append(copy,arrow);details.append(summary);
  parent.insertBefore(details,start);
  let node=start;
  while(node){const next=node.nextSibling;details.appendChild(node);if(node===end)break;node=next;}
  return details;
 }
 const underground=dashboard.querySelector('#bcUnderground');
 if(underground){
  const fold=document.createElement('details');fold.className='bc-central-fold bc-central-fold-underground';fold.id='bcCentralUndergroundFold';
  const summary=document.createElement('summary');summary.className='bc-central-fold-summary';
  summary.innerHTML='<span class="bc-central-fold-copy"><b>BCOIN UNDERGROUND</b><small>10 операций · боссы · секретные комнаты · сюжет</small></span><i class="bc-central-fold-arrow">⌄</i>';
  underground.parentNode.insertBefore(fold,underground);fold.append(summary,underground);
 }
 foldRange(heading('COMMAND CENTER'),dashboard.querySelector('#bcCommandCenter'),'bcCentralCommandFold','COMMAND CENTER','Развитие базы · 5 отделов · исследования · оборона');
 foldRange(heading('КОНТРАКТЫ КОМАНДИРА'),dashboard.querySelector('#bcCommanderWeeklyExam'),'bcCentralTasksFold','ЗАДАНИЯ КОМАНДИРА','Контракты · ежедневные испытания · недельный экзамен');
 foldRange(heading('РАНГ КОМАНДИРА'),dashboard.querySelector('#bcCommanderLeaderboard'),'bcCentralProfileFold','ПРОФИЛЬ КОМАНДИРА','Ранг · достижения · медали · рейтинг');

 const nav=document.createElement('nav');nav.className='bc-central-nav';nav.setAttribute('aria-label','Разделы BCOIN CENTRAL');
 nav.innerHTML='<div class="bc-central-nav-title"><b>БЫСТРЫЙ ПЕРЕХОД</b><small>Выбери раздел — длинно листать больше не нужно</small></div><div class="bc-central-nav-links"><button type="button" data-bc-central-jump="bcCentralUndergroundFold">UNDERGROUND</button><button type="button" data-bc-central-jump="bcCentralCommandFold">БАЗА</button><button type="button" data-bc-central-jump="bcCentralTasksFold">ЗАДАНИЯ</button><button type="button" data-bc-central-jump="bcCentralProfileFold">ПРОФИЛЬ</button><button type="button" data-bc-central-jump="bcCentralLedgerPanel">ОПЕРАЦИИ</button><button type="button" data-bc-central-ask-hikari="progress">СПРОСИТЬ ХИКАРИ</button></div>';
 const info=dashboard.querySelector('.bc-central-info');
 if(info)info.insertAdjacentElement('afterend',nav);else dashboard.insertBefore(nav,dashboard.firstChild);
 nav.addEventListener('click',event=>{
  const ask=event.target.closest('[data-bc-central-ask-hikari]');if(ask){window.HikariAI?.ask('Хикари, проанализируй мой подтверждённый игровой прогресс и подскажи следующую цель в BCOIN CENTRAL. Дай короткие шаги и используй только реальные названия кнопок.');return}
  const button=event.target.closest('[data-bc-central-jump]');if(!button)return;
  const fold=document.getElementById(button.dataset.bcCentralJump);if(!fold)return;
  if(fold.tagName==='DETAILS')fold.open=true;fold.scrollIntoView({behavior:'smooth',block:'start'});
  nav.querySelectorAll('button').forEach(item=>item.classList.toggle('is-active',item===button));
 });
})();
