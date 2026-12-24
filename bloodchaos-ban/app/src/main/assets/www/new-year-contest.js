(()=>{'use strict';
if(window.__BC_NEW_YEAR_CONTEST__)return;window.__BC_NEW_YEAR_CONTEST__=true;
const DEADLINE=Date.parse('2027-01-01T00:00:00+03:00');
const STARTING_INDICATOR=75;
const prizes=[['🥇','ПЕРВОЕ МЕСТО','Набор товаров до 1000 ₽'],['🥈','ВТОРОЕ МЕСТО','Набор товаров до 1000 ₽'],['🥉','ТРЕТЬЕ МЕСТО','Набор товаров до 1000 ₽'],['🏅','ЧЕТВЁРТОЕ МЕСТО','Набор товаров до 1000 ₽'],['🏅','ПЯТОЕ МЕСТО','Набор товаров до 1000 ₽']];
const safe=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const api=()=>window.BloodChaosNewYearContestAPI;
const root=()=>document.getElementById('bcNewYearContestRoot');
let refreshBusy=false,deadlineTimer=null,nextFinalizeAttempt=0;
function countdown(){
 const left=Math.max(0,DEADLINE-Date.now());
 const days=Math.floor(left/86400000),hours=Math.floor(left%86400000/3600000),minutes=Math.floor(left%3600000/60000),seconds=Math.floor(left%60000/1000);
 return [days,hours,minutes,seconds].map(n=>String(n).padStart(2,'0')).join(' : ');
}
function showToast(message){
 const node=document.createElement('div');node.className='bc-ny-contest-toast';node.textContent=message;
 document.body.appendChild(node);setTimeout(()=>node.remove(),3600);
}
function getMount(){
 let host=document.getElementById('bcWinterTools');
 if(!host){
  host=document.createElement('div');
  host.id='bcWinterTools';
  host.className='bc-winter-tools';
  host.setAttribute('aria-label','Зимняя коллекция и новогодний конкурс');
 }
 // The contest mount is a permanent home-screen slot directly below the commander card.
 // Prefer that anchor over Hikari so later DOMContentLoaded insertions cannot push the gift away.
 const commander=document.querySelector('#homeDashboard .home-commander');
 const anchor=document.getElementById('petHomeOpen');
 const hero=document.querySelector('#homeDashboard .hero');
 if(commander?.parentNode&&commander.nextElementSibling!==host) commander.insertAdjacentElement('afterend',host);
 else if(!host.isConnected&&anchor?.parentNode) anchor.insertAdjacentElement('afterend',host);
 else if(!host.isConnected&&hero?.parentNode) hero.parentNode.insertBefore(host,hero);
 else if(!host.isConnected) document.body.append(host);
 return host;
}
function ensureHomeContestShortcut(){
 const dashboard=document.getElementById('homeDashboard');
 if(!dashboard)return;
 let button=document.getElementById('bcHomeContestShortcut');
 if(!button){
  button=document.createElement('button');button.type='button';button.id='bcHomeContestShortcut';button.className='bc-home-contest-shortcut';
  button.setAttribute('aria-label','Открыть новогодний конкурс');
  button.innerHTML='<span class="bc-home-contest-icon" aria-hidden="true">🎁</span><span class="bc-home-contest-copy"><b>НОВОГОДНИЙ КОНКУРС</b><small>5 ПОДАРКОВ · УЧАСТВУЙ</small></span><span class="bc-home-contest-arrow" aria-hidden="true">↗</span>';
 }
 const commander=dashboard.querySelector('.home-commander');
 if(commander?.parentNode&&commander.nextElementSibling!==button)commander.insertAdjacentElement('afterend',button);
 else if(!button.isConnected)dashboard.prepend(button);
 if(button.dataset.contestHandler!=='1'){button.addEventListener('click',openContest);button.dataset.contestHandler='1'}
}
function ensureLaunchButton(){
 const host=getMount();
 let button=host.querySelector('#bcNewYearContestLaunch');
 if(!button){
  button=document.createElement('button');button.type='button';button.id='bcNewYearContestLaunch';button.className='bc-ny-contest-launch';
  button.setAttribute('aria-label','Открыть новогодний конкурс');button.innerHTML='<img class="bc-ny-contest-art" src="./new-year-contest-santa-gift.svg" alt="Дед Мороз держит большой подарок с надписью КОНКУРС — НАЖМИ НА МЕНЯ" decoding="async">';
  host.prepend(button);
 }
 if(button.dataset.contestHandler!=='1'){button.addEventListener('click',openContest);button.dataset.contestHandler='1'}
}
function closePanel(){const panel=document.getElementById('bcNewYearContestPanel');if(panel)panel.remove();if(deadlineTimer){clearInterval(deadlineTimer);deadlineTimer=null}}
function createPanel(){
 closePanel();
 const panel=document.createElement('div');panel.id='bcNewYearContestPanel';panel.className='bc-ny-contest-overlay';
 panel.innerHTML='<section class="bc-ny-contest-scene" role="dialog" aria-modal="true" aria-labelledby="bcContestTitle"><button class="bc-ny-contest-close" type="button" aria-label="Закрыть">×</button><div class="bc-ny-contest-snow" aria-hidden="true"></div><div class="bc-ny-contest-santa" aria-hidden="true"><span>🎅</span><b>🛷</b><i>✦</i></div><div class="bc-ny-contest-fireworks" aria-hidden="true">✦　✧　✦</div><div class="bc-ny-contest-kicker">BLOODCHAOS · NEW YEAR 2027</div><h2 id="bcContestTitle">НОВОГОДНИЙ<br><em>КОНКУРС</em></h2><p class="bc-ny-contest-subtitle">ПЯТЬ ПОБЕДИТЕЛЕЙ. ПЯТЬ ПОДАРКОВ. ОДНА НОВОГОДНЯЯ НОЧЬ.</p><div class="bc-ny-contest-prizes">'+prizes.map(([icon,name,desc])=>'<article class="bc-ny-contest-prize"><span>'+icon+'</span><div><b>'+name+'</b><small>'+desc+'</small></div></article>').join('')+'</div><div class="bc-ny-contest-count"><small>ДО ИТОГОВ · МОСКОВСКОЕ ВРЕМЯ</small><b id="bcNewYearCountdown">'+countdown()+'</b><span>1 ЯНВАРЯ 2027 · 00:00 МСК</span></div><div class="bc-ny-contest-participants"><div class="bc-ny-contest-stat"><small>СЧЁТЧИК КОНКУРСА</small><b id="bcContestDisplayCount">75</b><span id="bcContestCountNote">Стартовый показатель</span></div><div class="bc-ny-contest-stat"><small>РЕГИСТРАЦИЙ</small><b id="bcContestRealCount">0</b><span>Подтверждённые аккаунты</span></div></div><button id="bcNewYearJoin" class="bc-ny-contest-join" type="button">УЧАСТВОВАТЬ</button><p class="bc-ny-contest-joined" id="bcContestJoined" aria-live="polite"></p><div class="bc-ny-contest-list-head"><b>УЧАСТНИКИ КОНКУРСА</b><span id="bcContestListCount">0</span></div><ol id="bcContestEntries" class="bc-ny-contest-entries"><li>Загружаем список участников…</li></ol><div id="bcContestWinners" class="bc-ny-contest-winners" hidden></div><small class="bc-ny-contest-footnote">Показатель счётчика начинается с 75; список ниже содержит только реальные регистрации. Один аккаунт — одно участие. Победители определяются сервером случайным образом после окончания регистрации.</small></section>';
 panel.addEventListener('click',e=>{if(e.target===panel)closePanel()});
 panel.querySelector('.bc-ny-contest-close').addEventListener('click',closePanel);
 document.body.append(panel);return panel;
}
function render(data){
 const panel=document.getElementById('bcNewYearContestPanel');if(!panel)return;
 const display=Number(data.displayCount??(STARTING_INDICATOR+Number(data.registeredCount||0)));
 const real=Number(data.registeredCount||0);
 panel.querySelector('#bcContestDisplayCount').textContent=String(display);
 panel.querySelector('#bcContestRealCount').textContent=String(real);
 panel.querySelector('#bcContestCountNote').textContent='75 стартовых единиц + '+real+' регистраций';
 panel.querySelector('#bcContestListCount').textContent=String(real);
 const entries=Array.isArray(data.entries)?data.entries:[];
 const list=panel.querySelector('#bcContestEntries');list.replaceChildren();
 if(!entries.length){const li=document.createElement('li');li.textContent='Ты можешь стать первым зарегистрированным участником!';list.append(li)}
 else entries.forEach((entry,index)=>{const li=document.createElement('li');const name=document.createElement('b');name.textContent=String(entry.username||'Командир');const number=document.createElement('span');number.textContent='#'+(index+1);li.append(number,name);list.append(li)});
 const join=panel.querySelector('#bcNewYearJoin'),joined=panel.querySelector('#bcContestJoined');
 if(data.joined){join.disabled=true;join.textContent='✓ ТЫ УЖЕ УЧАСТВУЕШЬ';joined.textContent='Твоя заявка сохранена. Удачи в розыгрыше!'}
 else if(data.finalized||Date.now()>=DEADLINE){join.disabled=true;join.textContent='РЕГИСТРАЦИЯ ЗАВЕРШЕНА';joined.textContent='Приём заявок завершён.'}
 else {join.disabled=false;join.textContent='УЧАСТВОВАТЬ';joined.textContent='Нажми кнопку, чтобы зарегистрировать аккаунт в розыгрыше.'}
 const winners=Array.isArray(data.winners)?data.winners:[];
 const winnerBox=panel.querySelector('#bcContestWinners');winnerBox.hidden=!data.finalized;
 winnerBox.replaceChildren();
 if(data.finalized){const h=document.createElement('h3');h.textContent='ИТОГИ РОЗЫГРЫША';winnerBox.append(h);if(!winners.length){const p=document.createElement('p');p.textContent='Участников не было — победители не определены.';winnerBox.append(p)}winners.forEach(w=>{const p=document.createElement('p');p.textContent=w.place+' место — '+String(w.username||'Командир')+' · набор до 1000 ₽';winnerBox.append(p)})}
}
async function loadContest(action='load'){
 if(refreshBusy)return;refreshBusy=true;
 try{
  const result=await api()?.action(action);
  if(result?.error)throw result.error;
  if(!result?.data?.ok)throw new Error('Сервер не подтвердил состояние конкурса.');
  render(result.data);
  if(action==='join'&&result.data.newlyJoined)showToast('🎁 Ты зарегистрирован в новогоднем конкурсе!');
  if(result.data.finalized&&deadlineTimer){clearInterval(deadlineTimer);deadlineTimer=null}
 }catch(error){const note=document.getElementById('bcContestJoined');if(note)note.textContent=String(error?.message||'Не удалось загрузить конкурс. Попробуй ещё раз.');console.warn('[New Year Contest]',error)}
 finally{refreshBusy=false}
}
function startCountdown(){
 const tick=()=>{const el=document.getElementById('bcNewYearCountdown');if(el)el.textContent=countdown();if(Date.now()>=DEADLINE&&!refreshBusy&&Date.now()>=nextFinalizeAttempt){nextFinalizeAttempt=Date.now()+15000;loadContest('load')}};
 tick();deadlineTimer=setInterval(tick,1000);
}
async function openContest(){
 if(!window.BloodChaosAuth?.isAuthenticated||!window.BloodChaosAuth?.userId){if(typeof window.BCOpenWinterAuthGate==='function')window.BCOpenWinterAuthGate('contest');return}
 createPanel();
 const join=document.getElementById('bcNewYearJoin');
 join.addEventListener('click',()=>loadContest('join'));
 startCountdown();await loadContest('load');
}
ensureLaunchButton();
ensureHomeContestShortcut();
window.addEventListener('bc:auth-state-changed',()=>{ensureLaunchButton();ensureHomeContestShortcut()});
})();