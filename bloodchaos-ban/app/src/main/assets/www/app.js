const clusters=[['RU C0','Москва','login0.tanksblitz.ru'],['RU C1','Москва','login1.tanksblitz.ru'],['RU C2','Красноярск','login2.tanksblitz.ru'],['RU C3','Екатеринбург','login3.tanksblitz.ru'],['RU C4','временный','login4.tanksblitz.ru'],['RU C5','временный','login5.tanksblitz.ru']];
let mode='CUSTOM',active=false,pingBusy=false;
// Cluster blocking is deliberately session-only: never restore an old VPN/DNS block
// after the app has been closed or Android has reclaimed its process.
try{localStorage.removeItem('bc_cluster_blocked_v1')}catch(e){}
let blocked=new Set();
const clusterPings=new Map();
const list=document.getElementById('clusters');
function saveBlockedClusters(){
 // Keep the current selection only in memory. A fresh app launch starts with all clusters open.
 try{localStorage.removeItem('bc_cluster_blocked_v1')}catch(e){}
}
function hasPrivateClusterAccess(){try{return typeof window.BloodChaosPrivateIsUnlocked==='function'&&window.BloodChaosPrivateIsUnlocked()}catch(e){return false}}
function applyCurrentFilter(){
 if(!hasPrivateClusterAccess()){setFilterStatus('denied','Открой Приват, чтобы управлять Cluster Ban.');return}
 if(!window.BloodChaos||typeof BloodChaos.start!=='function'){
  setFilterStatus('denied','Android-мост не готов. Перезапусти приложение и повтори попытку.');
  return;
 }
 if(blocked.size===0){stopCurrentFilter();return}
 const csv=Array.from(blocked).sort((a,b)=>a-b).join(',');
 setFilterStatus('starting','Запускаем VPN-фильтр: заблокировано '+blocked.size+' из '+clusters.length+' кластеров…');
 try{BloodChaos.start('CUSTOM',csv)}
 catch(error){setFilterStatus('error','Не удалось запустить VPN-фильтр: '+(error&&error.message?error.message:'ошибка'))}
}
function stopCurrentFilter(){
 if(!window.BloodChaos||typeof BloodChaos.stop!=='function'){
  setFilterStatus('denied','Не удалось связаться с Android-службой. Перезапусти приложение.');
  return;
 }
 try{BloodChaos.stop();setFilterStatus('stopped','Все 6 кластеров доступны. VPN-фильтр выключен.')}
 catch(error){setFilterStatus('error','Не удалось выключить VPN-фильтр: '+(error&&error.message?error.message:'ошибка'))}
}
function toggleCluster(i){
 if(!Number.isInteger(i)||i<0||i>=clusters.length)return;
 if(blocked.has(i))blocked.delete(i);else blocked.add(i);
 saveBlockedClusters();render();applyCurrentFilter();
}
function render(){
 if(!list)return;
 list.innerHTML=clusters.map((c,i)=>{
  const isBlocked=blocked.has(i),ping=clusterPings.get(i);
  const pingText=ping===undefined?'Пинг: не измерен':ping===null?'Пинг: нет ответа':'Пинг: '+ping+' мс';
  return '<div class="cluster '+(isBlocked?'is-blocked':'is-open')+'"><span class="emoji">'+(isBlocked?'⛔':'🟢')+'</span><div class="info"><b>'+c[0]+' · '+c[1]+'</b><small>'+c[2]+':20016</small><small class="cluster-ping">'+pingText+'</small></div><span class="pill '+(!isBlocked?'allowed':'')+'">'+(isBlocked?'ЗАБЛОКИРОВАН':'ДОСТУПЕН')+'</span><button type="button" class="cluster-toggle '+(isBlocked?'blocked':'unblocked')+'" data-cluster="'+i+'" aria-pressed="'+isBlocked+'">'+(isBlocked?'БЛОКИРОВКА ВКЛ':'БЛОКИРОВКА ВЫКЛ')+'</button></div>';
 }).join('');
 const summary=document.getElementById('clusterManagerSummary');
 const best=[...clusterPings.entries()].filter(([id,p])=>p!==null).sort((a,b)=>a[1]-b[1])[0];
 const bestText=best?' · ⭐ Лучший: '+clusters[best[0]][0]+' ('+best[1]+' мс)':'';
 if(summary)summary.textContent=blocked.size===0?'Все 6 кластеров доступны · фильтр выключен'+bestText:blocked.size+' из 6 кластеров заблокировано'+bestText;
}
function requestClusterPings(){
 if(!hasPrivateClusterAccess()){setFilterStatus('denied','Проверка кластеров доступна только в Привате.');return}
 if(pingBusy)return;
 if(!window.BloodChaos||typeof BloodChaos.checkClusterPings!=='function'){
  setFilterStatus('denied','Проверка пинга недоступна: обнови приложение.');
  return;
 }
 pingBusy=true;
 const button=document.getElementById('clusterPingCheck');if(button){button.disabled=true;button.textContent='⏳ ИЗМЕРЯЮ…'}
 try{BloodChaos.checkClusterPings()}catch(error){pingBusy=false;if(button){button.disabled=false;button.textContent='⌁ ПРОВЕРИТЬ ПИНГ'}setFilterStatus('error','Не удалось проверить пинг: '+(error&&error.message?error.message:'ошибка'))}
}
window.BloodChaosClusterPings=payload=>{
 let result;
 try{result=typeof payload==='string'?JSON.parse(payload):payload}catch(e){result=[]}
 if(Array.isArray(result))result.forEach(item=>{const id=Number(item.id);if(Number.isInteger(id)&&id>=0&&id<clusters.length)clusterPings.set(id,item.ok?Number(item.ping):null)});
 pingBusy=false;
 const button=document.getElementById('clusterPingCheck');if(button){button.disabled=false;button.textContent='⌁ ПРОВЕРИТЬ ПИНГ'}
 render();
};
list.addEventListener('click',event=>{const button=event.target.closest('.cluster-toggle');if(!button)return;event.preventDefault();event.stopPropagation();toggleCluster(Number(button.dataset.cluster))});
const clusterToggle=document.getElementById('clusterManagerToggle'),clusterDetails=document.getElementById('clusterManagerDetails');
if(clusterToggle&&clusterDetails){
 clusterToggle.addEventListener('click',()=>{
  const expanded=clusterToggle.getAttribute('aria-expanded')==='true';
  clusterToggle.setAttribute('aria-expanded',String(!expanded));
  clusterDetails.classList.toggle('hidden',expanded);
  document.getElementById('clusterManagerAction').innerHTML=expanded?'РАСКРЫТЬ <i>⌄</i>':'СВЕРНУТЬ <i>⌃</i>';
 });
}
document.getElementById('clusterPingCheck')?.addEventListener('click',requestClusterPings);
document.getElementById('clusterRefresh')?.addEventListener('click',()=>{
 if(window.BloodChaos&&typeof BloodChaos.checkForUpdates==='function')BloodChaos.checkForUpdates();
 requestClusterPings();
});
window.BloodChaosResetClusterBan=()=>{
 blocked.clear();
 saveBlockedClusters();
 render();
 setFilterStatus('stopped','Все 6 кластеров доступны. VPN-фильтр выключен.');
};
render();
const treeLooks=[
 {id:'emerald',cls:'look-emerald',name:'ИЗУМРУД',legacyXp:0,games:0,desc:'Классическая ель'},
 {id:'gold',cls:'look-gold',name:'ЗОЛОТО',legacyXp:200,games:2,desc:'Тёплое золото'},
 {id:'frost',cls:'look-frost',name:'ЛЁД',legacyXp:400,games:4,desc:'Северный иней'},
 {id:'crimson',cls:'look-crimson',name:'РУБИН',legacyXp:700,games:7,desc:'Красный бархат'},
 {id:'neon',cls:'look-neon',name:'СИЯНИЕ',legacyXp:1100,games:11,desc:'Полярный свет'}
];
let treeLookIndex=0;
const treeLookSaved=(()=>{try{return localStorage.getItem('bc_tree_look')||'emerald'}catch(e){return'emerald'}})();
function applyTreeLook(id,save=true){
 const choice=treeLooks.find(x=>x.id===id)||treeLooks[0],tree=document.getElementById('tree');
 tree.classList.remove(...treeLooks.map(x=>x.cls),'lit');tree.classList.add(choice.cls,'lit');
 treeLookIndex=treeLooks.indexOf(choice);document.getElementById('treeLook').textContent='ТЕМА: '+choice.name;if(window.BloodChaosTreeSetColor)window.BloodChaosTreeSetColor(choice.id);
 if(save)try{localStorage.setItem('bc_tree_look',choice.id)}catch(e){}
 document.querySelector('.hero').classList.remove('sparkle');void document.querySelector('.hero').offsetWidth;document.querySelector('.hero').classList.add('sparkle');
 setTimeout(()=>document.querySelector('.hero').classList.remove('sparkle'),850);
}
window.BloodChaosLaunchFireworks=()=>{
 let nativePlayed=false;
 try{if(window.BloodChaos&&typeof window.BloodChaos.playFireworkSound==='function'){window.BloodChaos.playFireworkSound();nativePlayed=true}}catch(e){}
 if(nativePlayed)return true;
 const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return false;
 try{
  const audio=new AC();if(audio.state==='suspended')audio.resume().catch(()=>{});
  const now=audio.currentTime,master=audio.createGain();master.gain.setValueAtTime(.82,now);master.connect(audio.destination);
  const boom=audio.createOscillator(),boomGain=audio.createGain();boom.type='sine';boom.frequency.setValueAtTime(112,now);boom.frequency.exponentialRampToValueAtTime(38,now+.62);boomGain.gain.setValueAtTime(.0001,now);boomGain.gain.exponentialRampToValueAtTime(.72,now+.025);boomGain.gain.exponentialRampToValueAtTime(.0001,now+.82);boom.connect(boomGain);boomGain.connect(master);boom.start(now);boom.stop(now+.85);
  const length=Math.floor(audio.sampleRate*1.35),buffer=audio.createBuffer(1,length,audio.sampleRate),data=buffer.getChannelData(0);for(let i=0;i<length;i++)data[i]=(Math.random()*2-1)*Math.pow(1-i/length,1.8);
  const noise=audio.createBufferSource(),filter=audio.createBiquadFilter(),noiseGain=audio.createGain();noise.buffer=buffer;filter.type='highpass';filter.frequency.value=850;noiseGain.gain.setValueAtTime(.0001,now);noiseGain.gain.exponentialRampToValueAtTime(.38,now+.035);noiseGain.gain.exponentialRampToValueAtTime(.0001,now+1.3);noise.connect(filter);filter.connect(noiseGain);noiseGain.connect(master);noise.start(now);noise.stop(now+1.35);
  [0.28,0.68,1.02].forEach((delay,i)=>{const osc=audio.createOscillator(),gain=audio.createGain(),at=now+delay;osc.type='sine';osc.frequency.setValueAtTime(1500+i*370,at);osc.frequency.exponentialRampToValueAtTime(480+i*120,at+.24);gain.gain.setValueAtTime(.0001,at);gain.gain.exponentialRampToValueAtTime(.13,at+.025);gain.gain.exponentialRampToValueAtTime(.0001,at+.34);osc.connect(gain);gain.connect(master);osc.start(at);osc.stop(at+.36)});
  window.setTimeout(()=>audio.close().catch(()=>{}),1700);return true;
 }catch(e){return false}
};
window.BloodChaosCycleTreeLook=()=>{const next=treeLooks[(treeLookIndex+1)%treeLooks.length];applyTreeLook(next.id);};document.getElementById('tree').addEventListener('click',()=>{if(Date.now()<ignoreTreeClickUntil)return;window.BloodChaosCycleTreeLook();if(window.BloodChaosLaunchFireworks)window.BloodChaosLaunchFireworks();});
applyTreeLook(treeLookSaved,false);
window.setFilterStatus=(s,detail='')=>{
 active=s==='starting'||s==='active';
 const box=document.querySelector('.status');if(box)box.classList.toggle('on',active);
 const title=document.getElementById('statusTitle'),text=document.getElementById('statusText');
 if(title)title.textContent=s==='starting'?'ЗАПУСК VPN-ФИЛЬТРА':s==='active'?'КЛАСТЕРНЫЙ VPN-ФИЛЬТР АКТИВЕН':s==='denied'?'НЕТ ДОСТУПА К ANDROID VPN':s==='error'?'ОШИБКА VPN-ФИЛЬТРА':'КЛАСТЕРНЫЙ ФИЛЬТР · ГОТОВ';
 if(text)text.textContent=detail||(s==='active'?'Фильтр работает. Если игра уже была подключена к серверу, перезапусти её.':s==='starting'?'Выполняется операция с VPN-фильтром…':s==='denied'?'Разреши создание VPN-подключения Android.':s==='error'?'Не удалось выполнить операцию. Проверь разрешение VPN и повтори.':'Все 6 кластеров доступны. Фильтр выключен.');
 render();
};
function tick(){const d=new Date();document.getElementById('clock').textContent=d.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});const end=new Date('2027-01-01T00:00:00');const days=Math.max(0,Math.ceil((end-d)/86400000));document.getElementById('days').textContent=days+' ДНЕЙ'}tick();setInterval(tick,1000);render();



const tabButtons=document.querySelectorAll('.tab'),homeDashboard=document.getElementById('homeDashboard'),moreToggle=document.getElementById('moreToggle'),moreMenu=document.getElementById('moreMenu');
function closeMoreMenu(){moreMenu.classList.add('hidden');moreToggle.setAttribute('aria-expanded','false')}
let activeView='home',viewTransitionToken=0;
function switchView(target,btn){
 if(!target||target==='bcoin-central'||target===activeView)return;
 window.dispatchEvent(new CustomEvent('bc-view-will-change',{detail:{from:activeView,to:target}}));
 // Stop Tik Blood synchronously on the navigation tap, before the screen transition.
 // This cleanup owns only Tik Blood media; BLOODCHAOS MUSIC remains untouched.
 const tikBloodPage=document.getElementById('tikblood');
 if(target!=='tikblood'&&tikBloodPage&&!tikBloodPage.classList.contains('hidden')&&typeof window.BCTikBloodCleanup==='function'){
  try{window.BCTikBloodCleanup()}catch(error){console.warn('[Tik Blood] Exit cleanup failed',error)}
 }
 const token=++viewTransitionToken;
 const current=activeView==='home'?homeDashboard:document.getElementById(activeView);
 const next=target==='home'?homeDashboard:document.getElementById(target);
 if(!next)return;
 if(current)current.classList.add('view-leave');
 window.setTimeout(()=>{
  if(token!==viewTransitionToken)return;
  if(current){current.classList.add('hidden');current.classList.remove('view-leave','view-enter')}
  document.querySelectorAll('.store').forEach(section=>section.classList.toggle('hidden',section.id!==target));
  homeDashboard.classList.toggle('hidden',target!=='home');
  next.classList.remove('view-leave');next.classList.add('view-enter');
  activeView=target;
  // Every section is a new screen. Do not carry the previous page's scroll offset
  // into BCOIN CENTRAL (or any other tab), where it can look like an empty/frozen view.
  try{window.scrollTo(0,0)}catch(_){document.documentElement.scrollTop=0;document.body.scrollTop=0}
  document.documentElement.scrollTop=0;document.body.scrollTop=0;
  window.dispatchEvent(new Event('bc-view-changed'));
  tabButtons.forEach(b=>b.classList.toggle('active',b===btn));
  moreToggle.classList.toggle('active',!['home','games','bcoins','market','profile'].includes(target));
  closeMoreMenu();
  if(target==='profile'&&typeof paintProfile==='function')paintProfile();if(target==='profile'&&window.BloodSeasonPass)window.BloodSeasonPass.paintProfile();if(target==='pass'&&window.BloodSeasonPass)window.BloodSeasonPass.paint();
  if(target==='missions'&&typeof paintMissions==='function')paintMissions();
  window.setTimeout(()=>{if(token===viewTransitionToken)next.classList.remove('view-enter')},360);
 },90);
}
tabButtons.forEach(btn=>btn.addEventListener('click',()=>switchView(btn.dataset.tab,btn)));
moreToggle.addEventListener('click',()=>{
 const open=moreToggle.getAttribute('aria-expanded')==='true';
 moreToggle.setAttribute('aria-expanded',String(!open));
 moreMenu.classList.toggle('hidden',open);
});
document.addEventListener('click',event=>{if(!event.target.closest('.tabs'))closeMoreMenu()});

function openExternal(url){if(window.BloodChaos&&BloodChaos.openUrl){BloodChaos.openUrl(url)}else{window.open(url,'_blank')}}
document.querySelectorAll('[data-telegram]').forEach(btn=>btn.addEventListener('click',()=>{const topic=btn.getAttribute('data-telegram');openExternal('https://t.me/spsno?text='+encodeURIComponent('Здравствуйте! Интересует: '+topic+'. Подскажите состав, наличие и условия.'));}));
document.querySelectorAll('[data-shop]').forEach(btn=>btn.addEventListener('click',()=>openExternal('https://lesta.ru/shop/')));

document.querySelectorAll('a.telegram-bar,.event a,.offer-cta,.telegram-service-link').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();openExternal(a.href)}));

/* BLOODCHAOS ARCADE — offline mini-games */
const arcadeStore={read(){try{return JSON.parse(localStorage.getItem('bc_arcade')||'{"xp":0,"best":0,"played":0}')}catch(e){return{xp:0,best:0,played:0}}},write(v){try{localStorage.setItem('bc_arcade',JSON.stringify(v))}catch(e){}}};
let arcadeData=arcadeStore.read(),arcadeTimer=null,arcadeLeft=30,arcadePoints=0,arcadeRunning=false,quizIndex=0,quizPoints=0,quizSet=[];
const arcadeServerPendingKey='bc_arcade_pending_v1';
let arcadeServerState={verifiedSessions:0,dailySessions:0},arcadeServerPending=null,arcadeServerLoadBusy=false,arcadeServerLoadQueued=false;
try{arcadeServerPending=JSON.parse(localStorage.getItem(arcadeServerPendingKey)||'null')}catch(e){}
const arcadeServerUuid=()=>window.crypto?.randomUUID?.()||'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=Math.random()*16|0;return(c==='x'?r:(r&3|8)).toString(16)});
function withServerDeadline(promise,label='Сервер',ms=7000){let timer;return Promise.race([Promise.resolve(promise),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(label+' не ответил за '+Math.round(ms/1000)+' секунд.')),ms)})]).finally(()=>clearTimeout(timer))}
function paintArcadeServer(){
 const node=document.getElementById('arcadeVerifiedStatus');if(!node)return;
 const uid=window.BloodChaosAuth?.userId||null;
 if(!uid){node.querySelector('span').textContent='Войди в аккаунт, чтобы подтверждать завершённые сессии.';node.querySelector('small').textContent='Сервер проверяет время сессии, а не локальный счёт.';return}
 if(arcadeServerPending?.userId===uid){node.querySelector('span').textContent=arcadeServerPending.finishing?'Результат ожидает ответа сервера. Повторная отправка безопасна.':(!arcadeServerPending.sessionId?'Запуск ожидает ответа сервера. Повтор будет безопасным.':'Сессия зарегистрирована сервером. Подтверждение появится после завершения.');node.querySelector('small').textContent='Подтверждённых сессий: '+arcadeServerState.verifiedSessions+' · награды зачисляются в BCoin';return}
 node.querySelector('span').textContent='Подтверждено сервером: '+arcadeServerState.verifiedSessions+' завершённых сессий.';
 node.querySelector('small').textContent='Сегодня подтверждено сессий: '+arcadeServerState.dailySessions+' · награды зачисляются в BCoin. Сервер проверяет время, локальные очки отдельно.';
}
function applyArcadeServerState(state){if(!state||typeof state!=='object')return;arcadeServerState={verifiedSessions:Number(state.verifiedSessions)||0,dailySessions:Number(state.dailySessions)||0};paintArcadeServer()}
function isArcadePageActive(){const page=document.getElementById('games');return !!page&&!page.classList.contains('hidden')}
async function loadArcadeServer(){
 const uid=window.BloodChaosAuth?.userId||null,api=window.BloodChaosArcadeAPI;
 if(!uid||!api){paintArcadeServer();return}
 if(arcadeServerLoadBusy){if(isArcadePageActive())arcadeServerLoadQueued=true;return}
 arcadeServerLoadBusy=true;
 try{
  let pending=null;try{pending=JSON.parse(localStorage.getItem(arcadeServerPendingKey)||'null')}catch(e){}
  if(pending&&pending.userId===uid){
   if(!pending.sessionId&&pending.startRequestId){
    const recoveredStart=await withServerDeadline(api.action('start',{game:pending.game},pending.startRequestId),'Восстановление аркады');
    if(!window.BloodChaosAuth?.isAuthenticated||window.BloodChaosAuth.userId!==uid)return;
    if(recoveredStart&&!recoveredStart.error&&recoveredStart.data?.session_id){pending.sessionId=recoveredStart.data.session_id;arcadeServerPending=pending;localStorage.setItem(arcadeServerPendingKey,JSON.stringify(pending))}
    else if(recoveredStart?.error){localStorage.removeItem(arcadeServerPendingKey);arcadeServerPending=null;pending=null}
   }
   if(pending?.sessionId){
    const action=pending.finishing?'finish':'abandon',requestId=pending.finishing?(pending.finishRequestId||arcadeServerUuid()):arcadeServerUuid();
    if(pending.finishing&&!pending.finishRequestId){pending.finishRequestId=requestId;localStorage.setItem(arcadeServerPendingKey,JSON.stringify(pending))}
    const recovered=await withServerDeadline(api.action(action,{session_id:pending.sessionId},requestId),'Восстановление аркады');
    if(!window.BloodChaosAuth?.isAuthenticated||window.BloodChaosAuth.userId!==uid)return;
    if(recovered&&!recovered.error){if(recovered.data?.state)applyArcadeServerState(recovered.data.state);localStorage.removeItem(arcadeServerPendingKey);arcadeServerPending=null}
   }
  }
  // Pending start/finish recovery is always processed; the read-only dashboard refresh waits for the Arcade page.
  if(!isArcadePageActive())return;
  const loaded=await withServerDeadline(api.action('load',{},null),'Загрузка статистики аркады');
  if(!window.BloodChaosAuth?.isAuthenticated||window.BloodChaosAuth.userId!==uid)return;
  if(loaded&&!loaded.error&&loaded.data?.state)applyArcadeServerState(loaded.data.state);
 }catch(e){}
 finally{
  arcadeServerLoadBusy=false;paintArcadeServer();
  if(arcadeServerLoadQueued&&isArcadePageActive()){arcadeServerLoadQueued=false;void loadArcadeServer()}
  else arcadeServerLoadQueued=false;
 }
}
async function startArcadeServerSession(game){
 const uid=window.BloodChaosAuth?.userId||null,api=window.BloodChaosArcadeAPI;
 if(!uid||!api){paintArcadeServer();return null}
 if(arcadeServerPending&&arcadeServerPending.userId===uid){
  if(arcadeServerPending.game!==game){paintArcadeServer();return null}
  if(arcadeServerPending.sessionId){paintArcadeServer();return null}
  if(arcadeServerPending.startRequestId){
   try{
    const retry=await withServerDeadline(api.action('start',{game:arcadeServerPending.game},arcadeServerPending.startRequestId),'Запуск аркады');
    if(retry&&!retry.error&&retry.data?.session_id){arcadeServerPending.sessionId=retry.data.session_id;localStorage.setItem(arcadeServerPendingKey,JSON.stringify(arcadeServerPending));if(retry.data.state)applyArcadeServerState(retry.data.state);paintArcadeServer();return arcadeServerPending.sessionId}
    if(retry?.error){localStorage.removeItem(arcadeServerPendingKey);arcadeServerPending=null}
   }catch(e){paintArcadeServer();return null}
  }
 }
 const requestId=arcadeServerUuid();
 arcadeServerPending={userId:uid,game,sessionId:null,startRequestId:requestId,finishing:false,finishRequestId:null};
 try{localStorage.setItem(arcadeServerPendingKey,JSON.stringify(arcadeServerPending))}catch(e){}
 paintArcadeServer();
 try{
  const response=await withServerDeadline(api.action('start',{game},requestId),'Запуск аркады');
  if(!response||response.error||!response.data?.session_id){
   localStorage.removeItem(arcadeServerPendingKey);arcadeServerPending=null;
   const node=document.getElementById('arcadeVerifiedStatus');if(node)node.querySelector('span').textContent=response?.error?.message||'Сервер не зарегистрировал сессию. Игра доступна локально.';
   return null;
  }
  arcadeServerPending.sessionId=response.data.session_id;
  try{localStorage.setItem(arcadeServerPendingKey,JSON.stringify(arcadeServerPending))}catch(e){}
  if(response.data.state)applyArcadeServerState(response.data.state);paintArcadeServer();return arcadeServerPending.sessionId;
 }catch(e){const node=document.getElementById('arcadeVerifiedStatus');if(node)node.querySelector('span').textContent='Запуск ожидает ответа сервера. Повтор будет безопасным.';return null}
}
async function finishArcadeServerSession(game){
 const uid=window.BloodChaosAuth?.userId||null,api=window.BloodChaosArcadeAPI,pending=arcadeServerPending;
 if(!uid||!api||!pending||pending.userId!==uid||pending.game!==game)return null;
 try{
  if(!pending.sessionId&&pending.startRequestId){
   const recoveredStart=await withServerDeadline(api.action('start',{game:pending.game},pending.startRequestId),'Восстановление аркады');
   if(!recoveredStart||recoveredStart.error||!recoveredStart.data?.session_id){paintArcadeServer();return null}
   pending.sessionId=recoveredStart.data.session_id;
  }
  if(!pending.sessionId)return null;
  pending.finishing=true;pending.finishRequestId=pending.finishRequestId||arcadeServerUuid();
  try{localStorage.setItem(arcadeServerPendingKey,JSON.stringify(pending))}catch(e){}
  paintArcadeServer();
  const response=await withServerDeadline(api.action('finish',{session_id:pending.sessionId},pending.finishRequestId),'Сохранение результата аркады');
  if(!response||response.error){const node=document.getElementById('arcadeVerifiedStatus');if(node)node.querySelector('span').textContent='Результат ожидает подтверждения сервера. Повторная отправка безопасна.';return null}
  if(response.data?.state)applyArcadeServerState(response.data.state);
  window.dispatchEvent(new Event('bc:coins-updated'));
  window.dispatchEvent(new Event('bc:commander-rating-updated'));
  localStorage.removeItem(arcadeServerPendingKey);arcadeServerPending=null;
  const node=document.getElementById('arcadeVerifiedStatus');
  if(node)node.querySelector('span').textContent=response.data?.confirmed?'СЕССИЯ ПОДТВЕРЖДЕНА СЕРВЕРОМ · +'+(Number(response.data.reward_bc)||0)+' BC':'Сервер не подтвердил награду: '+(response.data?.reason||'проверка не пройдена')+'.';
  paintArcadeServer();
  return response.data||null;
 }catch(e){paintArcadeServer();return null}
}

const arcadeGameIdForKey=key=>({brick:'brick_blast',frog:'snappy_frog'})[key]||null;
window.BloodChaosArcadeBridge={
 async start(key){
  if(!window.BloodChaosAuth?.isAuthenticated)return {sessionId:null,guest:true};
  const game=arcadeGameIdForKey(key);
  if(!game)return {blocked:true};
  const sessionId=await startArcadeServerSession(game);
  if(!sessionId)return {blocked:true};
  return {sessionId,guest:false,game};
 },
 async finish(key){
  const game=arcadeGameIdForKey(key);
  if(!game)return {confirmed:false,reason:'unknown_game',reward_bc:0};
  const result=await finishArcadeServerSession(game);
  window.dispatchEvent(new Event('bc:coins-updated'));
  return result||{confirmed:false,reason:'pending',reward_bc:0};
 },
 async abandon(key){
  const game=arcadeGameIdForKey(key),pending=arcadeServerPending,uid=window.BloodChaosAuth?.userId;
  if(!game||!pending||!uid||pending.userId!==uid||pending.game!==game)return false;
  try{
   if(pending.sessionId&&window.BloodChaosArcadeAPI){
    const result=await window.BloodChaosArcadeAPI.action('abandon',{session_id:pending.sessionId},arcadeServerUuid());
    if(result?.error)return false;
   }
   localStorage.removeItem(arcadeServerPendingKey);arcadeServerPending=null;paintArcadeServer();return true;
  }catch(error){return false}
 }
};

let blastarLaunchBusy=false;
const blastarLaunchButton=document.getElementById('launchBlastar');
if(blastarLaunchButton)blastarLaunchButton.addEventListener('click',async()=>{
 if(blastarLaunchBusy)return;
 blastarLaunchBusy=true;blastarLaunchButton.disabled=true;
 const status=document.getElementById('blastarLaunchStatus');
 let launched=false;
 try{
  let sessionId=null;
  if(window.BloodChaosAuth?.isAuthenticated){
   sessionId=await startArcadeServerSession('blastar');
   if(!sessionId){if(status)status.textContent='Сервер не зарегистрировал сессию. Проверь подключение или закрой предыдущую игру.';return}
  }
  if(!window.BloodChaos||typeof window.BloodChaos.startBlastarGame!=='function'){
   if(sessionId&&window.BloodChaosArcadeAPI){
    const abandoned=await window.BloodChaosArcadeAPI.action('abandon',{session_id:sessionId},arcadeServerUuid());
    if(!abandoned?.error){localStorage.removeItem(arcadeServerPendingKey);arcadeServerPending=null}
   }
   if(status)status.textContent='BLOOD SPACE доступен в Android-приложении. Открой эту вкладку на устройстве.';
   return;
  }
  window.BloodChaos.startBlastarGame(sessionId||'');
  launched=true;
  if(status)status.textContent='BLOOD SPACE запущен. После выхода результат вернётся в BCoin Arcade.';
 }catch(error){
  if(status)status.textContent=error?.message||'Не удалось запустить BLOOD SPACE.';
 }finally{
  if(!launched){blastarLaunchBusy=false;blastarLaunchButton.disabled=false}
 }
});
window.BloodChaosBlastarResult=async result=>{
 const status=document.getElementById('blastarLaunchStatus');
 try{
  const pending=arcadeServerPending;
  if(pending&&pending.userId===window.BloodChaosAuth?.userId&&pending.game==='blastar'){
   if(result?.session_id&&pending.sessionId&&result.session_id!==pending.sessionId)throw new Error('Игровая сессия не совпадает с серверной.');
   if(result?.completed){
    await finishArcadeServerSession('blastar');
    const verifiedText=document.querySelector('#arcadeVerifiedStatus span')?.textContent;
    if(status&&verifiedText)status.textContent=verifiedText;
   }else if(pending.sessionId&&window.BloodChaosArcadeAPI){
    const abandoned=await window.BloodChaosArcadeAPI.action('abandon',{session_id:pending.sessionId},arcadeServerUuid());
    if(!abandoned?.error){localStorage.removeItem(arcadeServerPendingKey);arcadeServerPending=null;paintArcadeServer()}
   }
  }
  if(status){
   if(result?.completed)status.textContent='УРОВЕНЬ '+(Number(result.level)||1)+' ПРОЙДЕН · СЕССИЯ ОТПРАВЛЕНА НА ПРОВЕРКУ BCoin.';
   else status.textContent='Сессия закрыта без завершённого уровня. BCoin за неё не начисляется.';
  }
 }catch(error){if(status)status.textContent='Результат сохранён для повторной синхронизации после восстановления связи.'}
 finally{
  blastarLaunchBusy=false;
  if(blastarLaunchButton)blastarLaunchButton.disabled=false;
  if(result?.completed){window.dispatchEvent(new Event('bc:coins-updated'));window.dispatchEvent(new Event('bc:commander-rating-updated'))}
 }
};

window.addEventListener('bc:auth-state',e=>{if(e.detail?.authenticated)loadArcadeServer();else{arcadeServerState={verifiedSessions:0,dailySessions:0};arcadeServerPending=null;arcadeServerLoadQueued=false;paintArcadeServer()}});
window.addEventListener('bc-view-changed',()=>{if(isArcadePageActive())loadArcadeServer()});
if(window.BloodChaosAuth?.isAuthenticated)loadArcadeServer();

