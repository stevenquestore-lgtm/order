(()=> {
 const root=document.getElementById('bcCommandCenter');if(!root)return;
 const $=id=>document.getElementById(id);
 let authenticated=!!window.BloodChaosAuth?.isAuthenticated,state=null,busy=false,defenseBusy=false;
 const fmt=n=>new Intl.NumberFormat('ru-RU').format(Math.max(0,Number(n)||0));
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function cost(level,data){const c=data?.upgradeCosts||{};return {alloy:Math.max(10,Number(c.alloy??35)+level*20),data:Math.max(8,Number(c.data??20)+level*15),energy:Math.max(6,Number(c.energy??15)+level*12)}}
 function render(data){
  if(!data)return;state=data;
  const level=Number(data.baseLevel)||1;
  $('bcCcLevel').textContent='УРОВЕНЬ '+String(level).padStart(2,'0')+' / 50';
  $('bcCcXp').textContent=fmt(data.totalUpgrades)+' / 49 улучшений базы';
  $('bcCcProgress').style.width=Math.min(100,(level/50)*100)+'%';
  const r=data.resources||{};
  $('bcCcResources').innerHTML=[['СПЛАВ','alloy','▰'],['ДАННЫЕ','data','⌘'],['ЭНЕРГОЯЧЕЙКИ','energy','ϟ']].map(([label,key,icon])=>'<div class="bc-cc-resource"><span>'+icon+'</span><small>'+label+'</small><b>'+fmt(r[key])+'</b></div>').join('');
  $('bcCcDepartments').innerHTML=(data.departments||[]).map(d=>{
   const lv=Number(d.level)||0,c=cost(lv,data),max=lv>=10;
   return '<article class="bc-cc-dept"><div class="bc-cc-dept-head"><span>'+esc(d.icon)+'</span><div><small>'+esc(d.subtitle)+'</small><b>'+esc(d.name)+'</b></div><strong>LVL '+lv+' / 10</strong></div><p>'+esc(d.description)+'</p><div class="bc-cc-levelbar"><i style="width:'+(lv*10)+'%"></i></div><small class="bc-cc-bonus">'+esc(d.bonus)+'</small><small class="bc-cc-bonus">АКТИВНЫЙ ЭФФЕКТ: '+esc(d.perk||'—')+'</small><div class="bc-cc-cost"><span>▰ '+fmt(c.alloy)+'</span><span>⌘ '+fmt(c.data)+'</span><span>ϟ '+fmt(c.energy)+'</span></div><button type="button" data-cc-upgrade="'+esc(d.id)+'" '+(max?'disabled':'')+'>'+(max?'МАКСИМАЛЬНЫЙ УРОВЕНЬ':'УЛУЧШИТЬ ОТДЕЛ')+'</button></article>';
  }).join('');
  $('bcCcMissions').innerHTML=(data.missions||[]).map(m=>'<article class="bc-cc-mission"><div><small>DAILY COMMAND</small><b>'+esc(m.title)+'</b><p>'+esc(m.description)+'</p><span>НАГРАДА: ▰ '+fmt(m.reward.alloy)+' · ⌘ '+fmt(m.reward.data)+' · ϟ '+fmt(m.reward.energy)+'</span></div><button type="button" data-cc-mission="'+esc(m.id)+'" '+(m.claimed?'disabled':'')+'>'+(m.claimed?'ПОЛУЧЕНО ✓':'ПОЛУЧИТЬ ПОСТАВКУ')+'</button></article>').join('');
  $('bcCcMilestones').innerHTML=(data.milestones||[]).map(m=>'<div class="bc-cc-milestone '+(m.unlocked?'is-open':'')+'"><b>LVL '+m.level+'</b><div><strong>'+esc(m.title)+'</strong><small>'+esc(m.description)+'</small></div><span>'+(m.unlocked?'ОТКРЫТО':'ЗАКРЫТО')+'</span></div>').join('');
  const researchProjects=Array.isArray(data.researchProjects)?data.researchProjects:[];
  const researchBranches=[['intel','РАЗВЕДКА'],['laboratory','ЛАБОРАТОРИЯ'],['arsenal','АРСЕНАЛ'],['logistics','ЛОГИСТИКА'],['security','БЕЗОПАСНОСТЬ']];
  const researchDone=researchProjects.filter(p=>p.status==='unlocked').length;
  const researchActive=researchProjects.find(p=>p.status==='researching');
  const researchBranchHtml=researchBranches.map(([id,name])=>{const list=researchProjects.filter(p=>p.department===id),done=list.filter(p=>p.status==='unlocked').length;return '<div class="bc-cc-research-branch"><div><b>'+name+'</b><small>'+done+' / '+list.length+' ТЕХНОЛОГИЙ</small></div><i><span style="width:'+(list.length?done/list.length*100:0)+'%"></span></i></div>'}).join('');
  $('bcCcResearch').innerHTML='<div class="bc-cc-research-overview"><div class="bc-cc-research-overview-top"><div><small>ТЕХНОЛОГИЧЕСКИЙ ПРОГРЕСС</small><b>'+researchDone+' / '+researchProjects.length+' ОТКРЫТО</b></div><span>'+(researchActive?'ИДЁТ ИССЛЕДОВАНИЕ':'СЛОТ СВОБОДЕН')+'</span></div><div class="bc-cc-research-branches">'+researchBranchHtml+'</div></div>'+researchProjects.map(p=>{
   const cost=p.cost||{},status=p.status||'locked',locked=status==='locked',running=status==='researching',done=status==='unlocked';
   const mins=Math.max(1,Math.ceil((Number(p.durationSeconds)||0)/60));
   const action=running?'claim_research':'start_research';
   const deptNames={intel:'РАЗВЕДКА',laboratory:'ЛАБОРАТОРИЯ',arsenal:'АРСЕНАЛ',logistics:'ЛОГИСТИКА',security:'БЕЗОПАСНОСТЬ'};const label=done?'ТЕХНОЛОГИЯ ОТКРЫТА ✓':running?'ПРОВЕРКА ТАЙМЕРА…':locked?'ТРЕБУЕТСЯ '+(deptNames[p.department]||String(p.department||'').toUpperCase())+' LVL '+p.requiredLevel:'НАЧАТЬ ИССЛЕДОВАНИЕ';
   return '<article class="bc-cc-project '+(done?'is-unlocked':running?'is-running':locked?'is-locked':'')+'"><div class="bc-cc-project-head"><div><small>'+esc(p.subtitle)+'</small><b>'+esc(p.name)+'</b></div><span>'+(done?'АРХИВ':running?'В РАБОТЕ':locked?'ЗАКРЫТО':'ДОСТУПНО')+'</span></div><p>'+esc(p.description)+'</p><div class="bc-cc-project-effect"><b>ЭФФЕКТ</b><span>'+esc(p.effect)+'</span></div><div class="bc-cc-project-meta"><span>⏱ '+mins+' МИН</span><span>▰ '+fmt(cost.alloy)+'</span><span>⌘ '+fmt(cost.data)+'</span><span>ϟ '+fmt(cost.energy)+'</span></div>'+(running?'<div class="bc-cc-research-timer" data-cc-finish="'+esc(p.finishAt||'')+'" data-cc-project="'+esc(p.id)+'">'+(Number(p.remainingSeconds)>0?'ОСТАЛОСЬ '+fmt(p.remainingSeconds)+' СЕКУНД':'ИССЛЕДОВАНИЕ ЗАВЕРШЕНО')+'</div>':'')+'<button type="button" data-cc-research="'+esc(action)+'" data-cc-project="'+esc(p.id)+'" '+(locked||done||(running&&Number(p.remainingSeconds)>0)?'disabled':'')+'>'+(running&&Number(p.remainingSeconds)<=0?'ЗАБРАТЬ ТЕХНОЛОГИЮ':label)+'</button></article>';
  }).join('');
  updateResearchTimers();
  $('bcCcError').classList.add('hidden');
 }
 let opsBusy=false;
 async function refreshDepartmentOps(){
  const api=window.BloodChaosDepartmentOperationsAPI,host=$('bcCcDepartmentOps');
  if(!authenticated||!api?.action||!host)return;
  try{const r=await api.action('load');if(r?.error)throw r.error;if(!r?.data)throw new Error('Отделы не вернули данные.');renderDepartmentOps(r.data)}
  catch(e){host.innerHTML='<div class="bc-cc-ops-error">'+esc(e?.message||'Не удалось загрузить операции отделов.')+'</div>'}
 }
 function renderDepartmentOps(data){
  const host=$('bcCcDepartmentOps');if(!host||!data)return;
  const icons={intel:'⌖',laboratory:'⌬',arsenal:'⚒',logistics:'▤',security:'⬡'};
  const cards=(data.operations||[]).map(op=>{const done=Number(op.progress)>=Number(op.target||1),claimed=!!op.claimed,pct=Math.min(100,Math.round(Number(op.progress)/Math.max(1,Number(op.target)||1)*100)),r=op.reward||{};return '<article class="bc-cc-operation '+(claimed?'is-claimed':done?'is-complete':'')+'"><div class="bc-cc-operation-head"><span>'+icons[op.id]+'</span><div><small>'+esc(op.department)+'</small><b>'+esc(op.title)+'</b></div><strong>'+(claimed?'ЗАБРАНО':done?'ГОТОВО':'В ПРОЦЕССЕ')+'</strong></div><p>'+esc(op.description)+'</p><div class="bc-cc-operation-progress"><i style="width:'+pct+'%"></i></div><div class="bc-cc-operation-meta"><span>ПРОГРЕСС '+Math.min(Number(op.progress)||0,1)+' / 1</span><span>▰ '+fmt(r.alloy)+' · ⌘ '+fmt(r.data)+' · ϟ '+fmt(r.energy)+'</span></div><button type="button" data-cc-operation="'+esc(op.id)+'" '+(!done||claimed?'disabled':'')+'>'+(claimed?'НАГРАДА ПОЛУЧЕНА ✓':done?'ПОЛУЧИТЬ НАГРАДУ':'ВЫПОЛНИ ЗАДАНИЕ В ИГРЕ')+'</button></article>'}).join('');
  const points=Number(data.commendationPoints)||0,next=Number(data.nextCommendation)||5;
  host.innerHTML='<div class="bc-cc-ops-banner"><div><small>COMMANDER COMMENDATIONS</small><b>'+fmt(points)+' <i>/</i> '+fmt(points+next)+' ОЧКОВ</b><span>До следующего бонусного снабжения: '+fmt(next)+' очк.</span></div><div class="bc-cc-ops-medal">✦ '+Math.floor(points/5)+'</div></div><div class="bc-cc-operations-grid">'+cards+'</div>';
 }
 async function claimDepartmentOperation(id,button){
  if(!authenticated||opsBusy||!button||button.disabled)return;
  opsBusy=true;button.disabled=true;const label=button.textContent;button.textContent='ПРОВЕРКА СЕРВЕРОМ…';
  try{const r=await window.BloodChaosDepartmentOperationsAPI.action('claim',id);if(r?.error)throw r.error;if(!r?.data)throw new Error('Сервер не подтвердил награду.');renderDepartmentOps(r.data);await refresh()}
  catch(e){$('bcCcError').textContent=e?.message||'Операция не выполнена.';$('bcCcError').classList.remove('hidden');button.disabled=false;button.textContent=label}
  finally{opsBusy=false}
 }
 async function refreshDefense(){
  const api=window.BloodChaosCommandCenterDefenseAPI,host=$('bcCcDefense');
  if(!authenticated||!api?.action||!host)return;
  try{const r=await api.action('load');if(r?.error)throw r.error;if(!r?.data)throw new Error('Оборона не вернула данные.');renderDefense(r.data)}
  catch(e){host.innerHTML='<div class="bc-cc-defense-error">'+esc(e?.message||'Не удалось загрузить оборону.')+'</div>'}
 }
 function renderDefense(data){
  const host=$('bcCcDefense');if(!host||!data)return;
  const modules=data.modules||{},names={turret:'АВТОТУРЕЛЬ',shield:'ЭНЕРГОЩИТ',sensor:'СЕНСОРНЫЙ КОНТУР'};
  const descriptions={turret:'Увеличивает силу ответного огня периметра.',shield:'Укрепляет защиту и снижает риск повреждений.',sensor:'Повышает точность обнаружения угроз.'};
  const cards=['turret','shield','sensor'].map(id=>{const lv=Number(modules[id])||0,locked=(Number(data.securityLevel)||0)<Math.max(1,lv+1),max=lv>=5,c={alloy:60+lv*55,data:35+lv*40,energy:30+lv*35};return '<article class="bc-cc-defense-module"><div><small>DEFENSE MODULE</small><b>'+names[id]+'</b><p>'+descriptions[id]+'</p></div><strong>LVL '+lv+' / 5</strong><div class="bc-cc-levelbar"><i style="width:'+(lv*20)+'%"></i></div><span>▰ '+fmt(c.alloy)+' · ⌘ '+fmt(c.data)+' · ϟ '+fmt(c.energy)+'</span><button type="button" data-cc-defense-upgrade="'+id+'" '+(max||locked?'disabled':'')+'>'+(max?'МАКСИМУМ':locked?'НУЖЕН SECURITY LVL '+Math.max(1,lv+1):'УЛУЧШИТЬ МОДУЛЬ')+'</button></article>'}).join('');
  const alert=data.lastAlert;
  const result=alert?'<div class="bc-cc-defense-result '+(alert.success?'is-success':'is-failed')+'"><b>'+(alert.success?'УГРОЗА ОТРАЖЕНА':'ПЕРИМЕТР УДЕРЖАН ЧАСТИЧНО')+'</b><span>СИЛА ОБОРОНЫ '+fmt(alert.power)+' / УГРОЗА '+fmt(alert.threat)+'</span><small>НАГРАДА: ▰ '+fmt(alert.reward?.alloy)+' · ⌘ '+fmt(alert.reward?.data)+' · ϟ '+fmt(alert.reward?.energy)+'</small></div>':'';
  const pct=Math.min(100,Math.round((Number(data.defensePower)||0)/Math.max(1,Number(data.threatPower)||1)*100));
  host.innerHTML='<div class="bc-cc-defense-hero"><div><small>LIVE PERIMETER STATUS</small><b>ОБОРОННАЯ МОЩЬ '+fmt(data.defensePower)+'</b><span>УРОВЕНЬ УГРОЗЫ '+fmt(data.threatPower)+' · SECURITY LVL '+fmt(data.securityLevel)+'</span></div><div class="bc-cc-defense-gauge">'+pct+'%</div></div><div class="bc-cc-defense-modules">'+cards+'</div><div class="bc-cc-defense-alert"><div><small>DAILY PERIMETER EVENT</small><b>'+(data.alertAvailable?'ЕЖЕДНЕВНАЯ ПРОВЕРКА ПЕРИМЕТРА':'ПРОВЕРКА СЕГОДНЯ ЗАВЕРШЕНА')+'</b><p>'+(data.alertAvailable?'Запусти симуляцию тревоги. Сервер сравнит мощность модулей с угрозой и выдаст награду по результату.':'Следующая тревога станет доступна после ежедневного обновления.')+'</p></div><button type="button" data-cc-defense-deploy="1" '+(!data.alertAvailable?'disabled':'')+'>'+(data.alertAvailable?'ЗАПУСТИТЬ ПРОВЕРКУ':'ПРОТОКОЛ ВЫПОЛНЕН ✓')+'</button></div>'+result;
 }
 async function defenseAction(action,module,button){
  if(!authenticated||!button||button.disabled||busy)return;
  button.disabled=true;const label=button.textContent;button.textContent='ОБРАБОТКА…';
  try{const r=await window.BloodChaosCommandCenterDefenseAPI.action(action,module||null);if(r?.error)throw r.error;if(!r?.data)throw new Error('Сервер не подтвердил оборонный протокол.');renderDefense(r.data);const main=await window.BloodChaosCommandCenterAPI.action('load');if(main?.data)render(main.data)}
  catch(e){$('bcCcError').textContent=e?.message||'Оборонная операция не выполнена.';$('bcCcError').classList.remove('hidden');button.disabled=false;button.textContent=label}
 }
 async function refreshArmory(){
  const api=window.BloodChaosArmoryAPI;if(!authenticated||!api?.action)return;
  const host=$('bcCcArmory');if(!host)return;
  try{const r=await api.action('load');if(r?.error)throw r.error;if(!r?.data)throw new Error('Архив не вернул данные.');renderArmory(r.data)}
  catch(e){host.innerHTML='<div class="bc-cc-armory-error">'+esc(e?.message||'Не удалось загрузить архив.')+'</div>'}
 }
 function renderArmory(data){
  const host=$('bcCcArmory');if(!host||!data)return;
  const inv=Array.isArray(data.inventory)?data.inventory:[],kits=Array.isArray(data.kits)?data.kits:[];
  const rarity={common:'ОБЫЧНЫЙ',rare:'РЕДКИЙ',epic:'ЭПИЧЕСКИЙ',legendary:'ЛЕГЕНДАРНЫЙ',mythic:'МИФИЧЕСКИЙ'};
  const blueprints=(data.blueprints||[]).map(b=>{const owned=inv.includes(b.id);return '<article class="bc-cc-blueprint rarity-'+esc(b.rarity)+' '+(owned?'is-owned':'')+'"><div class="bc-cc-blueprint-top"><span>'+esc(rarity[b.rarity]||b.rarityLabel||'ЧЕРТЁЖ')+'</span><b>'+(owned?'ПОЛУЧЕН ✓':'ОЖИДАЕТ ОПЕРАЦИИ')+'</b></div><strong>'+esc(b.name)+'</strong><p>'+esc(b.description)+'</p><small>ОПЕРАЦИЯ '+esc(String(b.operationId||'').replace('op',''))+'</small></article>'}).join('');
  const kitCards=kits.map(k=>{const req=Array.isArray(k.requires)?k.requires:[],count=req.filter(id=>inv.includes(id)).length,unlocked=!!data.unlockedKits?.[k.id],equipped=data.equippedKit===k.id;return '<article class="bc-cc-kit '+(unlocked?'is-unlocked':'')+' '+(equipped?'is-equipped':'')+'"><div class="bc-cc-kit-top"><small>'+esc(k.subtitle)+'</small><b>'+(equipped?'ЭКИПИРОВАН':unlocked?'КОМПЛЕКТ СОБРАН':'СБОРКА')+'</b></div><strong>'+esc(k.name)+'</strong><p>'+esc(k.description)+'</p><div class="bc-cc-kit-progress"><i style="width:'+(req.length?count/req.length*100:0)+'%"></i></div><small>'+count+' / '+req.length+' ЧЕРТЕЖЕЙ</small><button type="button" data-cc-kit="'+esc(k.id)+'" '+(!unlocked||equipped?'disabled':'')+'>'+(equipped?'УЖЕ ЭКИПИРОВАН':unlocked?'ЭКИПИРОВАТЬ':'СОБЕРИ КОМПЛЕКТ')+'</button></article>'}).join('');
  host.innerHTML='<div class="bc-cc-armory-summary"><b>КОЛЛЕКЦИЯ: '+inv.length+' / '+(data.blueprints||[]).length+'</b><span>ЧЕРТЕЖИ ВЫПАДАЮТ ЗА ПОДТВЕРЖДЁННОЕ ЗАВЕРШЕНИЕ ОПЕРАЦИЙ UNDERGROUND. ПОВТОРНЫЕ НАГРАДЫ НЕ ДУБЛИРУЮТ ЧЕРТЁЖ.</span></div><div class="bc-cc-kits">'+kitCards+'</div><div class="bc-cc-blueprints">'+blueprints+'</div>'+(data.equippedKit?'<button type="button" class="bc-cc-unequip" data-cc-unequip="1">СНЯТЬ КОМПЛЕКТ</button>':'');
 }
 async function armoryAction(action,kitId,button){
  if(!authenticated||!button||button.disabled||busy)return;
  button.disabled=true;const label=button.textContent;button.textContent='ОБРАБОТКА…';
  try{const r=await window.BloodChaosArmoryAPI.action(action,kitId||null);if(r?.error)throw r.error;if(!r?.data)throw new Error('Сервер не подтвердил операцию.');renderArmory(r.data)}
  catch(e){$('bcCcError').textContent=e?.message||'Не удалось изменить комплект.';$('bcCcError').classList.remove('hidden');button.disabled=false;button.textContent=label}
 }
 async function refreshDefense(){const api=window.BloodChaosDefenseAPI,host=$('bcCcDefense');if(!authenticated||!api?.action||!host)return;try{const r=await api.action('load');if(r?.error)throw r.error;if(!r?.data)throw new Error('Оборонный контур не вернул данные.');renderDefense(r.data)}catch(e){host.innerHTML='<div class="bc-cc-armory-error">'+esc(e?.message||'Не удалось загрузить оборону.')+'</div>'}}
 function renderDefense(d){const host=$('bcCcDefense');if(!host||!d)return;const names={turret:['АВТОМАТИЧЕСКИЕ ТУРЕЛИ','TURRET GRID','⌖'],shield:['ЭНЕРГОЩИТ','SHIELD ARRAY','⬡'],sensor:['СЕНСОРНАЯ СЕТЬ','EARLY WARNING','⌁']};const cards=Object.entries(names).map(([id,n])=>{const lv=Number(d.modules?.[id])||0,c=d.moduleCosts?.[id]||{},locked=Number(d.securityLevel||0)<Math.max(1,lv+1);return '<article class="bc-cc-defense-module"><div class="bc-cc-defense-module-top"><span>'+n[2]+'</span><div><small>'+n[1]+'</small><b>'+n[0]+'</b></div><strong>LVL '+lv+'/5</strong></div><div class="bc-cc-levelbar"><i style="width:'+lv*20+'%"></i></div><small>▰ '+fmt(c.alloy)+' · ⌘ '+fmt(c.data)+' · ϟ '+fmt(c.energy)+'</small><button type="button" data-cc-defense-upgrade="'+id+'" '+(lv>=5||locked?'disabled':'')+'>'+(lv>=5?'МАКСИМУМ':locked?'НУЖЕН SECURITY LVL '+Math.max(1,lv+1):'УСИЛИТЬ МОДУЛЬ')+'</button></article>'}).join('');const a=d.lastAlert,status=a?(a.success?'ТРЕВОГА ОТБИТА':'ПЕРИМЕТР УДЕРЖАН ЧАСТИЧНО'):'СИГНАЛ НЕ ОБРАБОТАН';host.innerHTML='<div class="bc-cc-defense-overview"><div><small>БОЕВАЯ МОЩЬ / УРОВЕНЬ УГРОЗЫ</small><b>'+fmt(d.defensePower)+' <i>/</i> '+fmt(d.threatPower)+'</b></div><span class="'+(d.defensePower>=d.threatPower?'is-strong':'')+'">'+(d.defensePower>=d.threatPower?'ПРЕВОСХОДСТВО':'УГРОЗА ОБНАРУЖЕНА')+'</span></div><div class="bc-cc-defense-modules">'+cards+'</div><div class="bc-cc-alert"><div><small>ЕЖЕДНЕВНОЕ СОБЫТИЕ · ПЕРИМЕТР</small><b>'+status+'</b><p>'+(a?'Мощность обороны: '+fmt(a.power)+' · Угроза: '+fmt(a.threat):'Разверни защитные протоколы и отрази ежедневную атаку на штаб.')+'</p>'+(a?'<span>НАГРАДА: ▰ '+fmt(a.reward?.alloy)+' · ⌘ '+fmt(a.reward?.data)+' · ϟ '+fmt(a.reward?.energy)+'</span>':'')+'</div><button type="button" data-cc-defense-deploy="1" '+(!d.alertAvailable?'disabled':'')+'>'+(!d.alertAvailable?'ТРЕВОГА УЖЕ ОТРАЖЕНА':'РАЗВЕРНУТЬ ОБОРОНУ')+'</button></div>'}
 async function defenseAction(action,module,button){if(!authenticated||!button||button.disabled||defenseBusy)return;defenseBusy=true;button.disabled=true;const label=button.textContent;button.textContent='ОБРАБОТКА…';try{const r=await window.BloodChaosDefenseAPI.action(action,module||null);if(r?.error)throw r.error;if(!r?.data)throw new Error('Сервер не подтвердил действие обороны.');renderDefense(r.data);const cc=await window.BloodChaosCommandCenterAPI.action('load');if(cc?.data)render(cc.data)}catch(e){$('bcCcError').textContent=e?.message||'Операция обороны не выполнена.';$('bcCcError').classList.remove('hidden');button.disabled=false;button.textContent=label}finally{defenseBusy=false}}
 function updateResearchTimers(){
  root.querySelectorAll('[data-cc-finish]').forEach(node=>{
   const finish=Date.parse(node.dataset.ccFinish||'');
   if(!Number.isFinite(finish))return;
   const left=Math.max(0,Math.ceil((finish-Date.now())/1000));
   node.textContent=left?'ОСТАЛОСЬ '+fmt(left)+' СЕКУНД':'ИССЛЕДОВАНИЕ ЗАВЕРШЕНО';
   const button=root.querySelector('[data-cc-research="claim_research"][data-cc-project="'+node.dataset.ccProject+'"]');
   if(button){button.disabled=left>0;button.textContent=left?'ОЖИДАНИЕ ИССЛЕДОВАНИЯ':'ЗАБРАТЬ ТЕХНОЛОГИЮ'}
  });
 }
 setInterval(updateResearchTimers,1000);
 async function refresh(){
  if(!authenticated||busy)return;
  const api=window.BloodChaosCommandCenterAPI;if(!api?.action)return;
  busy=true;
  try{const r=await api.action('load');if(r?.error)throw r.error;if(!r?.data)throw new Error('Штаб не вернул данные.');render(r.data);await refreshArmory();await refreshDefense();await refreshDepartmentOps()}
  catch(e){$('bcCcError').textContent=e?.message||'Не удалось загрузить командный центр.';$('bcCcError').classList.remove('hidden')}
  finally{busy=false}
 }
 async function act(action,id,button){
  if(!authenticated||!button||button.disabled||busy)return;
  button.disabled=true;busy=true;const label=button.textContent;button.textContent='ОБРАБОТКА…';
  try{const api=window.BloodChaosCommandCenterAPI;const r=await api.action(action,action==='upgrade'?id:null,['claim_mission','start_research'].includes(action)?id:null);if(r?.error)throw r.error;if(!r?.data)throw new Error('Сервер не подтвердил операцию.');render(r.data)}
  catch(e){$('bcCcError').textContent=e?.message||'Операция не выполнена.';$('bcCcError').classList.remove('hidden');button.disabled=false;button.textContent=label}
  finally{busy=false}
 }
 root.addEventListener('click',e=>{const op=e.target.closest('[data-cc-operation]');if(op){claimDepartmentOperation(op.dataset.ccOperation,op);return}const u=e.target.closest('[data-cc-upgrade]');if(u){act('upgrade',u.dataset.ccUpgrade,u);return}const m=e.target.closest('[data-cc-mission]');if(m){act('claim_mission',m.dataset.ccMission,m);return}const p=e.target.closest('[data-cc-research]');if(p)act(p.dataset.ccResearch,p.dataset.ccProject,p);const du=e.target.closest('[data-cc-defense-upgrade]');if(du){defenseAction('upgrade',du.dataset.ccDefenseUpgrade,du);return}const dd=e.target.closest('[data-cc-defense-deploy]');if(dd){defenseAction('deploy',null,dd);return}const k=e.target.closest('[data-cc-kit]');if(k){armoryAction('equip',k.dataset.ccKit,k);return}const un=e.target.closest('[data-cc-unequip]');if(un){armoryAction('unequip',null,un);return}var defenseUpgradeButton=e.target.closest('[data-cc-defense-upgrade]');if(defenseUpgradeButton){defenseAction('upgrade',defenseUpgradeButton.dataset.ccDefenseUpgrade,defenseUpgradeButton);return}var defenseDeployButton=e.target.closest('[data-cc-defense-deploy]');if(defenseDeployButton)defenseAction('deploy',null,defenseDeployButton)});
 window.addEventListener('bc:auth-state',e=>{authenticated=!!e.detail?.authenticated;$('bcCcLogin').classList.toggle('hidden',authenticated);$('bcCcContent').classList.toggle('hidden',!authenticated);if(authenticated)refresh()});
 window.addEventListener('bc-view-changed',()=>{if(!root.classList.contains('hidden'))refresh()});
 window.addEventListener('focus',()=>{if(!root.classList.contains('hidden'))refresh()});
 if(authenticated){refresh();refreshArmory();refreshDefense()}else{$('bcCcLogin').classList.remove('hidden');$('bcCcContent').classList.add('hidden')}
})();