(()=>{'use strict';
const host=()=>document.getElementById('bcCcProjectBloodCampaign');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cards=[
 {id:'photo_voiceprint',kind:'PHOTO',title:'СПЕКТРОГРАММА ГОЛОСА',sub:'ФОТО 01 · БИОМЕТРИЯ',desc:'Снимок спектра старой записи. Совпадение частот отмечено красным.',art:'wave'},
 {id:'photo_operator_badge',kind:'PHOTO',title:'ЖЕТОН ОПЕРАТОРА',sub:'ФОТО 02 · ДОПУСК',desc:'Снимок металлического жетона с гравировкой основателя BLOOD.',art:'badge'},
 {id:'photo_core_chamber',kind:'PHOTO',title:'КАМЕРА ИСТОКОВ',sub:'ФОТО 03 · НАБЛЮДЕНИЕ',desc:'Кадр из камеры наблюдения. Силуэт находится у центрального ядра.',art:'core'},
 {id:'doc_service_log',kind:'DOCUMENT',title:'ЖУРНАЛ ОБСЛУЖИВАНИЯ',sub:'ДОКУМЕНТ 01 · СЕКТОР A',desc:'Приказы поступали из внутреннего командного узла. Подпись автора удалена вручную.',art:'paper'},
 {id:'doc_founder_manifest',kind:'DOCUMENT',title:'МАНИФЕСТ ОСНОВАТЕЛЯ',sub:'ДОКУМЕНТ 02 · АРХИВ',desc:'Первый командир не погиб при эвакуации. Его личность перенесли в центральный протокол.',art:'paper'},
 {id:'doc_identity_key',kind:'DOCUMENT',title:'КЛЮЧ ЛИЧНОСТИ',sub:'ДОКУМЕНТ 03 · ZERO',desc:'Расшифрованная запись о том, чья личность сохранена в исходном ядре.',art:'paper'},
 {id:'doc_origin_record',kind:'DOCUMENT',title:'ПЕРВАЯ ЗАПИСЬ',sub:'ДОКУМЕНТ 04 · ИСТОКИ',desc:'Противник создал комплекс и испытания, чтобы найти преемника.',art:'paper'},
 {id:'suspect_archivist',kind:'SUSPECT',title:'АРХИВАРИУС',sub:'ПОДОЗРЕВАЕМЫЙ 01',desc:'Хранитель закрытых записей. Имел доступ к архивам, но не обязательно к ядру.',art:'person'},
 {id:'suspect_external',kind:'SUSPECT',title:'ВНЕШНИЙ ОПЕРАТОР',sub:'ПОДОЗРЕВАЕМЫЙ 02',desc:'Неизвестный агент, которого первоначально считали источником атак.',art:'person'},
 {id:'suspect_architect',kind:'SUSPECT',title:'АРХИТЕКТОР НУЛЕВОГО ПРОТОКОЛА',sub:'ПОДОЗРЕВАЕМЫЙ 03',desc:'Создатель комплекса. Его личность скрыта в исходном протоколе.',art:'person'}
];
const deductions=[
 {id:'internal_command',title:'КТО ИМЕЛ ДОСТУП К КОМАНДНОМУ УЗЛУ?',hint:'Сопоставь журнал внутренней сети с вещественным пропуском.'},
 {id:'voice_identity',title:'КОМУ ПРИНАДЛЕЖИТ ГОЛОС?',hint:'Сравни биометрию записи с документом о судьбе основателя.'},
 {id:'origin_creator',title:'КТО СОЗДАЛ PROJECT BLOOD?',hint:'Собери цепочку из исходных документов и кадра камеры.'}
];
let state=null,selected=new Set(),busy=false,loading=false,observer=null,bound=false;
const api=(action='load',nodes=[])=>window.BloodChaosProjectBloodBoardAPI?.action(action,nodes)||Promise.resolve({error:{message:'Доска расследования ещё загружается.'}});
function getPanel(){return host()?.querySelector('.bc-pbb-panel')||null}
function ensure(){
 const h=host(),secret=h?.querySelector('.bc-pbc-secret');if(!h||!secret)return;
 if(!getPanel())secret.insertAdjacentHTML('afterend','<section class="bc-pbb-panel" aria-label="Доска расследования"></section>');
 if(!bound){bound=true;h.addEventListener('click',onClick)}
 render();
 if(isCommandCenterActive()&&!state&&!loading)load();
}
function render(){
 const panel=getPanel();if(!panel)return;
 const s=state||{unlocked:false,cluesFound:0,cluesRequired:6,phase:0,projectCompleted:false};
 if(!s.unlocked){
  const n=Math.max(0,Math.min(6,Number(s.cluesFound)||0));
  panel.innerHTML='<div class="bc-pbb-head"><div><small>PROJECT BLOOD · CASE FILE 001</small><h3>INVESTIGATION <em>BOARD</em></h3><p>Доска откроется после завершения кампании и сбора всех секретных улик.</p></div><span class="bc-pbb-lock">▣</span></div><div class="bc-pbb-locked-progress"><div><b>'+n+' / 6</b><small>СЕКРЕТНЫХ УЛИК СОБРАНО</small></div><i><span style="width:'+Math.round(n/6*100)+'%"></span></i></div><div class="bc-pbb-lock-note">'+(s.projectCompleted?'Осталось собрать секретные улики и завершить раскрытие материалов.':'Сначала заверши основную операцию PROJECT BLOOD.')+'</div>';
  return;
 }
 const links=Array.isArray(s.verifiedLinks)?s.verifiedLinks:[];
 const completed=!!s.completed;
 const selectedCards=cards.filter(c=>selected.has(c.id));
 const cardHtml=cards.map(c=>{
  const isSelected=selected.has(c.id),isSuspect=c.kind==='SUSPECT';
  return '<button type="button" class="bc-pbb-card '+(isSelected?'is-selected':'')+' bc-pbb-'+c.kind.toLowerCase()+'" data-pbb-card="'+c.id+'" '+(busy||completed?'disabled':'')+' aria-pressed="'+isSelected+'"><span class="bc-pbb-card-top"><small>'+c.kind+'</small><em>'+(isSelected?'✓':'＋')+'</em></span><span class="bc-pbb-art bc-pbb-art-'+c.art+'">'+(c.art==='wave'?'<i></i><i></i><i></i><i></i><i></i><i></i><i></i>':c.art==='badge'?'<b>01</b><small>BLOOD</small>':c.art==='core'?'<i></i><b>CORE 01</b>':c.art==='paper'?'<i></i><i></i><i></i><i></i>':'<b>?</b>')+'</span><b class="bc-pbb-card-title">'+c.title+'</b><small class="bc-pbb-card-sub">'+c.sub+'</small><span class="bc-pbb-card-desc">'+c.desc+'</span></button>';
 }).join('');
 const deductionHtml=deductions.map(d=>{
  const done=links.includes(d.id);
  return '<div class="bc-pbb-deduction '+(done?'is-done':'')+'"><span>'+(done?'✓':'0'+(deductions.indexOf(d)+1))+'</span><div><b>'+d.title+'</b><small>'+(done?'СВЯЗЬ ПОДТВЕРЖДЕНА':d.hint)+'</small></div><em>'+(done?'ПОДТВЕРЖДЕНО':'ОЖИДАЕТ')+'</em></div>';
 }).join('');
 const result=s.result?'<div class="bc-pbb-result '+(s.result.ok===false?'is-wrong':'')+'"><b>'+esc(s.result.title||'ОТЧЁТ')+'</b><p>'+esc(s.result.text||'')+'</p></div>':'';
 const finished=completed?'<div class="bc-pbb-complete"><span>✓</span><div><b>ДЕЛО ДОКАЗАНО</b><p>Три независимые цепочки подтверждены. Досье ZERO / 01 зафиксировано в архиве командира.</p></div></div>':'';
 panel.innerHTML='<div class="bc-pbb-head"><div><small>TACTICAL EVIDENCE LAB · CASE 001</small><h3>INVESTIGATION <em>BOARD</em></h3><p>Выбирай карточки и соединяй улики в логические цепочки. Каждый вывод проверяется сервером.</p></div><div class="bc-pbb-score"><b>'+links.length+'/3</b><small>ВЕРСИИ ДОКАЗАНЫ</small></div></div><div class="bc-pbb-board-meta"><span>◈ ДОСЬЕ ZERO / 01</span><span>ПОПЫТКИ: '+(Number(s.attempts)||0)+'</span><span>СОХРАНЕНИЕ: ОБЛАКО</span></div><div class="bc-pbb-columns"><div class="bc-pbb-evidence"><div class="bc-pbb-section-head"><b>МАТЕРИАЛЫ ДЕЛА</b><small>ФОТО · ДОКУМЕНТЫ · ПОДОЗРЕВАЕМЫЕ</small></div><div class="bc-pbb-card-grid">'+cardHtml+'</div></div><aside class="bc-pbb-sidebar"><div class="bc-pbb-section-head"><b>ЦЕПОЧКИ ВЫВОДОВ</b><small>3 ГИПОТЕЗЫ</small></div><div class="bc-pbb-deductions">'+deductionHtml+'</div><div class="bc-pbb-selection"><div><b>ВЫБРАНО: '+selectedCards.length+'</b><small>'+(selectedCards.length?'Нажми «Соединить», чтобы проверить версию.':'Выбери 3–4 карточки на доске.')+'</small></div><button type="button" data-pbb-connect '+(busy||completed||selectedCards.length<3||selectedCards.length>4?'disabled':'')+'>СОЕДИНИТЬ</button><button type="button" class="bc-pbb-clear" data-pbb-clear '+(busy||completed||!selectedCards.length?'disabled':'')+'>СБРОСИТЬ ВЫБОР</button></div><div class="bc-pbb-result-slot">'+result+'</div><div class="bc-pbb-submit-wrap"><button type="button" data-pbb-submit '+(busy||completed||links.length<3?'disabled':'')+'>ЗАВЕРШИТЬ РАССЛЕДОВАНИЕ</button><small>Нужны все три подтверждённые связи.</small></div></aside></div>'+finished+'<div class="bc-pbb-foot">ПРОВЕРКА ВЫВОДОВ · SERVER VERIFIED · ПРОГРЕСС СОХРАНЯЕТСЯ НА АККАУНТЕ</div>'; const revealButton=host()?.querySelector('[data-pbc-reveal]');
 if(revealButton){
  revealButton.disabled=busy||!completed;
  revealButton.textContent=completed?'РАСКРЫТЬ ЛИЧНОСТЬ ПРОТИВНИКА':'СНАЧАЛА ДОКАЖИ ВЕРСИЮ НА ДОСКЕ';
 }
}
async function load(){
 if(loading)return;loading=true;
 try{const r=await api('load');if(r?.error)throw r.error;state=r.data||{unlocked:false};selected.clear();render()}
 catch(e){const p=getPanel();if(p)p.innerHTML='<div class="bc-pbb-error">'+esc(e?.message||'Не удалось загрузить доску расследования.')+'</div>'}
 finally{loading=false}
}
async function action(name,nodes=[]){
 if(busy)return;busy=true;render();
 try{const r=await api(name,nodes);if(r?.error)throw r.error;state=r.data||state;if(name==='connect')selected.clear();if(name==='submit')selected.clear();render()}
 catch(e){state=state||{};state.result={ok:false,title:'ОПЕРАЦИЯ НЕ ВЫПОЛНЕНА',text:e?.message||'Сервер отклонил действие.'};render()}
 finally{busy=false;render()}
}
function onClick(e){
 const card=e.target.closest('[data-pbb-card]');
 if(card&&!busy&&!state?.completed){const id=card.dataset.pbbCard;if(selected.has(id))selected.delete(id);else if(selected.size<4)selected.add(id);render();return}
 if(e.target.closest('[data-pbb-clear]')){selected.clear();render();return}
 if(e.target.closest('[data-pbb-connect]')){if(selected.size>=3&&selected.size<=4)action('connect',Array.from(selected));return}
 if(e.target.closest('[data-pbb-submit]')){action('submit');return}
}
function watch(){
 const h=host();if(!h)return;
 ensure();
 if(observer)observer.disconnect();
 observer=new MutationObserver(()=>{if(h.querySelector('.bc-pbc-secret')&&!getPanel())ensure()});
 observer.observe(h,{childList:true,subtree:true});
}
const isCommandCenterActive=()=>{const page=document.getElementById('bcoin-central');return !!page&&!page.classList.contains('hidden')};
window.addEventListener('bc:auth-state',()=>{state=null;selected.clear();if(isCommandCenterActive()&&window.BloodChaosAuth?.isAuthenticated)load()});
window.addEventListener('bc-view-changed',()=>{if(isCommandCenterActive()&&host()?.querySelector('.bc-pbc-secret'))load()});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',watch,{once:true});else watch();
setTimeout(watch,1200);
})();