const dayKey=new Date().toLocaleDateString('en-CA');let dailyData={date:dayKey,done:false};try{dailyData=JSON.parse(localStorage.getItem('bc_daily')||'null')||dailyData}catch(e){}if(dailyData.date!==dayKey)dailyData={date:dayKey,done:false};function paintDaily(){document.getElementById('dailyStatus').textContent=dailyData.done?'✓ СЕГОДНЯ ИГРА УЖЕ БЫЛА':'НАГРАДА ЗА ПОДТВЕРЖДЁННУЮ СЕССИЮ · BCoin'}paintDaily();
const commanderRankNames=['РЕКРУТ','БОЕЦ','СЕРЖАНТ','ЛЕЙТЕНАНТ','КАПИТАН','МАЙОР','ПОЛКОВНИК','ГЕНЕРАЛ','ЭЛИТА','ВЕТЕРАН','ШТУРМОВИК','КОМАНДОР','ЧЕМПИОН','ЛЕГЕНДА','ПАЛАЧ','ВОЕВОДА','ВЕРХОВНЫЙ','КРОВАВЫЙ','ИМПЕРАТОР','BLOOD EMPEROR'];
let commanderRatingState={rating:0,rank:1,progress:0,nextRating:100,stats:{}};
// Commander rating is a shared read-only snapshot used by the home profile and BCOIN CENTRAL.
// Coalesce concurrent callers and keep a short per-account cache so tab/focus/auth events
// cannot flood the same RPC or make the WebView wait on duplicate renders.
let commanderRatingRequest=null,commanderRatingRequestUserId='',commanderRatingCache=null,commanderRatingCacheUserId='',commanderRatingCacheAt=0,commanderRatingLastForcedAt=0;
async function loadCommanderRatingSnapshot(force=false){
 const uid=String(window.BloodChaosAuth?.userId||''),api=window.BloodChaosCommanderAPI,now=Date.now();
 if(!window.BloodChaosAuth?.isAuthenticated||!uid||!api?.action)return {data:null,error:{message:'Войди в аккаунт командира.'}};
 if(commanderRatingRequest&&commanderRatingRequestUserId===uid)return commanderRatingRequest;
 if(!force&&commanderRatingCache&&commanderRatingCacheUserId===uid&&now-commanderRatingCacheAt<12000)return {data:commanderRatingCache};
 if(force&&commanderRatingCache&&commanderRatingCacheUserId===uid&&now-commanderRatingLastForcedAt<2500)return {data:commanderRatingCache};
 if(force)commanderRatingLastForcedAt=now;
 const task=(async()=>{
  try{
   const result=await withServerDeadline(api.action('load'),'Загрузка рейтинга командира');
   if(String(window.BloodChaosAuth?.userId||'')!==uid||!window.BloodChaosAuth?.isAuthenticated)return {data:null,error:{message:'Аккаунт изменился во время загрузки.'}};
   if(result?.error||!result?.data)return result;
   commanderRatingCache=result.data;commanderRatingCacheUserId=uid;commanderRatingCacheAt=Date.now();
   return result;
  }catch(error){return {data:null,error}}
 })();
 commanderRatingRequest=task;commanderRatingRequestUserId=uid;
 try{return await task}
 finally{if(commanderRatingRequest===task){commanderRatingRequest=null;commanderRatingRequestUserId=''}}
}
window.BloodChaosCommanderLoad=loadCommanderRatingSnapshot;
async function refreshCommanderRating(force=false){
 const result=await loadCommanderRatingSnapshot(force);
 if(result?.error||!result?.data)return false;
 const uid=String(window.BloodChaosAuth?.userId||'');
 if(!uid||uid!==commanderRatingCacheUserId||!window.BloodChaosAuth?.isAuthenticated)return false;
 commanderRatingState={rating:Math.max(0,Number(result.data.rating)||0),rank:Math.max(1,Math.min(20,Number(result.data.rank)||1)),progress:Math.max(0,Math.min(100,Number(result.data.progress)||0)),nextRating:Math.max(0,Number(result.data.nextRating)||0),stats:result.data.stats||{}};
 paintStats();paintProfile();return true;
}

const challengeDefs=[{id:'games',title:'БОЕВАЯ АКТИВНОСТЬ',desc:'Заверши 3 игровых сессии',goal:3,unit:'сессии'},{id:'quiz',title:'ТАКТИЧЕСКИЙ ЭКЗАМЕН',desc:'Заверши одну викторину',goal:1,unit:'экзамен'},{id:'range',title:'МЕТКИЙ ОГОНЬ',desc:'Набери 100 очков на полигоне за сессию',goal:100,unit:'очков'},{id:'best',title:'РЕКОРД СМЕНЫ',desc:'Установи рекорд от 150 очков',goal:150,unit:'очков'}];
let challengeData={date:dayKey,progress:{},claimed:false};try{challengeData=JSON.parse(localStorage.getItem('bc_challenges_v1')||'null')||challengeData}catch(e){}if(challengeData.date!==dayKey)challengeData={date:dayKey,progress:{},claimed:false};
const todaysChallenges=[...challengeDefs].sort((a,b)=>{const seed=dayKey.replace(/-/g,'');return ((a.id.charCodeAt(0)*Number(seed.slice(-2)))%17)-((b.id.charCodeAt(0)*Number(seed.slice(-2)))%17)}).slice(0,3);
function saveChallenges(){try{localStorage.setItem('bc_challenges_v1',JSON.stringify(challengeData))}catch(e){}}
function paintChallenges(){const done=todaysChallenges.filter(m=>(challengeData.progress[m.id]||0)>=m.goal).length;document.getElementById('dailyChallengeCount').textContent=done+' / 3';document.getElementById('dailyChallengeList').innerHTML=todaysChallenges.map(m=>{const v=Math.min(m.goal,challengeData.progress[m.id]||0),pct=Math.round(v/m.goal*100);return '<article class="daily-challenge '+(v>=m.goal?'complete':'')+'"><div class="daily-challenge-icon">'+(v>=m.goal?'✓':'◆')+'</div><div class="daily-challenge-copy"><b>'+m.title+'</b><small>'+m.desc+'</small><span><i style="width:'+pct+'%"></i></span></div><strong>'+v+' / '+m.goal+'</strong></article>'}).join('');document.getElementById('dailyChallengeReward').textContent=challengeData.claimed?'✓ ВСЕ ИСПЫТАНИЯ ВЫПОЛНЕНЫ':done===3?'ВСЕ ИСПЫТАНИЯ ВЫПОЛНЕНЫ · НАГРАДЫ ЗА ИГРЫ В BCoin':'Выполни все три задания. BCoin начисляется за подтверждённые сервером игры.';}
function trackChallenge(id,amount){if(!todaysChallenges.some(m=>m.id===id))return;const m=todaysChallenges.find(x=>x.id===id);challengeData.progress[id]=Math.min(m.goal,(challengeData.progress[id]||0)+Math.max(0,Number(amount)||0));const done=todaysChallenges.filter(x=>(challengeData.progress[x.id]||0)>=x.goal).length;if(done===3)challengeData.claimed=true;saveChallenges();paintChallenges();paintStats();}
function paintStats(){const rank=commanderRatingState.rank||1,name=commanderRankNames[rank-1]||commanderRankNames[0],rating=commanderRatingState.rating||0;const levelNode=document.getElementById('playerLevel'),ratingNode=document.getElementById('playerRating');if(levelNode)levelNode.textContent=rank;if(ratingNode)ratingNode.textContent=rating.toLocaleString('ru-RU');document.getElementById('playerBest').textContent=arcadeData.best;document.getElementById('playerRank').textContent=name;document.getElementById('playerRankIcon').textContent='✦';document.getElementById('rankEmblem').textContent='✦';document.getElementById('rankHeadline').textContent=name+' · RANK '+String(rank).padStart(2,'0');document.getElementById('rankLevelMark').textContent='RANK '+rank;document.getElementById('rankProgressText').textContent=rank>=20?'Максимальное звание достигнуто':'Рейтинг командира: '+rating.toLocaleString('ru-RU');document.getElementById('rankProgressFill').style.width=(commanderRatingState.progress||0)+'%'}

function mergeLegacyArcadeStats(archive){
 const candidates=[];
 const push=value=>{try{const parsed=typeof value==='string'?JSON.parse(value):value;if(parsed&&typeof parsed==='object'&&!Array.isArray(parsed))candidates.push(parsed)}catch(e){}};
 push(archive?.remote?.bc_arcade);push(archive?.local?.bc_arcade);push(archive?.bc_arcade);
 let changed=false;
 for(const field of ['xp','best','played']){
  const values=[Number(arcadeData[field])||0,...candidates.map(item=>Number(item[field])||0)];
  const next=Math.max(0,Math.min(50000000,Math.floor(Math.max(...values))));
  if(next>(Number(arcadeData[field])||0)){arcadeData[field]=next;changed=true}
 }
 if(changed){arcadeStore.write(arcadeData);paintStats();paintArcadeServer()}
}
window.addEventListener('bc:legacy-archive-ready',e=>mergeLegacyArcadeStats(e.detail?.archive||{}));

function award(points){if(!dailyData.done){dailyData.done=true;try{localStorage.setItem('bc_daily',JSON.stringify(dailyData))}catch(e){}paintDaily()}arcadeData.played++;arcadeStore.write(arcadeData);trackChallenge('games',1);paintStats()}
paintStats();paintChallenges();
let arcadeHits=0,arcadeMisses=0,arcadeCombo=0,arcadePriorityKills=0,arcadeSpawnTimer=null,arcadeDifficulty=1;
function endArcade(){arcadeRunning=false;clearInterval(arcadeTimer);clearInterval(arcadeSpawnTimer);document.querySelectorAll('.range-target').forEach(x=>x.remove());if(arcadePoints>arcadeData.best){arcadeData.best=arcadePoints;arcadeStore.write(arcadeData)}trackChallenge('range',arcadePoints);trackChallenge('best',arcadePoints);award(arcadePoints);finishArcadeServerSession('range');const accuracy=arcadeHits+arcadeMisses?Math.round(arcadeHits/(arcadeHits+arcadeMisses)*100):0;document.getElementById('arcadeReady').innerHTML='<b>СЕССИЯ ЗАВЕРШЕНА</b><small>'+arcadePoints+' очков · точность '+accuracy+'% · попаданий '+arcadeHits+' · командиров '+arcadePriorityKills+'</small>';document.getElementById('arcadeReady').style.display='flex';document.getElementById('arcadeTime').textContent='0';document.getElementById('arcadeStart').textContent='ПОВТОРИТЬ СЕССИЮ'}
function rangeHud(){document.getElementById('arcadeScore').textContent=arcadePoints;const threat=document.getElementById('arcadeThreat');if(threat)threat.textContent=['I','II','III','IV'][Math.min(3,arcadeDifficulty-1)]||'I';document.getElementById('arcadeHits').textContent=arcadeHits;document.getElementById('arcadeCombo').textContent=arcadeCombo;const priority=document.getElementById('arcadePriorityKills');if(priority)priority.textContent=arcadePriorityKills;const objective=document.getElementById('arcadeObjective');if(objective)objective.textContent=arcadePriorityKills>=3?'ПРИОРИТЕТ ВЫПОЛНЕН · ДЕРЖИ СЕРИЮ':'ПРИОРИТЕТ: КОМАНДИРСКИЕ МАШИНЫ · '+arcadePriorityKills+'/3 · +50 ОЧКОВ ЗА ЦЕЛЬ'}
function spawnTarget(){
 const board=document.getElementById('arcadeBoard');if(!arcadeRunning||board.querySelectorAll('.range-target').length>=Math.min(7,3+Math.floor((30-arcadeLeft)/6)))return;
 const roll=Math.random(),decoy=roll<.24,priority=!decoy&&roll>.92,heavy=!decoy&&!priority&&roll>.70,scout=!decoy&&!priority&&!heavy&&roll>.40;
 const t=document.createElement('button');t.type='button';t.className='range-target '+(decoy?'range-decoy':priority?'range-priority':heavy?'range-heavy':scout?'range-scout':'range-hostile')+(Math.random()<.74?' fast':'');
 t.dataset.hp=heavy||priority?'2':'1';t.setAttribute('aria-label',decoy?'Ложная цель':priority?'Приоритетная командирская цель':heavy?'Тяжёлая цель':scout?'Быстрая цель':'Вражеский танк');
 const label=decoy?'FRIENDLY':priority?'COMMANDER · PRIORITY':heavy?'HEAVY · 2 HIT':scout?'SCOUT · FAST':'HOSTILE';
 t.innerHTML='<span class="range-hull"></span><span class="range-turret"></span><span class="range-label">'+label+'</span>'+(heavy||priority?'<span class="range-armor">2</span>':'');
 t.style.left=(9+Math.random()*80)+'%';t.style.top=(13+Math.random()*68)+'%';
 t.style.setProperty('--drift-x',(Math.random()*48-24).toFixed(0)+'px');t.style.setProperty('--drift-y',(Math.random()*28-14).toFixed(0)+'px');
 t.addEventListener('click',e=>{
  e.stopPropagation();if(!arcadeRunning)return;
  if(decoy){arcadePoints=Math.max(0,arcadePoints-30);arcadeCombo=0;arcadeMisses++;t.remove();rangeHud();document.getElementById('arcadeReady').innerHTML='<b>ОШИБКА ИДЕНТИФИКАЦИИ</b><small>Свой объект · −30 очков и сброс серии</small>';document.getElementById('arcadeReady').style.display='flex';setTimeout(()=>{if(arcadeRunning)document.getElementById('arcadeReady').style.display='none'},650);return}
  let hp=Number(t.dataset.hp)||1;hp--;t.dataset.hp=hp;
  if(hp>0){t.classList.add('damaged');const badge=t.querySelector('.range-armor');if(badge)badge.textContent='1';return}
  arcadeHits++;arcadeCombo++;if(priority)arcadePriorityKills++;const base=priority?50:heavy?28:scout?17:12;arcadePoints+=base+Math.min(arcadeCombo,8)*3;t.remove();rangeHud();
 });
 board.appendChild(t);
 window.setTimeout(()=>{if(arcadeRunning&&t.isConnected){t.remove();arcadeMisses++;arcadeCombo=0;rangeHud()}},1750+Math.random()*850);
}
document.getElementById('arcadeBoard').addEventListener('click',e=>{if(!arcadeRunning||e.target.closest('.range-target'))return;arcadeMisses++;arcadeCombo=0;rangeHud();const board=document.getElementById('arcadeBoard'),mark=document.createElement('i');mark.className='range-shot-miss';mark.style.left=e.offsetX+'px';mark.style.top=e.offsetY+'px';board.appendChild(mark);setTimeout(()=>mark.remove(),420)});
let arcadeStartBusy=false;document.getElementById('arcadeStart').addEventListener('click',async()=>{if(arcadeRunning||arcadeStartBusy)return;arcadeStartBusy=true;await startArcadeServerSession('range');arcadeStartBusy=false;arcadePoints=0;arcadeHits=0;arcadeMisses=0;arcadeCombo=0;arcadePriorityKills=0;arcadeLeft=30;arcadeDifficulty=1;arcadeRunning=true;clearInterval(arcadeSpawnTimer);document.querySelectorAll('.range-target').forEach(x=>x.remove());rangeHud();document.getElementById('arcadeTime').textContent='30';document.getElementById('arcadeReady').style.display='none';for(let n=0;n<2;n++)spawnTarget();arcadeSpawnTimer=setInterval(()=>{if(!arcadeRunning)return;arcadeDifficulty=1+Math.floor((30-arcadeLeft)/6);spawnTarget()},540);clearInterval(arcadeTimer);arcadeTimer=setInterval(()=>{arcadeLeft--;document.getElementById('arcadeTime').textContent=arcadeLeft;if(arcadeLeft<=0)endArcade()},1000)});
const quizBank=[
 {q:'Тяжёлый союзный танк зажат в узком проходе. Вражеская ПТ-САУ держит прострел, а лёгкий противник обходит справа. Твой средний танк — единственный мобильный союзник. Какой ход даст команде лучший шанс?',a:['Выйти в лоб и разменять HP','Занять правый фланг через укрытия, засветить ПТ-САУ и сорвать обход','Уехать на базу и ждать'],c:1,e:'Правильно: мобильность среднего танка нужна, чтобы закрыть фланг и дать тяжёлому время. Лобовой размен под ПТ-прострелом отдаёт преимущество врагу.',scene:'<svg viewBox="0 0 640 250" role="img" aria-label="Тактическая схема флангового манёвра"><defs><pattern id="qgrid" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M32 0H0V32" fill="none" stroke="#71859a" stroke-opacity=".18"/></pattern></defs><rect width="640" height="250" fill="#101a24"/><rect width="640" height="250" fill="url(#qgrid)"/><path d="M0 105H640M0 170H640" stroke="#586b78" stroke-width="2" stroke-dasharray="8 8"/><path d="M230 55l55 0 0 35-55 0zM350 145l65 0 0 35-65 0z" fill="#52616a"/><g fill="#c6a56b"><rect x="75" y="115" width="70" height="25" rx="6"/><rect x="88" y="107" width="34" height="14" rx="5"/><path d="M122 114h30" stroke="#c6a56b" stroke-width="5"/></g><g fill="#a94b55"><rect x="485" y="38" width="65" height="24" rx="6"/><rect x="500" y="29" width="34" height="14" rx="5"/><path d="M518 36h48" stroke="#a94b55" stroke-width="5"/><rect x="480" y="185" width="68" height="24" rx="6"/><rect x="500" y="176" width="34" height="14" rx="5"/></g><path d="M110 128C210 215 335 225 485 197" fill="none" stroke="#62c6a2" stroke-width="5" stroke-dasharray="10 7"/><path d="M470 188l18 9-17 10" fill="none" stroke="#62c6a2" stroke-width="5"/><text x="60" y="96" fill="#d9c18c" font-size="15">ТЫ</text><text x="478" y="23" fill="#ef8c94" font-size="14">ПТ-САУ</text><text x="474" y="228" fill="#ef8c94" font-size="14">ЛЁГКИЙ</text><text x="245" y="238" fill="#72d4b0" font-size="14">МАРШРУТ ФЛАНГА</text></svg>'},
 {q:'Ты на тяжёлом танке с перезарядкой 11 секунд. Враг выстрелил 4 секунды назад и откатился за угол. До следующего выстрела у него около 7 секунд. Что выгоднее?',a:['Немедленно выехать за угол','Сохранить укрытие, дождаться его выстрела и наказать на перезарядке','Повернуть борт к противнику'],c:1,e:'Окно перезарядки — временное преимущество. Не отдавай HP ради сомнительной попытки; выходи, когда противник не может ответить.',scene:'<svg viewBox="0 0 640 250" role="img" aria-label="Схема укрытия и перезарядки"><rect width="640" height="250" fill="#101a24"/><path d="M0 190H640" stroke="#536573" stroke-width="3"/><rect x="270" y="55" width="55" height="140" rx="5" fill="#52616a"/><g fill="#c6a56b"><rect x="130" y="145" width="80" height="28" rx="7"/><rect x="152" y="134" width="36" height="16" rx="5"/></g><g fill="#b14d58"><rect x="410" y="145" width="78" height="28" rx="7"/><rect x="432" y="134" width="36" height="16" rx="5"/></g><path d="M210 155H260M335 155H400" stroke="#e0b46a" stroke-width="3" stroke-dasharray="7 7"/><text x="112" y="115" fill="#e1c98e" font-size="17">ТВОЁ УКРЫТИЕ</text><text x="408" y="115" fill="#ef8c94" font-size="17">ВРАГ</text><text x="235" y="224" fill="#70c8aa" font-size="16">ОКНО ПЕРЕЗАРЯДКИ · 7 СЕК</text></svg>'},
 {q:'На мини-карте два союзника светят центр, но оба имеют низкий запас прочности. Противник не раскрыт, а ваша команда уступает по числу стволов на левом фланге. Какое решение наиболее устойчиво?',a:['Всеми силами ехать в центр','Сгруппировать огонь на левом фланге, сохранив один безопасный обзорный угол','Разделиться по одному танку на каждый край'],c:1,e:'Концентрация огня и взаимная поддержка снижают риск локального численного превосходства врага. Не распыляй малочисленные силы.',scene:'<svg viewBox="0 0 640 250" role="img" aria-label="Мини-карта распределения сил"><rect width="640" height="250" fill="#101a24"/><g stroke="#667b8a" stroke-width="2" fill="none"><path d="M40 35H600V215H40Z M220 35V215 M420 35V215 M40 125H600"/></g><g fill="#c6a56b"><circle cx="115" cy="82" r="13"/><circle cx="145" cy="165" r="13"/><circle cx="310" cy="90" r="13"/></g><g fill="#bb5863"><circle cx="505" cy="75" r="13"/><circle cx="520" cy="165" r="13"/><circle cx="455" cy="125" r="13"/></g><path d="M145 165L310 90L455 125" stroke="#6bd0ad" stroke-width="4" stroke-dasharray="8 6" fill="none"/><text x="62" y="25" fill="#d9c18c" font-size="14">СОЮЗНИКИ</text><text x="475" y="25" fill="#ef8c94" font-size="14">ПРОТИВНИК</text><text x="220" y="238" fill="#72d4b0" font-size="14">СОБРАТЬ ОГОНЬ НА ФЛАНГЕ</text></svg>'},
 {q:'Ты обнаружил вражескую ПТ-САУ, но сам находишься на открытом участке. До ближайшего укрытия 3 секунды хода. ПТ ещё не выстрелила. Что делать?',a:['Остановиться и обменяться выстрелами','Сразу уйти за ближайшее укрытие, не подставляя борт','Развернуть башню и продолжать стоять'],c:1,e:'Приоритет — разорвать линию огня. Открытая дуэль с ПТ-САУ без укрытия обычно невыгодна, особенно если её выстрел ещё готов.',scene:'<svg viewBox="0 0 640 250" role="img" aria-label="Линия огня и укрытие"><rect width="640" height="250" fill="#101a24"/><path d="M0 200H640" stroke="#586b78" stroke-width="3"/><rect x="320" y="85" width="65" height="115" rx="5" fill="#52616a"/><g fill="#c6a56b"><rect x="110" y="158" width="76" height="27" rx="6"/><rect x="130" y="147" width="35" height="15" rx="5"/></g><g fill="#b54d5a"><rect x="485" y="158" width="78" height="27" rx="6"/><rect x="505" y="147" width="35" height="15" rx="5"/></g><path d="M185 165L480 165" stroke="#e45f6c" stroke-width="3" stroke-dasharray="8 6"/><path d="M185 165Q255 80 310 140" stroke="#6bd0ad" stroke-width="5" fill="none"/><text x="85" y="125" fill="#d9c18c" font-size="15">ТЫ</text><text x="472" y="125" fill="#ef8c94" font-size="15">ПТ-САУ</text><text x="292" y="225" fill="#70c8aa" font-size="14">УКРЫТИЕ</text></svg>'},
 {q:'Союзный разведчик пропал с засвета 6 секунд назад. На последней позиции он был у восточного прохода. Как правильно использовать эту информацию?',a:['Считать, что проход свободен','Учитывать возможный откат врага и держать прострел, не въезжая вслепую','Всем составом немедленно атаковать восток'],c:1,e:'Последняя позиция — не текущая позиция. Используй тайминг и вероятные маршруты, но не путай старую информацию с подтверждённой безопасностью.',scene:'<svg viewBox="0 0 640 250" role="img" aria-label="Последняя позиция разведчика"><rect width="640" height="250" fill="#101a24"/><g stroke="#536878" fill="none" stroke-width="2"><path d="M50 40H590V210H50Z M220 40V210 M410 40V210 M50 125H590"/></g><circle cx="485" cy="165" r="23" fill="none" stroke="#d8a85f" stroke-width="3" stroke-dasharray="6 5"/><path d="M485 165L400 110L315 110" stroke="#d8a85f" stroke-width="3" stroke-dasharray="7 6"/><g fill="#c6a56b"><circle cx="310" cy="110" r="13"/></g><text x="430" y="205" fill="#e4bd7d" font-size="14">ПОСЛЕДНЯЯ ПОЗИЦИЯ</text><text x="270" y="83" fill="#d9c18c" font-size="14">ТВОЙ ПРОСТРЕЛ</text><text x="70" y="230" fill="#9aabb8" font-size="13">НЕ ВЪЕЗЖАЙ ВСЛЕПУЮ</text></svg>'},
 {q:'У противника осталось 15% HP, у тебя 22%, но твоя перезарядка 5 секунд. Второй враг держит тебя на прицеле. Какой приоритет?',a:['Добить любой ценой','Сменить позицию за укрытие и не отдавать гарантированный фраг вместе со своей машиной','Повернуть корму к обоим врагам'],c:1,e:'Сохранение боеспособного танка важнее жадного добивания. Ищи безопасный угол или помощь союзника, чтобы реализовать преимущество.',scene:'<svg viewBox="0 0 640 250" role="img" aria-label="Угроза с двух направлений"><rect width="640" height="250" fill="#101a24"/><path d="M40 195H600" stroke="#536573" stroke-width="3"/><rect x="275" y="75" width="65" height="120" rx="5" fill="#53616b"/><g fill="#c6a56b"><rect x="90" y="150" width="75" height="27" rx="6"/></g><g fill="#b84e5a"><rect x="440" y="55" width="75" height="27" rx="6"/><rect x="450" y="165" width="75" height="27" rx="6"/></g><path d="M165 162L275 140" stroke="#e1b46c" stroke-width="3" stroke-dasharray="6 5"/><path d="M440 70L340 115M450 175L340 150" stroke="#e45f6c" stroke-width="3" stroke-dasharray="6 5"/><text x="76" y="125" fill="#d9c18c" font-size="14">ТЫ · 22%</text><text x="425" y="35" fill="#ef8c94" font-size="14">ВРАГ 2</text><text x="440" y="220" fill="#ef8c94" font-size="14">ВРАГ 1 · 15%</text></svg>'},
 {q:'Тебе нужно пересечь простреливаемую улицу. У врага точная пушка, но он занят союзником справа. Как уменьшить риск?',a:['Пересечь улицу по прямой и остановиться','Использовать момент, короткий рывок от укрытия к укрытию и не останавливаться на открытом месте','Ехать задним ходом по центру улицы'],c:1,e:'Короткое перемещение в окно занятости противника сокращает время под огнём. Не задерживайся на открытом участке.',scene:'<svg viewBox="0 0 640 250" role="img" aria-label="Перемещение между укрытиями"><rect width="640" height="250" fill="#101a24"/><rect x="30" y="50" width="580" height="150" fill="#29343c"/><path d="M30 125H610" stroke="#b5a56d" stroke-width="3" stroke-dasharray="20 18"/><rect x="80" y="35" width="80" height="45" fill="#65717a"/><rect x="470" y="170" width="80" height="45" fill="#65717a"/><path d="M145 105Q310 30 485 155" fill="none" stroke="#67d1ae" stroke-width="5" stroke-dasharray="10 7"/><path d="M470 143l18 12-20 8" fill="none" stroke="#67d1ae" stroke-width="5"/><text x="60" y="25" fill="#d9c18c" font-size="14">СТАРТ</text><text x="455" y="235" fill="#d9c18c" font-size="14">УКРЫТИЕ</text><text x="260" y="225" fill="#ef8c94" font-size="14">ОПАСНАЯ УЛИЦА</text></svg>'},
 {q:'Ваша команда ведёт по очкам, но осталось 40 секунд. Противник вынужден атаковать. Какой план надёжнее?',a:['Искать одиночные дуэли по всей карте','Сохранить перекрёстные прострелы, не отдавать фланги и заставить врага входить под огонь','Разъехаться по дальним углам'],c:1,e:'При преимуществе по времени и очкам не нужно форсировать бой. Контроль направлений атаки и взаимные прострелы вынуждают противника рисковать.',scene:'<svg viewBox="0 0 640 250" role="img" aria-label="Схема перекрёстного прострела"><rect width="640" height="250" fill="#101a24"/><path d="M50 45H590V205H50Z" fill="none" stroke="#586b78" stroke-width="2"/><g fill="#c6a56b"><circle cx="145" cy="70" r="14"/><circle cx="145" cy="180" r="14"/></g><g fill="#b84e5a"><circle cx="500" cy="125" r="15"/></g><path d="M160 70L485 125L160 180" fill="none" stroke="#67d1ae" stroke-width="4" stroke-dasharray="9 6"/><text x="85" y="35" fill="#d9c18c" font-size="14">СОЮЗНЫЕ ПОЗИЦИИ</text><text x="460" y="95" fill="#ef8c94" font-size="14">АТАКУЮЩИЙ ВРАГ</text><text x="205" y="225" fill="#70c8aa" font-size="14">ПЕРЕКРЁСТНЫЙ ОГОНЬ</text></svg>'},
 {q:'Ты играешь на машине с сильной башней и слабым корпусом. За холмом противник с точной пушкой. Как занять позицию?',a:['Показать весь корпус для максимального угла','Играть от рельефа, показывая минимум корпуса и используя склон для укрытия','Стоять на вершине силуэтом'],c:1,e:'Сильная башня и слабый корпус требуют игры от рельефа. Сокращай уязвимую площадь и не задерживайся на гребне.',scene:'<svg viewBox="0 0 640 250" role="img" aria-label="Игра от рельефа"><rect width="640" height="250" fill="#101a24"/><path d="M0 190Q180 40 330 155T640 175V250H0Z" fill="#48564d"/><g fill="#c6a56b"><rect x="250" y="115" width="75" height="26" rx="7"/><rect x="270" y="102" width="35" height="18" rx="6"/></g><g fill="#b84e5a"><rect x="500" y="75" width="75" height="26" rx="7"/><rect x="520" y="62" width="35" height="18" rx="6"/></g><path d="M320 125Q405 40 500 88" fill="none" stroke="#e35d68" stroke-width="3" stroke-dasharray="8 6"/><text x="220" y="85" fill="#d9c18c" font-size="14">БАШНЯ ЗА СКЛОНОМ</text><text x="492" y="42" fill="#ef8c94" font-size="14">ВРАГ</text></svg>'},
 {q:'Враг использовал дым и сменил позицию. Ты не видишь его, но союзник удерживает второй проход. Что делать?',a:['Продолжить стрелять по старой точке','Перестроить сектор наблюдения и прикрыть вероятный выход, сохраняя связь с союзником','Покинуть позицию и ехать в одиночку'],c:1,e:'После потери визуального контакта нужно контролировать вероятные маршруты выхода и не ломать взаимное прикрытие.',scene:'<svg viewBox="0 0 640 250" role="img" aria-label="Контроль вероятного выхода из дыма"><rect width="640" height="250" fill="#101a24"/><path d="M30 190H610" stroke="#586b78" stroke-width="2"/><g fill="#69747b" opacity=".8"><circle cx="350" cy="120" r="44"/><circle cx="390" cy="105" r="34"/><circle cx="420" cy="135" r="42"/></g><g fill="#c6a56b"><circle cx="125" cy="165" r="15"/><circle cx="535" cy="165" r="15"/></g><path d="M400 135Q480 70 535 150" fill="none" stroke="#67d1ae" stroke-width="4" stroke-dasharray="9 6"/><text x="75" y="130" fill="#d9c18c" font-size="14">ТЫ</text><text x="485" y="130" fill="#d9c18c" font-size="14">СОЮЗНИК</text><text x="335" y="45" fill="#b8c5cc" font-size="14">ДЫМ · КОНТАКТ ПОТЕРЯН</text></svg>'},
 {q:'Твой разведчик обнаружил вражескую артиллерию за складом. У союзного тяжёлого танка осталось 30% прочности, а рядом появился быстрый фланкер. Какой приоритет правильный?',a:['Погнаться за артиллерией в одиночку','Сорвать атаку фланкера и прикрыть тяжёлый танк, затем передать координаты артиллерии','Игнорировать фланг и стрелять в ближайшую цель'],c:1,e:'Сначала устрани непосредственную угрозу союзнику. Разведданные об артиллерии полезны, но не должны заставлять бросать уязвимый фланг.',scene:'<svg viewBox="0 0 640 250" role="img" aria-label="Защита союзника от фланкера"><rect width="640" height="250" fill="#101a24"/><path d="M30 35H610V215H30Z" fill="none" stroke="#586b78" stroke-width="2"/><rect x="260" y="55" width="110" height="130" fill="#46535c"/><g fill="#c6a56b"><circle cx="180" cy="130" r="18"/><circle cx="120" cy="80" r="14"/></g><g fill="#b84e5a"><circle cx="500" cy="75" r="15"/><circle cx="490" cy="180" r="15"/></g><path d="M180 130L490 180" stroke="#67d1ae" stroke-width="4" stroke-dasharray="8 6"/><text x="135" y="165" fill="#d9c18c" font-size="14">ТЯЖЁЛЫЙ · 30%</text><text x="445" y="45" fill="#ef8c94" font-size="14">ФЛАНКЕР</text><text x="265" y="232" fill="#70c8aa" font-size="14">СНАЧАЛА ЗАКРОЙ УГРОЗУ</text></svg>'},
 {q:'У тебя ПТ-САУ с мощным выстрелом, но слабой бронёй. Враг уже заметил твою позицию и начинает обход. Как сохранить преимущество класса?',a:['Остаться на месте и перезаряжаться под огнём','Отойти за укрытие, сменить угол и снова открыть огонь из безопасной позиции','Развернуться бортом и продолжать стрелять'],c:1,e:'ПТ-САУ выигрывает за счёт точного урона и выбора дистанции. После обнаружения меняй угол, иначе мобильный противник навяжет ближний бой.',scene:'<svg viewBox="0 0 640 250" role="img" aria-label="Смена позиции ПТ-САУ"><rect width="640" height="250" fill="#101a24"/><rect x="275" y="45" width="70" height="155" rx="5" fill="#52616a"/><g fill="#c6a56b"><rect x="105" y="145" width="82" height="28" rx="6"/><rect x="128" y="133" width="36" height="16" rx="5"/></g><g fill="#b84e5a"><rect x="465" y="145" width="82" height="28" rx="6"/><rect x="488" y="133" width="36" height="16" rx="5"/></g><path d="M185 155Q220 65 270 105" stroke="#67d1ae" stroke-width="5" fill="none" stroke-dasharray="8 6"/><path d="M350 155L460 155" stroke="#e45f6c" stroke-width="3" stroke-dasharray="8 6"/><text x="80" y="115" fill="#d9c18c" font-size="15">ПТ-САУ</text><text x="450" y="115" fill="#ef8c94" font-size="15">ОБХОД</text><text x="245" y="225" fill="#70c8aa" font-size="14">НОВЫЙ УГОЛ ОГНЯ</text></svg>'}
];
function showQuiz(){
 const q=quizSet[quizIndex],visual=document.getElementById('quizVisual'),answers=document.getElementById('quizAnswers'),feedback=document.getElementById('quizFeedback');
 document.getElementById('quizQuestion').textContent='ТАКТИЧЕСКАЯ ОПЕРАЦИЯ '+(quizIndex+1)+'/7 · '+q.q;
 if(visual)visual.innerHTML=q.scene;
 answers.innerHTML=q.a.map((a,i)=>'<button class="answer" data-answer="'+i+'">'+a+'</button>').join('');
 let timerNode=document.getElementById('quizTimer');if(!timerNode){timerNode=document.createElement('div');timerNode.id='quizTimer';timerNode.className='quiz-timer';answers.parentNode.insertBefore(timerNode,answers)}
 let remaining=18,answered=false;const paintTimer=()=>{timerNode.innerHTML='<span>ВРЕМЯ НА РЕШЕНИЕ</span><b>'+remaining+' СЕК</b><i style="--quiz-time:'+Math.max(0,remaining/18*100)+'%"></i>';timerNode.classList.toggle('urgent',remaining<=5)};paintTimer();
 const finish=(choice,expired=false)=>{if(answered)return;answered=true;clearInterval(timer);const ok=!expired&&Number(choice)===q.c;if(ok)quizPoints+=20;feedback.textContent=(expired?'⌛ ВРЕМЯ ВЫШЛО. ':ok?'✓ ВЕРНО. ':'✕ НЕВЕРНО. ')+q.e;answers.querySelectorAll('.answer').forEach(x=>{x.disabled=true;if(Number(x.dataset.answer)===q.c)x.classList.add('answer-correct');else if(Number(x.dataset.answer)===Number(choice))x.classList.add('answer-wrong')});setTimeout(()=>{quizIndex++;if(quizIndex>=7){trackChallenge('quiz',1);award(quizPoints);finishArcadeServerSession('quiz');document.getElementById('quizQuestion').textContent='ОПЕРАЦИЯ ЗАВЕРШЕНА · '+quizPoints+' / 140 ОЧКОВ';if(visual)visual.innerHTML='<div class="quiz-visual-placeholder">РЕЗУЛЬТАТ: '+quizPoints+' / 140<br><small>ТАКТИЧЕСКИЙ РАЗБОР ЗАВЕРШЁН</small></div>';timerNode.remove();answers.innerHTML='<button class="game-btn" id="quizStart">ПОВТОРИТЬ ОПЕРАЦИЮ</button>';document.getElementById('quizStart').addEventListener('click',startQuiz)}else showQuiz()},1650)};
 answers.querySelectorAll('.answer').forEach(b=>b.addEventListener('click',()=>finish(b.dataset.answer,false)));
 const timer=setInterval(()=>{remaining--;paintTimer();if(remaining<=0)finish(-1,true)},1000);
}
let quizStarting=false;async function startQuiz(){if(quizStarting)return;quizStarting=true;await startArcadeServerSession('quiz');quizSet=[...quizBank].sort(()=>Math.random()-.5).slice(0,7);quizIndex=0;quizPoints=0;document.getElementById('quizFeedback').textContent='';showQuiz();quizStarting=false}
document.getElementById('quizStart').addEventListener('click',startQuiz);
document.getElementById('shareScore').addEventListener('click',()=>{const msg='Мой результат в BLOODCHAOS ARCADE: '+arcadeData.played+' игр, рекорд арены '+arcadeData.best+'. Сможешь побить? https://t.me/spsno';openExternal('https://t.me/share/url?url='+encodeURIComponent('https://t.me/spsno')+'&text='+encodeURIComponent(msg))});



