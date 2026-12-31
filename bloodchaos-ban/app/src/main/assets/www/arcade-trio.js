(()=>{'use strict';
const $=id=>document.getElementById(id);
const overlay=$('bcTrioOverlay'),frame=$('bcTrioFrame'),exit=$('bcTrioExit'),finish=$('bcTrioFinish'),title=$('bcTrioTitle'),status=$('bcTrioStatus'),timer=$('bcTrioTimer'),hint=$('bcTrioHint'),loading=$('bcTrioLoading');
if(!overlay||!frame||!exit||!finish)return;
const games={
 invade:{key:'invade',title:'INVADE',path:'./games/invade/index.html',landscape:false},
 survival:{key:'survival',title:'SURVIVAL WARS',path:'./games/survival/index.html',landscape:false},
 openTarget:{key:'openTarget',title:'OPEN TARGET',path:'./games/open-target/index.html',landscape:true}
};
let current=null,startedAt=0,tick=0,sessionResult=null,sessionReady=false,finished=false,busy=false,launchToken=0;
function orientation(active,landscape){
 if(window.BloodChaos&&typeof window.BloodChaos.setGameOrientation==='function'){window.BloodChaos.setGameOrientation(!!active);return}
 if(!screen.orientation)return;
 if(active&&landscape&&screen.orientation.lock)screen.orientation.lock('landscape').catch(()=>{});
 else if(!active&&screen.orientation.unlock)screen.orientation.unlock();
}
function formatTime(seconds){return String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0')}
function paint(){
 if(!current)return;
 const elapsed=Math.max(0,Math.floor((Date.now()-startedAt)/1000));
 timer.textContent=formatTime(elapsed);
 if(finished){finish.disabled=true;return}
 finish.disabled=busy||!sessionReady||elapsed<30;
 finish.textContent=elapsed<30?'ЕЩЁ '+(30-elapsed)+' СЕКУНД':busy?'ПРОВЕРЯЕМ…':'ЗАВЕРШИТЬ · ПРОВЕРИТЬ BCOIN';
}
function close(){
 if(!current)return;
 const old=current,token=launchToken;
 clearInterval(tick);tick=0;
 if(!finished)Promise.resolve(window.BloodChaosArcadeBridge?.abandon?.(old.key)).catch(()=>{});
 current=null;sessionResult=null;sessionReady=false;finished=false;busy=false;
 overlay.classList.add('hidden');document.body.classList.remove('bc-trio-playing');
 frame.src='about:blank';loading.classList.remove('hidden');
 status.textContent='ЗАКРЫТО';finish.disabled=true;finish.textContent='ЕЩЁ 30 СЕКУНД';timer.textContent='00:00';
 hint.textContent='Прогресс игры сохраняется отдельно. BCoin — только после серверного подтверждения.';
 orientation(false,old.landscape);
}
async function complete(){
 if(!current||finished||busy)return;
 const elapsed=Math.floor((Date.now()-startedAt)/1000);
 if(elapsed<30)return;
 busy=true;paint();status.textContent='ПРОВЕРКА BCOIN';
 try{
  const result=await window.BloodChaosArcadeBridge?.finish?.(current.key);
  finished=true;
  if(result?.confirmed){
   const reward=Math.max(0,Number(result.reward_bc)||0);
   hint.textContent=reward>0?'Сервер подтвердил игровую сессию: +'+reward+' BC зачислено в общий кошелёк.':'Сессия подтверждена. Дневной лимит наград BCoin уже исчерпан.';
   status.textContent='СЕССИЯ ПОДТВЕРЖДЕНА';
   window.dispatchEvent(new Event('bc:coins-updated'));
   window.dispatchEvent(new Event('bc:coin-snapshot-updated'));
  }else if(sessionResult?.guest){
   hint.textContent='Гостевая игра завершена. Для серверного сохранения наград и начисления BCoin войди в аккаунт.';
   status.textContent='ГОСТЕВОЙ РЕЖИМ';
  }else{
   hint.textContent='Игра завершена, но сервер пока не подтвердил BCoin ('+(result?.reason||'нет ответа')+'). Повторное начисление не выполнялось.';
   status.textContent='НЕТ ПОДТВЕРЖДЕНИЯ';
  }
 }catch(error){
  finished=true;hint.textContent='Не удалось подтвердить сессию. BCoin не начислен; проверь соединение и статус аккаунта.';status.textContent='ОШИБКА СИНХРОНИЗАЦИИ';
 }finally{busy=false;paint();finish.textContent='ЗАКРЫТЬ ИГРУ';finish.disabled=false;finish.onclick=close}
}
function launch(game){
 if(current)return;
 const token=++launchToken;
 current=game;startedAt=Date.now();sessionResult=null;sessionReady=false;finished=false;busy=false;
 title.textContent=game.title;status.textContent='ЗАПУСК';hint.textContent='Загружаем локальную сборку. Для BCoin проведи в игре не менее 30 секунд.';
 overlay.classList.remove('hidden');document.body.classList.add('bc-trio-playing');
 loading.classList.remove('hidden');frame.src=game.path;finish.onclick=complete;finish.disabled=true;finish.textContent='ЕЩЁ 30 СЕКУНД';timer.textContent='00:00';
 orientation(true,game.landscape);
 frame.onload=()=>{if(token!==launchToken||!current)return;loading.classList.add('hidden');status.textContent='ИГРА ЗАПУЩЕНА'};
 setTimeout(()=>{if(token===launchToken&&current&&loading.classList.contains('hidden')===false){loading.innerHTML='<b>ИГРА НЕ ЗАГРУЗИЛАСЬ</b><span>Проверь, что игровой экспорт собран в APK. Закрой окно и попробуй позже.</span>';status.textContent='ОШИБКА ЗАГРУЗКИ'}},15000);
 tick=setInterval(paint,1000);paint();
 Promise.resolve().then(()=>window.BloodChaosArcadeBridge?.start?.(game.key)).then(result=>{
  if(token!==launchToken||!current||current!==game){if(result?.sessionId)void window.BloodChaosArcadeBridge?.abandon?.(game.key);return}
  sessionResult=result||null;sessionReady=true;
  startedAt=Date.now();paint();
  status.textContent=result?.sessionId?'BCOIN · СЕССИЯ ОТКРЫТА':result?.guest?'ГОСТЕВОЙ РЕЖИМ · БЕЗ НАГРАД':'ИГРА ДОСТУПНА · BCOIN ОЖИДАЕТ СВЯЗИ';
 }).catch(()=>{if(token===launchToken&&current){sessionReady=true;status.textContent='ИГРА ДОСТУПНА · BCOIN ОФЛАЙН';paint()}});
}
$('launchInvade')?.addEventListener('click',()=>launch(games.invade));
$('launchSurvivalWars')?.addEventListener('click',()=>launch(games.survival));
$('launchOpenTarget')?.addEventListener('click',()=>launch(games.openTarget));
exit.addEventListener('click',close);
finish.addEventListener('click',()=>{if(finished){close();return}complete()});
window.addEventListener('pagehide',()=>{if(current&&!finished)void window.BloodChaosArcadeBridge?.abandon?.(current.key)});
})();