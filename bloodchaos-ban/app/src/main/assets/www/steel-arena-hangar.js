(()=>{'use strict';
const byId=id=>document.getElementById(id);
const root=byId('gameRoot');
if(!root)return;
const vehicleInfo={
 medium:{name:'BC-01 VANGUARD',role:'СРЕДНИЙ ТАНК · УНИВЕРСАЛ',hp:100,speed:9,damage:34,reload:'4.8 c',rank:'I'},
 scout:{name:'BC-02 SPECTER',role:'ЛЁГКИЙ ТАНК · РАЗВЕДКА',hp:75,speed:13,damage:24,reload:'3.6 c',rank:'I'},
 heavy:{name:'BC-03 BASTION',role:'ТЯЖЁЛЫЙ ТАНК · ПРОРЫВ',hp:145,speed:6.5,damage:52,reload:'7.0 c',rank:'I'},
 assault:{name:'BC-04 BREAKER',role:'ШТУРМОВОЙ ТАНК · ПРОРЫВ ЛИНИИ',hp:125,speed:8,damage:42,reload:'5.5 c',rank:'II'},
 destroyer:{name:'BC-05 HUNTER',role:'ПТ-САУ · ТОЧНЫЙ УРОН',hp:90,speed:7,damage:58,reload:'9.0 c',rank:'II'},
 artillery:{name:'BC-06 THUNDER',role:'АРТИЛЛЕРИЯ · ТЯЖЁЛЫЙ ЗАЛП',hp:70,speed:6,damage:72,reload:'11.0 c',rank:'III'}
};
let mounted=false,activeTab='garage',launching=false;
function setTab(tab){
 activeTab=tab;
 document.querySelectorAll('[data-sa-tab]').forEach(button=>button.classList.toggle('active',button.dataset.saTab===tab));
 document.querySelectorAll('[data-sa-panel]').forEach(panel=>panel.hidden=panel.dataset.saPanel!==tab);
 if(tab==='upgrades'){
  const open=byId('workshopOpen'),panel=byId('workshopPanel');
  if(open&&panel&&panel.hidden)open.click();
 }
 if(tab==='modules')window.BCSteelModules?.openPanel?.();
 if(tab==='equipment')window.BCSteelEquipment?.openPanel?.();
 if(tab==='progression')window.BCSteelProgression?.open?.();
}
function selectedVehicle(){
 const selected=document.querySelector('[data-class].selected');
 return selected?.dataset.class||'medium';
}
function renderVehicle(){
 const id=selectedVehicle(),v=vehicleInfo[id]||vehicleInfo.medium;
 const source=window.BCSteelArenaStats?.()||{},permanent=source.permanent||{};
 const modules=window.BCSteelModules?.getBonuses?.()||{},equipment=window.BCSteelEquipment?.getBonuses?.()||{};
 const hp=Math.round(v.hp+(Number(permanent.armor)||0)*8+(modules.hp||0)+(equipment.hp||0));
 const speed=v.speed*(1+(Number(permanent.engine)||0)*.025+(modules.speed||0)+(equipment.speed||0));
 const damage=v.damage*(1+(Number(permanent.cannon)||0)*.05+(modules.damage||0)+(equipment.damage||0));
 const reloadBase=parseFloat(v.reload)||0;
 const reload=reloadBase*(1-(Number(permanent.reload)||0)*.035-(modules.reload||0)-(equipment.reload||0));
 const name=byId('saVehicleName'),role=byId('saVehicleRole'),hpNode=byId('saStatHp'),speedNode=byId('saStatSpeed'),damageNode=byId('saStatDamage'),reloadNode=byId('saStatReload'),rank=byId('saVehicleRank');
 if(name)name.textContent=v.name;
 if(role)role.textContent=v.role;
 if(hpNode)hpNode.textContent=String(hp);
 if(speedNode)speedNode.textContent=(speed*7.2).toFixed(0);
 if(damageNode)damageNode.textContent=String(Math.round(damage));
 if(reloadNode)reloadNode.textContent=reload.toFixed(1)+' c';
 if(rank)rank.textContent='КЛАСС '+v.rank;
 document.querySelectorAll('[data-class]').forEach(button=>button.classList.toggle('sa-current',button.dataset.class===id));
}
window.addEventListener('bc-steel-modules-updated',renderVehicle);
window.addEventListener('bc-steel-equipment-updated',renderVehicle);
window.addEventListener('bc-steel-effective-stats-updated',renderVehicle);
function syncWallet(){
 const oldBalance=byId('garageCredits'),oldStatus=byId('garageStatus'),balance=byId('saWalletValue'),status=byId('saConnection');
 if(balance&&oldBalance)balance.textContent=oldBalance.textContent;
 if(status&&oldStatus)status.textContent=oldStatus.textContent;
}
function mount(){
 if(mounted)return;
 const menu=byId('menuScreen');
 if(!menu||menu.classList.contains('hidden'))return;
 const copy=menu.querySelector('.menu-copy');
 if(!copy)return;
 const tankChoice=copy.querySelector('.tank-choice');
 const balance=copy.querySelector('.garage-balance');
 const workshopEntry=copy.querySelector('.workshop-entry');
 const workshopPanel=copy.querySelector('.workshop-panel');
 const paintHeading=copy.querySelector('.paint-heading');
 const paintChoice=copy.querySelector('.paint-choice');
 const arenaSelect=copy.querySelector('.arena-select');
 const actions=copy.querySelector('.menu-actions');
 if(!tankChoice||!balance||!actions)return;
 mounted=true;
 const screen=document.createElement('section');
 screen.id='hangarScreen';
 screen.className='sa-hangar';
 screen.setAttribute('aria-label','Ангар Steel Arena');
 screen.innerHTML=`
  <header class="sa-topbar">
   <div class="sa-brand"><span class="sa-emblem">BC</span><span><small>BLOODCHAOS · ARMORED DIVISION</small><b>STEEL <i>ARENA</i></b></span></div>
   <div class="sa-top-meta"><span class="sa-online-dot"></span><span>ТЕХНИЧЕСКИЙ АНГАР</span><span class="sa-build">REBUILT / 01</span></div>
   <div class="sa-wallet"><small>ВАШ БАЛАНС</small><b><span>◆</span><strong id="saWalletValue">0</strong> BC</b><small id="saConnection">СИНХРОНИЗАЦИЯ…</small></div>
   <button type="button" class="sa-minimize" data-sa-minimize aria-label="Свернуть ангар" title="Свернуть ангар">−</button>
  </header>
  <div class="sa-main">
   <aside class="sa-left-rail">
    <div class="sa-section-label">КОМАНДНЫЙ ЦЕНТР <span>01 / GARAGE</span></div>
    <div class="sa-heading"><small>ОПЕРАТИВНЫЙ АВТОПАРК</small><h1>ТВОЯ<br><em>МАШИНА.</em></h1><p>Выбери боевую единицу, подготовь конфигурацию и отправляйся на задание.</p></div>
    <nav class="sa-tabs" aria-label="Разделы ангара">
     <button type="button" data-sa-tab="garage" class="active"><span>01</span> ТЕХНИКА</button>
     <button type="button" data-sa-tab="upgrades"><span>02</span> МОДЕРНИЗАЦИЯ</button>
     <button type="button" data-sa-tab="modules"><span>03</span> МОДУЛИ</button>
     <button type="button" data-sa-tab="equipment"><span>04</span> ОСНАЩЕНИЕ</button>
     <button type="button" data-sa-tab="progression"><span>05</span> ПРОГРЕСС</button>
     <button type="button" data-sa-tab="appearance"><span>06</span> КОЛЛЕКЦИЯ</button>
     <button type="button" data-sa-tab="mission"><span>07</span> ВЫХОД В БОЙ</button>
    </nav>
    <div class="sa-vehicle-detail">
     <div class="sa-detail-top"><span id="saVehicleRank">КЛАСС I</span><span>БОЕВАЯ ЕДИНИЦА</span></div>
     <h2 id="saVehicleName">BC-01 VANGUARD</h2><p id="saVehicleRole">СРЕДНИЙ ТАНК · УНИВЕРСАЛ</p>
     <div class="sa-stats">
      <div><small>ПРОЧНОСТЬ</small><b id="saStatHp">100</b><i>HP</i></div>
      <div><small>СКОРОСТЬ</small><b id="saStatSpeed">9</b><i>КМ/Ч</i></div>
      <div><small>УРОН</small><b id="saStatDamage">34</b><i>ЕД.</i></div>
      <div><small>ПЕРЕЗАРЯДКА</small><b id="saStatReload">4.8 c</b><i>СЕК.</i></div>
     </div>
    </div>
   </aside>
   <section class="sa-content">
    <div class="sa-content-head"><div><small>GARAGE / VEHICLE SELECTION</small><b>АНГАР <i>09</i></b></div><div class="sa-content-mark">BC / TACTICAL SYSTEMS</div></div>
    <div class="sa-panel" data-sa-panel="garage">
     <div class="sa-panel-title"><span>КОЛЛЕКЦИЯ ТЕХНИКИ</span><small>ВЫБЕРИ МАШИНУ ДЛЯ ОСМОТРА</small></div>
     <div id="saVehicleSlot"></div>
     <div class="sa-hint"><span>↻</span> Модель можно осмотреть вращением пальцем или мышью.</div>
     <div class="sa-garage-footer"><div><small>СОСТОЯНИЕ АНГАРА</small><b>СОХРАНЕНИЕ СИНХРОНИЗИРУЕТСЯ С СЕРВЕРОМ</b></div><span>● ACTIVE</span></div>
    </div>
    <div class="sa-panel" data-sa-panel="upgrades" hidden>
     <div class="sa-panel-title"><span>ТЕХНИЧЕСКИЙ ОТСЕК</span><small>ПОСТОЯННОЕ РАЗВИТИЕ · BCOIN</small></div>
     <div id="saWorkshopSlot"></div>
    </div>
    <div class="sa-panel" data-sa-panel="modules" hidden>
     <div class="sa-panel-title"><span>МОДУЛЬНЫЙ ЦЕХ</span><small>5 СЛОТОВ · 20 МОДУЛЕЙ · ОТДЕЛЬНО ДЛЯ КАЖДОГО ТАНКА</small></div>
     <div id="steelModulesGrid" class="steel-modules-grid"></div>
     <small id="steelModulesStatus" class="steel-modules-status" aria-live="polite">ЗАГРУЗКА МОДУЛЬНОЙ СИСТЕМЫ…</small>
    </div>
    <div class="sa-panel" data-sa-panel="equipment" hidden>
     <div class="sa-panel-title"><span>ТАКТИЧЕСКИЙ АРСЕНАЛ</span><small>3 СЛОТА · 9 АКСЕССУАРОВ · СОБСТВЕННЫЙ КОМПЛЕКТ ДЛЯ КАЖДОГО ТАНКА</small></div>
     <div class="steel-equipment-grid" id="steelEquipmentGrid"></div>
     <small class="steel-equipment-status" id="steelEquipmentStatus" aria-live="polite">ЗАГРУЗКА ТАКТИЧЕСКОГО ОСНАЩЕНИЯ…</small>
    </div>
    <div class="sa-panel" id="saPanelProgression" data-sa-panel="progression" hidden>
     <div class="sa-panel-title"><span>БОЕВАЯ ПРОГРЕССИЯ</span><small>РАНГИ · ЕЖЕДНЕВНЫЕ КОНТРАКТЫ · ТОЛЬКО BCOIN</small></div>
     <div id="steelProgressionGrid" class="steel-progression-grid"></div>
     <small id="steelProgressionStatus" class="steel-progression-status" aria-live="polite">ЗАГРУЗКА ПРОГРЕССА…</small>
    </div>
    <div class="sa-panel" data-sa-panel="appearance" hidden>
     <div class="sa-panel-title"><span>КОЛЛЕКЦИЯ КОМАНДИРА</span><small>КАМУФЛЯЖ · ЭМБЛЕМЫ · ТРОФЕИ · ДЕКОР</small></div>
     <div id="saPaintSlot"></div>
     <div class="steel-cosmetic-collection"><div class="steel-cosmetic-intro"><b>КОЛЛЕКЦИЯ КОМАНДИРА</b><span>ЭМБЛЕМЫ · ТРОФЕИ · ДЕКОР · ПОКУПКА ЗА BCOIN</span></div><div id="steelCosmeticGrid" class="steel-cosmetic-grid"></div><small id="steelCosmeticStatus" class="steel-cosmetic-status" aria-live="polite">ЗАГРУЗКА КОЛЛЕКЦИИ…</small></div>
    </div>
    <div class="sa-panel" data-sa-panel="mission" hidden>
     <div class="sa-panel-title"><span>ПОДГОТОВКА ОПЕРАЦИИ</span><small>ВЫБЕРИ СЦЕНАРИЙ И ПОЛЕ БОЯ</small></div>
     <div id="saMissionSlot"></div>
     <div class="sa-mission-note"><b>НАГРАДА ЗА БОЙ</b><span>BCoin начисляются после подтверждения результата сервером. Итог зависит от проверенной активности и правил режима.</span></div>
    </div>
   </section>
  </div>
  <footer class="sa-footer"><div class="sa-footer-note"><span class="sa-footer-led"></span><span>СИСТЕМА ГОТОВА К РАЗВЁРТЫВАНИЮ</span></div><div id="saActionSlot"></div></footer>
  <div class="sa-model-caption"><small>ВЫБРАННАЯ БОЕВАЯ ЕДИНИЦА</small><b>BC ARMORED VEHICLE SYSTEMS</b></div>
 </section>`;
 root.appendChild(screen);
 const restore=document.createElement('button');restore.type='button';restore.id='saHangarRestore';restore.hidden=true;restore.textContent='↗ АНГАР';restore.setAttribute('aria-label','Развернуть ангар');root.appendChild(restore);
 const showHangar=()=>{screen.hidden=false;restore.hidden=true;menu.classList.add('hidden');root.classList.add('sa-hangar-open');setTab(activeTab);renderVehicle();syncWallet();window.dispatchEvent(new Event('resize'))};
 const hideHangar=(showRestore=true)=>{screen.hidden=true;root.classList.remove('sa-hangar-open');restore.hidden=!showRestore;window.dispatchEvent(new Event('resize'))};
 screen.querySelector('[data-sa-minimize]')?.addEventListener('click',hideHangar);restore.addEventListener('click',showHangar);
 const slots={
  saVehicleSlot:tankChoice,
  saWorkshopSlot:null,
  saPaintSlot:null,
  saMissionSlot:arenaSelect,
  saActionSlot:actions
 };
 const garageTab=screen.querySelector('[data-sa-panel="garage"]');
 const upgradesTab=screen.querySelector('[data-sa-panel="upgrades"]');
 const appearanceTab=screen.querySelector('[data-sa-panel="appearance"]');
 const missionTab=screen.querySelector('[data-sa-panel="mission"]');
 if(balance){balance.classList.add('sa-balance-source');garageTab.insertBefore(balance,byId('saVehicleSlot'))}
 if(workshopEntry){upgradesTab.querySelector('#saWorkshopSlot').appendChild(workshopEntry)}
 if(workshopPanel){upgradesTab.querySelector('#saWorkshopSlot').appendChild(workshopPanel)}
 if(paintHeading)appearanceTab.querySelector('#saPaintSlot').appendChild(paintHeading);
 if(paintChoice)appearanceTab.querySelector('#saPaintSlot').appendChild(paintChoice);
 if(arenaSelect)missionTab.querySelector('#saMissionSlot').appendChild(arenaSelect);
 if(actions)screen.querySelector('#saActionSlot').appendChild(actions);
 const side=menu.querySelector('.menu-side');
 if(side)side.hidden=true;
 const topLine=menu.querySelector('.menu-topline');
 if(topLine)topLine.hidden=true;
 const footer=menu.querySelector('.menu-footer');
 if(footer)footer.hidden=true;
 menu.classList.add('hidden');
 screen.hidden=false;root.classList.add('sa-hangar-open');
 screen.querySelectorAll('[data-sa-tab]').forEach(button=>button.addEventListener('click',()=>setTab(button.dataset.saTab)));
 const vehicleObserver=new MutationObserver(renderVehicle);
 vehicleObserver.observe(tankChoice,{subtree:true,attributes:true,attributeFilter:['class']});
 const balanceObserver=new MutationObserver(syncWallet);
 if(balance)balanceObserver.observe(balance,{subtree:true,childList:true,characterData:true,attributes:true});
 const status=byId('garageStatus');
 if(status)new MutationObserver(()=>{syncWallet();const value=status.textContent||'';if(launching&&/сервер не подтвердил|сервер ангара не ответил|сначала восстанови|не выдал номер|не удалось запустить/i.test(value)){launching=false;showHangar()}}).observe(status,{childList:true,characterData:true,subtree:true});
 const start=byId('startGame');
 if(start)start.addEventListener('click',()=>{launching=true;hideHangar(false)},{capture:true});
 const back=byId('backToMenu');
 if(back)back.addEventListener('click',()=>{launching=false;showHangar()});
 const exit=byId('exitGame');
 if(exit)exit.addEventListener('click',()=>{launching=false;showHangar()});
 const originalStatus=byId('garageStatus');
 if(originalStatus)syncWallet();
 renderVehicle();setTab('garage');syncWallet();
 window.BCSteelModules?.load?.();
 window.BCSteelEquipment?.load?.();
}
const observer=new MutationObserver(mount);
observer.observe(root,{subtree:true,attributes:true,attributeFilter:['class']});
if(!byId('menuScreen')?.classList.contains('hidden'))mount();
})();