/* BLOOD CASINO UPDATE 5 · unlimited slots, 5 daily wheels and blackjack */
(()=> {
 const root=document.getElementById('bloodCasino');if(!root)return;
 const $=id=>document.getElementById(id),key='bc_casino_v1',day=()=>new Date().toLocaleDateString('en-CA');
 const seasonAction=(source,detail={})=>window.dispatchEvent(new CustomEvent('bc:season-action',{detail:{source,...detail}}));
 const blankBJ=()=>({active:false,done:true,bet:0,deck:[],player:[],dealer:[],result:''});
 const defaults=()=>({date:day(),balance:0,spins:0,cases:0,wheelUsed:false,wheelSpins:0,collection:[],history:[],earned:0,foundToday:0,sound:true,bestWin:0,jackpots:0,caseType:'standard',totalSpins:0,totalCases:0,totalWheels:0,totalBlackjack:0,blackjackWins:0,blackjack:blankBJ(),achievements:{},lastAchievement:'',marketOwned:[],marketEquipped:[],collectionEquipped:[]});
 const legacyCasinoArchiveKey='bc_casino_legacy_v1';let legacyCasinoArchive=null;
 try{
  const savedArchive=JSON.parse(localStorage.getItem(legacyCasinoArchiveKey)||'null');
  if(savedArchive&&savedArchive.state&&typeof savedArchive.state==='object')legacyCasinoArchive=savedArchive;
  else{const oldState=JSON.parse(localStorage.getItem(key)||'null');if(oldState&&typeof oldState==='object'&&!Array.isArray(oldState)){legacyCasinoArchive={state:oldState};localStorage.setItem(legacyCasinoArchiveKey,JSON.stringify(legacyCasinoArchive))}}
 }catch(e){}
 let state;try{state={...defaults(),...JSON.parse(localStorage.getItem(key)||'{}')}}catch(e){state=defaults()}
 if(state.date!==day()){state.date=day();state.balance=0;state.cases=0;state.wheelSpins=0;state.wheelUsed=false;state.earned=0;state.foundToday=0}
 state.balance=0;state.spins=Math.max(0,Number(state.spins)||0);state.totalSpins=Math.max(state.spins,Number(state.totalSpins)||0);state.cases=Math.max(0,Number(state.cases)||0);state.wheelSpins=Math.max(0,Number(state.wheelSpins)||0);if(state.wheelUsed&&state.wheelSpins===0)state.wheelSpins=1;state.wheelUsed=state.wheelSpins>=5;state.earned=Math.max(0,Number(state.earned)||0);state.foundToday=Math.max(0,Number(state.foundToday)||0);state.collection=Array.isArray(state.collection)?state.collection:[];state.history=Array.isArray(state.history)?state.history:[];state.sound=state.sound!==false;state.bestWin=Math.max(0,Number(state.bestWin)||0);state.jackpots=Math.max(0,Number(state.jackpots)||0);state.caseType=['standard','premium','legendary'].includes(state.caseType)?state.caseType:'standard';state.totalCases=Math.max(0,Number(state.totalCases)||0);state.totalWheels=Math.max(0,Number(state.totalWheels)||0);state.totalBlackjack=Math.max(0,Number(state.totalBlackjack)||0);state.blackjackWins=Math.max(0,Number(state.blackjackWins)||0);state.blackjack=state.blackjack&&typeof state.blackjack==='object'?{...blankBJ(),...state.blackjack}:blankBJ();state.achievements=state.achievements&&typeof state.achievements==='object'?state.achievements:{};state.lastAchievement=String(state.lastAchievement||'');state.marketOwned=Array.isArray(state.marketOwned)?state.marketOwned:[];state.marketEquipped=Array.isArray(state.marketEquipped)?state.marketEquipped:[];state.collectionEquipped=Array.isArray(state.collectionEquipped)?state.collectionEquipped:[];
 const symbols=['◆','●','✦','♛','☼'],items=[{id:'carbon',name:'КАРБОН',icon:'⬟',rarity:'ОБЫЧНЫЙ'},{id:'signal',name:'СИГНАЛ',icon:'◈',rarity:'ОБЫЧНЫЙ'},{id:'frost',name:'МОРОЗ',icon:'❄',rarity:'РЕДКИЙ'},{id:'ember',name:'УГОЛЁК',icon:'✦',rarity:'РЕДКИЙ'},{id:'royal',name:'КОРОНА',icon:'♛',rarity:'ЭПИЧЕСКИЙ'},{id:'nova',name:'НОВА',icon:'✺',rarity:'ЭПИЧЕСКИЙ'},{id:'phantom',name:'ФАНТОМ',icon:'◉',rarity:'ЛЕГЕНДАРНЫЙ'},{id:'bloodstar',name:'BLOOD STAR',icon:'✹',rarity:'ЛЕГЕНДАРНЫЙ'}];
 const save=()=>{state.autoPreferenceSet=true;try{localStorage.setItem(key,JSON.stringify(state))}catch(e){}};
 let serverReady=false,serverBusy=false,serverStatus='ВОЙДИ В АККАУНТ ДЛЯ BCoin БАЛАНСА',casinoLoadedUserId=null;
 let casinoLegacyImportSkippedUserId=null;
 function legacyCasinoStateForUser(uid){try{const saved=JSON.parse(localStorage.getItem(legacyCasinoArchiveKey)||'null');if(saved&&saved.state&&typeof saved.state==='object')legacyCasinoArchive=saved;else{const oldState=JSON.parse(localStorage.getItem(key)||'null');if(oldState&&typeof oldState==='object'&&!Array.isArray(oldState))legacyCasinoArchive={state:oldState}}}catch(e){}if(!legacyCasinoArchive||!legacyCasinoArchive.state)return null;if(legacyCasinoArchive.ownerId&&legacyCasinoArchive.ownerId!==uid)return null;const s=legacyCasinoArchive.state;const hasProgress=Number(s.balance??100)!==100||Number(s.totalSpins??s.spins??0)>0||Number(s.totalCases??0)>0||Number(s.totalWheels??0)>0||Number(s.totalBlackjack??0)>0||Number(s.earned??0)>0||Number(s.bestWin??0)>0||(Array.isArray(s.collection)&&s.collection.length>0)||(Array.isArray(s.marketOwned)&&s.marketOwned.length>0)||(s.achievements&&Object.values(s.achievements).some(Boolean));if(!hasProgress)return null;if(!legacyCasinoArchive.ownerId){legacyCasinoArchive.ownerId=uid;try{localStorage.setItem(legacyCasinoArchiveKey,JSON.stringify(legacyCasinoArchive))}catch(e){}}return s}
 const casinoRequestId=()=>window.crypto?.randomUUID?.()||'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=Math.random()*16|0;return(c==='x'?r:(r&3|8)).toString(16)});
 function applyServerState(data){
  if(!data||typeof data!=='object')return;
  state.date=String(data.date||state.date);state.balance=Math.max(0,Number(data.balance)||0);
  state.spins=Number(data.spins)||0;state.totalSpins=Number(data.totalSpins??data.spins)||0;
  state.cases=Number(data.cases)||0;state.wheelSpins=Number(data.wheelSpins)||0;state.wheelUsed=!!data.wheelUsed;
  state.collection=Array.isArray(data.collection)?data.collection:[];
  state.earned=Number(data.earned)||0;state.foundToday=Number(data.foundToday)||0;
  state.bestWin=Number(data.bestWin)||0;state.jackpots=Number(data.jackpots)||0;
  state.totalCases=Number(data.totalCases)||0;state.totalWheels=Number(data.totalWheels)||0;
  state.totalBlackjack=Number(data.totalBlackjack)||0;state.blackjackWins=Number(data.blackjackWins)||0;
  state.blackjack=data.blackjack&&typeof data.blackjack==='object'?{...blankBJ(),...data.blackjack}:blankBJ();
  state.achievements=data.achievements&&typeof data.achievements==='object'?data.achievements:{};
  state.lastAchievement=String(data.lastAchievement||'');
  state.marketOwned=Array.isArray(data.marketOwned)?data.marketOwned:[];
  state.marketEquipped=Array.isArray(data.marketEquipped)?data.marketEquipped:[];
  state.collectionEquipped=Array.isArray(data.collectionEquipped)?data.collectionEquipped:[];
  serverReady=true;serverStatus='СЕРВЕРНЫЙ БАЛАНС ЗАЩИЩЁН';
 }
 async function casinoAction(action,payload={}){
  const api=window.BloodChaosCasinoAPI;
  if(!serverReady||!api){serverStatus='Войди в аккаунт и дождись подключения казино.';paint();return null}
  if(serverBusy)return null;
  serverBusy=true;paint();
  const uid=window.BloodChaosAuth?.userId||null;let savedPending=null;
  try{savedPending=JSON.parse(localStorage.getItem('bc_casino_pending')||'null')}catch(e){}
  let requestId=null;
  if(savedPending&&savedPending.userId===uid&&savedPending.id){
   const sameAction=savedPending.action===action&&JSON.stringify(savedPending.payload||{})===JSON.stringify(payload||{});
   if(sameAction)requestId=savedPending.id;
   else{
    let recovered=null;
    try{recovered=await withServerDeadline(api.action(savedPending.action,savedPending.payload||{},savedPending.id),'Подтверждение предыдущей операции казино')}catch(error){recovered={error}}
    if(!recovered||recovered.error||!recovered.data?.state){
     if(recovered?.error?.status&&recovered.error.status<500){try{localStorage.removeItem('bc_casino_pending')}catch(e){}}
     serverBusy=false;serverStatus='ПРЕДЫДУЩАЯ ОПЕРАЦИЯ ЕЩЁ НЕ ПОДТВЕРЖДЕНА · ПОВТОРИ ПОЗЖЕ';paint();return null;
    }
    applyServerState(recovered.data.state);
    try{localStorage.removeItem('bc_casino_pending')}catch(e){}
   }
  }
  requestId=requestId||casinoRequestId();
  const pending={userId:uid,id:requestId,action,payload,createdAt:Date.now()};let response=null;
  try{localStorage.setItem('bc_casino_pending',JSON.stringify(pending))}catch(e){}
  try{response=await withServerDeadline(api.action(action,payload,requestId),'Операция казино')}catch(error){response={error}}
  if(!window.BloodChaosAuth?.isAuthenticated){serverBusy=false;serverReady=false;serverStatus='ВОЙДИ В АККАУНТ ДЛЯ СЕРВЕРНОГО БАЛАНСА';paint();return null}
  if(!response||response.error||!response.data?.state){
   const err=response?.error;if(err?.status&&err.status<500){try{localStorage.removeItem('bc_casino_pending')}catch(e){}}
   serverBusy=false;serverStatus=err?.message||'Сервер не вернул результат. Попробуй ещё раз.';paint();return null;
  }
  try{localStorage.removeItem('bc_casino_pending')}catch(e){}
  applyServerState(response.data.state);
  serverBusy=false;
  if(Array.isArray(response.data.new_achievements)&&response.data.new_achievements.length)tone(880,.24,'triangle');
  paint();return response.data;
 }
 async function refreshServerState(){
  const api=window.BloodChaosCasinoAPI;
  if(!window.BloodChaosAuth?.isAuthenticated||!api){serverReady=false;serverBusy=false;serverStatus='ВОЙДИ В АККАУНТ ДЛЯ СЕРВЕРНОГО БАЛАНСА';paint();return}
  if(serverBusy)return;
  serverBusy=true;paint();
  const uid=window.BloodChaosAuth?.userId||null;if(casinoLoadedUserId!==uid){state.history=[];casinoLoadedUserId=uid}
  try{
   const pending=JSON.parse(localStorage.getItem('bc_casino_pending')||'null');
   if(pending&&pending.userId===uid&&pending.id&&pending.action){
    const recovered=await withServerDeadline(api.action(pending.action,pending.payload||{},pending.id),'Восстановление казино');
    if(recovered&&!recovered.error&&recovered.data?.state){applyServerState(recovered.data.state);try{localStorage.removeItem('bc_casino_pending')}catch(e){}log('Восстановлен незавершённый запрос казино: '+pending.action)}
    else if(recovered?.error?.status&&recovered.error.status<500){try{localStorage.removeItem('bc_casino_pending')}catch(e){}}
   }else if(pending&&pending.userId!==uid){try{localStorage.removeItem('bc_casino_pending')}catch(e){}}
  }catch(e){}
  let response=null;
  try{response=await withServerDeadline(api.action('load',{},casinoRequestId()),'Загрузка казино')}catch(error){response={error}}
  if(!window.BloodChaosAuth?.isAuthenticated){serverReady=false;serverStatus='ВОЙДИ В АККАУНТ ДЛЯ СЕРВЕРНОГО БАЛАНСА'}
  else if(response&&!response.error&&response.data?.state){
   applyServerState(response.data.state);serverStatus='СЕРВЕРНЫЙ БАЛАНС ЗАЩИЩЁН';
   if(casinoLegacyImportSkippedUserId!==uid&&typeof api.importLegacy==='function'){
    const legacy=legacyCasinoStateForUser(uid);
    if(legacy){try{
     const imported=await withServerDeadline(api.importLegacy(legacy),'Перенос старого сохранения казино');
     if(imported?.error)throw imported.error;
     if(imported?.data?.imported===true||imported?.data?.reason==='already_imported'){
      casinoLegacyImportSkippedUserId=uid;
      const refreshed=await withServerDeadline(api.action('load',{},casinoRequestId()),'Обновление казино после переноса');
      if(refreshed&&!refreshed.error&&refreshed.data?.state)applyServerState(refreshed.data.state);
     }else if(imported?.data?.reason==='server_progress_exists'){
      casinoLegacyImportSkippedUserId=uid;serverStatus='СТАРОЕ СОХРАНЕНИЕ КАЗИНО ОСТАВЛЕНО В РЕЗЕРВЕ · СЕРВЕРНЫЙ ПРОГРЕСС СОХРАНЁН';
     }
    }catch(importError){serverStatus='СТАРОЕ СОХРАНЕНИЕ КАЗИНО СОХРАНЕНО · ПЕРЕНОС ПОВТОРИТСЯ ПОСЛЕ ВОССТАНОВЛЕНИЯ СВЯЗИ'}}
   }
  }
  else{serverReady=false;serverStatus=response?.error?.message||'Не удалось загрузить баланс с сервера.'}
  serverBusy=false;paint();
 }
 window.addEventListener('bc:auth-state',e=>{
  if(e.detail?.authenticated){
   const uid=e.detail.userId;
   const task=(async()=>{await refreshServerState();const legacy=legacyCasinoStateForUser(uid);return !legacy||casinoLegacyImportSkippedUserId===uid})().catch(()=>false);
   e.detail.waitUntil?.(task);
  }else{serverReady=false;serverBusy=false;casinoLoadedUserId=null;serverStatus='ВОЙДИ В АККАУНТ ДЛЯ СЕРВЕРНОГО БАЛАНСА';paint()}
 });
 // Retry the isolated legacy casino import after connectivity returns; its archive stays local until server confirmation.
 window.addEventListener('online',()=>{if(window.BloodChaosAuth?.isAuthenticated)void refreshServerState()});
 window.addEventListener('bc:network-refresh',()=>{if(window.BloodChaosAuth?.isAuthenticated)void refreshServerState()});
 const achievements=[
  {id:'spin1',name:'ПЕРВЫЙ ЗАПУСК',desc:'Сделай первое вращение слотов',reward:15,ok:()=>state.totalSpins>=1,icon:'▶'},
  {id:'spin5',name:'НА РАЗГОНЕ',desc:'Сделай 5 вращений слотов',reward:25,ok:()=>state.totalSpins>=5,icon:'✦'},
  {id:'wheel1',name:'УДАЧНОЕ КОЛЕСО',desc:'Используй ежедневное колесо',reward:15,ok:()=>state.totalWheels>=1,icon:'◉'},
  {id:'case1',name:'ПЕРВАЯ НАХОДКА',desc:'Открой свой первый кейс',reward:20,ok:()=>state.totalCases>=1,icon:'▣'},
  {id:'case3',name:'ОХОТНИК ЗА ЛУТОМ',desc:'Открой 3 кейса',reward:35,ok:()=>state.totalCases>=3,icon:'◆'},
  {id:'jackpot',name:'ДЖЕКПОТ',desc:'Собери три одинаковых символа',reward:75,ok:()=>state.jackpots>=1,icon:'♛'},
  {id:'bj1',name:'ПЕРВАЯ РАЗДАЧА',desc:'Сыграй первую партию в блэкджек',reward:20,ok:()=>state.totalBlackjack>=1,icon:'♠'},
  {id:'bj5',name:'КАРТОЧНЫЙ СТОЛ',desc:'Сыграй пять партий в блэкджек',reward:45,ok:()=>state.totalBlackjack>=5,icon:'♥'},
  {id:'bjwin',name:'21 ОЧКО',desc:'Победи дилера в блэкджеке',reward:50,ok:()=>state.blackjackWins>=1,icon:'21'},
  {id:'rare',name:'РЕДКИЙ ЭКЗЕМПЛЯР',desc:'Найди предмет эпического или легендарного уровня',reward:45,ok:()=>items.some(x=>state.collection.includes(x.id)&&['ЭПИЧЕСКИЙ','ЛЕГЕНДАРНЫЙ'].includes(x.rarity)),icon:'✺'},
  {id:'collector',name:'ПОЛНАЯ КОЛЛЕКЦИЯ',desc:'Собери все 8 предметов',reward:100,ok:()=>state.collection.length>=items.length,icon:'✹'}
 ];
 function checkAchievements(){}
 const tone=(freq=440,dur=.12,wave='sine')=>{if(!state.sound)return;try{const A=window.AudioContext||window.webkitAudioContext;if(!A)return;const ctx=new A(),o=ctx.createOscillator(),g=ctx.createGain();o.type=wave;o.frequency.value=freq;g.gain.setValueAtTime(.055,ctx.currentTime);g.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+dur);o.connect(g);g.connect(ctx.destination);o.start();o.stop(ctx.currentTime+dur);o.onended=()=>ctx.close()}catch(e){}};
 const log=msg=>{state.history.unshift({msg,time:new Date().toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'})});state.history=state.history.slice(0,10);save();paintHistory()};
 const marketItems=[
  {id:'crimson_frame',name:'CRIMSON FRAME',desc:'Кроваво-красная рамка личного дела',price:350,icon:'▣',className:'bc-market-crimson'},
  {id:'inferno_aura',name:'INFERNO AURA',desc:'Пульсирующее алое свечение профиля',price:500,icon:'✹',className:'bc-market-inferno'},
  {id:'skull_companion',name:'SKULL COMPANION',desc:'Летающий череп рядом с аватаром',price:750,icon:'☠',className:'bc-market-skull'},
  {id:'blood_tycoon',name:'BLOOD TYCOON',desc:'Особый титул под позывным',price:450,icon:'♛',className:'bc-market-tycoon'}
 ];
 function paintMarket(){
  const grid=$('casinoMarketItems');if(!grid)return;
  grid.innerHTML=marketItems.map(x=>{
   const owned=state.marketOwned.includes(x.id),equipped=state.marketEquipped.includes(x.id);
   return '<article class="bc-market-item '+(owned?'owned':'')+'"><i>'+x.icon+'</i><div><b>'+x.name+'</b><small>'+x.desc+'</small><em>'+(owned?(equipped?'ЭКИПИРОВАНО':'КУПЛЕНО НАВСЕГДА'):x.price+' BC')+'</em></div><button type="button" data-market-action="'+(owned?'equip':'buy')+'" data-market-id="'+x.id+'" '+(!serverReady||serverBusy||(!owned&&state.balance<x.price)?'disabled':'')+'>'+(owned?(equipped?'СНЯТЬ':'НАДЕТЬ'):'КУПИТЬ')+'</button></article>';
  }).join('');
  const card=document.querySelector('.commander-card');
  if(card){
   marketItems.forEach(x=>card.classList.remove(x.className));
   state.marketEquipped.forEach(id=>{const x=marketItems.find(y=>y.id===id);if(x)card.classList.add(x.className)});
   const title=$('commanderSeasonTitle');
   if(title){const tycoon=state.marketEquipped.includes('blood_tycoon');title.dataset.marketTitle=tycoon?'BLOOD TYCOON':'';if(tycoon&&!title.textContent.includes('BLOOD TYCOON'))title.textContent='BLOOD TYCOON';}
  }
 }
 async function marketEvent(event,label){
   const data=await casinoAction('market_event',{event});if(!data)return;
   log('Запущено событие: '+label+' · −'+data.result.cost+' BCoin');const old=document.getElementById('bcMarketEvent');if(old)old.remove();
   const type=({rain:'blood-rain',skulls:'skull-parade',alert:'red-alert'})[event];
   const el=document.createElement('div');el.id='bcMarketEvent';el.className='bc-market-event '+type;el.innerHTML='<div class="bc-market-event-content"><small>BLOODCHAOS LIVE EFFECT</small><b>'+label+'</b><span>ЭФФЕКТ АКТИВИРОВАН</span></div>';
   document.body.appendChild(el);setTimeout(()=>el.remove(),4600);$('casinoMarketEventStatus').textContent=label+' · эффект показан на этом устройстве';tone(760,.25,'sawtooth');paint();
  }
 $('casinoCollectionGrid')?.addEventListener('click',async e=>{const btn=e.target.closest('[data-collection-equip]');if(!btn||serverBusy)return;const id=btn.dataset.collectionEquip;const was=state.collectionEquipped.includes(id);const data=await casinoAction('collection_toggle',{item_id:id});if(!data)return;log('КОЛЛЕКЦИЯ: '+(was?'снят ':'надет ')+id);paint()});
 $('casinoMarketItems')?.addEventListener('click',async e=>{
  const btn=e.target.closest('[data-market-action]');if(!btn||serverBusy)return;
  const item=marketItems.find(x=>x.id===btn.dataset.marketId);if(!item)return;
  const wasOwned=state.marketOwned.includes(item.id),wasEquipped=state.marketEquipped.includes(item.id);
  const data=await casinoAction(wasOwned?'market_toggle':'market_buy',{item_id:item.id});if(!data)return;
  log(wasOwned?'BLACK MARKET: '+(wasEquipped?'снято ':'экипировано ')+item.name:'BLACK MARKET: приобретено '+item.name+' · −'+item.price+' BCoin');
  $('casinoMarketStatus').textContent='Покупка и экипировка подтверждены сервером. Предмет сохранён в аккаунте.';
  paint();
 });
 $('casinoMarketEventButtons')?.addEventListener('click',e=>{
  const btn=e.target.closest('[data-market-event]');if(!btn||serverBusy)return;
  const events={rain:{label:'КРОВАВЫЙ ДОЖДЬ'},skulls:{label:'SKULL PARADE'},alert:{label:'RED ALERT'}};
  const item=events[btn.dataset.marketEvent];if(item)marketEvent(btn.dataset.marketEvent,item.label);
 });
 function paintHistory(){$('casinoHistoryList').innerHTML=state.history.length?state.history.map(x=>'<div class="casino-history-row"><span>'+String(x.msg).replace(/[<>]/g,'')+'</span><small>'+x.time+'</small></div>').join(''):'<small>История пока пуста.</small>'}
 const caseCost=()=>({standard:25,premium:50,legendary:80}[state.caseType]);
 function cardValue(c){return c.rank==='A'?11:(['K','Q','J'].includes(c.rank)?10:Number(c.rank))}
 function handScore(hand){let sum=hand.reduce((n,c)=>n+cardValue(c),0),aces=hand.filter(c=>c.rank==='A').length;while(sum>21&&aces-->0)sum-=10;return sum}

 function cardHTML(card,hidden=false){if(hidden)return '<span class="casino-bj-card back"><i>BC</i></span>';return '<span class="casino-bj-card '+('♥♦'.includes(card.suit)?'red':'')+'"><b>'+card.rank+'</b><i>'+card.suit+'</i></span>'}
 function paintBJ(){const b=state.blackjack;$('casinoBJDealerHand').innerHTML=b.dealer.length?b.dealer.map((x,i)=>b.active&&i===1?cardHTML(x,true):cardHTML(x)).join(''):'<span class="casino-bj-empty">КАРТЫ ДИЛЕРА</span>';$('casinoBJPlayerHand').innerHTML=b.player.length?b.player.map(cardHTML).join(''):'<span class="casino-bj-empty">ТВОИ КАРТЫ</span>';$('casinoBJDealerScore').textContent=b.dealer.length?(b.active?handScore([b.dealer[0]]):handScore(b.dealer)):'—';$('casinoBJPlayerScore').textContent=b.player.length?handScore(b.player):'—';$('casinoBJDeal').disabled=!serverReady||serverBusy||b.active||state.balance<5;$('casinoBJHit').disabled=!serverReady||serverBusy||!b.active;$('casinoBJStand').disabled=!serverReady||serverBusy||!b.active;$('casinoBJBet').disabled=!serverReady||serverBusy||b.active;document.querySelectorAll('[data-bj-bet]').forEach(x=>x.disabled=!serverReady||serverBusy||b.active);if(b.result)$('casinoBJResult').textContent=b.result}
 let wheelSpinning=false;
 function paintDailyContracts(){
  const root=$('casinoDailyContracts');if(!root)return;
  const missions=[
   {title:'МАСТЕР БАРАБАНОВ',desc:'Сделай 5 вращений слотов',value:Math.min(5,Number(state.spins)||0),target:5,icon:'🎰'},
   {title:'КОЛЕСО ФОРТУНЫ',desc:'Используй 3 ежедневных вращения',value:Math.min(3,Number(state.wheelSpins)||0),target:3,icon:'◉'},
   {title:'ОХОТА ЗА КЕЙСАМИ',desc:'Открой 2 коллекционных кейса',value:Math.min(2,Number(state.cases)||0),target:2,icon:'▣'}
  ];
  root.innerHTML=missions.map(item=>'<article class="casino-daily-contract '+(item.value>=item.target?'complete':'')+'"><i>'+item.icon+'</i><div><b>'+item.title+'</b><small>'+item.desc+'</small><span class="casino-daily-contract-bar"><em style="width:'+(item.value/item.target*100)+'%"></em></span><small>'+item.value+' / '+item.target+(item.value>=item.target?' · ВЫПОЛНЕНО':' · ПРОГРЕСС')+'</small></div></article>').join('');
 }
 function paint(){
  paintDailyContracts();$('casinoBestWin').textContent=state.bestWin?('+'+state.bestWin):'—';$('casinoJackpotCount').textContent=state.jackpots;$('casinoBalance').textContent=serverReady?state.balance:'—';$('casinoDailyGrant').textContent=serverStatus;$('casinoEarned').textContent=state.earned||0;$('casinoFoundToday').textContent=state.foundToday||0;$('casinoSound').textContent='ЗВУК: '+(state.sound?'ВКЛ':'ВЫКЛ');$('casinoSound').setAttribute('aria-pressed',String(state.sound));$('casinoPlays').textContent=state.totalSpins;$('casinoSpin').disabled=!serverReady||serverBusy||state.balance<10;$('casinoSpin').textContent=state.balance<10?'НЕДОСТАТОЧНО BC':'КРУТИТЬ · 10 BC';$('casinoWheelSpin').disabled=!serverReady||serverBusy||state.wheelSpins>=5||wheelSpinning;$('casinoWheelSpin').textContent=wheelSpinning?'КОЛЕСО ВРАЩАЕТСЯ…':state.wheelSpins>=5?'ВСЕ 5 ВРАЩЕНИЙ ИСПОЛЬЗОВАНЫ':'КРУТИТЬ · ОСТАЛОСЬ '+(5-state.wheelSpins);$('casinoWheelStatus').textContent=state.wheelSpins+' / 5 вращений использовано сегодня';$('casinoOpenCase').disabled=!serverReady||serverBusy||state.balance<caseCost()||state.cases>=3;$('casinoOpenCase').textContent=state.cases>=3?'ЛИМИТ КЕЙСОВ НА СЕГОДНЯ ИСЧЕРПАН':'ОТКРЫТЬ КЕЙС · '+caseCost()+' BC';document.querySelectorAll('[data-case-type]').forEach(x=>{x.classList.toggle('active',x.dataset.caseType===state.caseType);x.disabled=!serverReady||serverBusy});const eventCosts={rain:120,skulls:180,alert:90};document.querySelectorAll('[data-market-event]').forEach(x=>x.disabled=!serverReady||serverBusy||state.balance<(eventCosts[x.dataset.marketEvent]||Infinity));
  const remaining=items.filter(x=>!state.collection.includes(x.id)),weights={standard:{'ОБЫЧНЫЙ':34,'РЕДКИЙ':24,'ЭПИЧЕСКИЙ':12,'ЛЕГЕНДАРНЫЙ':5},premium:{'ОБЫЧНЫЙ':12,'РЕДКИЙ':25,'ЭПИЧЕСКИЙ':22,'ЛЕГЕНДАРНЫЙ':14},legendary:{'ОБЫЧНЫЙ':3,'РЕДКИЙ':12,'ЭПИЧЕСКИЙ':25,'ЛЕГЕНДАРНЫЙ':30}}[state.caseType],sum=remaining.reduce((n,x)=>n+(weights[x.rarity]||1),0);
  const caseOdds={standard:'50% · 0 BC | 30% · +10 BC | 15% · +25 BC | 5% · +50 BC',premium:'30% · 0 BC | 40% · +25 BC | 20% · +50 BC | 10% · +125 BC',legendary:'25% · 0 BC | 40% · +50 BC | 25% · +125 BC | 10% · +250 BC'};
  $('casinoCaseOdds').textContent='ШАНСЫ: '+(caseOdds[state.caseType]||caseOdds.standard);
  $('casinoCollectionCount').textContent=state.collection.length+' / '+items.length;$('casinoCollectionProgress').textContent=state.collection.length+' / '+items.length+' СОБРАНО';$('casinoCollectionGrid').innerHTML=items.map((x,i)=>{const owned=state.collection.includes(x.id),equipped=state.collectionEquipped.includes(x.id);return '<div class="casino-collect-item '+(owned?'owned rarity-'+x.rarity.toLowerCase():'locked')+(equipped?' equipped':'')+'"><span class="casino-card-index">0'+(i+1)+'</span><i>'+(owned?x.icon:'?')+'</i><b>'+(owned?x.name:'ЗАСЕКРЕЧЕНО')+'</b><small>'+(owned?x.rarity:'НЕ НАЙДЕНО')+'</small><em>'+(equipped?'УСТАНОВЛЕНО':owned?'В АРХИВЕ':'ОТКРОЙ В КЕЙСЕ')+'</em>'+(owned?'<button type="button" class="collection-equip" data-collection-equip="'+x.id+'" '+(!serverReady||serverBusy?'disabled':'')+'>'+(equipped?'СНЯТЬ':'НАДЕТЬ')+'</button>':'')+'</div>'}).join('');const commander=document.querySelector('.commander-card');if(commander){commander.removeAttribute('data-collection-equipped');items.forEach(x=>commander.classList.remove('bc-collection-'+x.id));const active=state.collectionEquipped.find(id=>state.collection.includes(id));if(active){commander.dataset.collectionEquipped=active;commander.classList.add('bc-collection-'+active)}}
  const unlocked=achievements.filter(x=>state.achievements[x.id]).length;$('casinoAchievementCount').textContent=unlocked+' / '+achievements.length;$('casinoAchievementGrid').innerHTML=achievements.map(x=>{const ok=!!state.achievements[x.id];return '<div class="casino-achievement-card '+(ok?'unlocked':'')+'"><i>'+(ok?x.icon:'🔒')+'</i><div><b>'+x.name+'</b><small>'+x.desc+'</small><em>'+(ok?'ПОЛУЧЕНО':'НАГРАДА · '+x.reward+' BC')+'</em></div><span>'+(ok?'✓':'+'+x.reward)+'</span></div>'}).join('');
  $('casinoAchievementNotice').textContent=state.lastAchievement;$('casinoAchievementNotice').classList.toggle('hidden',!state.lastAchievement);$('casinoLobbySlotsMeta').textContent='БЕЗ ЛИМИТА · '+state.totalSpins+' СЫГРАНО';$('casinoLobbyWheelMeta').textContent=(5-state.wheelSpins)+' / 5 БЕСПЛАТНЫХ СПИНОВ';$('casinoLobbyCasesMeta').textContent=(3-state.cases)+' / 3 ОТКРЫТИЙ ОСТАЛОСЬ';$('casinoLobbyCollectionMeta').textContent=state.collection.length+' / '+items.length+' ПРЕДМЕТОВ';$('casinoLobbyProgressLabel').textContent=state.collection.length+' / '+items.length;$('casinoLobbyProgressBar').style.width=(state.collection.length/items.length*100)+'%';$('casinoLobbyDaily').textContent=state.wheelSpins+' / 5';paintBJ();paintHistory();paintMarket();save()
 }
 function tab(name){root.querySelectorAll('[data-casino-tab]').forEach(x=>x.classList.toggle('active',x.dataset.casinoTab===name));$('casinoLobby').classList.toggle('hidden',name!=='lobby');['slots','wheel','blackjack','cases','collection','market'].forEach(x=>$('casino'+x[0].toUpperCase()+x.slice(1)).classList.toggle('hidden',x!==name))}
 root.querySelectorAll('[data-casino-tab]').forEach(x=>x.addEventListener('click',()=>tab(x.dataset.casinoTab)));
 root.querySelectorAll('[data-casino-machine]').forEach(b=>b.addEventListener('click',()=>{root.querySelectorAll('[data-casino-machine]').forEach(x=>x.classList.toggle('active',x===b));$('casinoMachine').dataset.skin=b.dataset.casinoMachine}));
 root.querySelectorAll('[data-case-type]').forEach(b=>b.addEventListener('click',()=>{state.caseType=b.dataset.caseType;save();paint()}));
 $('casinoSpin').addEventListener('click',async()=>{
  if(!serverReady||serverBusy)return;
  const data=await casinoAction('slot');if(!data)return;
  const result=data.result||{},roll=Array.isArray(result.roll)?result.roll:symbols;
  const triple=!!result.triple,pair=!!result.pair,payout=Number(result.payout)||0;
  ['casinoReel1','casinoReel2','casinoReel3'].forEach((id,i)=>$(id).textContent=roll[i]||'◆');
  seasonAction('slot',{win:payout>0});
  if(triple){$('casinoJackpotValue').textContent='+'+payout;$('casinoJackpot').classList.remove('show');void $('casinoJackpot').offsetWidth;$('casinoJackpot').classList.add('show');setTimeout(()=>$('casinoJackpot').classList.remove('show'),2600)}
  tone(triple?880:pair?620:220,.18,triple?'triangle':'sine');
  $('casinoMachine').classList.remove('casino-spinning');void $('casinoMachine').offsetWidth;$('casinoMachine').classList.add('casino-spinning');
  $('casinoSlotResult').textContent=(result.message||'Раунд завершён')+' · Баланс: '+state.balance;
  log('Слоты: '+(result.message||'Раунд завершён'));paint();
 });
 $('casinoWheelSpin').addEventListener('click',async()=>{
  if(!serverReady||serverBusy||state.wheelSpins>=5||wheelSpinning)return;
  wheelSpinning=true;paint();
  const data=await casinoAction('wheel');
  if(!data){wheelSpinning=false;paint();return}
  const index=Math.max(1,Number(data.result?.index)||1),value=Number(data.result?.value)||0;
  seasonAction('wheel');
  $('casinoWheelVisual').style.transform='rotate('+(1440+360-((index-1)*30+15))+'deg)';
  tone(value>=75?980:value?740:280,.22,value>=75?'triangle':'sine');
  $('casinoWheelResult').textContent=value?'СЕКТОР '+index+' · ПОЛУЧЕНО +'+value+' BC':'СЕКТОР '+index+' · ПУСТОЙ СЕКТОР';
  log('Колесо: '+(value?'+'+value+' BCoin':'0 BCoin'));paint();
  $('casinoWheelSpin').disabled=true;$('casinoWheelSpin').textContent='КОЛЕСО ВРАЩАЕТСЯ…';
  window.setTimeout(()=>{wheelSpinning=false;paint()},2550);
 });
 function bjResultSettled(){
  const bj=state.blackjack;if(!bj||bj.active||!bj.done)return;
  const result=String(bj.result||'Раунд завершён'),won=result.startsWith('ПОБЕДА')||result.startsWith('BLACKJACK');
  seasonAction('blackjack',{win:won});log('Блэкджек: '+result);
  tone(won?900:result.startsWith('НИЧЬЯ')?520:180,.24,won?'triangle':'sine');paint();
 }
 async function bjHit(){
  if(!state.blackjack.active||serverBusy)return;
  const data=await casinoAction('blackjack_hit');if(!data)return;
  if(!state.blackjack.active)bjResultSettled();else paint();
 }
 async function bjStand(){
  if(!state.blackjack.active||serverBusy)return;
  const data=await casinoAction('blackjack_stand');if(!data)return;
  bjResultSettled();
 }
 $('casinoBJDeal').addEventListener('click',async()=>{
  const bet=Math.floor(Number($('casinoBJBet').value));
  if(!Number.isFinite(bet)||bet<5||bet>state.balance||bet%5!==0){$('casinoBJResult').textContent='Ставка от 5 BCoin, кратная 5. Не больше текущего баланса.';return}
  const data=await casinoAction('blackjack_deal',{bet});if(!data)return;
  if(state.blackjack.active){log('Блэкджек: ставка '+bet+' BCoin');paint()}
  else bjResultSettled();
 });
 $('casinoBJHit').addEventListener('click',bjHit);$('casinoBJStand').addEventListener('click',bjStand);
 document.querySelectorAll('[data-bj-bet]').forEach(x=>x.addEventListener('click',()=>{$('casinoBJBet').value=x.dataset.bjBet}));
 $('casinoOpenCase').addEventListener('click',async()=>{
  if(!serverReady||serverBusy||state.cases>=3||state.balance<caseCost())return;
  const data=await casinoAction('case',{case_type:state.caseType});if(!data)return;
  if(data.result?.complete){$('casinoCaseResult').textContent='Коллекция собрана полностью. Жетоны не списаны.';paint();return}
  const reward=Math.max(0,Number(data.result?.bcoin_reward)||0),rarity=String(data.result?.rarity||'БЕЗ ВЫИГРЫША');
  $('casinoRarityName').textContent=reward?'+'+reward+' BCoin':'БЕЗ ВЫИГРЫША';
  $('casinoRarityType').textContent=reward?rarity+' · НАГРАДА ЗАЧИСЛЕНА':'Попробуй ещё раз';
  $('casinoRarityReveal').className='casino-rarity-reveal '+(reward?'rarity-bcoin':'rarity-common')+' revealed';
  tone(reward>=125?980:reward>=50?760:reward>0?560:220,.28,reward?'triangle':'sine');
  $('casinoCaseVisual').classList.remove('opening');void $('casinoCaseVisual').offsetWidth;$('casinoCaseVisual').classList.add('opening');
  $('casinoCaseResult').textContent=reward?'ВЫИГРЫШ: +'+reward+' BCoin · '+rarity:'КЕЙС ОТКРЫТ · БЕЗ ВЫИГРЫША';
  log('Кейс '+state.caseType+': '+(reward?'+'+reward+' BCoin':'без выигрыша'));paint();
 });
 $('casinoSound').addEventListener('click',()=>{state.sound=!state.sound;save();paint();if(state.sound)tone(660,.1)});$('casinoClearHistory').addEventListener('click',()=>{state.history=[];save();paintHistory()});
 window.addEventListener('bc:season-token-bonus',()=>refreshServerState());
 window.addEventListener('focus',()=>refreshServerState());
 tab('lobby');paint();if(window.BloodChaosAuth?.isAuthenticated)refreshServerState();
})();

/* DEMO VISITOR COUNTER — clearly marked as illustrative, not live users */
(()=>{const count=document.getElementById('demoOnlineCount');if(!count)return;let value=32;
 const update=()=>{const delta=Math.floor(Math.random()*7)-3;value=Math.max(20,Math.min(50,value+(delta||1)));count.textContent=String(value);const note=document.getElementById('demoOnlineUpdated');if(note)note.textContent='Демо-показатель · '+new Date().toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});setTimeout(update,18000+Math.floor(Math.random()*22000));};
 setTimeout(update,9000);
})();


