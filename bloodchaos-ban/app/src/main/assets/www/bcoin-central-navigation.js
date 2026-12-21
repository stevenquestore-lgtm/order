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
 nav.innerHTML='<div class="bc-central-nav-title"><b>БЫСТРЫЙ ПЕРЕХОД</b></div><div class="bc-central-nav-links"><button type="button" data-bc-central-jump="bcCcCommandDashboard" aria-label="Перейти к плану на сегодня"><span aria-hidden="true">✦</span><b>СЕГОДНЯ</b></button><button type="button" data-bc-central-jump="bcCentralWalletPanel" aria-label="Перейти к кошельку"><span aria-hidden="true">◈</span><b>КОШЕЛЁК</b></button><button type="button" data-bc-central-jump="bcCentralSeason2" aria-label="Перейти к Season 2.0"><span aria-hidden="true">✦</span><b>СЕЗОН</b></button><button type="button" data-bc-central-jump="bcCentralUndergroundFold" aria-label="Перейти в Underground"><span aria-hidden="true">▣</span><b>UNDERGROUND</b></button><button type="button" data-bc-central-jump="bcCentralCommandFold" aria-label="Перейти в Command Center"><span aria-hidden="true">⌂</span><b>БАЗА</b></button><button type="button" data-bc-central-jump="bcCentralTasksFold" aria-label="Перейти к заданиям"><span aria-hidden="true">✓</span><b>ЗАДАНИЯ</b></button><button type="button" data-bc-central-jump="bcCentralProfileFold" aria-label="Перейти к профилю"><span aria-hidden="true">◉</span><b>ПРОФИЛЬ</b></button><button type="button" data-bc-central-ask-hikari="progress">✦ ХИКАРИ</button></div>';
 const info=dashboard.querySelector('.bc-central-info');
 if(info)info.insertAdjacentElement('afterend',nav);else dashboard.insertBefore(nav,dashboard.firstChild);
 window.dispatchEvent(new Event('bc:central-navigation-ready'));
 const navButtons=[...nav.querySelectorAll('[data-bc-central-jump]')];
 const topFolds=['bcCentralUndergroundFold','bcCentralCommandFold','bcCentralTasksFold','bcCentralProfileFold'].map(id=>document.getElementById(id)).filter(Boolean);
 const setActive=button=>navButtons.forEach(item=>{const active=item===button;item.classList.toggle('is-active',active);if(active)item.setAttribute('aria-current','location');else item.removeAttribute('aria-current')});
 // Public entry point used by the Profile shortcut. The dossier lives inside a
 // collapsed <details>; open it first, then scroll after the browser has laid it out.
 window.BloodChaosOpenCommanderProfile=()=>{
  const fold=document.getElementById('bcCentralProfileFold'),target=document.getElementById('bcCommanderRankTree');
  if(!fold||!target||!root||root.classList.contains('hidden'))return false;
  topFolds.forEach(other=>{if(other!==fold)other.open=false});
  fold.open=true;
  const button=navButtons.find(item=>item.dataset.bcCentralJump===fold.id);if(button)setActive(button);
  const scroll=()=>{if(fold.open&&!root.classList.contains('hidden'))target.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'})};
  if(typeof window.requestAnimationFrame==='function')window.requestAnimationFrame(scroll);else window.setTimeout(scroll,0);
  return true;
 };
 navButtons.forEach(button=>{const target=document.getElementById(button.dataset.bcCentralJump);if(!target)return;button.setAttribute('aria-controls',target.id);if(target.tagName==='DETAILS'){button.setAttribute('aria-expanded',target.open?'true':'false');target.addEventListener('toggle',()=>button.setAttribute('aria-expanded',target.open?'true':'false'))}});
 topFolds.forEach(fold=>fold.addEventListener('toggle',()=>{if(!fold.open)return;topFolds.forEach(other=>{if(other!==fold)other.open=false});const button=navButtons.find(item=>item.dataset.bcCentralJump===fold.id);if(button)setActive(button);if(fold.id==='bcCentralUndergroundFold'){window.BloodChaosLoadCentralModules?.('bc-underground');window.BloodChaosCentralLoadDeferred?.('underground')}if(fold.id==='bcCentralCommandFold')window.BloodChaosLoadCentralModules?.('bc-command-center');if(fold.id==='bcCentralTasksFold')window.BloodChaosCentralLoadDeferred?.('tasks')}));
 if('IntersectionObserver' in window){const observer=new IntersectionObserver(entries=>{const visible=entries.filter(entry=>entry.isIntersecting).sort((a,b)=>b.intersectionRatio-a.intersectionRatio)[0];if(!visible)return;const button=navButtons.find(item=>item.dataset.bcCentralJump===visible.target.id);if(button)setActive(button)},{rootMargin:'-18% 0px -65% 0px',threshold:[0,.2,.5]});navButtons.forEach(button=>{const target=document.getElementById(button.dataset.bcCentralJump);if(target)observer.observe(target)})}
 nav.addEventListener('click',event=>{
  const ask=event.target.closest('[data-bc-central-ask-hikari]');if(ask){window.HikariAI?.ask('Хикари, что мне делать дальше в BCOIN CENTRAL? Проанализируй доступный подтверждённый прогресс и назови ближайшую цель. Дай короткие шаги и используй только реальные названия кнопок.');return}
  const button=event.target.closest('[data-bc-central-jump]');if(!button)return;
  const target=document.getElementById(button.dataset.bcCentralJump);if(!target)return;
  const ancestorFolds=[];for(let p=target;p&&p!==dashboard;p=p.parentElement)if(p.tagName==='DETAILS')ancestorFolds.push(p);
  topFolds.forEach(other=>{if(!ancestorFolds.includes(other))other.open=false});ancestorFolds.forEach(fold=>fold.open=true);
  setActive(button);target.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
 });
})();
