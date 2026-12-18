(()=>{'use strict';
const host=()=>document.getElementById('bcCcProjectBloodCampaign');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rooms=[
 {id:'maintenance_bay',name:'ОТСЕК ОБСЛУЖИВАНИЯ',sub:'ФАЗА 02 · ПЕРВЫЙ СЛЕД',desc:'Аварийный сектор. Сервисная сеть скрывает первую запись основателя.',objects:[['fuse_panel','▦','БЛОК ПИТАНИЯ','Осмотреть клеммы и найти код.'],['maintenance_terminal','⌘','СЕРВИСНЫЙ ТЕРМИНАЛ','Восстановить закрытый канал.'],['maintenance_locker','▣','ЗАПЕРТЫЙ ШКАФ','Найти первый фрагмент досье.']],terminal:'maintenance_terminal',container:'maintenance_locker'},
 {id:'observation_vault',name:'НАБЛЮДАТЕЛЬНЫЙ АРХИВ',sub:'ФАЗА 03 · ВТОРОЙ СЛЕД',desc:'Зал наблюдения за пятью отделами COMMAND CENTER.',objects:[['signal_map','⌖','КАРТА СИГНАЛОВ','Сопоставить дату первой передачи.'],['archive_terminal','⌘','ТЕРМИНАЛ АРХИВА','Расшифровать архивный канал.'],['evidence_case','▣','КЕЙС ДОКАЗАТЕЛЬСТВ','Открыть личное дело основателя.']],terminal:'archive_terminal',container:'evidence_case'},
 {id:'origin_chamber',name:'КАМЕРА ИСТОКОВ',sub:'ФАЗА 05 · ФИНАЛЬНЫЙ СЛЕД',desc:'Первичный командный узел. Здесь начинается история Архитектора.',objects:[['command_console','▤','КОМАНДНЫЙ ПУЛЬТ','Изучить последнюю передачу командования.'],['core_terminal','⌘','ТЕРМИНАЛ ЯДРА','Ввести ключ исходного протокола.'],['origin_reliquary','▣','РЕЛИКВАРИЙ ИСТОКОВ','Извлечь последний фрагмент.']],terminal:'core_terminal',container:'origin_reliquary'}
];
let state=null,selectedRoom='maintenance_bay',selectedObject=null,lastResult=null,busy=false,zoom=1,loading=false,observer=null,modalOpen=false;
const api=(action='load',target=null,code=null)=>window.BloodChaosProjectBloodInvestigationAPI?.action(action,target,code)||Promise.resolve({error:{message:'Модуль расследования ещё загружается.'}});
const has=(key,id)=>Array.isArray(state?.[key])&&state[key].includes(id);
function unlocked(id){return !!state?.unlockedRooms?.[id]}
function roomFor(id){return rooms.find(r=>r.id===id)||rooms[0]}
function ensure(){
 const h=host();if(!h||!h.querySelector('.bc-pbc-secret')||h.querySelector('.bc-pbc-scene'))return;
 if(h.querySelector('.bc-pbi-panel'))return;
 h.querySelector('.bc-pbc-secret')?.insertAdjacentHTML('afterend','<section class="bc-pbi-panel"></section>');
 if(isCommandCenterActive())load();
}
async function load(){
 if(loading)return;loading=true;
 try{const r=await api('load');if(r?.error)throw r.error;state=r.data||null;render()}
 catch(e){renderError(e?.message||'Не удалось загрузить расследование.')}
 finally{loading=false}
}
function renderError(message){
 const h=host();if(!h||!h.querySelector('.bc-pbc-secret'))return;
 let panel=h.querySelector('.bc-pbi-panel');if(!panel){h.querySelector('.bc-pbc-secret')?.insertAdjacentHTML('afterend','<section class="bc-pbi-panel"></section>');panel=h.querySelector('.bc-pbi-panel')}
 panel.innerHTML='<div class="bc-pbi-error">'+esc(message)+'</div>';
}
function render(){
 const h=host();if(!h||!h.querySelector('.bc-pbc-secret'))return;
 const panel=h.querySelector('.bc-pbi-panel');if(!panel)return;
 const room=roomFor(selectedRoom),isOpen=unlocked(room.id);
 if(!isOpen){const next=rooms.find(r=>unlocked(r.id));if(next){selectedRoom=next.id;return render()}}
 const objects=room.objects.map(([id,icon,title,desc],i)=>{
  const done=has('inspectedObjects',id),solved=id===room.terminal&&has('solvedTerminals',id),opened=id===room.container&&has('openedContainers',id);
  const status=opened?'ИЗВЛЕЧЕНО':solved?'РАСШИФРОВАНО':done?'ОСМОТРЕНО':'НЕ ИЗУЧЕНО';
  return '<button class="bc-pbi-object '+(done?'is-found':'')+'" type="button" data-pbi-inspect="'+id+'" '+(!isOpen||busy?'disabled':'')+'><span class="bc-pbi-object-icon">'+icon+'</span><span class="bc-pbi-object-copy"><b>'+title+'</b><small>'+desc+'</small></span><em>'+(done?'✓':'0'+(i+1))+'</em><i>'+status+'</i></button>';
 }).join('');
 const roomTabs=rooms.map(r=>'<button type="button" class="bc-pbi-room-tab '+(r.id===room.id?'is-active':'')+'" data-pbi-room="'+r.id+'" '+(!unlocked(r.id)?'disabled':'')+'><span>'+(unlocked(r.id)?'◈':'▣')+'</span><b>'+r.name+'</b><small>'+(unlocked(r.id)?'ДОСТУП ОТКРЫТ':'ЗАПЕЧАТАНО')+'</small></button>').join('');
 const fragments=[['fragment_alpha','ФРАГМЕНТ A'],['fragment_beta','ФРАГМЕНТ B'],['fragment_gamma','ФРАГМЕНТ C']];
 const fragmentHtml=fragments.map(([id,name])=>'<div class="bc-pbi-fragment '+(has('documentFragments',id)?'is-found':'')+'"><span>'+(has('documentFragments',id)?'✓':'?')+'</span><b>'+name+'</b></div>').join('');
 const progress=state?.progress||{};
 const selected=room.objects.find(x=>x[0]===selectedObject);
 const resultHtml=lastResult?'<div class="bc-pbi-result"><small>'+esc(lastResult.title||'ОТЧЁТ')+'</small><p>'+esc(lastResult.text||'')+'</p></div>':'';
 const terminalHtml=selected&&selected[0]===room.terminal?'<div class="bc-pbi-terminal"><label for="bcPbiCode">КОД ДОСТУПА</label><div><input id="bcPbiCode" type="text" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="••••"><button type="button" data-pbi-solve="'+room.terminal+'" '+(has('solvedTerminals',room.terminal)||busy?'disabled':'')+'>'+(has('solvedTerminals',room.terminal)?'ОТКРЫТ':'ПРОВЕРИТЬ')+'</button></div><small>Подсказка находится в материалах комнаты. Код проверяется сервером.</small></div>':'';
 const containerHtml=selected&&selected[0]===room.container?'<button type="button" class="bc-pbi-open-container" data-pbi-open="'+room.container+'" '+(has('openedContainers',room.container)||busy?'disabled':'')+'>'+(has('openedContainers',room.container)?'✓ ФРАГМЕНТ ИЗВЛЕЧЁН':'ВСКРЫТЬ КОНТЕЙНЕР · ИЗВЛЕЧЬ ФРАГМЕНТ')+'</button>':'';
 const modal=selected?'<div class="bc-pbi-modal" role="dialog" aria-modal="true" aria-label="Осмотр объекта"><div class="bc-pbi-modal-card"><div class="bc-pbi-modal-head"><span>УВЕЛИЧЕННЫЙ ОСМОТР · '+esc(selected[2])+'</span><button type="button" data-pbi-close aria-label="Закрыть">×</button></div><div class="bc-pbi-lens"><div class="bc-pbi-lens-art" style="transform:scale('+zoom+')"><span>'+selected[1]+'</span><b>'+esc(selected[2])+'</b><i></i><small>PROJECT BLOOD · EVIDENCE SCAN</small></div></div><div class="bc-pbi-zoom"><button type="button" data-pbi-zoom="-">−</button><span>МАСШТАБ '+Math.round(zoom*100)+'%</span><button type="button" data-pbi-zoom="+">+</button></div>'+resultHtml+terminalHtml+containerHtml+'<button type="button" class="bc-pbi-modal-close" data-pbi-close>ЗАКРЫТЬ ОСМОТР</button></div></div>':'';
 panel.innerHTML='<div class="bc-pbi-head"><div><small>TACTICAL EVIDENCE LAB · OMEGA</small><h3>VISUAL <em>INVESTIGATION</em></h3><p>Осматривай объекты, вскрывай контейнеры, расшифровывай терминалы и собирай единое досье.</p></div><div class="bc-pbi-counter"><b>'+Number(progress.fragments||0)+'/3</b><small>ФРАГМЕНТА</small></div></div><div class="bc-pbi-progress"><i style="width:'+Math.round((Number(progress.fragments||0)/3)*100)+'%"></i></div><div class="bc-pbi-room-tabs">'+roomTabs+'</div><div class="bc-pbi-room-scene"><div class="bc-pbi-scene-top"><span>◈ '+room.sub+'</span><b>LIVE EVIDENCE MAP</b></div><div class="bc-pbi-scene-art"><div class="bc-pbi-grid-glow"></div><div class="bc-pbi-scanline"></div><div class="bc-pbi-scene-label">'+room.name+'</div><div class="bc-pbi-hotspots">'+room.objects.map(([id,icon,title],i)=>'<button type="button" data-pbi-inspect="'+id+'" class="bc-pbi-hotspot h'+i+' '+(has('inspectedObjects',id)?'is-found':'')+'" title="'+title+'" '+(!isOpen||busy?'disabled':'')+'><span>'+icon+'</span><small>'+String(i+1).padStart(2,'0')+'</small></button>').join('')+'</div><div class="bc-pbi-scene-caption">'+room.desc+'</div></div><div class="bc-pbi-object-grid">'+objects+'</div></div><div class="bc-pbi-bottom"><div><small>СОБРАННЫЕ ДОКАЗАТЕЛЬСТВА</small><div class="bc-pbi-fragments">'+fragmentHtml+'</div></div><div class="bc-pbi-actions"><span>КОНТЕЙНЕРЫ '+Number(progress.containers||0)+'/3 · ТЕРМИНАЛЫ '+Number(progress.terminals||0)+'/3</span><button type="button" data-pbi-assemble '+(state?.documentAssembled||Number(progress.fragments||0)<3||Number(progress.terminals||0)<3||Number(progress.containers||0)<3||busy?'disabled':'')+'>'+(state?.documentAssembled?'✓ ДОСЬЕ ZERO / 01 СОБРАНО':'СОБРАТЬ ДОСЬЕ ZERO / 01')+'</button></div></div>'+(selected?'':resultHtml)+modal+(busy?'<div class="bc-pbi-busy">СИНХРОНИЗАЦИЯ С СЕРВЕРНЫМ АРХИВОМ…</div>':'');
}
async function act(action,target=null,code=null){
 if(busy)return;busy=true;render();
 try{const r=await api(action,target,code);if(r?.error)throw r.error;state=r.data||state;lastResult=r.data?.result||null;if(action==='inspect_object'){selectedObject=target;zoom=1}if(action==='assemble_document')selectedObject=null;render()}
 catch(e){lastResult={title:'ОПЕРАЦИЯ НЕ ВЫПОЛНЕНА',text:e?.message||'Сервер отклонил действие.'};render()}
 finally{busy=false;render()}
}
function bind(){
 const h=host();if(!h||h.dataset.pbiBound==='1')return;h.dataset.pbiBound='1';
 h.addEventListener('click',e=>{
  const room=e.target.closest('[data-pbi-room]');if(room){selectedRoom=room.dataset.pbiRoom;selectedObject=null;lastResult=null;render();return}
  const inspect=e.target.closest('[data-pbi-inspect]');if(inspect){act('inspect_object',inspect.dataset.pbiInspect);return}
  const solve=e.target.closest('[data-pbi-solve]');if(solve){const code=h.querySelector('#bcPbiCode')?.value||'';act('solve_terminal',solve.dataset.pbiSolve,code);return}
  const open=e.target.closest('[data-pbi-open]');if(open){act('open_container',open.dataset.pbiOpen);return}
  if(e.target.closest('[data-pbi-assemble]')){act('assemble_document');return}
  if(e.target.closest('[data-pbi-close]')){selectedObject=null;lastResult=null;render();return}
  const z=e.target.closest('[data-pbi-zoom]');if(z){zoom=Math.max(.85,Math.min(1.55,zoom+(z.dataset.pbiZoom==='+'?.15:-.15)));render();return}
 });
 h.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target?.id==='bcPbiCode'){const b=h.querySelector('[data-pbi-solve]');b?.click()}if(e.key==='Escape'&&selectedObject){selectedObject=null;render()}});
}
function watch(){
 const h=host();if(!h)return;bind();
 if(observer)observer.disconnect();
 observer=new MutationObserver(()=>{if(!h.querySelector('.bc-pbi-panel'))ensure()});
 observer.observe(h,{childList:true,subtree:true});
 ensure();
}
const isCommandCenterActive=()=>{const page=document.getElementById('bcoin-central');return !!page&&!page.classList.contains('hidden')};
window.addEventListener('bc:auth-state',()=>{if(isCommandCenterActive()&&window.BloodChaosAuth?.isAuthenticated)load()});
window.addEventListener('bc-view-changed',()=>{const h=host();if(isCommandCenterActive()&&h?.querySelector('.bc-pbc-secret'))load()});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',watch,{once:true});else watch();
setTimeout(watch,900);
})();