/* BLOODCHAOS 2.0 — local commander profile, missions and safe diagnostics */
(()=> {
 const readStats=()=>{try{return JSON.parse(localStorage.getItem('bc_arcade')||'{"xp":0,"best":0,"played":0,"duelWins":0}')}catch(e){return{xp:0,best:0,played:0,duelWins:0}}};
 const readProfile=()=>{try{return JSON.parse(localStorage.getItem('bc_commander')||'{}')}catch(e){return{}}};
 let profile=readProfile();
 const $=id=>document.getElementById(id);
 const safeWrite=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));return true}catch(e){return false}};
 const rankFor=rank=>commanderRankNames[Math.max(1,Math.min(20,Number(rank)||1))-1];
 function paintHomeCommander(){
  const s=readStats(),rating=commanderRatingState.rating||0,rank=commanderRatingState.rank||1;
  const values={homeCommanderAvatar:profile.avatar||'BC',homeCommanderName:(profile.nick||'КОМАНДИР').toUpperCase(),homeCommanderRank:rankFor(rank),homeCommanderLevel:rank,homeCommanderRating:rating.toLocaleString('ru-RU')+' ОЧКОВ',homeCommanderTotalRating:rating.toLocaleString('ru-RU'),homeCommanderPlayed:s.played||0,homeCommanderBest:s.best||0};
  Object.entries(values).filter(([id])=>id!=='homeCommanderAvatar').forEach(([id,value])=>{const el=$(id);if(el)el.textContent=value});
  const bar=$('homeCommanderBar');if(bar)bar.style.width=(commanderRatingState.progress||0)+'%';
 }
 function paintProfile(){
  const s=readStats(),rating=commanderRatingState.rating||0,rank=commanderRatingState.rank||1;
  $('commanderAvatar').textContent=profile.avatar||'BC';$('commanderName').textContent=(profile.nick||'КОМАНДИР').toUpperCase();
  $('commanderRank').textContent=rankFor(rank);$('commanderLevel').textContent=rank;
  $('commanderRatingLabel').textContent=rating.toLocaleString('ru-RU')+' ОЧКОВ РЕЙТИНГА';$('commanderRatingBar').style.width=(commanderRatingState.progress||0)+'%';
  $('profileRating').textContent=rating.toLocaleString('ru-RU');$('profilePlayed').textContent=s.played||0;$('profileBest').textContent=s.best||0;$('profileWins').textContent=s.duelWins||0;
  const coin=window.BloodChaosCoinSnapshot?.();const fmt=n=>Math.max(0,Number(n)||0).toLocaleString('ru-RU');
  $('profileCoinBalance').textContent=coin?fmt(coin.balance):'—';$('profileCoinEarned').textContent=coin?fmt(coin.earned):'—';$('profileCoinSpent').textContent=coin?fmt(coin.spent):'—';
  $('commanderNick').value=profile.nick||'';
  document.querySelectorAll('.avatar-choice').forEach(b=>b.classList.toggle('active',b.dataset.avatar===(profile.avatar||'BC')));
  paintHomeCommander();
 }
 const profileToGames=$('profileToGames');
 if(profileToGames)profileToGames.addEventListener('click',()=>document.querySelector('.tab[data-tab="games"]')?.click());
 const profileToStore=$('profileToStore'),gamesOpenCoinStore=$('gamesOpenCoinStore');
 if(profileToStore)profileToStore.addEventListener('click',()=>document.querySelector('.tab[data-tab="bcoins"]')?.click());
 if(gamesOpenCoinStore)gamesOpenCoinStore.addEventListener('click',()=>document.querySelector('.tab[data-tab="bcoins"]')?.click());
 function paintGamesCoinSummary(){const coin=window.BloodChaosCoinSnapshot?.();const sessions=Math.min(3,Math.max(0,Number(coin?.dailySessions)||0));const count=$('gamesCoinSessions'),bar=$('gamesCoinMissionBar'),status=$('gamesCoinMission');if(count)count.textContent=sessions+' / 3';if(bar)bar.style.width=(coin?.dailyMissionClaimed?100:Math.round(sessions/3*100))+'%';if(status)status.textContent=coin?.dailyMissionClaimed?'✓ ЕЖЕДНЕВНЫЙ БОНУС +15 BC УЖЕ ПОЛУЧЕН':sessions>=3?'УСЛОВИЕ ВЫПОЛНЕНО · ПРОВЕРЬ СИНХРОНИЗАЦИЮ БАЛАНСА BCoin':'ЕЩЁ '+(3-sessions)+' ПОДТВЕРЖДЁННЫХ ИГР ДО БОНУСА +15 BC'}
 window.addEventListener('bc:coin-snapshot-updated',()=>{paintGamesCoinSummary();if(!$('profile')?.classList.contains('hidden'))paintProfile()});
 const homeDeploy=$('homeDeploy'),homeAllGames=$('homeAllGames');
 if(homeDeploy)homeDeploy.addEventListener('click',()=>{const launch=$('launchSteelArena');if(launch)launch.click();else document.querySelector('.tab[data-tab="games"]')?.click()});
 if(homeAllGames)homeAllGames.addEventListener('click',()=>$('moreToggle')&&document.querySelector('.tab[data-tab="games"]')?.click());
 // Avatar selector removed: the decorative commander insignia is intentionally non-interactive.
 $('saveCommander').addEventListener('click',()=>{const nick=$('commanderNick').value.trim().replace(/[<>]/g,'').slice(0,18);if(!nick){$('profileSaveStatus').textContent='Введи позывной перед сохранением.';return}profile.nick=nick;if(!safeWrite('bc_commander',profile)){$('profileSaveStatus').textContent='Не удалось сохранить: хранилище недоступно.';return}$('profileSaveStatus').textContent='Профиль сохранён на этом устройстве.';paintProfile()});
 function paintMissions(){
  const s=readStats(),daily=(()=>{try{return JSON.parse(localStorage.getItem('bc_daily')||'{}')}catch(e){return{}}})();
  $('missionDailyState').textContent=daily.done?'✓ СЕГОДНЯ ИГРА УЖЕ БЫЛА':'ОЖИДАЕТ ВЫПОЛНЕНИЯ';
  const missions=[
   ['СЕРИЯ БОЁВ','Заверши 3 мини-игры',Math.min(3,s.played||0),3],
   ['РЕЙТИНГ КОМАНДИРА','Набирай очки за подтверждённые результаты',Math.min(100,commanderRatingState.progress||0),100],
   ['МЕТКИЙ ВЫСТРЕЛ','Установи рекорд 100 очков',Math.min(100,s.best||0),100],
  ];
  $('missionList').innerHTML=missions.map(m=>{const done=m[2]>=m[3],pct=Math.min(100,Math.round(m[2]/m[3]*100));return '<article class="mission-row '+(done?'complete':'')+'"><div><b>'+m[0]+'</b><small>'+m[1]+'</small></div><strong>'+(done?'✓ ГОТОВО':m[2]+' / '+m[3])+'</strong><div class="mission-progress"><i style="width:'+pct+'%"></i></div></article>'}).join('');
 }
 const diagRow=(name,value,ok)=>'<div class="diagnostic-row"><span>'+name+'</span><b class="'+(ok===true?'ok':ok===false?'bad':'')+'">'+value+'</b></div>';
 async function runDiagnostics(){
  const btn=$('runDiagnostics');btn.disabled=true;btn.textContent='ПРОВЕРЯЕМ…';
  $('diagnosticSummary').innerHTML='<span class="diagnostic-dot checking"></span><b>ВЫПОЛНЯЕТСЯ ПРОВЕРКА</b><small>Проверяем приложение, медиа и интеграции.</small>';
  const rows=[];
  try{
   const bridge=!!(window.BloodChaos&&typeof window.BloodChaos.openUrl==='function'&&typeof window.BloodChaos.appVersionName==='function');
   let nativeNetwork=null;try{if(bridge&&typeof window.BloodChaos.networkStatus==='function')nativeNetwork=JSON.parse(window.BloodChaos.networkStatus()||'null')}catch(e){}
   const browserOnline=typeof navigator==='undefined'||navigator.onLine!==false;
   rows.push(diagRow('Сеть Android',nativeNetwork?(nativeNetwork.internet?'Интернет-маршрут доступен':(nativeNetwork.systemBlocked?'Система блокирует сеть':'Маршрут без INTERNET')):'Нативный статус недоступен',nativeNetwork?nativeNetwork.internet===true:null));
   const webviewOnlineLabel=browserOnline?'Браузер сообщает: онлайн':(nativeNetwork?.internet===true?'Офлайн-флаг устарел · Android интернет доступен':'Браузер сообщает: офлайн');
   rows.push(diagRow('Статус WebView',webviewOnlineLabel,browserOnline||nativeNetwork?.internet===true));
   rows.push(diagRow('Android-мост',bridge?'Доступен':'Не обнаружен',bridge));
   if(typeof window.BloodChaosProbeNetwork==='function'){
    const probe=await window.BloodChaosProbeNetwork('manual_diagnostics');
    const probeLabel=probe.state==='reachable'?'Сервер отвечает · HTTP '+probe.httpStatus:probe.state==='service_error'?'Сервер доступен, но вернул HTTP '+probe.httpStatus:probe.state==='timeout'?'Тайм-аут соединения':'Ошибка соединения · '+probe.state;
    rows.push(diagRow('Сервер Supabase',probeLabel,probe.state==='reachable'));
   }
   let storage=false;try{const k='bc_diag_test';localStorage.setItem(k,'1');storage=localStorage.getItem(k)==='1';localStorage.removeItem(k)}catch(e){}
   rows.push(diagRow('Локальное хранилище',storage?'Запись и чтение работают':'Недоступно',storage));
   const graphics=!!document.createElement('canvas').getContext('2d');
   const glCanvas=document.createElement('canvas');let webgl=false;try{webgl=!!(glCanvas.getContext('webgl2')||glCanvas.getContext('webgl'))}catch(e){}
   rows.push(diagRow('2D-графика',graphics?'Canvas доступен':'Canvas недоступен',graphics));
   rows.push(diagRow('3D-графика',webgl?'WebGL доступен':'WebGL недоступен',webgl));
   const audio=!!(window.AudioContext||window.webkitAudioContext);
   rows.push(diagRow('Аудиосистема',audio?'Web Audio доступен':'Web Audio недоступен',audio));
   rows.push(diagRow('Хранилище VRM',!!window.indexedDB?'IndexedDB доступен':'IndexedDB недоступен',!!window.indexedDB));
   const nativeVpn=!!(window.BloodChaos&&typeof window.BloodChaos.start==='function'&&typeof window.BloodChaos.stop==='function');
   rows.push(diagRow('Кластерный VPN-фильтр',nativeVpn?'Android-служба готова':'Android-мост не готов',nativeVpn));
   let musicLabel='Не проверено',musicOk=null;
   try{
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),6000);
    try{const names=window.BloodChaosMusicPack?await window.BloodChaosMusicPack.loadManifest():(await fetch('music/tracks/manifest.json',{cache:'no-store',signal:controller.signal})).json();if(!Array.isArray(names))throw new Error('Некорректный manifest');const count=names.filter(x=>typeof x==='string'&&/\.(mp3|m4a)$/i.test(x)).length;musicLabel=count+' офлайн-треков';musicOk=count>0}
    finally{clearTimeout(timer)}
   }catch(e){musicLabel='Manifest недоступен';musicOk=false}
   rows.push(diagRow('Музыкальная библиотека',musicLabel,musicOk));
   const vpn=$('statusTitle')?.textContent||'Неизвестно';
   rows.push(diagRow('Состояние кластеров',vpn,null));
   $('diagnosticList').innerHTML=rows.join('');
   const failed=rows.filter(x=>x.includes('class="bad"')).length;
   $('diagnosticSummary').innerHTML='<span class="diagnostic-dot '+(failed?'warning':'')+'"></span><b>'+(failed?'ЕСТЬ ПУНКТЫ ДЛЯ ПРОВЕРКИ':'ПРОВЕРКА ЗАВЕРШЕНА')+'</b><small>'+rows.length+' тестов · '+failed+' предупреждений</small>';
  }catch(error){
   $('diagnosticSummary').innerHTML='<span class="diagnostic-dot warning"></span><b>ПРОВЕРКА ПРЕРВАНА</b><small>'+(error&&error.message?String(error.message).slice(0,120):'Неизвестная ошибка')+'</small>';
  }finally{btn.disabled=false;btn.textContent='ПОВТОРИТЬ ДИАГНОСТИКУ'}
 }
 $('runDiagnostics').addEventListener('click',runDiagnostics);
 const snow=$('snowToggle'),motion=$('motionToggle'),canvas=$('snow');
 let settings={snow:true,motion:false};try{settings=Object.assign(settings,JSON.parse(localStorage.getItem('bc_visual_settings')||'{}'))}catch(e){}
 snow.checked=settings.snow;motion.checked=settings.motion;
 function applyVisual(){canvas.style.display=snow.checked?'block':'none';document.body.classList.toggle('reduced-motion',motion.checked);settings={snow:snow.checked,motion:motion.checked};safeWrite('bc_visual_settings',settings);window.dispatchEvent(new Event('bc:visual-settings-changed'))}
 snow.addEventListener('change',applyVisual);motion.addEventListener('change',applyVisual);applyVisual();
 document.querySelectorAll('.tab').forEach(b=>b.addEventListener('click',()=>{if(b.dataset.tab==='profile')paintProfile();if(b.dataset.tab==='missions')paintMissions()}));
 window.addEventListener('focus',()=>{paintProfile();paintMissions()});
 window.addEventListener('bc:commander-rating-updated',()=>{void refreshCommanderRating(true)});
window.addEventListener('bc:auth-state',e=>{
 if(e.detail?.authenticated)void refreshCommanderRating(true);
 else{
  commanderRatingCache=null;commanderRatingCacheUserId='';commanderRatingCacheAt=0;commanderRatingLastForcedAt=0;
  commanderRatingState={rating:0,rank:1,progress:0,nextRating:100,stats:{}};paintStats();paintProfile();
 }
});
if(window.BloodChaosAuth?.isAuthenticated)void refreshCommanderRating(false);
  paintProfile();paintMissions();
})();


/* Temporary event inbox: memory-only, bounded, never restored from local storage */
(()=> {
  const list=document.getElementById('systemNotifications');if(!list)return;
  const clearButton=document.getElementById('clearNotifications');
  let items=[];
  // Remove the old persistent event list once. It is not game progress or a save.
  try{localStorage.removeItem('bc_notifications')}catch(e){}
  const time=()=>new Date().toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
  function add(title,detail,kind='info'){items.unshift({title,detail,kind,time:time(),id:Date.now()});items=items.slice(0,8);paint()}
  function paint(){list.innerHTML=items.length?items.map(n=>'<article class="notification-item '+(n.kind==='reward'?'reward':'')+'"><span class="notification-icon">'+(n.kind==='reward'?'✦':'◈')+'</span><div><b>'+String(n.title).replace(/[<>]/g,'')+'</b><p>'+String(n.detail).replace(/[<>]/g,'')+'</p><small>'+n.time+'</small></div></article>').join(''):'<div class="notifications-empty">История не сохраняется на устройстве. Новые события отображаются временно и исчезают после закрытия приложения.</div>'}
  if(clearButton)clearButton.addEventListener('click',()=>{items=[];paint()});
  window.addEventListener('bc:temporary-notice',event=>{const d=event.detail||{};if(d.title&&d.detail)add(String(d.title).slice(0,80),String(d.detail).slice(0,240),d.kind==='reward'?'reward':'info')});
  paint();
})();


