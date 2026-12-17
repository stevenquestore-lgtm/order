(()=> {
 'use strict';
 const root=document.getElementById('bcCommandCenter');
 if(!root)return;
 const rooms={
  intel:{tag:'INTELLIGENCE DIVISION',name:'ЦЕНТР РАЗВЕДКИ',desc:'Поток оперативных данных · сектор наблюдения',accent:'cyan',scene:'<div class="bc-room-radar"><i></i><i></i><i></i><b>⌖</b><span>LIVE SCAN</span></div><div class="bc-room-wall"><i>CAM 01 <b>ONLINE</b></i><i>CAM 02 <b>ONLINE</b></i><i>CAM 03 <b>SEARCH</b></i></div><div class="bc-room-console"><span>СИГНАЛ</span><b>94.8%</b><i><em></em></i><small>ПЕРИМЕТР · СЕКТОР A</small></div>',action:'Запустить сканирование',status:'Сканер ожидает команду'},
  laboratory:{tag:'RESEARCH & DEVELOPMENT',name:'НАУЧНАЯ ЛАБОРАТОРИЯ',desc:'Экспериментальный блок · активные технологические протоколы',accent:'violet',scene:'<div class="bc-room-tank"><i></i><b>CORE<br>07</b><span>STABLE</span></div><div class="bc-room-lab-rack"><i></i><i></i><i></i><i></i><i></i></div><div class="bc-room-console"><span>РЕАКТОР</span><b>36.2°</b><i><em></em></i><small>ОХЛАЖДЕНИЕ · НОРМА</small></div>',action:'Проверить реактор',status:'Реактор работает стабильно'},
  arsenal:{tag:'WEAPONS & EQUIPMENT',name:'ОРУЖЕЙНЫЙ АРСЕНАЛ',desc:'Хранилище снаряжения · контроль комплектов и модулей',accent:'amber',scene:'<div class="bc-room-weapon-rack"><i>⚔<b>BP-12</b></i><i>▰<b>RIFLE</b></i><i>◈<b>ARMOR</b></i></div><div class="bc-room-armory-lock"><b>▣</b><span>SECURE VAULT</span></div><div class="bc-room-console"><span>ЗАПАСЫ</span><b>READY</b><i><em></em></i><small>ДОСТУП · ПОДТВЕРЖДЁН</small></div>',action:'Проверить хранилище',status:'Хранилище закрыто и защищено'},
  logistics:{tag:'SUPPLY CHAIN CONTROL',name:'ЛОГИСТИЧЕСКИЙ УЗЕЛ',desc:'Маршруты снабжения · движение ресурсов и грузов',accent:'green',scene:'<div class="bc-room-conveyor"><i></i><i></i><i></i><b>▰</b></div><div class="bc-room-route"><span>DEPOT A</span><i></i><span>BASE HQ</span><i></i><span>SECTOR D</span></div><div class="bc-room-console"><span>ПОСТАВКИ</span><b>3 ROUTES</b><i><em></em></i><small>МАРШРУТЫ · АКТИВНЫ</small></div>',action:'Обновить маршруты',status:'Три маршрута снабжения активны'},
  security:{tag:'PERIMETER DEFENCE',name:'ПОСТ БЕЗОПАСНОСТИ',desc:'Система защиты базы · контроль тревог и периметра',accent:'red',scene:'<div class="bc-room-shield"><i></i><b>⬡</b><span>SHIELD ACTIVE</span></div><div class="bc-room-sensors"><i>GATE 01 <b>LOCKED</b></i><i>GATE 02 <b>LOCKED</b></i><i>DRONE <b>PATROL</b></i></div><div class="bc-room-console"><span>ЗАЩИТА</span><b>100%</b><i><em></em></i><small>ПЕРИМЕТР · ЗАКРЫТ</small></div>',action:'Проверить периметр',status:'Периметр защищён · угроз не обнаружено'}
 };
 const states={};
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
  panel.innerHTML='<div class="bc-room-topline"><span><i></i>'+room.tag+'</span><b>FACILITY ACCESS · '+String((state.count||0)+1).padStart(2,'0')+'</b></div><div class="bc-room-heading"><div><small>ВНУТРЕННЕЕ ПОМЕЩЕНИЕ · '+id.toUpperCase()+'</small><h3>'+room.name+'</h3><p>'+room.desc+'</p></div><span class="bc-room-live"><i></i> SYSTEM LIVE</span></div><div class="bc-room-scene">'+room.scene+'<div class="bc-room-floor"></div><div class="bc-room-scanline"></div></div><div class="bc-room-footer"><div><small>СОСТОЯНИЕ ОБЪЕКТА</small><b data-room-status>'+((state.active)?'Проверка завершена · система в норме':room.status)+'</b></div><button type="button" data-room-action="'+id+'">'+(state.active?'ПОВТОРИТЬ ПРОВЕРКУ':room.action)+' <span>↗</span></button></div>';
  host.prepend(panel);
 }
 root.addEventListener('click',e=>{
  const btn=e.target.closest('[data-room-action]');
  if(!btn||!root.contains(btn))return;
  const id=btn.getAttribute('data-room-action'),room=rooms[id];
  if(!room)return;
  const state=states[id]||(states[id]={active:false,count:0});
  state.active=true;state.count++;
  const status=btn.closest('.bc-cc-room-interior')?.querySelector('[data-room-status]');
  if(status)status.textContent=({intel:'Сканирование завершено · новые сигналы не обнаружены',laboratory:'Диагностика завершена · реактор в норме',arsenal:'Инвентаризация завершена · комплектность 100%',logistics:'Маршруты проверены · задержек не обнаружено',security:'Периметр проверен · угроз не обнаружено'})[id];
  btn.innerHTML='ПОВТОРИТЬ ПРОВЕРКУ <span>↗</span>';
  btn.classList.add('is-complete');
 });
 observer=new MutationObserver(()=>render());
 observer.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
 render();
 setTimeout(render,250);
 setTimeout(render,1000);
})();