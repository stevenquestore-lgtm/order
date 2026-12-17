(()=> {
 'use strict';
 const root=document.getElementById('bcCommandCenter');
 if(!root)return;
 const attr=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const rooms={
  intel:{tag:'INTELLIGENCE DIVISION',name:'ЦЕНТР РАЗВЕДКИ',desc:'Поток оперативных данных · сектор наблюдения',accent:'cyan',scene:'<div class="bc-room-radar"><i></i><i></i><i></i><b>⌖</b><span>LIVE SCAN</span></div><div class="bc-room-wall"><i>CAM 01 <b>ONLINE</b></i><i>CAM 02 <b>ONLINE</b></i><i>CAM 03 <b>SEARCH</b></i></div><div class="bc-room-console"><span>СИГНАЛ</span><b>SCAN UI</b><i><em></em></i><small>ПЕРИМЕТР · СЕКТОР A</small></div>',action:'Запустить сканирование',status:'Декоративная сцена разведки · реальные находки учитываются в поручениях'},
  laboratory:{tag:'RESEARCH & DEVELOPMENT',name:'НАУЧНАЯ ЛАБОРАТОРИЯ',desc:'Экспериментальный блок · активные технологические протоколы',accent:'violet',scene:'<div class="bc-room-tank"><i></i><b>CORE<br>07</b><span>STABLE</span></div><div class="bc-room-lab-rack"><i></i><i></i><i></i><i></i><i></i></div><div class="bc-room-console"><span>РЕАКТОР</span><b>CORE-07</b><i><em></em></i><small>ОХЛАЖДЕНИЕ · НОРМА</small></div>',action:'Проверить реактор',status:'Визуальная модель лаборатории · реальное состояние исследований смотри в терминале'},
  arsenal:{tag:'WEAPONS & EQUIPMENT',name:'ОРУЖЕЙНЫЙ АРСЕНАЛ',desc:'Хранилище снаряжения · контроль комплектов и модулей',accent:'amber',scene:'<div class="bc-room-weapon-rack"><i>⚔<b>BP-12</b></i><i>▰<b>RIFLE</b></i><i>◈<b>ARMOR</b></i></div><div class="bc-room-armory-lock"><b>▣</b><span>SECURE VAULT</span></div><div class="bc-room-console"><span>ЗАПАСЫ</span><b>READY</b><i><em></em></i><small>ДОСТУП · ПОДТВЕРЖДЁН</small></div>',action:'Проверить хранилище',status:'Визуальная модель арсенала · реальное состояние комплектов смотри в хранилище'},
  logistics:{tag:'SUPPLY CHAIN CONTROL',name:'ЛОГИСТИЧЕСКИЙ УЗЕЛ',desc:'Маршруты снабжения · движение ресурсов и грузов',accent:'green',scene:'<div class="bc-room-conveyor"><i></i><i></i><i></i><b>▰</b></div><div class="bc-room-route"><span>DEPOT A</span><i></i><span>BASE HQ</span><i></i><span>SECTOR D</span></div><div class="bc-room-console"><span>ПОСТАВКИ</span><b>ROUTE UI</b><i><em></em></i><small>МАРШРУТЫ · АКТИВНЫ</small></div>',action:'Обновить маршруты',status:'Визуальная модель логистики · реальные поставки доступны в рабочем модуле'},
  security:{tag:'PERIMETER DEFENCE',name:'ПОСТ БЕЗОПАСНОСТИ',desc:'Система защиты базы · контроль тревог и периметра',accent:'red',scene:'<div class="bc-room-shield"><i></i><b>⬡</b><span>SHIELD ACTIVE</span></div><div class="bc-room-sensors"><i>GATE 01 <b>LOCKED</b></i><i>GATE 02 <b>LOCKED</b></i><i>DRONE <b>PATROL</b></i></div><div class="bc-room-console"><span>ЗАЩИТА</span><b>SHIELD UI</b><i><em></em></i><small>ПЕРИМЕТР · ЗАКРЫТ</small></div>',action:'Проверить периметр',status:'Визуальная модель периметра · реальные тревоги проверяются в модуле безопасности'}
 };
 const roomEquipment={
  intel:[['РАДАР ДАЛЬНЕГО ДЕЙСТВИЯ','Сканирует сигналы вокруг базы.','⌖'],['КАМЕРЫ НАБЛЮДЕНИЯ','Три канала видеоконтроля.','▣'],['АНАЛИЗАТОР ДАННЫХ','Обрабатывает найденные сигналы.','⌘']],
  laboratory:[['РЕАКТОР CORE-07','Контроль температуры и стабильности.','◉'],['ХИМИЧЕСКИЙ СТЕНД','Экспериментальные образцы.','⚗'],['ТЕРМИНАЛ ИССЛЕДОВАНИЙ','Панель технологических протоколов.','⌬']],
  arsenal:[['СТОЙКА СНАРЯЖЕНИЯ','Комплекты и защитное оснащение.','⚒'],['ЗАЩИЩЁННОЕ ХРАНИЛИЩЕ','Контроль доступа к запасам.','▣'],['СТАНЦИЯ КОМПЛЕКТАЦИИ','Подготовка экипировки.','◈']],
  logistics:[['КОНВЕЙЕР ПОСТАВОК','Перемещение грузов по базе.','▤'],['ДИСПЕТЧЕР МАРШРУТОВ','Три активных направления.','⇄'],['СКЛАД РЕСУРСОВ','Учёт и сортировка материалов.','▰']],
  security:[['ЭНЕРГОЩИТ','Защищает внешний периметр.','⬡'],['КОНТРОЛЬ ВОРОТ','Два защищённых входа.','▣'],['СЕНСОРЫ И ДРОНЫ','Патруль и раннее обнаружение.','⌁']]
 };
 const states={};
 const systemTargets={intel:'#bcCcDepartmentOps',laboratory:'#bcCcResearch',arsenal:'#bcCcArmory',logistics:'#bcCcMissions',security:'#bcCcDefense'};
 const systemNames={intel:'Поручения разведки и серверные награды',laboratory:'Исследования и запуск технологий',arsenal:'Чертежи и комплекты снаряжения',logistics:'Ежедневные поставки и ресурсные задания',security:'Оборонные модули и отражение тревоги'};
 const deviceTargets={intel:[['#bcUndergroundRoomExplorer','Открыт исследователь комнат: находки засчитываются в разведывательное поручение.'],['#bcUndergroundSecretCodex','Открыто секретное досье: изучай собранные улики.'],['#bcCcDepartmentOps','Открыты поручения разведки: прогресс и награда проверяются сервером.']],laboratory:[['#bcCcResearch [data-cc-project-card="lab_optimization"]','Открыт протокол оптимизации лаборатории. Запуск и списание ресурсов подтверждаются сервером.'],['#bcCcResearch [data-cc-project-card="recycling_matrix"]','Открыта матрица переработки. Доступность зависит от уровня лаборатории и прогресса.'],['#bcCcResearch','Открыт терминал исследований: здесь запускаются и завершаются реальные технологии.']],arsenal:[['#bcCcArmory .bc-cc-blueprints','Открыта стойка чертежей: здесь отображается коллекция из 12 схем, получаемых за операции UNDERGROUND.'],['#bcCcArmory .bc-cc-armory-summary','Открыто защищённое хранилище: здесь виден серверный статус коллекции и доступ к чертежам.'],['#bcCcArmory .bc-cc-kits','Открыта станция комплектации: собранные комплекты можно экипировать через серверную операцию.']],logistics:[['#bcCcMissions','Открыта доска ежедневных поставок: забирай только доступные серверные награды.'],['#bcCcGoals','Открыт диспетчер маршрутов: здесь показана ближайшая цель снабжения и путь к ней.'],['#bcCcResources','Открыт склад ресурсов: текущие запасы сплава, данных и энергоячеек.']],security:[['#bcCcDefense .bc-cc-defense-modules','Открыты модули защиты: турели, энергощит и сенсорная сеть. Улучшения подтверждаются сервером.'],['#bcCcDefense .bc-cc-alert','Открыт пульт тревоги: развёртывание обороны доступно только по серверному статусу события.'],['#bcCcDefense .bc-cc-defense-overview','Открыта сводка периметра: сравнение мощности защиты и уровня угрозы.']]};
 function openSystem(id,targetOverride,labelOverride){const selector=targetOverride||systemTargets[id],target=selector&&document.querySelector(selector);if(!target)return false;let parent=target;while(parent&&parent!==root){if(parent.tagName==='DETAILS')parent.open=true;parent=parent.parentElement}const focus=()=>{target.scrollIntoView({behavior:'smooth',block:'center'});target.classList.remove('bc-room-target-pulse');void target.offsetWidth;target.classList.add('bc-room-target-pulse')};if(!root.contains(target)){document.querySelector('.tab[data-tab="bcoin-central"]')?.click();window.setTimeout(focus,130)}else focus();const panel=root.querySelector('.bc-cc-room-interior');const label=panel?.querySelector('[data-room-console-status]');if(label)label.textContent=labelOverride||('Открыт действующий модуль: '+systemNames[id]+'. Дальнейшие действия подтверждаются сервером.');return true}
 let observer;
 function selectedId(){
  const b=root.querySelector('.bc-cc-map-building.is-selected');
  return b?.getAttribute('data-cc-dept-select')||'intel';
 }
 function render(){
  const host=root.querySelector('.bc-cc-dept-screen-body');
  if(!host)return;
  const id=selectedId(),room=rooms[id]||rooms.intel;
  let panel=host.querySelector('.bc-cc-room-interior');
  if(panel?.dataset.department===id)return;
  if(panel)panel.remove();
  const state=states[id]||{active:false,count:0};
  panel=document.createElement('section');
  panel.className='bc-cc-room-interior bc-room-'+room.accent;
  panel.dataset.department=id;
  panel.innerHTML='<div class="bc-room-topline"><span><i></i>'+room.tag+'</span><b>FACILITY ACCESS · '+String((state.count||0)+1).padStart(2,'0')+'</b></div><div class="bc-room-heading"><div><small>ВНУТРЕННЕЕ ПОМЕЩЕНИЕ · '+id.toUpperCase()+'</small><h3>'+room.name+'</h3><p>'+room.desc+'</p></div><span class="bc-room-live"><i></i> ВИЗУАЛЬНАЯ МОДЕЛЬ</span></div><div class="bc-room-scene">'+room.scene+'<div class="bc-room-floor"></div><div class="bc-room-scanline"></div></div><div class="bc-room-footer"><div><small>СОСТОЯНИЕ ОБЪЕКТА</small><b data-room-status>'+room.status+'</b></div><div class="bc-room-footer-actions"><button type="button" data-room-enter="'+id+'">ВОЙТИ В ПОМЕЩЕНИЕ <span>→</span></button><button type="button" data-room-action="'+id+'">'+'ОТКРЫТЬ РАБОЧИЙ МОДУЛЬ'+' <span>↗</span></button></div></div><section class="bc-room-deep-screen" data-room-screen hidden><header><button type="button" data-room-back="1">← НАЗАД К КАРТЕ</button><div><small>FACILITY INTERIOR · '+room.tag+'</small><h4>'+room.name+'</h4><p>'+room.desc+'</p></div><span class="bc-room-live"><i></i> ВИЗУАЛЬНАЯ МОДЕЛЬ</span></header><div class="bc-room-deep-hero">'+room.scene+'</div><div class="bc-room-equipment-grid" data-room-equipment></div><div class="bc-room-deep-console"><div><small>ЛОКАЛЬНЫЙ ПУЛЬТ УПРАВЛЕНИЯ</small><b data-room-console-status>Все системы готовы к проверке</b></div><button type="button" data-room-console="'+id+'">ОТКРЫТЬ РАБОЧИЙ МОДУЛЬ</button></div><small class="bc-room-local-note">Оборудование ведёт к существующим системам COMMAND CENTER. Награды, расходы ресурсов и прогресс подтверждаются действующими серверными операциями.</small></section>';
  host.prepend(panel);
 }
 root.addEventListener('click',e=>{
  const enter=e.target.closest('[data-room-enter]');
  if(enter&&root.contains(enter)){
   const panel=enter.closest('.bc-cc-room-interior'),screen=panel?.querySelector('[data-room-screen]');
   if(panel&&screen){panel.classList.add('is-entering');setTimeout(()=>{panel.classList.remove('is-entering');panel.classList.add('is-inside');screen.hidden=false;const grid=screen.querySelector('[data-room-equipment]');const id=enter.getAttribute('data-room-enter');grid.innerHTML=(roomEquipment[id]||[]).map((item,i)=>{const route=deviceTargets[id]?.[i]||null;return '<article class="bc-room-equipment"><span>'+attr(item[2])+'</span><div><b>'+attr(item[0])+'</b><small>'+attr(item[1])+'</small></div><button type="button" data-room-device="'+i+'" data-room-system="'+attr(id)+'"'+(route?' data-room-target="'+attr(route[0])+'" data-room-description="'+attr(route[1])+'"':'')+'>ОТКРЫТЬ СИСТЕМУ</button><em>ГОТОВО</em></article>'}).join('')},260)}
   return;
  }
  const back=e.target.closest('[data-room-back]');
  if(back){const panel=back.closest('.bc-cc-room-interior');if(panel){panel.classList.remove('is-inside');const screen=panel.querySelector('[data-room-screen]');if(screen)screen.hidden=true}return}
  const device=e.target.closest('[data-room-device]');
  if(device){const id=device.getAttribute('data-room-system'),target=device.getAttribute('data-room-target'),description=device.getAttribute('data-room-description');const card=device.closest('.bc-room-equipment');if(card&&id){const ok=openSystem(id,target,description);const status=card.querySelector('em');if(status)status.textContent=ok?'МОДУЛЬ ОТКРЫТ':'НЕТ ДОСТУПА';if(ok){device.textContent='ПЕРЕЙТИ ЕЩЁ РАЗ';card.classList.add('is-inspected')}}return}
  const consoleBtn=e.target.closest('[data-room-console]');
  if(consoleBtn){const id=consoleBtn.getAttribute('data-room-console');const ok=openSystem(id);const screen=consoleBtn.closest('[data-room-screen]');const label=screen?.querySelector('[data-room-console-status]');if(label&&!ok)label.textContent='Не удалось открыть модуль. Проверь доступность COMMAND CENTER.';consoleBtn.textContent=ok?'ОТКРЫТЬ МОДУЛЬ ЕЩЁ РАЗ':'МОДУЛЬ НЕДОСТУПЕН';consoleBtn.classList.toggle('is-complete',ok);return}
  const btn=e.target.closest('[data-room-action]');
  if(!btn||!root.contains(btn))return;
  const id=btn.getAttribute('data-room-action');
  const ok=openSystem(id);
  const status=btn.closest('.bc-cc-room-interior')?.querySelector('[data-room-status]');
  if(status)status.textContent=ok?'Открыт действующий модуль. Результат операций подтверждается сервером.':'Рабочий модуль пока недоступен.';
  btn.textContent=ok?'ПЕРЕЙТИ К МОДУЛЮ ЕЩЁ РАЗ':'МОДУЛЬ НЕДОСТУПЕН';
  btn.classList.toggle('is-complete',ok);
 });
 observer=new MutationObserver(()=>render());
 observer.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
 render();
 setTimeout(render,250);
 setTimeout(render,1000);
})();