/* Winter garage: unlockable tank-themed tree accessories, stored locally */
(()=> {
 const tree=document.getElementById('tree'),layer=document.getElementById('treeAddonLayer');
 if(!tree||!layer)return;
 const items=[
  {id:'ruby',name:'РУБИНОВЫЙ ШАР',kind:'bauble ruby',legacyXp:25,played:1,icon:'●',rarity:'ОБЫЧНЫЙ'},
  {id:'gold',name:'ЗОЛОТОЙ ШАР',kind:'bauble gold',legacyXp:100,played:1,icon:'●',rarity:'РЕДКИЙ'},
  {id:'ice',name:'ЛЕДЯНОЙ КРИСТАЛЛ',kind:'crystal',legacyXp:250,played:1,icon:'✧',rarity:'РЕДКИЙ'},
  {id:'bell',name:'ЗОЛОТОЙ КОЛОКОЛЬЧИК',kind:'bell',played:3,icon:'♟',rarity:'ЭПИЧЕСКИЙ'},
  {id:'candy',name:'СЕВЕРНАЯ КОНФЕТА',kind:'candy',legacyXp:450,played:2,icon:'❄',rarity:'РЕДКИЙ'},
  {id:'snow',name:'СНЕЖИНКА',kind:'snowflake',played:5,icon:'❄',rarity:'ЭПИЧЕСКИЙ'},
  {id:'sapphire',name:'САПФИРОВАЯ КАПЛЯ',kind:'sapphire',legacyXp:700,played:3,icon:'♦',rarity:'ЭПИЧЕСКИЙ'},
  {id:'halo',name:'СЕВЕРНОЕ СИЯНИЕ',kind:'halo',legacyXp:1000,played:4,icon:'✧',rarity:'ЛЕГЕНДАРНЫЙ'},
  {id:'redstar',name:'КРАСНАЯ ЗВЕЗДА · УР. 15',kind:'topper',legacyXp:1400,played:5,icon:'★',topper:true,rarity:'МИФИЧЕСКИЙ'},
  {id:'comet',name:'ЗОЛОТОЙ КОМЕТНЫЙ ШАР',kind:'comet',legacyXp:1800,played:6,icon:'✦',rarity:'ЛЕГЕНДАРНЫЙ'},
  {id:'crown',name:'КОРОНА ПОЛЯРНОЙ НОЧИ',kind:'crown',legacyXp:2200,played:8,icon:'♛',rarity:'МИФИЧЕСКИЙ'},
  {id:'lantern',name:'СЕВЕРНЫЙ ФОНАРЬ',kind:'lantern',legacyXp:2500,played:9,icon:'🏮',rarity:'ЭПИЧЕСКИЙ'},
  {id:'snowglobe',name:'СНЕЖНЫЙ ШАР',kind:'snowglobe',legacyXp:5000,played:17,icon:'❄',rarity:'ЭПИЧЕСКИЙ'},
  {id:'sapphirestar',name:'САПФИРОВАЯ ЗВЕЗДА',kind:'sapphirestar',legacyXp:7500,played:25,icon:'✦',rarity:'ЛЕГЕНДАРНЫЙ'},
  {id:'moon',name:'ЛУННЫЙ ПОДВЕС',kind:'moon',legacyXp:10000,played:34,icon:'☾',rarity:'ЛЕГЕНДАРНЫЙ'},
  {id:'rubyheart',name:'РУБИНОВОЕ СЕРДЦЕ',kind:'rubyheart',legacyXp:12500,played:42,icon:'♥',rarity:'ЛЕГЕНДАРНЫЙ'},
  {id:'icecrown',name:'ЛЕДЯНАЯ КОРОНА',kind:'icecrown',legacyXp:15000,played:50,icon:'♛',rarity:'МИФИЧЕСКИЙ'},
  {id:'goldenbell',name:'КОЛОКОЛ ПРАВИТЕЛЯ',kind:'goldenbell',legacyXp:17500,played:59,icon:'♟',rarity:'МИФИЧЕСКИЙ'},
  {id:'auroraring',name:'КОЛЬЦО СИЯНИЯ',kind:'auroraring',legacyXp:20000,played:67,icon:'◉',rarity:'МИФИЧЕСКИЙ'},
  {id:'crystalwing',name:'КРИСТАЛЬНОЕ КРЫЛО',kind:'crystalwing',legacyXp:25000,played:84,icon:'❖',rarity:'МИФИЧЕСКИЙ'},
  {id:'bloodorb',name:'BLOOD ORB',kind:'bloodorb',legacyXp:30000,played:100,icon:'✹',rarity:'МИФИЧЕСКИЙ'},
  {id:'frostfire',name:'МОРОЗНОЕ ПЛАМЯ',kind:'frostfire',legacyXp:35000,played:117,icon:'♨',rarity:'МИФИЧЕСКИЙ'},
  {id:'royalcrest',name:'ГЕРБ КОМАНДИРА',kind:'royalcrest',legacyXp:40000,played:134,icon:'⚜',rarity:'МИФИЧЕСКИЙ'},
  {id:'polarstar',name:'ПОЛЯРНАЯ ЗВЕЗДА',kind:'polarstar',legacyXp:45000,played:150,icon:'✧',rarity:'МИФИЧЕСКИЙ'},
  {id:'bloodcrown',name:'КОРОНА BLOODCHAOS · УР. 500',kind:'bloodcrown',legacyXp:49900,played:167,icon:'♛',rarity:'МИФИЧЕСКИЙ'}
 ];
 const $=id=>document.getElementById(id);
 const readStats=()=>{try{return JSON.parse(localStorage.getItem('bc_arcade')||'{}')}catch(e){return{}}};
 const readSaved=()=>{try{return JSON.parse(localStorage.getItem('bc_tree_garage')||'{}')}catch(e){return{}}};
 let saved=readSaved(),previewId=null,equipped=Array.isArray(saved.equipped)?saved.equipped.filter(id=>['ruby','gold','ice','bell','candy','snow','sapphire','halo','comet','crown','lantern','snowglobe','sapphirestar','moon','rubyheart','icecrown','goldenbell','auroraring','crystalwing','bloodorb','frostfire','royalcrest','polarstar','bloodcrown'].includes(id)).slice(0,12):[],placements=saved.placements&&typeof saved.placements==='object'?saved.placements:{};
 const unlocked=item=>{const owned=Array.isArray(saved.unlocked)?saved.unlocked:[];if(!owned.includes(item.id)){saved.unlocked=[...owned,item.id];save()}return true};
 const save=()=>{saved.equipped=equipped;saved.placements=placements;try{const current=JSON.parse(localStorage.getItem('bc_tree_garage')||'{}');['treeLevel','treeMissions','treeStyles','treeStyle'].forEach(key=>{if(current[key]!==undefined)saved[key]=current[key]});saved.showroomSet=current.showroomSet||saved.showroomSet;localStorage.setItem('bc_tree_garage',JSON.stringify(saved))}catch(e){}};
 const legacyProgressMigration=()=>{
  if(saved.legacyProgressMigrated)return;
  const legacyXp=Math.max(0,Number(readStats().xp)||0);
  const unlocked=Array.isArray(saved.unlocked)?saved.unlocked.slice():[];
  items.forEach(item=>{if(item.legacyXp!==undefined&&legacyXp>=item.legacyXp&&!unlocked.includes(item.id))unlocked.push(item.id)});
  const unlockedLooks=Array.isArray(saved.unlockedLooks)?saved.unlockedLooks.slice():[];
  treeLooks.forEach(look=>{if(legacyXp>=look.legacyXp&&!unlockedLooks.includes(look.id))unlockedLooks.push(look.id)});
  saved.unlocked=unlocked;saved.unlockedLooks=unlockedLooks;saved.legacyProgressMigrated=true;
  if(legacyXp>=1400)saved.starUnlockSeen=false;
  save();
 };
 legacyProgressMigration();
 let starUnlockSeen=!!saved.starUnlockSeen;
 const icon=item=>'<i class="wardrobe-emoji '+item.kind+'">'+item.icon+'</i>';
 function render(){
  const stats=readStats(),played=Number(stats.played)||0,wins=Number(stats.duelWins)||0;
  $('treeWardrobe').innerHTML=items.map(item=>{const open=unlocked(item),on=item.topper?open:equipped.includes(item.id),preview=previewId===item.id,need=item.topper?'ОТКРОЕТСЯ ПОСЛЕ 5 БОЁВ':item.played?'НУЖНО '+item.played+' БОЁВ':'НУЖНО '+item.wins+' ПОБЕД';return '<button type="button" class="wardrobe-item rarity-'+(item.rarity||'common').toLowerCase().replace('ё','e')+' '+(on?'equipped':'')+' '+(preview?'previewing':'')+' '+(!open?'locked':'')+'" data-tree-item="'+item.id+'" aria-pressed="'+(on?'true':'false')+'" '+(!open?'disabled':'')+'><span class="wardrobe-icon">'+icon(item)+(on?'<em class="wardrobe-equipped-mark">✓</em>':'')+'</span><b>'+item.name+'</b><small>'+(open?(preview?(on?'НА ЁЛКЕ · ПРОСМОТР':'ПРЕДПРОСМОТР'):on?'✓ УСТАНОВЛЕНО':'ПОСМОТРЕТЬ')+' · '+(item.rarity||'ОБЫЧНЫЙ'):need+' · '+(item.rarity||'ОБЫЧНЫЙ'))+'</small></button>'}).join('');
  if(previewId){const selected=items.find(x=>x.id===previewId),isOn=selected&&(selected.topper?unlocked(selected):equipped.includes(previewId));$('treePreviewName').textContent=selected?selected.name:'ПРЕДПРОСМОТР';$('treePreviewState').textContent=selected&&selected.topper?'ЗВЕЗДА ОТКРЫВАЕТСЯ АВТОМАТИЧЕСКИ':isOn?'СЕЙЧАС УСТАНОВЛЕНО НА ЁЛКЕ':'СЕЙЧАС НЕ УСТАНОВЛЕНО';$('treePreviewApply').textContent=selected&&selected.topper?'АВТОНАГРАДА':isOn?'СНЯТЬ С ЁЛКИ':'УСТАНОВИТЬ';$('treePreviewApply').disabled=!!(selected&&selected.topper);$('treePreviewApply').classList.toggle('remove-mode',!!isOn&&!selected.topper);}
  $('treeSlots').textContent=equipped.length+' / 12';$('treeUnlockHint').textContent='ВСЕ УКРАШЕНИЯ ДОСТУПНЫ БЕСПЛАТНО · ВЫБИРАЙ И УСТАНАВЛИВАЙ';
  const themePicker=$('treeThemePicker');themePicker.innerHTML=treeLooks.map(t=>{const open=true,active=tree.classList.contains(t.cls);return '<button type="button" class="tree-theme-chip '+(active?'active':'')+'" data-tree-theme="'+t.id+'"><span class="theme-swatch '+t.id+'"></span><b>'+t.name+'</b><small>БЕСПЛАТНО</small></button>'}).join('');
  const displayIds=equipped.filter(id=>id!=='redstar');if(previewId&&!displayIds.includes(previewId)&&previewId!=='redstar')displayIds.push(previewId);layer.innerHTML=displayIds.map((id,index)=>{const item=items.find(x=>x.id===id);if(!item)return'';const isPreview=id===previewId&&!equipped.includes(id),position=isPreview&&equipped.length>=5?5:index+1,placed=placements[id]||{},left=Number.isFinite(placed.x)?Math.max(8,Math.min(92,placed.x)):null,top=Number.isFinite(placed.y)?Math.max(8,Math.min(88,placed.y)):null,style=left!==null&&top!==null?' style="left:'+left+'%;top:'+top+'%"':'';return '<span class="tree-addon addon-pos-'+position+' '+item.kind+' rarity-'+(item.rarity||'common').toLowerCase().replace('ё','e')+(isPreview?' preview-addon':'')+'" data-tree-ornament="'+id+'" role="button" tabindex="0" aria-label="Переместить украшение '+item.name+'"'+style+'><i>'+item.icon+'</i><span class="ornament-glint"></span></span>'}).join('');
  const starUnlocked=unlocked(items.find(x=>x.id==='redstar'));const starEquipped=starUnlocked;
  const redStar=document.getElementById('treeRedStar'),defaultStar=tree.querySelector('.tree-default-star');
  if(starUnlocked){redStar.setAttribute('opacity','1');defaultStar.style.opacity='0';if(!starUnlockSeen){tree.classList.remove('star-unlock-burst');void tree.offsetWidth;tree.classList.add('star-unlock-burst');const toast=$('treeUnlockToast');toast.classList.add('show');setTimeout(()=>toast.classList.remove('show'),3600)}starUnlockSeen=true;saved.starUnlockSeen=true;try{localStorage.setItem('bc_tree_garage',JSON.stringify(saved))}catch(e){}}
  else{redStar.setAttribute('opacity','0');defaultStar.style.opacity='1';}
  tree.classList.toggle('tree-decorated',equipped.length>0);
  window.dispatchEvent(new Event('bc-tree-3d-change'));
 }
 $('treeWorkshopToggle').addEventListener('click',()=>{$('treeWorkshop').classList.toggle('hidden');$('treeWorkshopToggle').classList.toggle('active');render()});
 $('treeThemePicker').addEventListener('click',event=>{const btn=event.target.closest('[data-tree-theme]');if(!btn||btn.disabled)return;applyTreeLook(btn.dataset.treeTheme);render()});
 $('treeWardrobe').addEventListener('click',event=>{const btn=event.target.closest('[data-tree-item]');if(!btn||btn.disabled)return;previewId=btn.dataset.treeItem;render();const item=items.find(x=>x.id===previewId);$('treePreviewName').textContent=item?item.name:'ПРЕДПРОСМОТР';$('treePreviewPanel').hidden=false;if(previewId==='redstar')$('treeUnlockHint').textContent='Звезда доступна бесплатно и уже установлена на ёлке.';else $('treeUnlockHint').textContent=equipped.includes(previewId)?'Это украшение уже установлено.':'Посмотри на ёлке и нажми «УСТАНОВИТЬ», если нравится.'});
 $('treePreviewCancel').addEventListener('click',()=>{previewId=null;$('treePreviewPanel').hidden=true;render()});
 $('treePreviewApply').addEventListener('click',()=>{if(!previewId)return;if(previewId==='redstar'){previewId=null;$('treePreviewPanel').hidden=true;render();return;}const id=previewId,item=items.find(x=>x.id===id),wasEquipped=equipped.includes(id);if(wasEquipped){equipped=equipped.filter(x=>x!==id);delete placements[id];}else{if(equipped.length>=12){$('treeUnlockHint').textContent='ЛИМИТ 12 УКРАШЕНИЙ. СНАЧАЛА СНИМИ ОДНО С ЁЛКИ.';return;}equipped=[...equipped,id];}save();previewId=null;$('treePreviewPanel').hidden=true;render();$('treeUnlockHint').textContent=(item?item.name:'Украшение')+(wasEquipped?' снято с ёлки.':' установлено на ёлку.')});
 $('treeClearDecor').addEventListener('click',()=>{equipped=[];previewId=null;$('treePreviewPanel').hidden=true;save();render()});

 // Drag equipped ornaments directly on the tree; custom positions persist locally.
 let ornamentDrag=null,ignoreTreeClickUntil=0;
 layer.addEventListener('pointerdown',event=>{
  const ornament=event.target.closest('[data-tree-ornament]');if(!ornament)return;
  event.preventDefault();event.stopPropagation();
  const rect=layer.getBoundingClientRect();ornamentDrag={id:ornament.dataset.treeOrnament,el:ornament,rect,pointerId:event.pointerId};
  ornament.setPointerCapture(event.pointerId);ornament.classList.add('is-moving');
 });
 layer.addEventListener('pointermove',event=>{
  if(!ornamentDrag||event.pointerId!==ornamentDrag.pointerId)return;
  const x=Math.max(8,Math.min(92,(event.clientX-ornamentDrag.rect.left)/ornamentDrag.rect.width*100));
  const y=Math.max(8,Math.min(88,(event.clientY-ornamentDrag.rect.top)/ornamentDrag.rect.height*100));
  ornamentDrag.el.style.left=x+'%';ornamentDrag.el.style.top=y+'%';
  placements[ornamentDrag.id]={x,y};
 });
 const finishOrnamentDrag=event=>{
  if(!ornamentDrag||event.pointerId!==ornamentDrag.pointerId)return;
  ornamentDrag.el.classList.remove('is-moving');ornamentDrag=null;ignoreTreeClickUntil=Date.now()+450;save();
 };
 layer.addEventListener('pointerup',finishOrnamentDrag);layer.addEventListener('pointercancel',finishOrnamentDrag);
 layer.addEventListener('keydown',event=>{
  const el=event.target.closest('[data-tree-ornament]');if(!el||!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.key))return;
  event.preventDefault();const id=el.dataset.treeOrnament,rect=layer.getBoundingClientRect(),current=placements[id]||{x:(el.offsetLeft+el.offsetWidth/2)/rect.width*100,y:(el.offsetTop+el.offsetHeight/2)/rect.height*100},step=2;
  current.x=Math.max(8,Math.min(92,current.x+(event.key==='ArrowLeft'?-step:event.key==='ArrowRight'?step:0)));
  current.y=Math.max(8,Math.min(88,current.y+(event.key==='ArrowUp'?-step:event.key==='ArrowDown'?step:0)));
  placements[id]=current;el.style.left=current.x+'%';el.style.top=current.y+'%';save();
 });

 window.addEventListener('storage',render);
 window.addEventListener('focus',render);
 const observer=new MutationObserver(()=>{render()});
 const statsNode=document.getElementById('playerRating');if(statsNode)observer.observe(statsNode,{childList:true,subtree:true,characterData:true});
 render();
})();


/* LAST BLOOD 2026 · server-authoritative seasonal pass */
(()=>{
 const root=document.getElementById('pass');if(!root)return;
 const defaults=()=>({lastVisit:'',visits:0,day:'',daily:{},unlocked:[]});
 let state=defaults(),authenticated=false,requestSeq=0,refreshQueue=Promise.resolve(),lastRefreshAt=0,seasonRefreshPromise=null,seasonRefreshUserId='',seasonCacheUserId='',seasonCacheAt=0;
 const rewards=[
  {id:"frost_recruit",icon:"❄",name:"FROST RECRUIT",kind:"ЗНАЧОК",desc:"Первый сезонный знак"},
  {id:"tokens_100",icon:"◆",name:"100 ЖЕТОНОВ",kind:"КАЗИНО",desc:"Бонус виртуальных жетонов",tokens:100},
  {id:"winter_recruit",icon:"✦",name:"ЗИМНИЙ РЕКРУТ",kind:"ТИТУЛ",desc:"Титул в личное дело"},
  {id:"tokens_150",icon:"◆",name:"150 ЖЕТОНОВ",kind:"КАЗИНО",desc:"Бонус виртуальных жетонов",tokens:150},
  {id:"winter_elite_frame",icon:"▣",name:"WINTER ELITE",kind:"РАМКА",desc:"Элитная рамка профиля"},
  {id:"blood_santa",icon:"☠",name:"BLOOD SANTA",kind:"ЗНАЧОК",desc:"Сезонная эмблема"},
  {id:"tokens_200",icon:"◆",name:"200 ЖЕТОНОВ",kind:"КАЗИНО",desc:"Бонус виртуальных жетонов",tokens:200},
  {id:"crimson_snow",icon:"✧",name:"CRIMSON SNOW",kind:"ФОН",desc:"Красно-чёрный фон профиля"},
  {id:"night_raider",icon:"♜",name:"NIGHT RAIDER",kind:"ТИТУЛ",desc:"Титул ночного рейдера"},
  {id:"last_blood_badge",icon:"♛",name:"LAST BLOOD",kind:"ЗНАЧОК",desc:"Знак середины сезона"},
  {id:"tokens_250",icon:"◆",name:"250 ЖЕТОНОВ",kind:"КАЗИНО",desc:"Бонус виртуальных жетонов",tokens:250},
  {id:"red_command_frame",icon:"▣",name:"RED COMMAND",kind:"РАМКА",desc:"Красная командирская рамка"},
  {id:"frostbite",icon:"❖",name:"FROSTBITE",kind:"ЗНАЧОК",desc:"Редкая зимняя эмблема"},
  {id:"tokens_300",icon:"◆",name:"300 ЖЕТОНОВ",kind:"КАЗИНО",desc:"Бонус виртуальных жетонов",tokens:300},
  {id:"winter_veteran",icon:"⚔",name:"WINTER VETERAN",kind:"ТИТУЛ",desc:"Титул ветерана"},
  {id:"blood_emperor",icon:"♛",name:"BLOOD EMPEROR",kind:"ЛЕГЕНДАРНЫЙ ЗНАЧОК",desc:"Легендарная эмблема"},
  {id:"tokens_400",icon:"◆",name:"400 ЖЕТОНОВ",kind:"КАЗИНО",desc:"Бонус виртуальных жетонов",tokens:400},
  {id:"black_label_bg",icon:"▰",name:"BLACK LABEL",kind:"ФОН",desc:"Эксклюзивный фон профиля"},
  {id:"gold_reaper",icon:"✹",name:"GOLDEN REAPER",kind:"ЗОЛОТАЯ РАМКА",desc:"Золотое оформление профиля"},
  {id:"last_blood_2026",icon:"☠",name:"LAST BLOOD 2026",kind:"МИФИЧЕСКИЙ КОМПЛЕКТ",desc:"Главный знак, титул и золотая рамка"},
  {id:"frost_warden",icon:"❄",name:"FROST WARDEN",kind:"ЭЛИТНЫЙ ЗНАЧОК",desc:"Эмблема хранителя зимнего фронта"},
  {id:"tokens_500",icon:"◆",name:"500 ЖЕТОНОВ",kind:"КАЗИНО",desc:"Бонус виртуальных жетонов",tokens:500},
  {id:"crimson_commander",icon:"♜",name:"CRIMSON COMMANDER",kind:"ТИТУЛ",desc:"Эксклюзивный командирский титул"},
  {id:"obsidian_frame",icon:"▣",name:"OBSIDIAN ELITE",kind:"РАМКА",desc:"Обсидиановая рамка профиля"},
  {id:"aurora_bg",icon:"✧",name:"AURORA NIGHT",kind:"ФОН",desc:"Северное сияние в профиле"},
  {id:"tokens_600",icon:"◆",name:"600 ЖЕТОНОВ",kind:"КАЗИНО",desc:"Бонус виртуальных жетонов",tokens:600},
  {id:"blood_monarch",icon:"♛",name:"BLOOD MONARCH",kind:"ЛЕГЕНДАРНЫЙ ЗНАЧОК",desc:"Легендарная эмблема монарха"},
  {id:"eternal_winter",icon:"❅",name:"ETERNAL WINTER",kind:"ТИТУЛ",desc:"Почётный титул зимнего сезона"},
  {id:"mythic_red_frame",icon:"▣",name:"MYTHIC RED",kind:"МИФИЧЕСКАЯ РАМКА",desc:"Мифическая красная рамка профиля"},
  {id:"eternal_blood_set",icon:"☠",name:"ETERNAL BLOOD",kind:"МИФИЧЕСКИЙ КОМПЛЕКТ",desc:"Финальный комплект: знак, титул и оформление"},
 ];
 const $=id=>document.getElementById(id),owned=()=>rewards.filter(r=>state.unlocked.includes(r.id));
 function applyServerState(data){
  if(!data||typeof data!=='object')return false;
  state={lastVisit:String(data.lastVisit||''),visits:Math.max(0,Number(data.visits)||0),day:String(data.day||''),daily:data.daily&&typeof data.daily==='object'?data.daily:{},unlocked:Array.isArray(data.unlocked)?data.unlocked.filter(x=>typeof x==='string'):[]};
  return true;
 }
 function renderProfile(){
  const box=$('profileSeasonRewards');if(!box)return;
  const list=owned().filter(r=>!r.tokens);
  box.innerHTML=list.length?list.map(r=>'<div class="season-owned-item '+(r.kind.includes('ЛЕГЕНДАРНЫЙ')||r.kind.includes('МИФИЧЕСКИЙ')?'rare':'')+'"><i>'+r.icon+'</i><span><b>'+r.name+'</b><small>'+r.kind+' · LAST BLOOD 2026</small></span><em>ПОЛУЧЕНО</em></div>').join(''):'<small class="season-empty">Пока нет сезонных предметов. Первую эмблему можно открыть на 1 уровне пропуска.</small>';
  const title=[...list].reverse().find(r=>r.kind==='ТИТУЛ'||r.kind==='МИФИЧЕСКИЙ КОМПЛЕКТ');
  const el=$('commanderSeasonTitle');if(el)el.textContent=title?(title.id==='last_blood_2026'?'LAST BLOOD 2026':title.name):'СЕЗОННЫЙ СТАТУС НЕ ПОЛУЧЕН';
  const card=document.querySelector('.commander-card');if(card){card.classList.remove('season-frame-winter','season-frame-red','season-frame-gold','season-frame-obsidian','season-frame-mythic-red','season-bg-black','season-bg-aurora','season-bg-crimson');if(state.unlocked.includes('winter_elite_frame'))card.classList.add('season-frame-winter');if(state.unlocked.includes('red_command_frame'))card.classList.add('season-frame-red');if(state.unlocked.includes('gold_reaper')||state.unlocked.includes('last_blood_2026'))card.classList.add('season-frame-gold');if(state.unlocked.includes('obsidian_frame'))card.classList.add('season-frame-obsidian');if(state.unlocked.includes('mythic_red_frame'))card.classList.add('season-frame-mythic-red');if(state.unlocked.includes('black_label_bg'))card.classList.add('season-bg-black');if(state.unlocked.includes('aurora_bg'))card.classList.add('season-bg-aurora');if(state.unlocked.includes('crimson_snow'))card.classList.add('season-bg-crimson')}
 }
 function paint(){
  if($('seasonPassLevel'))$('seasonPassLevel').textContent='АРХИВ';
  if($('seasonPassXp'))$('seasonPassXp').textContent='ПРОГРЕСС ОСТАНОВЛЕН';
  if($('seasonPassBar'))$('seasonPassBar').style.width='0%';
  if($('seasonPassNext'))$('seasonPassNext').textContent='BLOOD PASS ВЫВЕДЕН ИЗ ИГРЫ · ПОЛУЧЕННЫЕ НАГРАДЫ СОХРАНЕНЫ';
  if($('seasonPassTrack'))$('seasonPassTrack').hidden=true;
  if($('seasonDailyTasks'))$('seasonDailyTasks').hidden=true;
  renderProfile();
 }
 function refresh(force=false){
  const requestedUserId=window.BloodChaosAuth?.userId||null;
  if(!authenticated||!requestedUserId){state=defaults();paint();return Promise.resolve(false)}
  if(seasonRefreshPromise&&seasonRefreshUserId===requestedUserId)return seasonRefreshPromise;
  if(!force&&seasonCacheUserId===requestedUserId&&Date.now()-seasonCacheAt<15000){paint();return Promise.resolve(true)}
  const run=async()=>{
   if(!authenticated||requestedUserId!==(window.BloodChaosAuth?.userId||null)){if(!authenticated){state=defaults();paint()}return false}
   const api=window.BloodChaosSeasonAPI;if(!api||typeof api.action!=='function'){paint();return false}
   const seq=++requestSeq,userId=window.BloodChaosAuth?.userId||null;
   try{
    const wait=Math.max(0,125-(Date.now()-lastRefreshAt));if(wait)await new Promise(resolve=>setTimeout(resolve,wait));lastRefreshAt=Date.now();
    const result=await withServerDeadline(api.action('load'),'Загрузка сезонных наград');
    if(seq!==requestSeq||!authenticated||userId!==(window.BloodChaosAuth?.userId||null))return false;
    if(result?.error||!applyServerState(result?.data)){paint();return false}
    seasonCacheUserId=userId;seasonCacheAt=Date.now();
    paint();return true;
   }catch(e){if(seq===requestSeq)paint();return false}
  };
  const job=refreshQueue.then(run,run);refreshQueue=job.catch(()=>false);
  seasonRefreshPromise=job;seasonRefreshUserId=requestedUserId;
  job.finally(()=>{if(seasonRefreshPromise===job){seasonRefreshPromise=null;seasonRefreshUserId=''}}).catch(()=>{});
  return job;
 }
 window.addEventListener('bc:auth-state',e=>{
  authenticated=!!e.detail?.authenticated;
  if(authenticated)refresh(true);
  else{requestSeq++;seasonCacheUserId='';seasonCacheAt=0;seasonRefreshPromise=null;seasonRefreshUserId='';state=defaults();paint()}
 });
 window.addEventListener('bc:season-action',()=>refresh(true));
 window.addEventListener('focus',()=>refresh(false));
 document.querySelectorAll('.tab[data-tab="missions"],.tab[data-tab="pass"]').forEach(b=>b.addEventListener('click',()=>refresh(false)));
 window.BloodSeasonPass={paint,paintProfile:renderProfile,refresh,getState:()=>({unlocked:state.unlocked.slice()})};
 authenticated=!!window.BloodChaosAuth?.isAuthenticated;
 if(authenticated)refresh(true);else paint();
})(); 


/* STEEL ARENA · isolated full-screen game page */
(()=>{const launch=document.getElementById('launchSteelArena'),overlay=document.getElementById('steelArenaOverlay'),frame=document.getElementById('steelArenaFrame'),close=document.getElementById('steelArenaClose');if(!launch||!overlay||!frame||!close)return;function setGameOrientation(active){if(window.BloodChaos&&typeof BloodChaos.setGameOrientation==='function'){BloodChaos.setGameOrientation(!!active);return}if(screen.orientation&&screen.orientation.lock){if(active)screen.orientation.lock('landscape').catch(()=>{});else if(screen.orientation.unlock)screen.orientation.unlock()}}function hide(){setGameOrientation(false);overlay.classList.add('hidden');frame.src='about:blank';document.body.classList.remove('steel-game-open')}function show(){setGameOrientation(true);overlay.classList.remove('hidden');document.body.classList.add('steel-game-open');if(!frame.src||frame.src==='about:blank')frame.src='steel-arena.html'}launch.addEventListener('click',show);close.addEventListener('click',hide);window.addEventListener('message',event=>{if(event.source!==frame.contentWindow||!event.data)return;if(event.data.type==='bc-steel-exit')hide();if(event.data.type==='bc-steel-reward-confirmed'||event.data.type==='bc-steel-wallet-updated'){window.dispatchEvent(new Event('bc:commander-rating-updated'));window.dispatchEvent(new Event('bc:coins-updated'))}})})();

;
 
