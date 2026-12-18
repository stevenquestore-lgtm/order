(()=>{
'use strict';
const root=document.getElementById('bcCommandCenter');
const content=document.getElementById('bcCcContent');
if(!root||!content||root.dataset.commandLayout==='2')return;
root.dataset.commandLayout='2';
const heading=needle=>[...content.querySelectorAll('.bc-cc-section-title')].find(x=>x.textContent.toLowerCase().includes(needle.toLowerCase()));
function fold(start,end,id,title,sub,open=false){
 if(!start||!end||start.parentNode!==content||end.parentNode!==content)return null;
 const details=document.createElement('details');details.className='bc-cc-fold';details.id=id;details.open=open;
 const summary=document.createElement('summary');summary.className='bc-cc-fold-summary';
 summary.innerHTML='<span><b></b><small></small></span><i aria-hidden="true">⌄</i>';
 summary.querySelector('b').textContent=title;summary.querySelector('small').textContent=sub;
 details.append(summary);content.insertBefore(details,start);
 let node=start;
 while(node){const next=node.nextSibling;details.append(node);if(node===end)break;node=next;}
 return details;
}
const groups=[
 fold(content.querySelector('.bc-cc-hero'),document.getElementById('bcCcMissions'),'bcCcFoldOverview','ОБЗОР БАЗЫ','Уровень штаба · ресурсы · ежедневные поставки',true),
 fold(heading('ОПЕРАЦИИ ПЯТИ ОТДЕЛОВ'),document.getElementById('bcCcWeeklyContracts'),'bcCcFoldOperations','ОПЕРАЦИИ','Задания отделов · недельные контракты'),
 fold(heading('ОТДЕЛЫ ШТАБА'),document.getElementById('bcCcDepartments'),'bcCcFoldDepartments','РАЗВИТИЕ ОТДЕЛОВ','Пять подразделений · улучшения до 10 уровня'),
 fold(heading('НАУЧНО-ИССЛЕДОВАТЕЛЬСКИЙ'),document.getElementById('bcCcResearch'),'bcCcFoldResearch','ЛАБОРАТОРИЯ','Исследования · технологии · постоянные эффекты'),
 fold(heading('ОБОРОННЫЙ ПЕРИМЕТР'),document.getElementById('bcCcArmory'),'bcCcFoldSecurity','ОБОРОНА И СНАРЯЖЕНИЕ','Защита штаба · чертежи · комплекты'),
 fold(heading('СЕКРЕТНАЯ ОПЕРАЦИЯ'),document.getElementById('bcCcProjectBloodCampaign'),'bcCcFoldCampaign','PROJECT BLOOD','Секретная кампания · фазы · боссы'),
 fold(heading('ПОЛНОЕ МАСТЕРСТВО'),document.getElementById('bcCcMastery'),'bcCcFoldMastery','МАСТЕРСТВО И ФИНАЛ','Медаль пяти отделов · финальный протокол'),
 fold(heading('КЛЮЧЕВЫЕ ЭТАПЫ БАЗЫ'),document.getElementById('bcCcMilestones'),'bcCcFoldMilestones','РУБЕЖИ БАЗЫ','Контрольные уровни и открытия')
].filter(Boolean);
if(!groups.length)return;
const nav=document.createElement('nav');nav.className='bc-cc-nav';nav.setAttribute('aria-label','Разделы командного центра');
nav.innerHTML='<div class="bc-cc-nav-head"><b>РАЗДЕЛЫ БАЗЫ</b></div><div class="bc-cc-nav-buttons"></div>';
const buttons=nav.querySelector('.bc-cc-nav-buttons');
const navLabels=['ОБЗОР','ОПЕРАЦИИ','ОТДЕЛЫ','ЛАБОРАТОРИЯ','ОБОРОНА','PROJECT BLOOD','МАСТЕРСТВО','РУБЕЖИ'];
const setActive=button=>buttons.querySelectorAll('[data-target]').forEach(item=>{const active=item===button;item.classList.toggle('is-active',active);if(active)item.setAttribute('aria-current','location');else item.removeAttribute('aria-current')});
groups.forEach((g,i)=>{const b=document.createElement('button');b.type='button';b.textContent=navLabels[i]||g.querySelector('summary b')?.textContent||'РАЗДЕЛ';b.dataset.target=g.id;b.setAttribute('aria-controls',g.id);b.setAttribute('aria-expanded',g.open?'true':'false');g.addEventListener('toggle',()=>{b.setAttribute('aria-expanded',g.open?'true':'false');if(g.open){groups.forEach(other=>{if(other!==g)other.open=false});setActive(b)}});b.addEventListener('click',()=>{groups.forEach(other=>{if(other!==g)other.open=false});g.open=true;setActive(b);g.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});});buttons.append(b);});
if('IntersectionObserver' in window){const observer=new IntersectionObserver(entries=>{const visible=entries.filter(entry=>entry.isIntersecting).sort((a,b)=>b.intersectionRatio-a.intersectionRatio)[0];if(!visible)return;const button=[...buttons.querySelectorAll('[data-target]')].find(item=>item.dataset.target===visible.target.id);if(button)setActive(button)},{rootMargin:'-18% 0px -65% 0px',threshold:[0,.2,.5]});groups.forEach(group=>observer.observe(group))}
const hikariButton=document.createElement('button');hikariButton.type='button';hikariButton.className='bc-cc-nav-hikari';hikariButton.textContent='СПРОСИТЬ ХИКАРИ';hikariButton.addEventListener('click',()=>window.HikariAI?.ask('Хикари, изучи мой подтверждённый прогресс COMMAND CENTER и подскажи ближайшую полезную цель. Объясни короткими шагами и назови только существующие кнопки.'));buttons.append(hikariButton);
const guide=document.createElement('div');guide.className='bc-cc-start-guide';guide.innerHTML='<b>СТАРТ</b><span>Поставки → операции → улучшения → новые рубежи</span>';
content.insertBefore(nav,groups[0]);content.insertBefore(guide,nav.nextSibling);
groups.forEach(g=>{g.open=g.id==='bcCcFoldOverview';});
})();