/* BLOODCHAOS AUTO UPDATE · GitHub Releases + native Android installer */
(()=>{
 const manifestUrl='https://raw.githubusercontent.com/stevenquestore-lgtm/order/main/bloodchaos-ban/latest.json';
 const releasePrefix='https://github.com/stevenquestore-lgtm/order/releases/download/';
 const banner=document.getElementById('updateBanner'),bannerText=document.getElementById('updateBannerText');
 const status=document.getElementById('updateStatus'),versionLabel=document.getElementById('currentAppVersion');
 const downloadButton=document.getElementById('downloadUpdateButton'),checkButton=document.getElementById('checkUpdatesButton');
 const manualButtons=[...document.querySelectorAll('[data-update-manual]')];
 let updateUrl='',updateMeta=null,alertPlayed=false,checkInFlight=false,lastAutoCheckAt=0;
 const AUTO_CHECK_COOLDOWN=15*60*1000;
 const native=!!(window.BloodChaos&&typeof window.BloodChaos.appVersionCode==='function');
 const currentCode=native?Number(window.BloodChaos.appVersionCode())||0:0;
 const currentName=native?String(window.BloodChaos.appVersionName()||''): 'Браузерный режим';
 if(versionLabel)versionLabel.textContent='УСТАНОВЛЕНА ПРЕДЫДУЩАЯ ВЕРСИЯ: '+(currentName||'неизвестна')+(native?' · КОД '+currentCode:'');
  let downloadState='idle',downloadPoll=null,lastProgressBytes=-1,lastProgressAt=Date.now(),downloadRequestAt=0;
  let nativeManifestPending=null;
  window.BloodChaosReceiveUpdateManifest=(raw,error)=>{
   if(!nativeManifestPending)return;
   const pending=nativeManifestPending;nativeManifestPending=null;
   if(error)pending.reject(new Error(error));else pending.resolve(raw);
  };
  function fetchNativeManifest(){
   return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{
     if(nativeManifestPending){nativeManifestPending=null;reject(new Error('Android не получил ответ от сервера за 30 секунд'))}
    },30000);
    nativeManifestPending={
     resolve:value=>{clearTimeout(timer);resolve(value)},
     reject:error=>{clearTimeout(timer);reject(error)}
    };
    try{window.BloodChaos.checkForUpdates()}catch(error){clearTimeout(timer);nativeManifestPending=null;reject(error)}
   });
  }
  function setStatus(message){if(status)status.textContent=message;if(bannerText)bannerText.textContent=message}
  function paintUpdateProgress(state,percent,downloaded,total){
   const active=state==='downloading'||state==='paused'||state==='stalled'||state==='verifying';
   const hasBytes=Number(downloaded)>0;
   const knownTotal=Number(total)>0;
   let pct=Number(percent);if(!Number.isFinite(pct)||pct<0)pct=knownTotal?Math.max(0,Math.min(100,Math.floor(Number(downloaded)*100/Number(total)))):-1;
   const fmt=n=>{n=Math.max(0,Number(n)||0);const units=['Б','КБ','МБ','ГБ'];let i=0;while(n>=1024&&i<units.length-1){n/=1024;i++}return (i===0?Math.round(n):n.toFixed(1))+' '+units[i]};
   const bytes=hasBytes?(fmt(downloaded)+(knownTotal?' / '+fmt(total):' загружено')):'Подключаемся к серверу и получаем APK…';
   for(const [boxId,pctId,fillId,bytesId] of [['updateBannerProgress','updateBannerPercent','updateBannerFill','updateBannerBytes'],['updateCardProgress','updateCardPercent','updateCardFill','updateCardBytes']]){
    const box=document.getElementById(boxId),label=document.getElementById(pctId),fill=document.getElementById(fillId),detail=document.getElementById(bytesId);if(!box||!label||!fill||!detail)continue;
    box.classList.toggle('hidden',!active&&state!=='downloaded');
    if(!active&&state!=='downloaded')continue;
    label.textContent=state==='downloaded'?'100%':(pct>=0?pct+'%':'…');
    fill.style.width=(state==='downloaded'?100:(pct>=0?pct:0))+'%';
    fill.classList.toggle('indeterminate',active&&pct<0);
    detail.textContent=state==='downloaded'?'APK полностью загружен · готов к установке':bytes;
   }
  }
  function paintDownloadState(state,percent,detail,downloaded=-1,total=-1){
   downloadState=state;
   if(state==='downloading'||state==='paused'||state==='stalled'||state==='verifying'||state==='downloaded')paintUpdateProgress(state,percent,downloaded,total);else paintUpdateProgress('idle',-1,0,0);
   if(!downloadButton)return;
   if(state==='starting'){
    downloadButton.disabled=false;
    downloadButton.textContent='ЗАПУСКАЕМ ЗАГРУЗКУ…';
    setStatus(detail||'Передаём задачу системному загрузчику Android…');
   }else if(state==='downloading'){
    // Keep retry available without falsely treating a queued Android request as a failed download.
    downloadButton.disabled=false;
    downloadButton.textContent='ПЕРЕЗАПУСТИТЬ ЗАГРУЗКУ';
    if(detail)setStatus(detail+' Можно нажать кнопку, чтобы перезапустить загрузку.');
   }else if(state==='paused'||state==='stalled'){
    downloadButton.disabled=false;
    downloadButton.textContent='ОБНОВИТЬ';
    setStatus(detail||'Предыдущая загрузка остановилась. Нажми «ОБНОВИТЬ», чтобы начать заново.');
   }else if(state==='verifying'){
    downloadButton.disabled=true;downloadButton.textContent='ПРОВЕРЯЕМ APK…';
    setStatus(detail||'Проверяем размер, тип файла и SHA-256 перед установкой.');
   }else if(state==='downloaded'){
    downloadButton.disabled=false;downloadButton.textContent='ОТКРЫТЬ УСТАНОВКУ';
    setStatus('Обновление загружено и проверено. Нажми, чтобы открыть установщик Android.');
   }else if(state==='error'){
    downloadButton.disabled=false;downloadButton.textContent='ОБНОВИТЬ';
    setStatus(detail||'Предыдущая загрузка не завершилась. Проверь интернет и нажми «ОБНОВИТЬ».');
   }else if(state==='idle'){
    downloadButton.disabled=false;downloadButton.textContent='ОБНОВИТЬ';
   }
  }
  window.BloodChaosUpdateStatus=message=>{
   const value=String(message||'');
   if(/^ЗАГРУЗКА APK/i.test(value)){paintDownloadState('downloading',-1,value);return}
   if(/^ОБНОВЛЕНИЕ ЗАГРУЖЕНО/i.test(value)){paintDownloadState('downloaded',100,value);return}
   if(/^ОШИБКА ЗАГРУЗКИ/i.test(value)||/^НЕ УДАЛОСЬ НАЧАТЬ/i.test(value)||/Не удалось скачать после|Нет резервной ссылки|Проверка файла не пройдена/i.test(value)){paintDownloadState('error',-1,value+' Можно повторить загрузку или скачать APK вручную.');return}
   setStatus(value);
  };
  function pollDownloadState(){
   if(!native||!window.BloodChaos||typeof window.BloodChaos.updateDownloadState!=='function')return;
   try{
    const info=JSON.parse(window.BloodChaos.updateDownloadState()||'{}');
    if(info.state==='starting'){
     paintDownloadState('starting',-1,'Android принимает запрос на загрузку APK…');
    }else if(info.state==='paused'){
     const pct=Number.isFinite(Number(info.percent))?Number(info.percent):-1;
     paintDownloadState('paused',pct,info.message||'Android временно приостановил загрузку. Ожидаем сеть.',Number(info.downloaded)||0,Number(info.total)||0);
    }else if(info.state==='downloading'){
     const pct=Number.isFinite(Number(info.percent))?Number(info.percent):-1;
     const bytes=Number(info.downloaded)||0;
     const total=Number(info.total)||0;
     if(bytes>lastProgressBytes){lastProgressBytes=bytes;lastProgressAt=Date.now()}
     if(Date.now()-lastProgressAt>45000){
      paintDownloadState('stalled',pct,'Загрузка не продвигается 45 секунд. Можно перезапустить её кнопкой.');
     }else{
      paintDownloadState('downloading',pct,'Загрузка обновления'+(pct>=0?' · '+pct+'%':'')+'. Не закрывай приложение.',bytes,total);
     }
    }else if(info.state==='verifying'){
     paintDownloadState('verifying',-1,'APK загружен. Проверяем размер и SHA-256…',Number(info.downloaded)||0,Number(info.total)||0);
    }else if(info.state==='downloaded'){
     paintUpdateProgress('downloaded',100,Number(info.downloaded)||0,Number(info.total)||0);
     paintDownloadState('downloaded',100,'APK загружен. Подготовка установки…');
    }else if(info.state==='error'){
     paintDownloadState('error',-1,info.message||'Android сообщил об ошибке загрузки. Проверь интернет и свободное место.');
    }else if((downloadState==='starting'||downloadState==='downloading')&&Date.now()-downloadRequestAt>45000){
     paintDownloadState('error',-1,'Android не подтвердил приём APK за 45 секунд. Проверь системный загрузчик и свободное место, затем нажми «ОБНОВИТЬ».');
    }
   }catch(e){}
  }
  function beginDownloadPolling(){pollDownloadState();if(downloadPoll)clearInterval(downloadPoll);downloadPoll=setInterval(pollDownloadState,1200);}
 function playUpdateAlert(){
  if(alertPlayed)return;alertPlayed=true;
  if(native&&typeof window.BloodChaos.playUpdateAlertSound==='function'){window.BloodChaos.playUpdateAlertSound();return}
  if(window.BloodChaos&&typeof window.BloodChaos.playFireworkSound==='function')window.BloodChaos.playFireworkSound();
 }
 async function checkUpdates(){
  if(checkInFlight)return;
  const retryPausedDownload=downloadState==='paused'||downloadState==='stalled';
  if(downloadState==='starting'||downloadState==='downloading'||downloadState==='verifying'||downloadState==='downloaded'){
   setStatus('Загрузка APK уже выполняется. Дождись завершения или нажми «ОБНОВИТЬ» для перезапуска.');return;
  }
  checkInFlight=true;
  if(checkButton){checkButton.disabled=true;checkButton.textContent='ПРОВЕРЯЕМ…'}
  setStatus('Проверяем сервер обновлений…');
  try{
   let meta=null,lastError=null;
   if(native&&typeof window.BloodChaos.checkForUpdates==='function'){
    const raw=await fetchNativeManifest();
    const candidate=JSON.parse(raw);
    if(candidate&&Number(candidate.versionCode)>0&&candidate.apkUrl)meta=candidate;
    else throw new Error('Сервер прислал некорректный манифест');
   }else{
    const manifestSources=[
     manifestUrl,
     'https://cdn.jsdelivr.net/gh/stevenquestore-lgtm/order@main/bloodchaos-ban/latest.json',
     'https://api.github.com/repos/stevenquestore-lgtm/order/contents/bloodchaos-ban/latest.json?ref=main'
    ];
    for(const source of manifestSources){
     try{
      const response=await fetch(source+(source.includes('?')?'&':'?')+'t='+Date.now(),{
       cache:'no-store',
       headers:source.includes('api.github.com')?{Accept:'application/vnd.github.raw+json','Cache-Control':'no-cache, no-store'}:{Accept:'application/json','Cache-Control':'no-cache, no-store'}
      });
      if(!response.ok)throw new Error('HTTP '+response.status+' ('+source+')');
      const candidate=await response.json();
      if(candidate&&Number(candidate.versionCode)>0&&candidate.apkUrl){meta=candidate;break}
      throw new Error('Некорректный манифест ('+source+')');
     }catch(error){lastError=error}
    }
    if(!meta)throw lastError||new Error('Сервер обновлений недоступен');
   }
   const latestCode=Number(meta.versionCode)||0;
   if(!meta.apkUrl||!meta.apkUrl.startsWith(releasePrefix)||!meta.apkUrl.endsWith('.apk'))throw new Error('Некорректная ссылка APK');
   const urls=Array.isArray(meta.urls)?meta.urls.filter(url=>typeof url==='string'&&(url.startsWith(releasePrefix)&&url.endsWith('.apk')||url.startsWith('https://github.com/stevenquestore-lgtm/order/releases/latest/download/')&&url.endsWith('.apk')||url.startsWith('https://api.github.com/repos/stevenquestore-lgtm/order/releases/assets/'))):[meta.apkUrl];
   if(!urls.length)throw new Error('В манифесте нет доступных ссылок APK');
   updateMeta={...meta,urls};
   updateUrl=meta.apkUrl;
   manualButtons.forEach(button=>button.classList.remove('hidden'));
   if(native&&latestCode>currentCode){
    if(banner)banner.classList.remove('hidden');
    const text='Установлена версия '+currentName+' (код '+currentCode+'). Доступна последняя версия '+(meta.versionName||'')+' (код '+latestCode+'). Пропущенные версии устанавливать по очереди не нужно — будет загружена сразу последняя.';
    setStatus(text);if(bannerText)bannerText.textContent='Вышла новая версия BLOODCHAOS '+(meta.versionName||'')+'. Нажмите «Скачать обновление», чтобы установить её. '+(meta.releaseNotes||'');
    if(downloadButton){downloadButton.disabled=false;downloadButton.textContent='СКАЧАТЬ ПОСЛЕДНЮЮ ВЕРСИЮ';}
    if(versionLabel)versionLabel.textContent='УСТАНОВЛЕНА ПРЕДЫДУЩАЯ ВЕРСИЯ: '+currentName+' · КОД '+currentCode+' | ПОСЛЕДНЯЯ: '+(meta.versionName||'')+' · КОД '+latestCode;
    playUpdateAlert();
    if(retryPausedDownload){
     setStatus('Обнаружена приостановленная загрузка. Перезапускаем получение последнего APK…');
     startDownload(true);
     return;
    }
   }else{
    updateUrl='';
    updateMeta=null;
    manualButtons.forEach(button=>button.classList.add('hidden'));
    if(banner)banner.classList.add('hidden');
    if(versionLabel)versionLabel.textContent='УСТАНОВЛЕНА ВЕРСИЯ: '+currentName+(native?' · КОД '+currentCode:'')+' | ПОСЛЕДНЯЯ: '+(meta.versionName||currentName)+' · КОД '+latestCode;
    setStatus(native?'У тебя уже установлена последняя версия BLOODCHAOS ('+(meta.versionName||currentName)+').':'Проверка доступна в Android-приложении.');
   }
  }catch(error){const message='Не удалось проверить обновления: '+(error&&error.message?error.message:'неизвестная ошибка')+'. Проверь интернет — приложение повторит проверку автоматически.';if(!updateUrl&&banner)banner.classList.add('hidden');setStatus(message);if(downloadButton){downloadButton.disabled=false;downloadButton.textContent='ПОВТОРИТЬ ПРОВЕРКУ'}}
  finally{checkInFlight=false;if(checkButton){checkButton.disabled=false;checkButton.textContent='ПРОВЕРИТЬ ОБНОВЛЕНИЯ'}}
 }
 async function startDownload(forceRetry=false){
  if(downloadState==='downloaded'){
   if(native&&window.BloodChaos&&typeof window.BloodChaos.openDownloadedUpdate==='function')window.BloodChaos.openDownloadedUpdate();
   return;
  }
  if(!native||!window.BloodChaos||typeof window.BloodChaos.downloadUpdate!=='function'){
   setStatus('Установка обновлений доступна в Android-приложении.');
   return;
  }
  // Obtain the manifest directly instead of calling checkUpdates(): that function
  // intentionally ignores checks while a previous DownloadManager job is marked active.
  if(!updateUrl){
   setStatus('Сначала нажми «ПРОВЕРИТЬ ОБНОВЛЕНИЯ», затем скачивание станет доступно.');
   return;
  }
  paintDownloadState('starting',-1,'Передаём запрос системному загрузчику Android…');
  lastProgressBytes=-1;lastProgressAt=Date.now();downloadRequestAt=Date.now();
  try{
   // Always clear a possibly orphaned DownloadManager entry before enqueueing a fresh APK.
   if(updateMeta&&Array.isArray(updateMeta.urls)&&updateMeta.sha256&&Number(updateMeta.size)>0&&typeof window.BloodChaos.downloadUpdateWithManifest==='function'){
    window.BloodChaos.downloadUpdateWithManifest(JSON.stringify(updateMeta.urls),String(updateMeta.sha256),Number(updateMeta.size));
   }else if(forceRetry&&typeof window.BloodChaos.forceRetryUpdateDownload==='function')window.BloodChaos.forceRetryUpdateDownload(updateUrl);
   else window.BloodChaos.downloadUpdate(updateUrl);
   beginDownloadPolling();
  }catch(error){
   paintDownloadState('error',-1,'Не удалось запустить загрузку: '+(error&&error.message?error.message:'ошибка Android')+'. Нажми «ОБНОВИТЬ» ещё раз.');
  }
 }
 if(downloadButton)downloadButton.addEventListener('click',()=>startDownload(true));
 if(checkButton)checkButton.addEventListener('click',checkUpdates);
 manualButtons.forEach(button=>button.addEventListener('click',()=>{
  const manualUrl=updateMeta&&updateMeta.apkUrl?updateMeta.apkUrl:updateUrl;
  if(manualUrl&&native&&window.BloodChaos&&typeof window.BloodChaos.openUrl==='function'){
   window.BloodChaos.openUrl(manualUrl);
   setStatus('Открываем прямую ссылку на APK в браузере. После скачивания открой файл и подтверди установку.');
  }else if(manualUrl){window.open(manualUrl,'_blank','noopener');}
 }));
 // Check silently on startup and retry after connectivity/app-resume events.
 // The cooldown prevents repeated network requests; APK downloads remain user-initiated.
 function scheduleAutomaticUpdateCheck(){
  if(!native||!window.BloodChaos||typeof window.BloodChaos.checkForUpdates!=='function')return;
  if(downloadState==='starting'||downloadState==='downloading'||downloadState==='verifying'||downloadState==='downloaded')return;
  const now=Date.now();
  if(now-lastAutoCheckAt<AUTO_CHECK_COOLDOWN)return;
  lastAutoCheckAt=now;
  setTimeout(()=>{if(!document.hidden)checkUpdates()},1200);
 }
 beginDownloadPolling();
 window.BloodChaosCheckUpdates=()=>checkUpdates();
 window.BloodChaosReceiveDeltaUpdate=(raw,error)=>{
 if(error){console.warn('[BLOODCHAOS-DELTA] Resource update check failed:',error);return}
 try{
  const result=JSON.parse(raw||'{}');
  if(result.changed){console.info('[BLOODCHAOS-DELTA] Applied asset version',result.assetVersion,'files:',result.updatedFiles,'bytes:',result.downloadedBytes);setStatus('Ресурсное обновление загружено. Новые файлы вступят в силу при следующем запуске приложения.');}
 }catch(parseError){console.warn('[BLOODCHAOS-DELTA] Invalid update result:',parseError)}
};
function scheduleDeltaAssetCheck(){
 if(!native||!window.BloodChaos||typeof window.BloodChaos.checkForDeltaUpdates!=='function')return;
 setTimeout(()=>{if(!document.hidden){try{window.BloodChaos.checkForDeltaUpdates()}catch(error){console.warn('[BLOODCHAOS-DELTA] Native updater unavailable:',error)}}},3200);
}
scheduleDeltaAssetCheck();
setTimeout(scheduleAutomaticUpdateCheck,1800);
 window.addEventListener('online',scheduleAutomaticUpdateCheck);
 window.addEventListener('focus',scheduleAutomaticUpdateCheck);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)scheduleAutomaticUpdateCheck()});
})();
 
/* NEXT GENERATION · collapsible upgrade center */
(()=>{
 const groups=[...document.querySelectorAll('[data-bc-accordion]')];
 groups.forEach(group=>group.addEventListener('toggle',()=>{
  if(!group.open)return;
  groups.forEach(other=>{if(other!==group)other.open=false});
 }));
 const openTree=document.getElementById('upgradeOpenTree');
 if(openTree)openTree.addEventListener('click',()=>{
  const toggle=document.getElementById('treeWorkshopToggle');
  const panel=document.getElementById('treeWorkshop');
  if(toggle&&panel&&panel.classList.contains('hidden'))toggle.click();
  if(panel)panel.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'center'});
 });
 const openProfile=document.getElementById('upgradeOpenProfile');
 if(openProfile)openProfile.addEventListener('click',()=>{
  const tab=document.querySelector('.tabs .tab[data-tab="profile"]');
  if(tab)tab.click();
 });
})();


/* WINTER ROOM · tree rotation, zoom and lighting scenes */
(()=>{
 const tree=document.getElementById('tree'),stage=tree?.closest('.tree-stage'),hero=document.querySelector('.hero');
 if(!tree||!stage||!hero)return;
 const $=id=>document.getElementById(id);
 const key='bc_tree_view_v1';
 const scenes={warm:'ТЁПЛЫЙ ВЕЧЕР',aurora:'СЕВЕРНОЕ СИЯНИЕ',night:'ПОЛЯРНАЯ НОЧЬ'};
 let state={turn:0,zoom:100,scene:'warm',auto:true,autoPreferenceSet:true};
 try{const stored=JSON.parse(localStorage.getItem(key)||'{}')||{};state={...state,...stored};if(!Object.prototype.hasOwnProperty.call(stored,'autoPreferenceSet')){state.auto=true;state.autoPreferenceSet=true;}}catch(e){state.auto=true;state.autoPreferenceSet=true;}
 let drag=null,autoTimer=null;
 const save=()=>{state.autoPreferenceSet=true;try{localStorage.setItem(key,JSON.stringify(state))}catch(e){}};save();
 function paint(){
  tree.style.setProperty('--tree-turn',state.turn+'deg');
  tree.style.setProperty('--tree-zoom',state.zoom/100);
  hero.classList.remove('tree-scene-warm','tree-scene-aurora','tree-scene-night');
  hero.classList.add('tree-scene-'+state.scene);
  $('treeZoom').value=String(state.zoom);
  $('treeSceneLabel').textContent=scenes[state.scene];
  document.querySelectorAll('[data-tree-scene]').forEach(b=>b.classList.toggle('active',b.dataset.treeScene===state.scene));
  $('treeAutoRotate').setAttribute('aria-pressed',String(state.auto));
  $('treeAutoRotate').textContent='АВТОПОВОРОТ: '+(state.auto?'ВКЛ':'ВЫКЛ');
 }
 function rotate(delta){state.turn=Math.max(-28,Math.min(28,state.turn+delta));paint();save()}
 $('treeRotateLeft').addEventListener('click',()=>rotate(-8));
 $('treeRotateRight').addEventListener('click',()=>rotate(8));
 $('treeZoom').addEventListener('input',e=>{state.zoom=Number(e.target.value);paint();save()});
 $('treeResetView').addEventListener('click',()=>{state.turn=0;state.zoom=100;state.scene='warm';state.auto=true;stopAuto();startAuto();paint();save()});
 document.querySelectorAll('[data-tree-scene]').forEach(b=>b.addEventListener('click',()=>{state.scene=b.dataset.treeScene;paint();save()}));
 function stopAuto(){if(autoTimer)clearInterval(autoTimer);autoTimer=null}
 function startAuto(){stopAuto();autoTimer=setInterval(()=>{state.turn=state.turn>=24?-24:state.turn+1;tree.style.setProperty('--tree-turn',state.turn+'deg')},90)}
 window.BloodChaosSetTreeAutoRotate=enabled=>{state.auto=!!enabled;state.autoPreferenceSet=true;if(state.auto)startAuto();else stopAuto();paint();save()};
 $('treeAutoRotate').addEventListener('click',()=>window.BloodChaosSetTreeAutoRotate(!state.auto));
 stage.addEventListener('pointerdown',e=>{if(stage.classList.contains('tree-stage-3d'))return;drag={x:e.clientX,turn:state.turn};stage.classList.add('dragging');try{stage.setPointerCapture(e.pointerId)}catch(_){}});
 stage.addEventListener('pointermove',e=>{if(stage.classList.contains('tree-stage-3d')||!drag)return;const delta=(e.clientX-drag.x)*.16;state.turn=Math.max(-28,Math.min(28,drag.turn+delta));tree.style.setProperty('--tree-turn',state.turn+'deg')});
 const finish=()=>{if(!drag)return;drag=null;stage.classList.remove('dragging');save()};
 stage.addEventListener('pointerup',finish);stage.addEventListener('pointercancel',finish);stage.addEventListener('lostpointercapture',finish);
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&state.auto){stopAuto()}else if(!document.hidden&&state.auto)startAuto()});
 paint();if(state.auto)startAuto();
})();

/* BLOOD CASINO UPDATE 5 · release sync */

/* BLOODCHAOS UPDATE 5 · final 3D tree renderer build sync */


/* BLOODCHAOS MUSIC · shuffled offline mix · track names hidden */
(()=>{
 const $=id=>document.getElementById(id);
 const audio=$('bcAudio'); if(!audio)return;
 let tracks=[];
 let current=-1,shuffle=true,repeat=false,restorePosition=0,bag=[],history=[];
 let giftPlayback=false,musicPlaybackRequested=false,trackLoadGeneration=0,trackAdvancePending=false;
 let hikariDanceAudio=null,hikariDancePrevious=null,hikariDanceTimer=0,hikariDanceBag=[],hikariDanceLastTrack='';
 let hikariDanceContext=null,hikariDanceSource=null,hikariDanceAnalyser=null,hikariDanceFrame=0;
 function stopHikariDanceMusic(resumeBackground=true,preservePrevious=false){
  if(hikariDanceTimer){clearTimeout(hikariDanceTimer);hikariDanceTimer=0}
  if(hikariDanceFrame){cancelAnimationFrame(hikariDanceFrame);hikariDanceFrame=0}
  try{hikariDanceSource?.disconnect()}catch(e){}hikariDanceSource=null;
  try{hikariDanceAnalyser?.disconnect()}catch(e){}hikariDanceAnalyser=null;
  if(hikariDanceContext){const context=hikariDanceContext;hikariDanceContext=null;try{context.close().catch(()=>{})}catch(e){}}
  try{window.HikariVRM?.setDanceAudio?.(0,0)}catch(e){}
  if(hikariDanceAudio){try{hikariDanceAudio.pause();hikariDanceAudio.removeAttribute('src');hikariDanceAudio.load()}catch(e){}hikariDanceAudio=null}
  const previous=hikariDancePrevious;if(!preservePrevious)hikariDancePrevious=null;
  if(resumeBackground&&previous&&previous.wasPlaying&&audio.src===previous.src&&audio.paused){
   try{audio.currentTime=previous.time||0;audio.play().catch(error=>console.warn('[Hikari Dance] Background music resume failed',error))}catch(e){}
  }
 }
 function connectHikariDanceAnalyser(player){
  const AudioContextClass=window.AudioContext||window.webkitAudioContext;
  if(!AudioContextClass)return false;
  let context;
  try{context=new AudioContextClass();hikariDanceContext=context}catch(error){return false}
  let attached=false;
  const attach=()=>{
   if(attached||context!==hikariDanceContext||player!==hikariDanceAudio||context.state!=='running')return;
   try{
    const source=context.createMediaElementSource(player),analyser=context.createAnalyser();
    analyser.fftSize=256;analyser.smoothingTimeConstant=.72;
    source.connect(analyser);analyser.connect(context.destination);
    hikariDanceSource=source;hikariDanceAnalyser=analyser;attached=true;
    const data=new Uint8Array(analyser.frequencyBinCount);let smoothed=0,lastBeat=0;
    const sample=now=>{
     if(player!==hikariDanceAudio||context!==hikariDanceContext||!hikariDanceAnalyser)return;
     analyser.getByteFrequencyData(data);
     const end=Math.min(18,data.length);let sum=0;
     for(let i=2;i<end;i++)sum+=data[i];
     const raw=sum/Math.max(1,end-2)/255,previous=smoothed;
     smoothed=previous*.72+raw*.28;
     let beat=0;
     if(raw>.2&&raw>previous*1.35&&now-lastBeat>260){beat=Math.min(1,(raw-previous)*3.2);lastBeat=now}
     try{window.HikariVRM?.setDanceAudio?.(smoothed,beat)}catch(e){}
     hikariDanceFrame=requestAnimationFrame(sample);
    };
    sample(performance.now());
   }catch(error){console.warn('[Hikari Dance] Audio-reactive sync unavailable; choreography will use its default timing.',error)}
  };
  try{
   context.addEventListener?.('statechange',attach);
   const resumed=context.resume();
   if(resumed&&typeof resumed.then==='function')resumed.then(attach).catch(error=>console.warn('[Hikari Dance] Audio analysis could not start; normal playback remains available.',error));
   else attach();
  }catch(error){console.warn('[Hikari Dance] Audio analysis could not start; normal playback remains available.',error)}
  return true;
 }
 function pickHikariDanceTrack(){
  if(!tracks.length)return null;
  if(!hikariDanceBag.length){
   hikariDanceBag=tracks.map((_,index)=>index).filter(index=>tracks[index].name!==hikariDanceLastTrack);
   for(let i=hikariDanceBag.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[hikariDanceBag[i],hikariDanceBag[j]]=[hikariDanceBag[j],hikariDanceBag[i]]}
  }
  const index=hikariDanceBag.pop();
  if(index===undefined)return null;
  const track=tracks[index];hikariDanceLastTrack=track.name;return track;
 }
 window.BloodChaosHikariDanceMusic={
  start(duration=40000){
   if(!tracks.length)return false;
   stopHikariDanceMusic(false,true);
   const track=pickHikariDanceTrack();if(!track)return false;
   if(!hikariDancePrevious)hikariDancePrevious={src:audio.src,time:audio.currentTime||0,wasPlaying:!audio.paused};
   audio.pause();
   const player=new Audio();hikariDanceAudio=player;
   player.preload='auto';player.loop=true;player.volume=.68;
   player.src=new URL(track.url,document.baseURI).href;
   connectHikariDanceAnalyser(player);
   player.addEventListener('error',()=>{if(hikariDanceAudio!==player)return;console.warn('[Hikari Dance] Library track failed to play');stopHikariDanceMusic(true)},{once:true});
   const playback=player.play();
   if(playback&&typeof playback.catch==='function')playback.catch(error=>{if(hikariDanceAudio!==player)return;console.warn('[Hikari Dance] Autoplay was blocked',error);stopHikariDanceMusic(true)});
   const ms=Math.max(5000,Math.min(45000,Number(duration)||18000));
   hikariDanceTimer=setTimeout(()=>stopHikariDanceMusic(true),ms);
   return true;
  },
  stop(){stopHikariDanceMusic(true);return true},
  isPlaying(){return !!hikariDanceAudio&&!hikariDanceAudio.paused}
 };
 document.addEventListener('visibilitychange',()=>{if(document.hidden){window.HikariVRM?.stopDance?.();stopHikariDanceMusic(true)}else if(window.BloodChaosMusicOnForeground)window.BloodChaosMusicOnForeground()});
 const visualizer=$('bcMusicVisualizer');let visualizerContext=null,visualizerAnalyser=null,visualizerSource=null,visualizerFrame=0,visualizerData=null;
 const visualizerCanvas=visualizer&&visualizer.getContext?visualizer.getContext('2d'):null;
 function stopVisualizer(){if(visualizerFrame){cancelAnimationFrame(visualizerFrame);visualizerFrame=0}}
 function drawVisualizer(){
  if(!visualizerCanvas||!visualizer)return;
  const rect=visualizer.getBoundingClientRect(),width=Math.max(1,Math.floor(rect.width)),height=Math.max(1,Math.floor(rect.height)),dpr=Math.min(window.devicePixelRatio||1,2);
  if(visualizer.width!==Math.floor(width*dpr)||visualizer.height!==Math.floor(height*dpr)){visualizer.width=Math.floor(width*dpr);visualizer.height=Math.floor(height*dpr)}
  visualizerCanvas.setTransform(dpr,0,0,dpr,0,0);visualizerCanvas.clearRect(0,0,width,height);
  if(visualizerAnalyser&&visualizerData){visualizerAnalyser.getByteFrequencyData(visualizerData);const bars=48,gap=3,barWidth=Math.max(2,(width-gap*(bars-1))/bars),gradient=visualizerCanvas.createLinearGradient(0,height,0,0);gradient.addColorStop(0,'rgba(214,49,82,.35)');gradient.addColorStop(.55,'rgba(236,91,117,.85)');gradient.addColorStop(1,'rgba(255,215,174,.95)');visualizerCanvas.fillStyle=gradient;for(let i=0;i<bars;i++){const value=visualizerData[Math.floor(i*visualizerData.length/bars)]/255,barHeight=Math.max(2,value*height*.82);visualizerCanvas.fillRect(i*(barWidth+gap),height-barHeight,barWidth,barHeight)}}
  if(!audio.paused&&!document.hidden)visualizerFrame=requestAnimationFrame(drawVisualizer);else visualizerFrame=0;
 }
 function ensureVisualizer(){
  if(!visualizerCanvas)return;
  try{const AudioContextClass=window.AudioContext||window.webkitAudioContext;if(!AudioContextClass)return;if(!visualizerContext){visualizerContext=new AudioContextClass();visualizerAnalyser=visualizerContext.createAnalyser();visualizerAnalyser.fftSize=128;visualizerData=new Uint8Array(visualizerAnalyser.frequencyBinCount);visualizerSource=visualizerContext.createMediaElementSource(audio);visualizerSource.connect(visualizerAnalyser);visualizerAnalyser.connect(visualizerContext.destination)}if(visualizerContext.state==='suspended')visualizerContext.resume().catch(()=>{});if(!visualizerFrame)drawVisualizer()}catch(error){console.warn('[BLOODCHAOS Music] Visualizer unavailable',error)}
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stopVisualizer();else if(!audio.paused)ensureVisualizer()});
 window.addEventListener('resize',()=>{if(!audio.paused)ensureVisualizer()},{passive:true});
 const saved=key=>{try{return localStorage.getItem('bc_music_'+key)}catch(e){return null}};
 const persist=(key,value)=>{try{localStorage.setItem('bc_music_'+key,String(value))}catch(e){}};
 const fmt=n=>{if(!Number.isFinite(n)||n<0)n=0;return Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0')};
 function randomInitialIndex(){
  const previous=saved('lastTrackName');
  const pool=tracks.map((_,i)=>i).filter(i=>tracks[i].name!==previous);
  return pool[Math.floor(Math.random()*pool.length)]??0;
 }
 function refillBag(exclude){
  bag=tracks.map((_,i)=>i).filter(i=>i!==exclude);
  for(let i=bag.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[bag[i],bag[j]]=[bag[j],bag[i]]}
 }
 function pickNext(){
  if(!tracks.length)return -1;
  if(!shuffle)return (current+1)%tracks.length;
  if(!bag.length)refillBag(current);
  return bag.pop();
 }
 function render(){
  $('bcTrackCount').textContent=String(tracks.length);
  $('bcTrackTitle').textContent='СЛУЧАЙНЫЙ МИКС';
  $('bcTrackArtist').textContent='BLOODCHAOS · OFFLINE MIX';
  $('bcPlaylist').innerHTML='';
  $('bcShuffle').setAttribute('aria-pressed',String(shuffle));
  $('bcRepeat').setAttribute('aria-pressed',String(repeat));
 }
 window.BloodChaosMusicBackgroundActive=()=>musicPlaybackRequested;
 window.BloodChaosMusicOnForeground=()=>{
  if(!musicPlaybackRequested||giftPlayback)return false;
  if(audio.ended){trackAdvancePending=false;next();return true}
  if(trackAdvancePending||audio.paused){trackAdvancePending=false;const playback=audio.play();if(playback&&playback.catch)playback.catch(()=>{trackAdvancePending=true});return true}
  if(!document.hidden)ensureVisualizer();
  return true;
 };
 function loadCurrent(autoplay){
  const generation=++trackLoadGeneration;
  if(autoplay){musicPlaybackRequested=true;trackAdvancePending=true;if(!document.hidden)ensureVisualizer()}
  if(!tracks.length||current<0||current>=tracks.length)return;
  const t=tracks[current],oldName=saved('trackName');
  restorePosition=oldName===t.name?Number(saved('position'))||0:0;
  if(oldName!==t.name)persist('position','0');
  audio.pause();
  audio.src=new URL(t.url,document.baseURI).href;
  audio.load();
  $('bcTrackTitle').textContent='СЛУЧАЙНЫЙ МИКС';
  $('bcTrackArtist').textContent='BLOODCHAOS · OFFLINE MIX';
  persist('trackName','hidden-random-mix');persist('trackIndex',current);persist('lastTrackName',t.name);render();
  if(autoplay){
   const start=()=>{
    if(generation!==trackLoadGeneration||!musicPlaybackRequested||giftPlayback)return;
    const playback=audio.play();
    if(playback&&typeof playback.then==='function')playback.then(()=>{if(generation===trackLoadGeneration)trackAdvancePending=false}).catch(error=>{
     if(generation!==trackLoadGeneration||!musicPlaybackRequested)return;
     trackAdvancePending=true;
     $('bcTrackArtist').textContent=document.hidden?'ТРЕК ГОТОВ · ПРОДОЛЖУ ВОСПРОИЗВЕДЕНИЕ ПРИ ВОЗВРАТЕ':'НЕ УДАЛОСЬ ПЕРЕКЛЮЧИТЬ ТРЕК · ПОВТОРЯЮ…';
     if(!document.hidden&&error&&error.name!=='AbortError')musicPlaybackRequested=false;
    });
   };
   if(audio.readyState>=2)start();
   else audio.addEventListener('canplay',start,{once:true});
  }
 }
 function play(){
  musicPlaybackRequested=true;
  ensureVisualizer();
  if(current<0){current=Math.floor(Math.random()*tracks.length);refillBag(current);loadCurrent(false)}
  if(!audio.src)loadCurrent(false);
  audio.play().then(()=>{$('bcPlayTrack').textContent='Ⅱ';render()}).catch(()=>{musicPlaybackRequested=false;$('bcTrackArtist').textContent='Не удалось открыть аудио. Проверь файлы треков.'});
 }
 window.BloodChaosPlayDanceTrack=()=>{if(!tracks.length)return false;next();return true};
 function next(){
  if(!tracks.length)return;
  const picked=pickNext();if(picked<0)return;
  if(current>=0)history.push(current);
  current=picked;loadCurrent(true);
 }
 function prev(){
  if(audio.currentTime>3){audio.currentTime=0;return}
  if(history.length){current=history.pop();loadCurrent(true);return}
  next();
 }
 $('bcPlayTrack').addEventListener('click',()=>audio.paused?play():(musicPlaybackRequested=false,audio.pause(),$('bcPlayTrack').textContent='▶'));
 $('bcNextTrack').addEventListener('click',next);$('bcPrevTrack').addEventListener('click',prev);
 $('bcShuffle').addEventListener('click',()=>{shuffle=!shuffle;if(shuffle)refillBag(current);render()});
 $('bcRepeat').addEventListener('click',()=>{repeat=!repeat;audio.loop=repeat;render()});
 $('bcVolume').addEventListener('input',e=>audio.volume=Number(e.target.value)/100);audio.volume=.85;
 $('bcSeek').addEventListener('input',e=>{if(audio.duration)audio.currentTime=audio.duration*Number(e.target.value)/1000});
 audio.addEventListener('timeupdate',()=>{
  if(!audio.duration)return;
  $('bcSeek').value=String(Math.round(audio.currentTime/audio.duration*1000));
  $('bcTimeCurrent').textContent=fmt(audio.currentTime);persist('position',audio.currentTime);
 });
 audio.addEventListener('loadedmetadata',()=>{
  $('bcTimeDuration').textContent=fmt(audio.duration);
  if(restorePosition>0&&restorePosition<audio.duration)audio.currentTime=restorePosition;
  restorePosition=0;
 });
 audio.addEventListener('play',()=>{musicPlaybackRequested=true;$('bcPlayTrack').textContent='Ⅱ';ensureVisualizer();render()});
 audio.addEventListener('pause',()=>{$('bcPlayTrack').textContent='▶';persist('position',audio.currentTime);stopVisualizer()});
 audio.addEventListener('error',()=>{if(giftPlayback||!tracks.length)return;bag=bag.filter(i=>i!==current);next()});
 audio.addEventListener('ended',()=>{if(giftPlayback){giftPlayback=false;const prev=window.__bcGiftPrevious;if(prev){audio.pause();audio.src=prev.src;audio.load();audio.addEventListener('loadedmetadata',()=>{try{audio.currentTime=prev.time||0}catch(e){}audio.pause();audio.loop=repeat;$('bcTrackTitle').textContent='СЛУЧАЙНЫЙ МИКС';$('bcTrackArtist').textContent='BLOODCHAOS · OFFLINE MIX';$('bcPlayTrack').textContent='▶'},{once:true});window.__bcGiftPrevious=null}return}if(!repeat&&musicPlaybackRequested&&!trackAdvancePending){trackAdvancePending=true;window.setTimeout(()=>{if(musicPlaybackRequested&&!repeat&&audio.ended)next();else trackAdvancePending=false},0)}});
 window.BloodChaosPlayGiftTrack=async(name)=>{
  if(!name||typeof name!=='string')return false;
  for(let attempt=0;attempt<40&&!tracks.length;attempt++)await new Promise(resolve=>setTimeout(resolve,250));
  if(!tracks.length)return false;
  const prev={src:audio.src,time:audio.currentTime||0};window.__bcGiftPrevious=prev;giftPlayback=true;audio.pause();audio.loop=false;
  audio.src=window.BloodChaosMusicPack?window.BloodChaosMusicPack.trackUrl(name):new URL('music/tracks/'+encodeURIComponent(name),document.baseURI).href;audio.load();
  try{await audio.play();$('bcTrackTitle').textContent='ПОДАРОК СНЕГУРОЧКИ';$('bcTrackArtist').textContent='НОВОГОДНИЙ СЛУЧАЙНЫЙ ТРЕК';$('bcPlayTrack').textContent='Ⅱ';return true}
  catch(error){giftPlayback=false;window.__bcGiftPrevious=null;audio.src=prev.src;audio.load();return false}
 };
 const loadMusicTracks=async()=>{
  let files=null;
  if(window.BloodChaosMusicPack)files=await window.BloodChaosMusicPack.loadManifest();
  else{const response=await fetch(new URL('music/tracks/manifest.json',document.baseURI).href,{cache:'no-store'});if(!response.ok)throw new Error('HTTP '+response.status);files=await response.json()}
  const audioFiles=files.filter(name=>typeof name==='string'&&/\.(mp3|m4a)$/i.test(name));
  if(!audioFiles.length)throw new Error('В сборке нет MP3/M4A');
  const currentName=tracks[current]?.name||saved('lastTrackName')||'';
  const wasPlaying=!audio.paused;
  tracks=audioFiles.map((name,index)=>({id:index+1,name,url:window.BloodChaosMusicPack?window.BloodChaosMusicPack.trackUrl(name):'music/tracks/'+encodeURIComponent(name)}));
  const matchedIndex=tracks.findIndex(track=>track.name===currentName);
  current=matchedIndex>=0?matchedIndex:randomInitialIndex();
  history=[];refillBag(current);render();loadCurrent(wasPlaying);
  $('bcTrackArtist').textContent='BLOODCHAOS · '+tracks.length+' ТРЕКОВ ОФЛАЙН';
 };
 loadMusicTracks().catch(error=>{
  console.error('[BLOODCHAOS Music] library load failed',error);
  tracks=[];$('bcTrackCount').textContent='0';
  $('bcTrackArtist').textContent='Музыка не загрузилась: '+(error&&error.message||'ошибка файлов');
  $('bcPlaylist').innerHTML='<div class="bc-empty-library">♫<b>МУЗЫКА НЕ ЗАГРУЗИЛАСЬ</b><span>Проверь музыкальные файлы и повтори запуск.</span></div>';
 });
 window.addEventListener('bc:music-pack-updated',()=>{loadMusicTracks().catch(error=>console.warn('[BLOODCHAOS Music] Could not refresh the offline playlist',error))});
})();

/* BLOOD PET REBORN */
(()=>{
 'use strict';
 const $=id=>document.getElementById(id),STORE='bc_tank_pet_local_v1',PENDING='bc_pet_pending_v1',day=()=>new Date().toLocaleDateString('en-CA'),now=()=>Date.now();
 const defaults=()=>({level:1,xp:0,rations:25,bond:0,happiness:82,energy:100,energyAt:now(),plays:0,feeds:0,dances:0,tricks:0,skin:'frost',dailyGift:'',missionDate:day(),missionPlays:0,achievements:[],createdAt:now(),voiceEnabled:true,accessory:'none',secretEvents:0,secretAt:0,patrolAt:0,patrols:0,routineDate:day(),routineActions:[],routineClaimed:false,trainingDate:day(),trainingActive:false,trainingRound:0,trainingHits:0,trainingTarget:-1,trainingClaimed:false,expeditionDate:day(),expeditionActive:false,expeditionStep:0,expeditionScore:0,expeditionLog:[],expeditionClaimed:false,personality:'brave',memories:[],lastSeenAt:now()});
 const read=()=>{try{return Object.assign(defaults(),JSON.parse(localStorage.getItem(STORE)||'{}'))}catch(e){return defaults()}};
 let pet=read(),playCooldown=0,animationTimer=null;
 pet.voiceEnabled=pet.voiceEnabled!==false;pet.voiceAutofixV1=pet.voiceAutofixV1!==false;
 const clamp=n=>Math.max(0,Math.min(100,Math.round(Number(n)||0))),level=()=>Math.min(50,Math.max(1,Number(pet.level)||1));
 const stageIndex=()=>level()>=36?4:level()>=21?3:level()>=11?2:level()>=6?1:0;
 const stageNames=['ЗНАКОМСТВО · СТАДИЯ I','НАПАРНИЦА · СТАДИЯ II','РАЗВЕДЧИЦА · СТАДИЯ III','ХРАНИТЕЛЬНИЦА · СТАДИЯ IV','ЛЕГЕНДА · СТАДИЯ V'];
 const voiceLines={
 feed:['Ой, вкусняшка! Спасибо, командир. Ты знаешь, как поднять мне настроение!','М-м-м, вкусно! Теперь у меня море сил и идей!','За такую заботу я готова придумать тебе целое приключение!'],
 play:['Ха! Почти догнала! Давай ещё раунд!','Ура! Мне нравится проводить с тобой время!','Командир, это было лучшее развлечение за сегодня!'],
 dance:['Диджей, прибавь громкость! Хикари выходит на сцену!','Смотри на мои движения! Я репетировала, пока тебя не было!','Я не просто напарница — я целое шоу!'],
 win:['Победа! Запиши это в историю нашего экипажа!','Вот это результат! Мы с тобой отличная команда!','Ещё одна победа в копилку BLOODCHAOS!'],
 gift:['Сюрприз для командира! Ой, это мне подарок? Спасибо!','Подарок получен! Я даже башней от радости кручу!','Ух ты! Обещаю беречь этот подарок. Почти обещаю.'],
 secret:['Пс-с, командир! Я нашёл кое-что в ангаре. Забирай!','Тс-с! Только никому: у меня тут маленький секрет.','Кажется, сегодня удача на нашей стороне!'],
 idle:['Командир, ты где? Я уже придумала три новых занятия для нас.','Я тут навожу уют и слежу, чтобы в комнате всё было хорошо.','Если долго молчать, я начну рассказывать анекдоты. Предупреждаю!'],
 trick:['Та-дам! Это мой фирменный финт. Ну как, впечатляет?','Фокус-покус! Всё получилось с первой попытки. Почти!','Видел? Это мой фирменный трюк. Могу повторить!'],
 evolve:['Новый образ! Чувствую себя ещё увереннее и красивее!','Ого, я стала сильнее! Теперь нам по плечу новые истории!','Новый этап открыт! Командир, ну как тебе мой прогресс?']
 };
 const personalityProfiles={
  brave:{name:'БОЕВОЙ',events:[
   {move:'pet-idle-look',line:'Командир, проверяю сектор. В нашем ангаре всё должно быть под контролем.'},
   {move:'pet-idle-drive',line:'Проверила нашу комнату. Всё спокойно, можно отдыхать!'},
   {move:'pet-idle-curious',line:'Кажется, я услышала интересную новость. Уже хочу узнать подробности!'}
  ]},
  playful:{name:'ВЕСЁЛЫЙ',events:[
   {move:'pet-idle-curious',line:'Командир, а если я покажу тебе новый танцевальный жест? Красиво же!'},
   {move:'pet-dance-bounce',line:'Тихо стоять? Не сегодня! Устроим маленькое шоу!'},
   {move:'pet-idle-drive',line:'Я объехал ангар кругом. Почти рекорд скорости!'}
  ]},
  calm:{name:'СПОКОЙНЫЙ',events:[
   {move:'pet-idle-breathe',line:'В ангаре спокойно. Хороший момент немного передохнуть, командир.'},
   {move:'pet-idle-look',line:'Я рядом, командир. Не торопись, я подожду.'},
   {move:'pet-idle-curious',line:'Смотрю на огни ангара. Здесь уютно, когда экипаж вместе.'}
  ]}
 };
 if(!personalityProfiles[pet.personality])pet.personality='brave';
 const addMemory=message=>{if(!Array.isArray(pet.memories))pet.memories=[];pet.memories.unshift({text:String(message).slice(0,150),at:now()});pet.memories=pet.memories.slice(0,6);save()};
 const paintPersonality=()=>{document.querySelectorAll('[data-pet-personality]').forEach(b=>b.classList.toggle('active',b.dataset.petPersonality===pet.personality));const m=$('petMemoryText'),s=$('petAutonomyStatus');if(m)m.textContent=pet.memories?.[0]?.text||'Мы только начинаем нашу историю, командир.';if(s)s.textContent='Характер: '+personalityProfiles[pet.personality].name+' · самостоятельных реакций: '+(Number(pet.autonomousCount)||0)};
 const choosePersonality=id=>{if(!personalityProfiles[id]||pet.personality===id)return;pet.personality=id;const line='Характер изменён. Теперь я '+personalityProfiles[id].name.toLowerCase()+'. Постараюсь тебя не подвести!';addMemory('Ты выбрал мне характер: '+personalityProfiles[id].name+'.');say(line);animate('pet-idle-curious',null,2600);render()};
  const pick=a=>a[Math.floor(Math.random()*a.length)];
  const speakBrowserFallback=text=>{try{if(!('speechSynthesis'in window)||typeof SpeechSynthesisUtterance==='undefined')return;window.speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(String(text));u.lang='ru-RU';u.rate=.92;u.pitch=1.08;u.volume=1;const voices=window.speechSynthesis.getVoices();const voice=voices.find(v=>/^ru(-|$)/i.test(v.lang)&&/female|жен/i.test(v.name))||voices.find(v=>/^ru(-|$)/i.test(v.lang));if(voice)u.voice=voice;window.speechSynthesis.speak(u)}catch(e){}};
  const say=(t,speak=true)=>{const el=$('petSpeech');if(el)el.textContent=t;if(!speak||!pet.voiceEnabled)return;try{if(window.HikariVoice&&window.HikariVoice.speak(String(t),el))return}catch(e){}let native=false,baseline=0;try{if(window.BloodChaos&&typeof window.BloodChaos.speak==='function'){baseline=Number(window.BloodChaos.petSpeechLastStartedAt&&window.BloodChaos.petSpeechLastStartedAt())||0;window.BloodChaos.speak(String(t));native=true}}catch(e){}if(!native){try{if(typeof window.BloodPetSpeak==='function'){window.BloodPetSpeak(String(t));native=true}}catch(e){}}window.setTimeout(()=>{if(!native){speakBrowserFallback(t);return}try{const started=Number(window.BloodChaos&&window.BloodChaos.petSpeechLastStartedAt&&window.BloodChaos.petSpeechLastStartedAt())||0;const status=window.BloodChaos&&window.BloodChaos.petSpeechStatus?window.BloodChaos.petSpeechStatus():'';if(started<=baseline||['engine_init_failed','russian_voice_missing','engine_start_error','init_error','speak_error'].includes(status))speakBrowserFallback(t)}catch(e){speakBrowserFallback(t)}},1800)};
  // Wardrobe previews deliberately use Hikari's HeyGen voice only; never fall back to Android TTS.
  const speakHikariOwnVoice=(text)=>{const line=String(text||'').trim();const el=$('petSpeech');if(el)el.textContent=line;if(!line||!pet.voiceEnabled)return false;try{if(window.HikariVoice&&typeof window.HikariVoice.speakDynamic==='function'){window.HikariVoice.speakDynamic(line,el,'happy').catch(error=>console.warn('[Hikari] Outfit voice preview unavailable:',error));return true}}catch(error){console.warn('[Hikari] Outfit voice preview unavailable:',error)}return false};
 const localPetKeys=['voiceEnabled','voiceAutofixV1','personality'];
 const save=()=>{try{const local={};localPetKeys.forEach(k=>{if(pet[k]!==undefined)local[k]=pet[k]});localStorage.setItem(STORE,JSON.stringify(local));return true}catch(e){say('Не удалось сохранить настройки питомца.',false);return false}};
 let petServerReady=false,petServerBusy=false,petServerUserId=null,petReloadRequested=false,petServerError=null;
 const petServerKeys=['skin','accessory'];
 const resetHikariAppearanceState=()=>{const reset=defaults();for(const key of Object.keys(reset)){if(!['voiceEnabled','voiceAutofixV1','personality'].includes(key))pet[key]=reset[key]}window.BloodChaosPetState={skin:pet.skin,accessory:pet.accessory}};
 window.BloodChaosPetState={skin:pet.skin,accessory:pet.accessory};
 const petUuid=()=>window.crypto&&typeof window.crypto.randomUUID==='function'?window.crypto.randomUUID():'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=Math.random()*16|0;return(c==='x'?r:(r&3|8)).toString(16)});
 function applyPetServerState(state){if(!state||typeof state!=='object')return;petServerKeys.forEach(k=>{if(Object.prototype.hasOwnProperty.call(state,k))pet[k]=state[k]});window.BloodChaosPetState={skin:pet.skin,accessory:pet.accessory};}
 const OFFLINE_PET_STATE='bc_tank_pet_offline_v1',OFFLINE_PET_QUEUE='bc_tank_pet_offline_queue_v1';
 function withPetTimeout(promise,ms){let timer;return Promise.race([Promise.resolve(promise),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Сервер Хикари не ответил за 12 секунд.')),ms)})]).finally(()=>clearTimeout(timer))}
 function readOfflinePetQueue(){try{const q=JSON.parse(localStorage.getItem(OFFLINE_PET_QUEUE)||'[]');return Array.isArray(q)?q.filter(x=>x&&x.userId&&x.action&&x.requestId):[]}catch(e){return[]}}
 function writeOfflinePetQueue(q){try{localStorage.setItem(OFFLINE_PET_QUEUE,JSON.stringify(q))}catch(e){}}
 function saveOfflinePetSnapshot(uid){try{const state={};petServerKeys.forEach(k=>{if(pet[k]!==undefined)state[k]=pet[k]});localStorage.setItem(OFFLINE_PET_STATE,JSON.stringify({userId:uid||'guest',state}))}catch(e){}}
 function restoreOfflineSnapshot(uid){try{const saved=JSON.parse(localStorage.getItem(OFFLINE_PET_STATE)||'null');if(!saved||saved.userId!==(uid||'guest')||!saved.state)return false;applyPetServerState(saved.state);return true}catch(e){return false}}
 function offlinePetAction(action,payload,uid,requestId){
  const userId=uid||'guest',time=now(),routineActions=['feed','play','dance','sing','trick'];
  let xpGain=0,rationsGain=0,bondGain=0,happinessGain=0,energyGain=0,energyCost=0;
  if(action==='feed'){if(Number(pet.rations)<10){say('Пайков пока мало. Нужно хотя бы 10.',false);return null}pet.rations-=10;happinessGain=10;energyGain=4;bondGain=1;}
  else if(action==='play'){happinessGain=10;energyCost=5;bondGain=2;;pet.plays=(Number(pet.plays)||0)+1}
  else if(action==='dance'){happinessGain=12;energyCost=7;bondGain=2;;pet.dances=(Number(pet.dances)||0)+1}
  else if(action==='sing'){happinessGain=8;energyCost=2;bondGain=1;}
  else if(action==='trick'){happinessGain=7;energyCost=4;bondGain=1;;pet.tricks=(Number(pet.tricks)||0)+1}
  else if(action==='gift'){if(pet.dailyGift===day()){say('Сегодня подарок уже получен. Загляни завтра!',false);return null}pet.dailyGift=day();rationsGain=12;happinessGain=3;}
  else if(action==='patrol'){if(time-(Number(pet.patrolAt)||0)<7200000){say('Патруль пока на перезарядке.',false);return null}if(Number(pet.energy)<12){say('Для патруля нужно хотя бы 12 энергии.',false);return null}pet.patrolAt=time;pet.patrols=(Number(pet.patrols)||0)+1;energyCost=12;bondGain=2;}
  else if(action==='cosmetic_update'){if(Object.prototype.hasOwnProperty.call(payload,'skin'))pet.skin=payload.skin;if(Object.prototype.hasOwnProperty.call(payload,'accessory'))pet.accessory=payload.accessory}
  else if(action==='secret_event'){happinessGain=4;bondGain=1;;pet.secretEvents=(Number(pet.secretEvents)||0)+1;pet.secretAt=time}
  else return null;
  pet.happiness=clamp(Number(pet.happiness)+happinessGain);pet.energy=clamp(Number(pet.energy)+energyGain-energyCost);pet.bond=clamp(Number(pet.bond)+bondGain);pet.rations=Math.max(0,(Number(pet.rations)||0)+rationsGain);pet.energyAt=time;
  // Legacy companion XP is frozen in offline mode too.
  let routineReward=false;
  if(routineActions.includes(action)){
   if(pet.routineDate!==day()){pet.routineDate=day();pet.routineActions=[];pet.routineClaimed=false}
   if(!Array.isArray(pet.routineActions))pet.routineActions=[];
   if(!pet.routineActions.includes(action))pet.routineActions.push(action);
   if(pet.routineActions.length>=3&&!pet.routineClaimed){pet.routineClaimed=true;/* legacy XP reward retired */pet.rations+=10;pet.bond=clamp(Number(pet.bond)+3);routineReward=true;}
  }
  window.BloodChaosPetState={skin:pet.skin,accessory:pet.accessory};
  const result={xpGain,rationsGain,bondGain,happinessGain,routineReward,offline:true};
  if(userId!=='guest'){const queue=readOfflinePetQueue();if(!queue.some(x=>x.requestId===requestId))queue.push({userId,action,payload:payload||{},requestId});writeOfflinePetQueue(queue)}
  saveOfflinePetSnapshot(userId);petServerError='Офлайн-режим: действие сохранено на устройстве и будет синхронизировано при восстановлении связи.';
  window.dispatchEvent(new CustomEvent('bc:pet-action-complete',{detail:{action,offline:true}}));render();
  return {state:{level:pet.level,xp:pet.xp,rations:pet.rations,bond:pet.bond,happiness:pet.happiness,energy:pet.energy,skin:pet.skin,accessory:pet.accessory},result,offline:true};
 }
 async function petRpc(action,payload,requestId,expectedUserId){if(!window.BloodChaosPetAPI||typeof window.BloodChaosPetAPI.action!=='function')throw new Error('Сервер внешнего вида Хикари ещё не подключён.');const response=await withPetTimeout(window.BloodChaosPetAPI.action(action,payload||{},requestId),12000);if(response&&response.error){const error=new Error(response.error.message||'Ошибка сохранения внешнего вида Хикари.');error.code=response.error.code||null;throw error;}if(!response||!response.data||!response.data.state)throw new Error('Сервер вернул неполный внешний вид Хикари.');if(expectedUserId&&(!window.BloodChaosAuth||window.BloodChaosAuth.userId!==expectedUserId))throw new Error('Аккаунт изменился во время синхронизации.');applyPetServerState(response.data.state);return response.data;}
 function legacyPetStateForUser(uid){
  const legacyKey='bc_tank_pet_v1';let legacy=null,current=null;
  try{legacy=JSON.parse(localStorage.getItem(legacyKey)||'null')}catch(e){}
  try{current=JSON.parse(localStorage.getItem(STORE)||'null')}catch(e){}
  if(legacy&&legacy._bcLegacyOwnerId&&legacy._bcLegacyOwnerId!==uid)return null;
  const source=Object.assign({},legacy&&typeof legacy==='object'?legacy:{},current&&typeof current==='object'?current:{});
  const state={};petServerKeys.forEach(k=>{if(Object.prototype.hasOwnProperty.call(source,k))state[k]=source[k]});
  const baseline=defaults();
  const meaningful=['level','xp','rations','bond','happiness','energy','plays','feeds','dances','tricks','secretEvents','patrols'];
  const hasProgress=meaningful.some(k=>state[k]!==undefined&&Number(state[k])!==Number(baseline[k]))||
    (state.skin&&state.skin!=='standard')||(state.accessory&&state.accessory!=='none')||
    (Array.isArray(state.achievements)&&state.achievements.length>0)||
    (Array.isArray(state.routineActions)&&state.routineActions.length>0)||state.routineClaimed===true||state.trainingClaimed===true||state.expeditionClaimed===true||state.dailyGift===day();
  if(!hasProgress)return null;
  try{const archived=Object.assign({},legacy&&typeof legacy==='object'?legacy:{},state,{_bcLegacyOwnerId:uid});localStorage.setItem(legacyKey,JSON.stringify(archived))}catch(e){}
  return state;
 }
 let petLegacyImportSkippedUserId=null;
 let petLastLoadStartedAt=0;
 let petQueueSyncBusy=false;
 async function flushOfflinePetQueue(uid){
  if(petQueueSyncBusy||!uid||!petServerReady||petServerUserId!==uid)return;
  const batch=readOfflinePetQueue().filter(x=>x.userId===uid).slice(0,3);
  if(!batch.length)return;
  petQueueSyncBusy=true;
  try{
   for(const entry of batch){
    const stillQueued=readOfflinePetQueue().some(x=>x.requestId===entry.requestId&&x.userId===uid);
    if(!stillQueued||!petServerReady||petServerUserId!==uid)continue;
    try{
     await petRpc(entry.action,entry.payload,entry.requestId,uid);
     writeOfflinePetQueue(readOfflinePetQueue().filter(x=>x.requestId!==entry.requestId));
    }catch(syncError){console.warn('[Hikari] Offline action remains queued for retry:',syncError);break}
   }
   const remaining=readOfflinePetQueue().some(x=>x.userId===uid);
   if(!remaining&&petServerReady&&petServerUserId===uid){
    try{
     const latest=await petRpc('load',{},petUuid(),uid);
     if(latest&&latest.state)applyPetServerState(latest.state);
     const saved=JSON.parse(localStorage.getItem(OFFLINE_PET_STATE)||'null');
     if(saved&&saved.userId===uid)localStorage.removeItem(OFFLINE_PET_STATE);
     render();
    }catch(refreshError){console.warn('[Hikari] Server refresh after queue sync failed:',refreshError)}
   }
  }finally{petQueueSyncBusy=false}
 }
 async function loadPetServer(){if(petServerBusy)return;const authenticated=!!(window.BloodChaosAuth&&window.BloodChaosAuth.isAuthenticated),uid=window.BloodChaosAuth&&window.BloodChaosAuth.userId;if(!authenticated||!uid){petServerReady=false;petServerUserId=null;petServerError='Войди в аккаунт, чтобы сохранять внешний вид Хикари.';render();return}const elapsed=now()-petLastLoadStartedAt;if(elapsed<350){if(petServerReady&&petServerUserId===uid)return;await new Promise(resolve=>setTimeout(resolve,350-elapsed));if(petServerBusy){petReloadRequested=true;return}}petLastLoadStartedAt=now();petServerBusy=true;petServerReady=false;petServerError=null;render();try{const queued=readOfflinePetQueue();writeOfflinePetQueue(queued.filter(entry=>entry.userId!==uid||entry.action==='cosmetic_update'));let pending=null;try{pending=JSON.parse(localStorage.getItem(PENDING)||'null')}catch(e){}if(pending&&pending.userId===uid&&pending.action&&pending.requestId){if(pending.action==='cosmetic_update'){try{await petRpc(pending.action,pending.payload,pending.requestId,uid);localStorage.removeItem(PENDING)}catch(retryError){if(retryError.code){localStorage.removeItem(PENDING)}else throw retryError}}else{localStorage.removeItem(PENDING)}}else if(pending&&pending.userId!==uid){localStorage.removeItem(PENDING)}let loaded=await petRpc('load',{},petUuid(),uid);
  // Do not replay queued actions while the pet UI is locked. The queue is
  // synchronized separately after the initial server snapshot unlocks controls.

  if(petLegacyImportSkippedUserId!==uid&&window.BloodChaosPetAPI&&typeof window.BloodChaosPetAPI.importLegacy==='function'){
   const legacy=legacyPetStateForUser(uid);
   if(legacy){try{
    const imported=await withPetTimeout(window.BloodChaosPetAPI.importLegacy(legacy),12000);
    if(imported&&imported.error)throw imported.error;
    if(imported&&imported.data&&imported.data.imported===true){petLegacyImportSkippedUserId=uid;loaded=await petRpc('load',{},petUuid(),uid);say('Старый внешний вид Хикари перенесён на сервер.',false)}
    else if(imported&&imported.data&&imported.data.reason==='server_progress_exists'){petLegacyImportSkippedUserId=uid;say('Старый внешний вид Хикари оставлен в резерве: на сервере уже есть свой образ.',false)}
    else if(imported&&imported.data&&imported.data.reason==='already_imported'){petLegacyImportSkippedUserId=uid;loaded=await petRpc('load',{},petUuid(),uid)}
   }catch(importError){say('Старый образ Хикари оставлен в резерве. Перенос повторится после восстановления связи.',false)}}
  }
  petServerUserId=uid;petServerReady=true;petServerError=null;pet.lastSeenAt=now();save();if(loaded&&loaded.state)applyPetServerState(loaded.state)}catch(e){restoreOfflineSnapshot(uid);petServerReady=false;petServerError=e.message||'Не удалось загрузить внешний вид Хикари.';say('Не удалось загрузить внешний вид Хикари: '+e.message,false)}finally{petServerBusy=false;render();if(petReloadRequested){petReloadRequested=false;loadPetServer()}else if(petServerReady&&petServerUserId===uid){setTimeout(()=>flushOfflinePetQueue(uid),0)}}}
 window.BloodChaosSnowballReward=async()=>{try{if(!client)throw new Error('Сервер недоступен.');const {data,error}=await client.rpc('bc_snowball_reward_action');if(error)throw error;window.dispatchEvent(new Event('bc:coins-updated'));return {ok:true,result:data||{}}}catch(e){return {ok:false,error:e.message||'Награда пока недоступна. Проверь подключение и попробуй позже.'}}};
 async function petAction(action,payload={}){
  if(action!=='cosmetic_update'){say('Старые действия питомца отключены. Хикари остаётся помощником.',false);return null}
  if(petServerBusy){say('Подожди завершения синхронизации Хикари.',false);return null}
  const authenticated=!!(window.BloodChaosAuth&&window.BloodChaosAuth.isAuthenticated),uid=authenticated?String(window.BloodChaosAuth.userId||''):'guest';
  if(!petServerReady&&authenticated&&(!petServerError||now()-petLastLoadStartedAt>30000))await loadPetServer();
  if(!petServerReady)return offlinePetAction(action,payload,uid,petUuid());
  if(readOfflinePetQueue().some(x=>x.userId===uid))return offlinePetAction(action,payload,uid,petUuid());
  if(!authenticated||!uid||uid!==petServerUserId){petServerReady=false;render();return offlinePetAction(action,payload,uid||'guest',petUuid())}
  const requestId=petUuid(),pending={userId:uid,action,payload,requestId};let reloadAfter=false;
  petServerBusy=true;
  try{
   localStorage.setItem(PENDING,JSON.stringify(pending));render();
   const data=await petRpc(action,payload,requestId,uid);
   localStorage.removeItem(PENDING);
   window.dispatchEvent(new CustomEvent('bc:pet-action-complete',{detail:{action}}));
   return data;
  }catch(e){
   const failureText=(String(e.code||'')+' '+String(e.message||'')).toLowerCase();
   const businessRejected=!!e.code&&/(insufficient|not[_ -]?enough|already|daily|cooldown|energy|rations|пайк|энерг|уже|сегодня|перезаряд|уровень|недостат)/i.test(failureText);
   if(businessRejected){localStorage.removeItem(PENDING);reloadAfter=true;petServerError=e.message||'Действие отклонено сервером.';say('Не удалось выполнить действие: '+petServerError,false);return null}
   petServerReady=false;localStorage.removeItem(PENDING);petServerError=e.message||'Ошибка синхронизации.';
   say('Связь с сервером временно потеряна. Сохраняю действие локально.',false);
   return offlinePetAction(action,payload,uid,requestId);
  }finally{
   petServerBusy=false;render();
   if(reloadAfter||petReloadRequested){petReloadRequested=false;loadPetServer()}
  }
 }
 window.addEventListener('bc:auth-state',e=>{if(e.detail&&e.detail.authenticated){if(e.detail.userId!==petServerUserId){resetHikariAppearanceState();const uid=e.detail.userId;restoreOfflineSnapshot(uid);const task=(async()=>{await loadPetServer();const legacy=legacyPetStateForUser(uid);return !legacy||petLegacyImportSkippedUserId===uid})().catch(()=>false);e.detail.waitUntil?.(task)}}else{
  petServerReady=false;petServerBusy=false;petServerUserId=null;petServerError=null;
  // Switching to guest must restore the guest's own local companion snapshot,
  // never leave the last authenticated commander state in memory.
  resetHikariAppearanceState();
  restoreOfflineSnapshot('guest');
  render();
 }});
 window.addEventListener('focus',()=>{if(window.BloodChaosAuth&&window.BloodChaosAuth.isAuthenticated)loadPetServer()});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&window.BloodChaosAuth&&window.BloodChaosAuth.isAuthenticated)loadPetServer()});
 const stage=()=>stageNames[stageIndex()];
 function animate(kind,message,duration=2600){const w=$('petTankWrap');if(!w)return;w.classList.remove('pet-playing','pet-dancing','pet-dance-spin','pet-dance-bounce','pet-dance-sway','pet-dance-turret','pet-dance-wave','pet-dance-step','pet-dance-twirl','pet-fly-loop','pet-tricking','pet-levelup','pet-speaking','pet-idle-look','pet-idle-breathe','pet-idle-curious','pet-idle-drive');void w.offsetWidth;w.classList.add(kind);if(animationTimer)clearTimeout(animationTimer);animationTimer=setTimeout(()=>w.classList.remove(kind),duration);if(message)say(message)}
 const skinUnlocks={standard:1,carbon:1,frost:1,inferno:1,royal:1},accessoryUnlocks={none:1,crown:1,glasses:1,armor:1,santa:1},accessoryIcons={none:'',crown:'',glasses:'',armor:'',santa:''};
 function paintTraining(){const prompt=$('petTrainingPrompt'),status=$('petTrainingStatus'),start=$('petTrainingStart');if(!prompt||!status||!start)return;const targets=document.querySelectorAll('#petTrainingTargets [data-target]');targets.forEach(b=>b.disabled=petServerBusy||!pet.trainingActive);if(pet.trainingActive){prompt.textContent='ВЫСТРЕЛ '+(pet.trainingRound+1)+' ИЗ 3 · ВЫБЕРИ МИШЕНЬ';status.textContent='ПОПАДАНИЙ: '+pet.trainingHits+' / 3';start.disabled=true;start.textContent='ТРЕНИРОВКА ИДЁТ'}else if(pet.trainingClaimed){prompt.textContent='ДНЕВНАЯ ТРЕНИРОВКА ЗАВЕРШЕНА. Возвращайся завтра за новым испытанием.';status.textContent='РЕЗУЛЬТАТ: '+pet.trainingHits+' / 3';start.disabled=true;start.textContent='УЖЕ ВЫПОЛНЕНО'}else{prompt.textContent='Три выстрела. Попади по правильной мишени и получи награды.';status.textContent='ЕЩЁ НЕ ПРОХОДИЛИ СЕГОДНЯ';start.disabled=petServerBusy;start.textContent='НАЧАТЬ ТРЕНИРОВКУ'}}
 async function startTraining(){if(pet.trainingClaimed||pet.trainingActive)return;const data=await petAction('training_start');if(!data)return;say('Полигон активирован! Три выстрела. Не промахнись, командир!');paintTraining()}

 function syncExpedition(){if(!Array.isArray(pet.expeditionLog))pet.expeditionLog=[]}
 const expeditionPhases=['ПОДХОД К ЦЕЛИ','РАЗВЕДКА ОБЪЕКТА','ВОЗВРАЩЕНИЕ В АНГАР'];
 const expeditionChoices=[{id:'stealth',name:'ТИХО',icon:'◈',hint:'Скрытный манёвр'},{id:'scout',name:'РАЗВЕДКА',icon:'⌖',hint:'Сканирование сектора'},{id:'rush',name:'РЫВОК',icon:'➤',hint:'Быстрый прорыв'}];
 function paintExpedition(){syncExpedition();const box=$('petExpedition'),title=$('petExpeditionTitle'),desc=$('petExpeditionDesc'),status=$('petExpeditionStatus'),actions=$('petExpeditionChoices'),log=$('petExpeditionLog'),start=$('petExpeditionStart');if(!box||!title||!desc||!status||!actions||!log||!start)return;
  if(pet.expeditionActive){title.textContent=expeditionPhases[pet.expeditionStep]||'ОПЕРАЦИЯ';desc.textContent='Этап '+(pet.expeditionStep+1)+' / 3 · выбери тактику. Каждое решение меняет результат операции.';status.textContent='РЕЗУЛЬТАТ ОПЕРАЦИИ: '+pet.expeditionScore+' ОЧК.';actions.innerHTML=expeditionChoices.map(c=>'<button type="button" data-expedition="'+c.id+'" '+(petServerBusy?'disabled':'')+'><b>'+c.icon+'</b><strong>'+c.name+'</strong><small>'+c.hint+'</small></button>').join('');actions.classList.remove('hidden');start.classList.add('hidden');
  }else if(pet.expeditionClaimed){title.textContent='ОПЕРАЦИЯ ЗАВЕРШЕНА';desc.textContent='Сегодняшний выезд завершён. Завтра питомец получит новое задание.';status.textContent='ИТОГ: '+pet.expeditionScore+' ОЧК. · НАГРАДА ПОЛУЧЕНА';actions.innerHTML='';actions.classList.add('hidden');start.classList.remove('hidden');start.disabled=true;start.textContent='ВОЗВРАЩАЙСЯ ЗАВТРА';
  }else{title.textContent='СЕКТОР «КРАСНЫЙ РУБЕЖ»';desc.textContent='Три этапа тактической операции. Потрать 12 энергии, принимай решения и забери награду за возвращение.';status.textContent='ГОТОВ К ВЫЕЗДУ · 3 ЭТАПА';actions.innerHTML='';actions.classList.add('hidden');start.classList.remove('hidden');start.disabled=petServerBusy||pet.energy<12;start.textContent=pet.energy<12?'НУЖНО 12 ЭНЕРГИИ':'НАЧАТЬ ОПЕРАЦИЮ'}
  log.innerHTML=pet.expeditionLog.length?pet.expeditionLog.map((x,i)=>{const choice=expeditionChoices.find(c=>c.id===x.choice);const result=Number(x.points)===2?'чистый успех':Number(x.points)===1?'частичный успех':'сложный участок';return '<div><i>'+(i+1)+'</i><span>'+expeditionPhases[Math.max(0,Number(x.step)-1)]+': '+(choice?choice.name:'МАНЁВР')+' — '+result+'.</span></div>'}).join(''):'<div class="pet-expedition-empty">Журнал операции появится после первого решения.</div>';
 }
 async function startExpedition(){if(pet.expeditionClaimed||pet.expeditionActive)return;const data=await petAction('expedition_start');if(!data)return;addMemory('Мы выдвинулись на тактическую операцию «Красный рубеж».');say('Операция началась! Командир, выбирай тактику. Я доверяю твоим решениям.');animate('pet-idle-drive',null,2200);paintExpedition();render()}
 async function chooseExpedition(id){if(!pet.expeditionActive)return;const choice=expeditionChoices.find(x=>x.id===id);if(!choice)return;const data=await petAction('expedition_choose',{choice:id});if(!data)return;const entry=pet.expeditionLog[pet.expeditionLog.length-1],points=Number(entry&&entry.points)||0,result=points===2?'чистый успех':points===1?'частичный успех':'сложный участок',line=expeditionPhases[Math.max(0,Number(entry&&entry.step)-1)]+': '+choice.name+' — '+result+'.';addMemory(line);if(data.result&&data.result.expeditionFinished){const ending='Операция завершена: '+pet.expeditionScore+'/6 очков. Награда: +'+(data.result.rationsGain||0)+' пайков, +'+(data.result.bondGain||0)+' связи.';addMemory(ending);say(ending);animate(pet.expeditionScore>=5?'pet-levelup':'pet-tricking',null,2600)}else say(points===2?'Отличное решение, командир! Продолжаем.':points===1?'Неплохо. Ситуация под контролем.':'Нас заметили. Меняем план на следующем этапе.');paintExpedition();render()}

 async function shootTrainingTarget(index){if(!pet.trainingActive||index<0||index>2)return;const data=await petAction('training_shoot',{target:index});if(!data)return;const hit=!!(data.result&&data.result.trainingHit);if(hit)say('Точное попадание! Отличный выстрел.',false);else say('Мимо! Соберись, следующий выстрел.',false);if(data.result&&data.result.trainingFinished){const hits=pet.trainingHits,rations=data.result.rationsGain||0;if(hits===3)say('ИДЕАЛЬНАЯ СЕРИЯ! 3 из 3. Награда: +'+rations+' пайков и +6 связи!');else say('Полигон завершён: '+hits+'/3. Награда: +'+rations+' пайков. Завтра попробуем лучше!')}paintTraining();render()}
 function render(){
  const voiceToggle=$('petVoiceToggle');
  if(voiceToggle){voiceToggle.textContent=pet.voiceEnabled?'ГОЛОС: ВКЛ':'ГОЛОС: ВЫКЛ';voiceToggle.setAttribute('aria-pressed',String(!!pet.voiceEnabled));}
  const connection=$('petConnectionStatus'),hint=$('petConnectionHint'),dot=$('petConnectionDot'),retry=$('petSyncRetry');
  const authenticated=!!(window.BloodChaosAuth&&window.BloodChaosAuth.isAuthenticated);
  if(connection){
   connection.textContent=petServerBusy?'СИНХРОНИЗАЦИЯ ОБРАЗА':petServerReady?'ХИКАРИ СОХРАНЯЕТСЯ В ОБЛАКЕ':authenticated?'НЕТ СВЯЗИ С СЕРВЕРОМ':'ВОЙДИ В АККАУНТ';
   if(hint)hint.textContent=petServerBusy?'Подожди завершения запроса. Награды не будут отправлены повторно.':petServerReady?'Наряды и аксессуары привязаны к твоему аккаунту.':petServerError||(!authenticated?'Войди в аккаунт BLOODCHAOS, чтобы включить действия и облачное сохранение.':'Проверь соединение и нажми повторную синхронизацию.');
   if(dot)dot.className='pet-connection-dot '+(petServerReady?'online':petServerError?'error':'');
   if(retry)retry.disabled=petServerBusy||!authenticated;
  }
  const lv=level(),h=clamp(pet.happiness),e=clamp(pet.energy),bond=clamp(pet.bond%101);
  const petLevelEl=$('petLevel'),petStageEl=$('petStageName');if(petLevelEl)petLevelEl.textContent=lv;if(petStageEl)petStageEl.textContent=stage();
  const happinessEl=$('petHappiness'),happinessBar=$('petHappinessBar'),energyEl=$('petEnergy'),energyBar=$('petEnergyBar'),bondEl=$('petBond'),bondBar=$('petBondBar');if(happinessEl)happinessEl.textContent=h+'%';if(happinessBar)happinessBar.style.width=h+'%';if(energyEl)energyEl.textContent=e+'%';if(energyBar)energyBar.style.width=e+'%';if(bondEl)bondEl.textContent=pet.bond;if(bondBar)bondBar.style.width=bond+'%';
  const petRationsEl=$('petRations'),petPlayCountEl=$('petPlayCount'),petHomeLevelEl=$('petHomeLevel');if(petRationsEl)petRationsEl.textContent=pet.rations;if(petPlayCountEl)petPlayCountEl.textContent=pet.plays;if(petHomeLevelEl)petHomeLevelEl.textContent=lv;
  $('petHomeStatus').textContent='Хикари готова подсказать следующий шаг и помочь с заданиями.';
  $('petMood').textContent='НАСТРОЕНИЕ: '+(h>=75?'БОЕВОЕ':h>=45?'ДОВОЛЬНОЕ':'ХОЧЕТ ВНИМАНИЯ');paintPersonality();
  const giftClaimed=!!pet.dailyGift;const giftStatus=$('petGiftStatus'),giftButton=$('petDailyGift');if(giftStatus)giftStatus.textContent=giftClaimed?'ПОЛУЧЕН':'ДОСТУПЕН';if(giftButton)giftButton.disabled=petServerBusy||giftClaimed;
  const routineCount=Array.isArray(pet.routineActions)?pet.routineActions.length:0;const missionState=$('petMissionState'),missionBar=$('petMissionBar'),missionText=$('petMissionText');if(missionState)missionState.textContent=Math.min(3,routineCount)+' / 3 действия';if(missionBar)missionBar.style.width=Math.min(100,routineCount/3*100)+'%';
  if(missionText)missionText.textContent=pet.routineClaimed?'✓ Контракт выполнен! Награда получена.':petServerReady?'Выполни 3 разных действия: покорми, поиграй, станцуй, покажи трюк или отправь танк в патруль. Награда: 10 пайков + 3 связи.':'Войди в аккаунт, чтобы сохранять образ Хикари.';
  $('petSkins').querySelectorAll('[data-skin]').forEach(b=>{const req=skinUnlocks[b.dataset.skin];b.classList.toggle('active',pet.skin===b.dataset.skin);b.classList.toggle('locked',lv<req);b.querySelector('small').textContent=lv>=req?(b.dataset.skin==='standard'?'СТАРТОВЫЙ':'ОТКРЫТ'):('УРОВЕНЬ '+req)});
  const stage=$('petStageCard');if(stage){stage.dataset.skin=pet.skin;stage.dataset.accessory=pet.accessory}
  const overlay=$('petAccessoryOverlay');if(overlay)overlay.textContent=accessoryIcons[pet.accessory]||'';
  $('petAccessories').querySelectorAll('[data-accessory]').forEach(b=>{const req=accessoryUnlocks[b.dataset.accessory];b.classList.toggle('active',pet.accessory===b.dataset.accessory);b.classList.toggle('locked',lv<req);b.querySelector('small').textContent=lv>=req?'ОТКРЫТО':'УРОВЕНЬ '+req});
  const evolutionLabel=$('petEvolutionLabel');if(evolutionLabel)evolutionLabel.textContent=stage();const patrolButton=$('petPatrol');if(patrolButton){const left=Math.max(0,7200000-(now()-(Number(pet.patrolAt)||0)));patrolButton.disabled=petServerBusy||left>0;patrolButton.querySelector('small').textContent=left>0?'СЛЕДУЮЩИЙ ВЫХОД ЧЕРЕЗ '+Math.floor(left/3600000)+'ч '+Math.floor(left%3600000/60000)+'м':'2 часа · добыча в ангаре'}
  paintTraining();paintExpedition();$('petBadges').innerHTML=[['first','ПЕРВОЕ КОРМЛЕНИЕ','🍖'],['friend','ПЕРВЫЙ ДРУГ','🤝'],['level5','РЕКРУТ','⚙'],['level12','АРКТИКА','❄'],['level20','ИНФЕРНО','🔥'],['level36','ЛЕГЕНДА','♛'],['plays10','10 СОВМЕСТНЫХ ИГР','🎖'],['routine3','КОНТРАКТ ЭКИПАЖА','📜'],['marksman','МЕТКИЙ ЭКИПАЖ','🎯'],['expedition1','ПЕРВАЯ ОПЕРАЦИЯ','🛰️']].filter(x=>pet.achievements.includes(x[0])).map(x=>'<span class="pet-badge" title="'+x[1]+'">'+x[2]+'<small>'+x[1]+'</small></span>').join('')||'<span class="pet-no-badges">Награды появятся по мере вашей дружбы.</span>';
  ['petFeed','petPlay','petDance','petSing','petDailyGift'].forEach(id=>{const el=$(id);if(el)el.disabled=petServerBusy});const secretButton=$('petSecretEvent');if(secretButton)secretButton.disabled=petServerBusy||(Number(pet.secretAt)>0&&now()-Number(pet.secretAt)<600000);$('petSkins').querySelectorAll('[data-skin]').forEach(b=>{b.disabled=false;b.setAttribute('aria-pressed',String(pet.skin===b.dataset.skin))});$('petAccessories').querySelectorAll('[data-accessory]').forEach(b=>{b.disabled=false;b.setAttribute('aria-pressed',String(pet.accessory===b.dataset.accessory))});
  $('petStageCard').dataset.skin=pet.skin;$('petStageCard').dataset.accessory=pet.accessory;$('petStageCard').dataset.evolution=stageIndex();save();
 }
 async function feed(){const data=await petAction('feed');if(!data){if(!petServerBusy)animate('pet-playing','Сначала войди в аккаунт, чтобы я сохранила кормление.');return}addMemory('Командир покормил меня. Я снова полон сил!');animate('pet-playing',pick(voiceLines.feed));if(data.result&&data.result.routineReward)say('КОНТРАКТ ЭКИПАЖА ВЫПОЛНЕН! +10 пайков и +3 связи.')}
 async function play(){const data=await petAction('play');if(!data){if(!petServerBusy)animate('pet-playing','Давай играть! Войди в аккаунт, чтобы сохранить нашу игру.');return}addMemory('Мы с командиром поиграли вместе. Это был отличный момент!');say(pick(voiceLines.play));animate('pet-playing',null,2600)}
 async function dance(){const started=window.BloodChaosPlayDanceTrack?window.BloodChaosPlayDanceTrack():false;const data=await petAction('dance');if(!data){if(!petServerBusy)animate('pet-dancing','Я станцую для тебя!');if(!started)say('Музыка не загрузилась, но шоу продолжается!');return}addMemory('Я устроил танцевальное шоу для командира.');const moves=['pet-dancing','pet-dance-spin','pet-dance-bounce','pet-dance-sway','pet-dance-turret','pet-dance-wave','pet-dance-step','pet-dance-twirl','pet-fly-loop'];animate(pick(moves),pick(voiceLines.dance),6500);if(!started)say('Музыка не загрузилась, но шоу продолжается!');if(data.result&&data.result.routineReward)say('КОНТРАКТ ЭКИПАЖА ВЫПОЛНЕН! +10 пайков и +3 связи.')}
 async function sing(){const AC=window.AudioContext||window.webkitAudioContext;if(AC){try{const ac=new AC(),notes=[392,494,587,494,440,523,659,587];const start=()=>{let t=ac.currentTime;notes.forEach(f=>{const o=ac.createOscillator(),g=ac.createGain();o.type='triangle';o.frequency.value=f;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.08,t+.025);g.gain.exponentialRampToValueAtTime(.0001,t+.19);o.connect(g);g.connect(ac.destination);o.start(t);o.stop(t+.2);t+=.2})};if(ac.state==='suspended')await ac.resume();start();setTimeout(()=>ac.close().catch(()=>{}),2200)}catch(e){}}const data=await petAction('sing');animate('pet-dancing','Это мой фирменный сигнал экипажу! Понравилось?',2500);if(data&&data.result&&data.result.routineReward)say('КОНТРАКТ ЭКИПАЖА ВЫПОЛНЕН! +10 пайков и +3 связи.')}
 async function gift(){if(pet.dailyGift){say('Сегодня подарок уже получен. Загляни завтра — будет новый!');return}const data=await petAction('gift');if(!data)return;say(pick(voiceLines.gift)+' +'+(data.result&&data.result.rationsGain||12)+' пайков!');if(data.result&&data.result.routineReward)say('КОНТРАКТ ЭКИПАЖА ВЫПОЛНЕН! +10 пайков и +3 связи.')}
 async function chooseSkin(id,options={}){
  if(!Object.prototype.hasOwnProperty.call(skinUnlocks,id))return;
  const payload={skin:id,accessory:pet.accessory},uid=window.BloodChaosAuth&&window.BloodChaosAuth.isAuthenticated?String(window.BloodChaosAuth.userId||''):'guest';
  pet.skin=id;save();const stageCard=$('petStageCard');if(stageCard)stageCard.dataset.skin=id;
  if(window.HikariVRM&&typeof window.HikariVRM.setOutfit==='function')window.HikariVRM.setOutfit(id);
  render();if(!options.silent)speakHikariOwnVoice('Я примерила новый образ. Как тебе мой стиль?');
  const data=petServerBusy?offlinePetAction('cosmetic_update',payload,uid,petUuid()):await petAction('cosmetic_update',payload);
  if(data&&data.state)applyPetServerState(data.state);
  render();
  if(uid!=='guest')setTimeout(()=>{if(petServerReady&&!petServerBusy)flushOfflinePetQueue(uid)},1200);
 }
 async function chooseAccessory(id,options={}){
  if(!Object.prototype.hasOwnProperty.call(accessoryUnlocks,id))return;
  const payload={skin:pet.skin,accessory:id},uid=window.BloodChaosAuth&&window.BloodChaosAuth.isAuthenticated?String(window.BloodChaosAuth.userId||''):'guest';
  pet.accessory=id;save();const stageCard=$('petStageCard');if(stageCard)stageCard.dataset.accessory=id;
  const overlay=$('petAccessoryOverlay');if(overlay)overlay.textContent=accessoryIcons[id]||'';
  if(window.HikariVRM&&typeof window.HikariVRM.setAccessory==='function')window.HikariVRM.setAccessory(id);
  render();if(!options.silent)speakHikariOwnVoice('Я добавила украшение. Теперь образ завершён!');
  const data=petServerBusy?offlinePetAction('cosmetic_update',payload,uid,petUuid()):await petAction('cosmetic_update',payload);
  if(data&&data.state)applyPetServerState(data.state);
  render();
  if(!petServerBusy&&uid!=='guest'&&petServerReady)setTimeout(()=>flushOfflinePetQueue(uid),900);
 }
 async function secretEvent(){const data=await petAction('secret_event');if(!data)return;const r=data.result||{};if(r.rationsGain)say(pick(voiceLines.secret)+' Нашёл '+r.rationsGain+' пайков!');else if(r.bondGain)say('Пока тебя не было, я тренировался. Наша связь стала крепче: +'+r.bondGain+'!');else if(r.bondGain)say('Я нашёл старую фотографию нашего экипажа. Связь стала крепче: +'+r.bondGain+'!');else if(r.happinessGain){say('Я устроил маленькое шоу в ангаре! +'+r.happinessGain+' к настроению.');animate('pet-dance-bounce',null,2200)}else{say('Секретный сигнал принят! Включаю танец победителя.');animate('pet-dance-spin',null,2400);if(window.BloodChaosPlayDanceTrack)window.BloodChaosPlayDanceTrack()}if(data.result&&data.result.routineReward)say('КОНТРАКТ ЭКИПАЖА ВЫПОЛНЕН! +10 пайков и +3 связи.')}
 async function patrol(){const data=await petAction('patrol');if(!data)return;const r=data.result||{},line=r.rationsGain?'Патруль нашёл склад снабжения! Возвращаюсь с '+r.rationsGain+' пайками.':r.bondGain?'Провёл разведку и изучил новые маршруты. Связь укрепилась на +'+r.bondGain+'!':r.bondGain?'Нашёл старый знак нашего экипажа. Связь укрепилась на +'+r.bondGain+'!':'Удачный выезд! Ангар снова под контролем.';addMemory(line);animate('pet-tricking',line,3400);if(data.result&&data.result.routineReward)say('КОНТРАКТ ЭКИПАЖА ВЫПОЛНЕН! +10 пайков и +3 связи.')}
  function voiceTest(){
   animate('pet-speaking',null,1800);
   say(pick(['Командир, приём! Это Хикари. Я рада тебя слышать!','Раз-два-три. Хикари на связи, настроение отличное!','BLOODCHAOS активирован. Я рядом, командир. Куда выдвигаемся?']));
   if(window.BloodChaos&&typeof window.BloodChaos.petSpeechStatus==='function'){
    window.setTimeout(()=>{
     try{
      const status=window.BloodChaos.petSpeechStatus();
      const messages={
       engine_init_failed:'Голос не запустился: на устройстве не отвечает движок синтеза речи Android.',
       russian_voice_missing:'Не найден голосовой пакет. Нужен установленный русский голос в настройках синтеза речи Android.',
       engine_start_error:'Android не смог запустить голосовой движок.',
       init_error:'Ошибка настройки голоса Android.',
       speak_error:'Android вернул ошибку при воспроизведении голоса.'
      };
      if(status!=='ready'&&status!=='initializing'&&messages[status]){
       const speech=$('petSpeech');
       if(speech)speech.textContent=messages[status];
      }
     }catch(e){}
    },2200);
   }
  }
  function runVoiceTest(){if(!pet.voiceEnabled){pet.voiceEnabled=true;save();render()}voiceTest()}
 const bindPetAction=(id,handler)=>{const el=$(id);if(el)el.addEventListener('click',handler)};bindPetAction('petFeed',feed);bindPetAction('petPlay',play);bindPetAction('petPatrol',patrol);bindPetAction('petDance',dance);bindPetAction('petSing',sing);bindPetAction('petDailyGift',gift);
 $('petSkins').addEventListener('click',e=>{const b=e.target.closest('[data-skin]');if(b)chooseSkin(b.dataset.skin)});
 $('petAccessories').addEventListener('click',e=>{const b=e.target.closest('[data-accessory]');if(b)chooseAccessory(b.dataset.accessory)});
 const hikariOutfitPresets=[
  {id:'aurora',skin:'frost',accessory:'crown',name:'АУРОРА',line:'Я выбрала сияющий образ Авроры.'},
  {id:'midnight',skin:'carbon',accessory:'glasses',name:'ПОЛЯРНАЯ НОЧЬ',line:'Сегодня я в образе Полярной ночи.'},
  {id:'crimson',skin:'inferno',accessory:'armor',name:'АЛЫЙ РАССВЕТ',line:'Этот алый образ создан для выхода на сцену.'},
  {id:'queen',skin:'royal',accessory:'santa',name:'ЛЕДЯНАЯ КОРОЛЕВА',line:'Королевский образ готов. Как тебе мои крылья?'},
  {id:'classic',skin:'standard',accessory:'none',name:'ЛЕДЯНАЯ БОГИНЯ',line:'Возвращаюсь к своему классическому образу.'}
 ];
 $('hikariOutfitPresets')?.addEventListener('click',async event=>{
  const button=event.target.closest('[data-hikari-outfit-preset]');if(!button)return;
  const requested=button.dataset.hikariOutfitPreset;
  const preset=requested==='random'?hikariOutfitPresets[Math.floor(Math.random()*hikariOutfitPresets.length)]:hikariOutfitPresets.find(item=>item.id===requested);
  if(!preset)return;
  button.disabled=true;
  try{
   await chooseSkin(preset.skin,{silent:true});
   await chooseAccessory(preset.accessory,{silent:true});
   const status=$('hikariLookStatus');if(status)status.textContent='Комплект «'+preset.name+'» применён и сохранён в текущем образе.';
   speakHikariOwnVoice(preset.line);
  }finally{button.disabled=false}
 });
 const HIKARI_LOOKS_KEY='bc_hikari_saved_looks_v1';
 function readHikariLooks(){try{const value=JSON.parse(localStorage.getItem(HIKARI_LOOKS_KEY)||'{}');return value&&typeof value==='object'&&!Array.isArray(value)?value:{}}catch(_){return{}}}
 function paintHikariLooks(){
  const root=$('hikariSavedLooks');if(!root)return;
  const looks=readHikariLooks();
  root.querySelectorAll('[data-look-load]').forEach(button=>{
   const slot=String(button.dataset.lookLoad),look=looks[slot];
   button.disabled=!look||!skinUnlocks[look.skin]||!accessoryUnlocks[look.accessory];
   button.textContent=look?'ПРИМЕНИТЬ':'ПУСТО';
   const saveButton=root.querySelector('[data-look-save="'+slot+'"]');
   if(saveButton)saveButton.textContent=look?'ПЕРЕЗАПИСАТЬ':'СОХРАНИТЬ';
  });
 }
 $('hikariSavedLooks')?.addEventListener('click',async e=>{
  const saveButton=e.target.closest('[data-look-save]'),loadButton=e.target.closest('[data-look-load]');
  const slot=String((saveButton||loadButton)?.dataset.lookSave||(loadButton?.dataset.lookLoad)||'');
  if(!['1','2','3'].includes(slot))return;
  const status=$('hikariLookStatus');
  if(saveButton){
   const looks=readHikariLooks();
   looks[slot]={skin:pet.skin,accessory:pet.accessory,savedAt:Date.now()};
   try{localStorage.setItem(HIKARI_LOOKS_KEY,JSON.stringify(looks));if(status)status.textContent='Образ сохранён в слоте '+slot+'.'}catch(_){if(status)status.textContent='Не удалось сохранить образ на этом устройстве.'}
   paintHikariLooks();return;
  }
  if(loadButton&&!loadButton.disabled){
   const look=readHikariLooks()[slot];if(!look)return;
   await chooseSkin(look.skin,{silent:true});
   await chooseAccessory(look.accessory,{silent:true});
   if(status)status.textContent='Образ из слота '+slot+' применён.';
   speakHikariOwnVoice('Готово! Я надела сохранённый образ. Тебе нравится?');
   paintHikariLooks();
  }
 });
 paintHikariLooks();
 const hikariDanceStudio=$('hikariDanceStudio');
 hikariDanceStudio?.addEventListener('click',event=>{
  const danceButton=event.target.closest('[data-hikari-dance]');
  const stopButton=event.target.closest('[data-hikari-dance-stop]');
  const status=$('hikariDanceStatus');
  if(stopButton){
   window.HikariVRM?.stopDance?.();
   window.BloodChaosHikariDanceMusic?.stop?.();
   if(status)status.textContent='Танец и музыка остановлены. Хикари возвращается в спокойную позу.';
   return;
  }
  if(!danceButton)return;
  const style=danceButton.dataset.hikariDance;
  const names={auto:'Автотанец Хикари',sixseven:'Six Seven',shuffle:'Shuffle',wave:'Wave',step:'Footwork',twirl:'Поворот',aurora:'Танец «Северное сияние»',ballet:'Ледяной балет',pop:'Ритм Авроры',victory:'Танец победы'};
  const started=window.HikariVRM?.playDance?.(style,40000);
  if(started){
   const musicStarted=window.BloodChaosHikariDanceMusic?.start?.(40000)===true;
   if(status)status.textContent=names[style]+' · 40 секунд · восемь сменяющихся связок'+(musicStarted?' · случайный трек из библиотеки':' · музыкальная библиотека ещё загружается');
   speakHikariOwnVoice(style==='auto'?'Я сама выбираю движения и меняю стиль танца.':style==='ballet'?'Для тебя — мой ледяной балет.':style==='pop'?'Поймала ритм! Давай танцевать!':style==='victory'?'Этот танец — наша победа!':'Смотри, как танцует северное сияние!');
  }else if(status){
   status.textContent=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches?'Включено системное уменьшение анимации. Отключи его, чтобы увидеть танец.':'3D-модель пока не готова. Повтори после её загрузки.';
  }
 });
 const hikariReactionStudio=$('hikariReactionStudio');
 hikariReactionStudio?.addEventListener('click',event=>{
  const button=event.target.closest('[data-hikari-reaction]');if(!button)return;
  const action=button.dataset.hikariReaction;
  const copy={smile:['Улыбка','Я рада, что ты заглянул.'],curious:['Любопытство','А что мы сегодня будем делать?'],shy:['Смущение','Ой… ты меня немного смутил.'],heart:['Сердечко','Это маленькое сердечко — для тебя.'],bow:['Поклон','Командир, рада тебя видеть.'],laugh:['Радость','Ха! Вот это настроение!']};
  const line=copy[action];if(!line)return;
  window.HikariVRM?.react?.(action);
  const status=$('hikariReactionStatus');if(status)status.textContent=line[0]+': '+line[1];
  speakHikariOwnVoice(line[1]);
 });
 bindPetAction('petSyncRetry',loadPetServer);
 document.querySelector('.pet-personality-options')?.addEventListener('click',e=>{const b=e.target.closest('[data-pet-personality]');if(b)choosePersonality(b.dataset.petPersonality)});
 $('petTrainingStart')?.addEventListener('click',startTraining);$('petTrainingTargets')?.addEventListener('click',e=>{const b=e.target.closest('[data-target]');if(b)shootTrainingTarget(Number(b.dataset.target))});$('petExpeditionStart')?.addEventListener('click',startExpedition);$('petExpeditionChoices')?.addEventListener('click',e=>{const b=e.target.closest('[data-expedition]');if(b)chooseExpedition(b.dataset.expedition)});
 $('petHomeOpen').addEventListener('click',()=>$('petNavButton')?.click());
  const petNav=document.querySelector('[data-tab="pet"]');if(petNav)petNav.id='petNavButton';
 if(!(window.BloodChaosAuth&&window.BloodChaosAuth.isAuthenticated))restoreOfflineSnapshot('guest');
 render();if(window.BloodChaosAuth&&window.BloodChaosAuth.isAuthenticated)loadPetServer();
 const idleMoves=['pet-idle-look','pet-idle-breathe','pet-idle-curious','pet-idle-drive'];let idleMotionTimer=null;setInterval(()=>{const page=$('pet'),wrap=$('petTankWrap');if(!page||page.classList.contains('hidden')||!wrap)return;const busy=['pet-playing','pet-dancing','pet-dance-spin','pet-dance-bounce','pet-dance-sway','pet-dance-turret','pet-tricking','pet-levelup','pet-speaking'].some(c=>wrap.classList.contains(c));if(busy)return;const move=pick(idleMoves);wrap.classList.remove(...idleMoves);void wrap.offsetWidth;wrap.classList.add(move);if(idleMotionTimer)clearTimeout(idleMotionTimer);idleMotionTimer=setTimeout(()=>wrap.classList.remove(move),2600+Math.random()*1800)},8200);
})();


