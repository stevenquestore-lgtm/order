(()=> {
 const root=document.getElementById('bcCommandCenter');if(!root)return;
 const $=id=>document.getElementById(id);
 const centralRoot=document.getElementById('bcoin-central')||root;
 function promoteDailyDashboard(){const dashboard=$('bcCcCommandDashboard'),nav=centralRoot.querySelector('.bc-central-nav');if(!dashboard||!nav||dashboard.dataset.promoted==='true')return;nav.insertAdjacentElement('afterend',dashboard);dashboard.dataset.promoted='true';dashboard.classList.add('hidden')}
 promoteDailyDashboard();window.addEventListener('bc:central-navigation-ready',promoteDailyDashboard);
 const isCommandCenterActive=()=>{const page=$('bcoin-central');return !!page&&!page.classList.contains('hidden')&&!root.classList.contains('hidden')};
 let authenticated=!!window.BloodChaosAuth?.isAuthenticated,state=null,departmentOpsData=null,defenseData=null,busy=false,defenseBusy=false,selectedDepartment='intel',activeUserId=String(window.BloodChaosAuth?.userId||''),stateUserId='',lastRefreshAt=0,lastRefreshUserId='',refreshGeneration=0,researchTimer=0;
 const pendingActionChecks=new WeakMap();
 function makeRpcGuard(ms=12000){
  const accountId=String(window.BloodChaosAuth?.userId||''),controller=new AbortController();let timedOut=false,abortReject;
  const aborted=new Promise((resolve,reject)=>{abortReject=reject});
  const onAbort=()=>abortReject(new Error(timedOut?'Сервер не ответил за 12 секунд.':'Запрос отменён после смены аккаунта.'));
  controller.signal.addEventListener('abort',onAbort,{once:true});
  const timeout=setTimeout(()=>{timedOut=true;controller.abort()},ms);
  const onAuthChange=()=>{if(String(window.BloodChaosAuth?.userId||'')!==accountId)controller.abort()};
  window.addEventListener('bc:auth-state',onAuthChange);window.addEventListener('bc:auth-identity',onAuthChange);
  return {controller,accountId,accountChanged:()=>String(window.BloodChaosAuth?.userId||'')!==accountId,wait:promise=>Promise.race([Promise.resolve(promise),aborted]),finish:()=>{clearTimeout(timeout);controller.signal.removeEventListener('abort',onAbort);window.removeEventListener('bc:auth-state',onAuthChange);window.removeEventListener('bc:auth-identity',onAuthChange)}};
 }
 const fmt=n=>new Intl.NumberFormat('ru-RU').format(Math.max(0,Number(n)||0));
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function cost(level,data){const c=data?.upgradeCosts||{};return {alloy:Math.max(10,Number(c.alloy??35)+level*20),data:Math.max(8,Number(c.data??20)+level*15),energy:Math.max(6,Number(c.energy??15)+level*12)}}
 function renderDailyPlan(){
  const host=$('bcCcDailyPlan');if(!host)return;
  if(!state){host.innerHTML='<div class="bc-cc-day-empty">ЗАГРУЖАЕМ ПЛАН КОМАНДИРА…</div>';return}
  const missions=Array.isArray(state.missions)?state.missions:[],operations=Array.isArray(departmentOpsData?.operations)?departmentOpsData.operations:[];
  const central=window.BloodChaosCentralDailySnapshot?.()||null;
  const contracts=Array.isArray(central?.dailyContracts)?central.dailyContracts:[];
  const training=Array.isArray(central?.training?.challenges)?central.training.challenges:[];
  const groups=[
   {name:'ПОСТАВКИ',items:missions,done:item=>!!item.claimed},
   {name:'ОПЕРАЦИИ',items:operations,done:item=>!!item.claimed},
   {name:'КОНТРАКТЫ',items:contracts,done:item=>!!item.claimed},
   {name:'ТРЕНИРОВКА',items:training,done:item=>!!item.solved}
  ].filter(group=>group.items.length);
  const total=groups.reduce((sum,group)=>sum+group.items.length,0),done=groups.reduce((sum,group)=>sum+group.items.filter(group.done).length,0),pct=total?Math.round(done/total*100):0;
  const categories=groups.map(group=>group.name+' '+group.items.filter(group.done).length+'/'+group.items.length).join(' · ');
  const tasks=[];
  const mission=missions.find(item=>!item.claimed);
  if(mission)tasks.push({priority:1,kind:'ПОСТАВКА',title:mission.title||'Ежедневная поставка',detail:mission.description||'Забери доступное снабжение штаба.',progress:1,target:1,status:'ГОТОВО К ПОЛУЧЕНИЮ',reward:'▰ '+fmt(mission.reward?.alloy)+' · ⌘ '+fmt(mission.reward?.data)+' · ϟ '+fmt(mission.reward?.energy),targetId:'bcCcMissions',button:'К ПОСТАВКЕ'});
  const operation=operations.find(item=>!item.claimed);
  if(operation){const progress=Math.max(0,Number(operation.progress)||0),target=Math.max(1,Number(operation.target)||1),ready=progress>=target;const reward=operation.reward||{};tasks.push({priority:ready?0:3,kind:'ПОРУЧЕНИЕ ОТДЕЛА',title:operation.title||'Поручение штаба',detail:operation.description||'Продолжай выполнение поручения.',progress,target,status:ready?'НАГРАДА ГОТОВА':'В РАБОТЕ',reward:'▰ '+fmt(reward.alloy)+' · ⌘ '+fmt(reward.data)+' · ϟ '+fmt(reward.energy),targetId:'bcCcDepartmentOps',button:ready?'К НАГРАДЕ':'К ПОРУЧЕНИЮ'})}
  const contract=contracts.find(item=>!item.claimed);
  if(contract)tasks.push({priority:contract.available?0:2,kind:'ЕЖЕДНЕВНЫЙ КОНТРАКТ',title:contract.title||'Контракт BCoin',detail:contract.description||'Продолжай выполнять условие контракта.',progress:contract.progress,target:contract.target,status:contract.available?'ГОТОВ К ПОЛУЧЕНИЮ':'В ПРОЦЕССЕ',reward:'+'+fmt(contract.reward)+' BC',targetId:'bcCentralContracts',button:'К КОНТРАКТУ'});
  const challenge=training.find(item=>!item.solved&&item.attempts<2);
  if(challenge)tasks.push({priority:4,kind:'ТРЕНИРОВКА',title:challenge.title||'Командирское испытание',detail:'Ежедневное испытание · использовано попыток: '+fmt(challenge.attempts)+'/2.',progress:0,target:1,status:'ДОСТУПНО',reward:'+'+fmt(challenge.reward)+' BC',targetId:'bcCommanderTraining',button:'К ТРЕНИРОВКЕ'});
  tasks.sort((a,b)=>a.priority-b.priority);
  const cards=tasks.slice(0,3).map(task=>{const progress=Math.max(0,Number(task.progress)||0),target=Math.max(1,Number(task.target)||1),bar=Math.min(100,Math.round(progress/target*100));return '<article class="bc-cc-day-task '+(task.status.includes('ГОТОВ')||task.status.includes('ПОЛУЧЕНИЮ')||task.status.includes('НАГРАДА')?'is-ready':'')+'"><div class="bc-cc-day-task-top"><small>'+esc(task.kind)+'</small><span>'+esc(task.status)+'</span></div><b>'+esc(task.title)+'</b><p>'+esc(task.detail)+'</p><div class="bc-cc-day-task-bar"><i style="width:'+bar+'%"></i></div><div class="bc-cc-day-task-meta"><span>'+fmt(progress)+' / '+fmt(target)+'</span><strong>'+esc(task.reward)+'</strong></div><button type="button" data-cc-daily-target="'+esc(task.targetId)+'">'+esc(task.button)+'</button></article>'}).join('');
  const dailyEarned=central?'+'+fmt(central.dailyEarned||0):'—',dailySourcesReady=!!central&&Array.isArray(central.dailyContracts)&&Array.isArray(central.training?.challenges);
  const companionEvent=window.HikariPersonality?.state?.lastGameEvent,companionRecent=companionEvent&&Date.now()-Number(companionEvent.at)<6*60*60*1000,companionHtml=companionRecent?'<div class="bc-cc-day-hikari"><small>✦ ХИКАРИ ЗАМЕТИЛА</small><span>'+esc(companionEvent.line||'В нашей истории произошло новое событие.')+'</span></div>':'';
  const emptyMessage=total?(dailySourcesReady?'ВСЕ ДОСТУПНЫЕ ДЕЙСТВИЯ НА СЕГОДНЯ ЗАКРЫТЫ':'ПОДТЯГИВАЕМ КОНТРАКТЫ И ТРЕНИРОВКИ…'):'ПЛАН НА СЕГОДНЯ ЗАГРУЖАЕТСЯ';
  host.innerHTML='<div class="bc-cc-day-overview"><div><small>ЗАКРЫТО ЗАДАНИЙ</small><b>'+fmt(done)+' / '+fmt(total)+'</b></div><div><small>ЗАРАБОТАНО BC СЕГОДНЯ</small><b>'+dailyEarned+'</b></div></div><div class="bc-cc-day-progress"><i style="width:'+pct+'%"></i></div><div class="bc-cc-day-categories">'+esc(categories||'ПЛАН ОБНОВЛЯЕТСЯ')+'</div><div class="bc-cc-day-tasks">'+(cards||'<div class="bc-cc-day-empty">'+emptyMessage+'</div>')+'</div>'+companionHtml;
 }

 function render(data){
  if(!data)return;state=data;stateUserId=String(window.BloodChaosAuth?.userId||'');lastRefreshAt=0;lastRefreshUserId='';
  const level=Number(data.baseLevel)||1;
  $('bcCcLevel').textContent='УРОВЕНЬ '+String(level).padStart(2,'0')+' / 50';
  $('bcCcXp').textContent=fmt(data.totalUpgrades)+' / 49 улучшений базы';
  $('bcCcProgress').style.width=Math.min(100,(level/50)*100)+'%';
  const r=data.resources||{};
  $('bcCcResources').innerHTML=[['СПЛАВ','alloy','▰'],['ДАННЫЕ','data','⌘'],['ЭНЕРГОЯЧЕЙКИ','energy','ϟ']].map(([label,key,icon])=>'<div class="bc-cc-resource"><span>'+icon+'</span><small>'+label+'</small><b>'+fmt(r[key])+'</b></div>').join('');
  const resourceGuide=$('bcCcResourceGuide')||(()=>{const n=document.createElement('div');n.id='bcCcResourceGuide';n.className='bc-cc-resource-guide';$('bcCcResources').after(n);return n})();
  resourceGuide.innerHTML='<div><b>▰ СПЛАВ</b><span>Назначение: строительство, улучшение отделов и оборонные модули.</span><span>Где получать: ежедневная поставка, логистика и награды за операции.</span></div><div><b>⌘ ДАННЫЕ</b><span>Назначение: исследования, научные протоколы и технологии.</span><span>Где получать: научный отчёт, разведка и награды за операции.</span></div><div><b>ϟ ЭНЕРГИЯ</b><span>Назначение: модернизация систем и поддержание обороны.</span><span>Где получать: энергетическая тренировка, безопасность и награды за операции.</span></div>';
  const deptGuides={
   intel:{role:'Научные отчёты дают больше данных — полезно для накопления на технологии.',gain:'+5 данных к ежедневному научному отчёту',opens:'LVL 1: Сигнальная разведка · LVL 3: Глубокое сканирование',tip:'Хороший выбор, если чаще не хватает данных.'},
   laboratory:{role:'Каждый уровень удешевляет улучшения базы по данным.',gain:'−2 данных к цене каждого улучшения',opens:'LVL 1: Оптимизация лаборатории · LVL 3: Матрица переработки',tip:'Сильный долгосрочный выбор при частых улучшениях.'},
   arsenal:{role:'Каждый уровень снижает расход сплава на улучшение базы.',gain:'−2 сплава к цене каждого улучшения',opens:'LVL 1: Модульный арсенал',tip:'Полезно, если упираешься в стоимость модернизации.'},
   logistics:{role:'Повышает ежедневную поставку сплава.',gain:'+10 сплава к ежедневной поставке',opens:'LVL 1: Сеть поставок · LVL 3: Стратегический резерв',tip:'Удобно для стабильного притока строительных ресурсов.'},
   security:{role:'Снижает расход энергии при улучшении базы и открывает усиление обороны.',gain:'−2 энергии к цене каждого улучшения',opens:'LVL 1: Резервный реактор · LVL 2: Сетка крепости · LVL 3: Терморегулятор',tip:'Приоритет, если хочешь усилить оборону и экономить энергию.'}
  };
  const advisorHost=$('bcCcAdvisor')||(()=>{const n=document.createElement('section');n.id='bcCcAdvisor';n.className='bc-cc-advisor';$('bcCcDepartments').before(n);return n})();
  const levels=Object.fromEntries((data.departments||[]).map(d=>[d.id,Number(d.level)||0]));
  const techs=Array.isArray(data.unlockedTechnologies)?data.unlockedTechnologies:[];
  const res=data.resources||{};
  const nextCost=id=>{const lv=levels[id]||0;return {alloy:Math.max(10,35+lv*20-(levels.arsenal||0)*2-(techs.includes('arsenal_blueprint')?5:0)-(techs.includes('recycling_matrix')?10:0)),data:Math.max(8,20+lv*15-(levels.laboratory||0)*2-(techs.includes('lab_optimization')?5:0)),energy:Math.max(6,15+lv*12-(levels.security||0)*2-(techs.includes('fortress_grid')?5:0)-(techs.includes('thermal_regulator')?10:0))}};
  const candidates=['intel','laboratory','arsenal','logistics','security'].filter(id=>(levels[id]||0)<10);
  const labels={intel:'Разведку',laboratory:'Лабораторию',arsenal:'Арсенал',logistics:'Логистику',security:'Безопасность'};
  let adviceTitle='Штаб развивается сбалансированно',advice='Выбери отдел по тому ресурсу, которого чаще всего не хватает. Совет пересчитывается после каждого обновления данных.';
  let chosen=null,shortage=null;
  if(Number(data.baseLevel)>=50||!candidates.length){adviceTitle='Все отделы достигли предела';advice='База полностью развита. Проверь доступные исследования и ежедневные поручения.'}
  else {
   const shortages=candidates.map(id=>{const c=nextCost(id);return {id,c,missing:{alloy:Math.max(0,c.alloy-(Number(res.alloy)||0)),data:Math.max(0,c.data-(Number(res.data)||0)),energy:Math.max(0,c.energy-(Number(res.energy)||0))}}});
   const affordable=shortages.filter(x=>!x.missing.alloy&&!x.missing.data&&!x.missing.energy);
   if(affordable.length){
    const lowAlloy=(Number(res.alloy)||0)<(Number(res.data)||0)*1.1;
    const lowData=(Number(res.data)||0)<(Number(res.alloy)||0)*0.8;
    const preferred=lowAlloy?'logistics':lowData?'intel':(levels.laboratory||0)<(levels.arsenal||0)?'laboratory':'arsenal';
    chosen=affordable.find(x=>x.id===preferred)||affordable.sort((a,b)=>(levels[a.id]||0)-(levels[b.id]||0))[0];
    adviceTitle='Можно улучшить прямо сейчас';
    advice='Ресурсов хватает на следующий уровень. '+(chosen.id==='logistics'?'Логистика усиливает ежедневную поставку сплава.':chosen.id==='intel'?'Разведка повышает ежедневный научный отчёт.':chosen.id==='laboratory'?'Лаборатория постепенно удешевляет улучшения по данным.':chosen.id==='arsenal'?'Арсенал постепенно удешевляет улучшения по сплаву.':'Безопасность снижает расход энергии на улучшения.');
   } else {
    const totals=shortages.map(x=>({ ...x,score:Math.max(x.missing.alloy/Math.max(1,x.c.alloy),x.missing.data/Math.max(1,x.c.data),x.missing.energy/Math.max(1,x.c.energy))})).sort((a,b)=>a.score-b.score);
    chosen=totals[0];
    const deficits=Object.entries(chosen.missing).filter(([,v])=>v>0).sort((a,b)=>b[1]-a[1]);
    shortage=deficits[0]?.[0]||null;
    adviceTitle='Ближайшая цель прокачки: '+labels[chosen.id];
    advice='До улучшения не хватает: '+Object.entries(chosen.missing).filter(([,v])=>v>0).map(([k,v])=>({alloy:'сплава',data:'данных',energy:'энергии'}[k])+' '+fmt(v)).join(', ')+'. Выполни ежедневные поставки или поручения и вернись к улучшению.';
   }
  }
  const c=chosen?.c;
  advisorHost.innerHTML='<div class="bc-cc-advisor-head"><span>✦</span><div><small>TACTICAL ADVISOR · АНАЛИЗ РЕСУРСОВ</small><b>'+esc(adviceTitle)+'</b></div></div><p>'+esc(advice)+'</p>'+(chosen?'<div class="bc-cc-advisor-target"><b>РЕКОМЕНДАЦИЯ: '+esc(labels[chosen.id].toUpperCase())+' · LVL '+((levels[chosen.id]||0)+1)+'</b><span>ЦЕНА С УЧЁТОМ ТВОИХ ТЕХНОЛОГИЙ: ▰ '+fmt(c.alloy)+' · ⌘ '+fmt(c.data)+' · ϟ '+fmt(c.energy)+'</span><button type="button" data-cc-advisor-upgrade="'+esc(chosen.id)+'" '+(Number(data.baseLevel)>=50?'disabled':'')+'>ПЕРЕЙТИ К УЛУЧШЕНИЮ</button></div>':'');
  const goalsHost=$('bcCcGoals')||(()=>{const n=document.createElement('section');n.id='bcCcGoals';n.className='bc-cc-goals';advisorHost.after(n);return n})();
  const goals=[];
  if(chosen&&Number(data.baseLevel)<50){const missing=Object.entries(chosen.missing||{}).filter(([,v])=>v>0);goals.push({kind:'upgrade',target:'bcCcDepartments',tag:missing.length?'БЛИЖАЙШАЯ ПРОКАЧКА':'ДОСТУПНО СЕЙЧАС',title:'Улучшить '+labels[chosen.id],detail:missing.length?'Не хватает: '+missing.map(([k,v])=>({alloy:'сплава ',data:'данных ',energy:'энергии '}[k])+fmt(v)).join(' · '):'Ресурсов хватает на следующий уровень.',reward:'Постоянный бонус отдела',priority:0})}
  const projects=Array.isArray(data.researchProjects)?data.researchProjects:[];
  const activeProject=projects.find(p=>p.status==='researching');
  const nextProject=activeProject||projects.find(p=>p.status!=='unlocked');
  if(nextProject){
   const deptName=labels[nextProject.department]||String(nextProject.department||'отдел').toUpperCase();
   const deptLevel=levels[nextProject.department]||0,requiredLevel=Number(nextProject.requiredLevel)||0,pc=nextProject.cost||{};
   const price='Цена запуска: ▰ '+fmt(pc.alloy)+' · ⌘ '+fmt(pc.data)+' · ϟ '+fmt(pc.energy)+'.';
   let researchDetail;
   if(activeProject){const left=Math.max(0,Number(nextProject.remainingSeconds)||0);researchDetail=left?'Осталось '+fmt(left)+' сек. После таймера забери технологию в разделе исследований.':'Таймер завершён — зайди в лабораторию и забери результат.'}
   else if(nextProject.status==='locked'&&requiredLevel>deptLevel){researchDetail='Нужно поднять отдел «'+deptName+'» до LVL '+requiredLevel+'; сейчас LVL '+deptLevel+'. Не хватает '+(requiredLevel-deptLevel)+' ур. '+price}
   else if(nextProject.status==='locked'){researchDetail='Технология пока закрыта сервером. Открой карточку, чтобы увидеть условие разблокировки. '+price}
   else {researchDetail='Запусти исследование в лаборатории. Длительность: '+fmt(Math.ceil((Number(nextProject.durationSeconds)||0)/60))+' мин. '+price}
   goals.push({kind:'research',target:'bcCcResearch',tag:activeProject?'ИССЛЕДОВАНИЕ В РАБОТЕ':nextProject.status==='locked'?'БЛИЖАЙШЕЕ ЗАКРЫТОЕ ИССЛЕДОВАНИЕ':'СЛЕДУЮЩЕЕ ИССЛЕДОВАНИЕ',title:(activeProject?'Завершить: ':nextProject.status==='locked'?'Подготовить: ':'Запустить: ')+String(nextProject.name||'технология'),detail:researchDetail,reward:String(nextProject.effect||'Технологический бонус'),priority:1});
  }
  const missions=Array.isArray(data.missions)?data.missions:[];
  const nextMission=missions.find(m=>!m.claimed);
  if(nextMission)goals.push({kind:'mission',target:'bcCcMissions',tag:'ЕЖЕДНЕВНАЯ ПОСТАВКА',title:String(nextMission.title||'Забрать поставку'),detail:'Выполни условие: '+String(nextMission.description||'ежедневное поручение')+'. Затем забери снабжение в разделе поставок.',reward:'▰ '+fmt(nextMission.reward?.alloy)+' · ⌘ '+fmt(nextMission.reward?.data)+' · ϟ '+fmt(nextMission.reward?.energy),priority:2});
  const milestones=Array.isArray(data.milestones)?data.milestones:[];
  const nextMilestone=milestones.find(m=>!m.unlocked);
  if(nextMilestone){
   const milestoneLevel=Number(nextMilestone.level)||0,levelsLeft=Math.max(0,milestoneLevel-level);
   const milestoneDetail=levelsLeft?'До рубежа осталось '+fmt(levelsLeft)+' уровн. базы. '+String(nextMilestone.description||'Продолжай развивать отделы.'):'Уровень базы достигнут. Проверь условия рубежа в списке этапов.';
   goals.push({kind:'milestone',target:'bcCcMilestones',tag:'СЛЕДУЮЩАЯ ВЕХА',title:'Открыть уровень '+fmt(milestoneLevel)+': '+String(nextMilestone.title||'новый рубеж'),detail:milestoneDetail,reward:'Новая возможность базы',priority:3});
  }
  goalsHost.innerHTML='<div class="bc-cc-goals-head"><div><small>COMMAND PRIORITY · LIVE FROM YOUR BASE</small><b>БЛИЖАЙШИЕ ЦЕЛИ</b><span>План обновляется по текущим данным штаба. Ничего не выполняется автоматически.</span></div><strong>'+goals.length+' ЦЕЛИ</strong></div>'+(goals.length?'<div class="bc-cc-goals-list">'+goals.sort((a,b)=>a.priority-b.priority).map((g,i)=>'<article class="bc-cc-goal"><div class="bc-cc-goal-index">'+String(i+1).padStart(2,'0')+'</div><div class="bc-cc-goal-copy"><small>'+esc(g.tag)+'</small><b>'+esc(g.title)+'</b><p>'+esc(g.detail)+'</p><span>РЕЗУЛЬТАТ · '+esc(g.reward)+'</span></div><button type="button" data-cc-goal-target="'+esc(g.target)+'">ПЕРЕЙТИ</button></article>').join('')+'</div>':'<p class="bc-cc-goals-empty">Основные цели штаба закрыты. Проверь доступные операции отделов и оборонный контур.</p>');
  appendDepartmentOpsGoal(goalsHost);
  appendDefenseGoal(goalsHost);
  const dashboard=$('bcCcCommandDashboard');
  if(dashboard){
   const primaryGoal=goals.slice().sort((a,b)=>a.priority-b.priority).find(goal=>goal.kind!=='mission')||goals[0];
   dashboard.innerHTML='<div class="bc-cc-dashboard-top"><div><small>COMMAND CENTER · СЕГОДНЯ</small><b>ДЕНЬ КОМАНДИРА</b></div><span>LVL '+fmt(level)+' / 50</span></div><div id="bcCcDailyPlan"></div>'+(primaryGoal?'<div class="bc-cc-day-next"><small>ЦЕЛЬ БАЗЫ</small><b>'+esc(primaryGoal.title)+'</b><p>'+esc(primaryGoal.detail)+'</p><button type="button" data-cc-dashboard-target="'+esc(primaryGoal.target)+'">К ЦЕЛИ</button></div>':'');
   renderDailyPlan();
  }
  const departmentList=data.departments||[],deptLevels=Object.fromEntries(departmentList.map(d=>[d.id,Number(d.level)||0])),deptTechs=Array.isArray(data.unlockedTechnologies)?data.unlockedTechnologies:[],deptResources=data.resources||{};
  const actualDeptCost=id=>{const lv=deptLevels[id]||0;return {alloy:Math.max(10,35+lv*20-(deptLevels.arsenal||0)*2-(deptTechs.includes('arsenal_blueprint')?5:0)-(deptTechs.includes('recycling_matrix')?10:0)),data:Math.max(8,20+lv*15-(deptLevels.laboratory||0)*2-(deptTechs.includes('lab_optimization')?5:0)),energy:Math.max(6,15+lv*12-(deptLevels.security||0)*2-(deptTechs.includes('fortress_grid')?5:0)-(deptTechs.includes('thermal_regulator')?10:0))}};
  const deptCanUpgrade=id=>{const c=actualDeptCost(id);return (deptLevels[id]||0)<10&&c.alloy<=(Number(deptResources.alloy)||0)&&c.data<=(Number(deptResources.data)||0)&&c.energy<=(Number(deptResources.energy)||0)};
  const deptResearchProjects=Array.isArray(data.researchProjects)?data.researchProjects:[];
  const deptMeta={intel:{name:'РАЗВЕДКА',icon:'⌖',place:'СЕКТОР A · СЕВЕРНЫЙ КОРПУС',desc:'Разведданные, наблюдение и поиск скрытых угроз.'},laboratory:{name:'ЛАБОРАТОРИЯ',icon:'⌬',place:'СЕКТОР B · НАУЧНЫЙ БЛОК',desc:'Исследования и постоянные технологические бонусы.'},arsenal:{name:'АРСЕНАЛ',icon:'⚒',place:'СЕКТОР C · ЗАПАДНЫЙ АНГАР',desc:'Снабжение и снижение стоимости модернизации.'},logistics:{name:'ЛОГИСТИКА',icon:'▤',place:'СЕКТОР D · ТРАНСПОРТНЫЙ УЗЕЛ',desc:'Ежедневные поставки и ресурсные маршруты.'},security:{name:'БЕЗОПАСНОСТЬ',icon:'⬡',place:'СЕКТОР E · ВОСТОЧНЫЙ ПЕРИМЕТР',desc:'Защита базы и экономия энергии.'}};
  if(!departmentList.some(d=>d.id===selectedDepartment))selectedDepartment=departmentList[0]?.id||'intel';
  const departmentCards=departmentList.map(d=>{const lv=Number(d.level)||0,c=actualDeptCost(d.id),max=lv>=10,g=deptGuides[d.id]||{},ready=deptCanUpgrade(d.id),current=lv?esc(d.perk||'—'):'Пока нет пассивного бонуса',next=lv<10?g.gain||'Развитие отдела':'Отдел полностью развит';const techList=deptResearchProjects.filter(p=>p.department===d.id),techUnlocked=techList.filter(p=>p.status==='unlocked').length,techNext=techList.find(p=>p.status==='researching')||techList.find(p=>p.status==='available')||techList.find(p=>p.status!=='unlocked'),techState=techNext?(techNext.status==='researching'?'ИССЛЕДУЕТСЯ':techNext.status==='available'?'ДОСТУПНО СЕЙЧАС':'НУЖЕН LVL '+Number(techNext.requiredLevel||0)):'ВСЕ ТЕХНОЛОГИИ ОТКРЫТЫ';const techMarkup='<div class="bc-cc-dept-tech"><div><small>ТЕХНОЛОГИИ ОТДЕЛА</small><b>'+techUnlocked+' / '+techList.length+' ОТКРЫТО</b></div><span>'+esc(techState)+'</span>'+(techNext?'<p>'+esc(techNext.name)+' · '+esc(techNext.effect||'Новая технология отдела')+'</p><button type="button" data-cc-dept-tech="'+esc(techNext.id)+'">'+(techNext.status==='researching'?'К ТАЙМЕРУ ИССЛЕДОВАНИЯ':techNext.status==='available'?'ОТКРЫТЬ КАРТОЧКУ ТЕХНОЛОГИИ':'ПОСМОТРЕТЬ УСЛОВИЕ')+'</button>':'<p>Ветка отдела полностью исследована.</p>')+'</div>';return '<article class="bc-cc-dept" '+(d.id===selectedDepartment?'':'hidden')+'><div class="bc-cc-dept-head"><span>'+esc(d.icon)+'</span><div><small>'+esc(d.subtitle)+'</small><b>'+esc(d.name)+'</b></div><strong>LVL '+lv+' / 10</strong></div><p>'+esc(d.description)+'</p><div class="bc-cc-levelbar"><i style="width:'+(lv*10)+'%"></i></div><div class="bc-cc-dept-effect"><small>ТЕКУЩИЙ ЭФФЕКТ</small><b>'+current+'</b><small>ЧТО ДАСТ СЛЕДУЮЩИЙ УРОВЕНЬ</small><b>'+(max?'Максимум достигнут':esc(next))+'</b></div><div class="bc-cc-dept-unlocks"><small>ПОРОГИ ВЕТКИ</small><span>'+esc(g.opens||'Новые протоколы отдела')+'</span></div>'+techMarkup+'<p class="bc-cc-dept-tip">'+esc(g.tip||g.role||'Развивай отдел по своему плану.')+'</p><div class="bc-cc-cost"><span>▰ '+fmt(c.alloy)+' СПЛАВ</span><span>⌘ '+fmt(c.data)+' ДАННЫЕ</span><span>ϟ '+fmt(c.energy)+' ЭНЕРГИЯ</span></div><button type="button" data-cc-upgrade="'+esc(d.id)+'" '+(max||!ready?'disabled':'')+'>'+(max?'МАКСИМАЛЬНЫЙ УРОВЕНЬ':ready?'УЛУЧШИТЬ ДО LVL '+(lv+1):'НЕДОСТАТОЧНО РЕСУРСОВ')+'</button></article>'}).join('');
  const mapBuildings=departmentList.map(d=>{const m=deptMeta[d.id]||{name:esc(d.name),icon:'▣',place:'СЕКТОР БАЗЫ'},lv=Number(d.level)||0,ready=deptCanUpgrade(d.id),selected=d.id===selectedDepartment;return '<button type="button" class="bc-cc-map-building '+(selected?'is-selected ':'')+(ready?'is-upgrade-ready ':'')+(lv>=10?'is-maxed':'')+'" data-cc-dept-select="'+esc(d.id)+'" aria-pressed="'+selected+'"><span class="bc-cc-map-building-icon">'+m.icon+'</span><span class="bc-cc-map-building-copy"><b>'+m.name+'</b><small>'+m.place+'</small><strong>УРОВЕНЬ '+lv+' / 10</strong></span><i>'+(ready?'УЛУЧШИТЬ':lv>=10?'МАКСИМУМ':'ОТКРЫТЬ')+'</i></button>'}).join('');
  const selectedMeta=deptMeta[selectedDepartment]||{},selectedData=departmentList.find(d=>d.id===selectedDepartment)||{};
  $('bcCcDepartments').innerHTML='<section class="bc-cc-base-map"><div class="bc-cc-base-map-head"><div><small>TACTICAL BASE OVERVIEW · 5 SECTORS</small><b>КАРТА ОБЪЕКТА</b><span>Выбери здание на карте, чтобы открыть его отдельный экран.</span></div><strong>BASE LVL '+String(level).padStart(2,'0')+' / 50</strong></div><div class="bc-cc-map-grid"><div class="bc-cc-map-core"><span class="bc-cc-map-radar"></span><b>BC</b><small>ЦЕНТРАЛЬНЫЙ ШТАБ</small><i>УРОВЕНЬ '+level+'</i></div>'+mapBuildings+'</div><div class="bc-cc-map-legend"><span><i class="ready"></i> ДОСТУПНО УЛУЧШЕНИЕ</span><span><i class="selected"></i> ВЫБРАННЫЙ ОТДЕЛ</span><span><i class="maxed"></i> МАКСИМУМ</span></div></section><section class="bc-cc-dept-screen"><div class="bc-cc-dept-screen-head"><div><small>'+esc(selectedMeta.place||'ОТДЕЛ БАЗЫ')+'</small><b>'+esc(selectedMeta.name||selectedData.name||'ОТДЕЛ')+'</b><span>'+esc(selectedMeta.desc||selectedData.description||'Сведения об отделе и его развитии.')+'</span></div><strong>'+String(Number(selectedData.level)||0).padStart(2,'0')+' / 10</strong></div><nav class="bc-cc-dept-tabs">'+departmentList.map(d=>'<button type="button" data-cc-dept-select="'+esc(d.id)+'" class="'+(d.id===selectedDepartment?'is-active':'')+'">'+esc((deptMeta[d.id]||{}).name||d.name)+'</button>').join('')+'</nav><div class="bc-cc-dept-screen-body">'+departmentCards+'</div></section>';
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
   return '<article class="bc-cc-project '+(done?'is-unlocked':running?'is-running':locked?'is-locked':'')+'" data-cc-project-card="'+esc(p.id)+'"><div class="bc-cc-project-head"><div><small>'+esc(p.subtitle)+'</small><b>'+esc(p.name)+'</b></div><span>'+(done?'АРХИВ':running?'В РАБОТЕ':locked?'ЗАКРЫТО':'ДОСТУПНО')+'</span></div><p>'+esc(p.description)+'</p><div class="bc-cc-project-effect"><b>ЭФФЕКТ</b><span>'+esc(p.effect)+'</span></div><div class="bc-cc-project-meta"><span>⏱ '+mins+' МИН</span><span>▰ '+fmt(cost.alloy)+'</span><span>⌘ '+fmt(cost.data)+'</span><span>ϟ '+fmt(cost.energy)+'</span></div>'+(running?'<div class="bc-cc-research-timer" data-cc-finish="'+esc(p.finishAt||'')+'" data-cc-project="'+esc(p.id)+'">'+(Number(p.remainingSeconds)>0?'ОСТАЛОСЬ '+fmt(p.remainingSeconds)+' СЕКУНД':'ИССЛЕДОВАНИЕ ЗАВЕРШЕНО')+'</div>':'')+'<button type="button" class="bc-cc-research-hikari" data-cc-hikari-research="'+esc(p.id)+'">СПРОСИТЬ ХИКАРИ</button><button type="button" data-cc-research="'+esc(action)+'" data-cc-project="'+esc(p.id)+'" '+(locked||done||(running&&Number(p.remainingSeconds)>0)?'disabled':'')+'>'+(running&&Number(p.remainingSeconds)<=0?'ЗАБРАТЬ ТЕХНОЛОГИЮ':label)+'</button></article>';
  }).join('');
  updateResearchTimers();
  $('bcCcError').classList.add('hidden');
 }
 let opsBusy=false;
 async function refreshDepartmentOps(){
  const api=window.BloodChaosDepartmentOperationsAPI,host=$('bcCcDepartmentOps');
  if(!authenticated||!api?.action||!host||opsBusy)return;
  const guard=makeRpcGuard();
  try{
   const r=await guard.wait(api.action('load',null,{signal:guard.controller.signal}));
   if(guard.accountChanged())return;
   if(r?.error)throw r.error;if(!r?.data)throw new Error('Отделы не вернули данные.');
   renderDepartmentOps(r.data);
  }catch(e){
   if(guard.accountChanged())return;
   const message=guard.controller.signal.aborted?'Сервер не ответил за 12 секунд. Проверь соединение и повтори загрузку.':String(e?.message||'Не удалось загрузить операции отделов.');
   host.innerHTML='<div class="bc-cc-ops-error"><span>'+esc(message)+'</span><button type="button" data-cc-ops-refresh>ПОВТОРИТЬ</button></div>';
  }finally{guard.finish()}
 }
 async function verifyDepartmentOperation(id,expectedAccountId){
  if(String(window.BloodChaosAuth?.userId||'')!==expectedAccountId)return false;
  const api=window.BloodChaosDepartmentOperationsAPI;if(!api?.action)return false;
  const guard=makeRpcGuard(8000);
  if(guard.accountId!==expectedAccountId){guard.finish();return false}
  try{
   const r=await guard.wait(api.action('load',null,{signal:guard.controller.signal}));
   if(guard.accountChanged()||r?.error||!r?.data)return false;
   const operation=(r.data.operations||[]).find(item=>String(item.id)===String(id));
   if(operation?.claimed){renderDepartmentOps(r.data);return true}
   return false;
  }catch(e){return false}finally{guard.finish()}
 }
 function renderDepartmentOps(data){
  const host=$('bcCcDepartmentOps');if(!host||!data)return;
  departmentOpsData=data;appendDepartmentOpsGoal($('bcCcGoals'));
  const icons={intel:'⌖',laboratory:'⌬',arsenal:'⚒',logistics:'▤',security:'⬡'};
  const guide={
   intel:{where:'BCOIN UNDERGROUND → комнаты и секретные зоны',steps:'Исследуй доступные комнаты и подбирай секретные предметы. Найденная улика/находка засчитывается автоматически.',progress:'Секретных находок сегодня'},
   laboratory:{where:'COMMAND CENTER → Лаборатория → Исследования',steps:'Запусти доступную технологию, дождись окончания таймера и нажми «Забрать технологию». Только завершённое исследование засчитывается.',progress:'Завершённых исследований сегодня'},
   arsenal:{where:'BCOIN UNDERGROUND → боссы',steps:'Запусти бой с боссом и одержи победу. Поражение и незавершённый бой не засчитываются.',progress:'Побед над боссами сегодня'},
   logistics:{where:'BCOIN UNDERGROUND → операции кампании',steps:'Заверши операцию до конца и отдельно забери её награду. Просто начать или пройти часть этапа недостаточно.',progress:'Забранных наград за операции сегодня'},
   security:{where:'COMMAND CENTER → Оборона → ежедневная тревога',steps:'Проверь мощность модулей, нажми «Развернуть оборону» и успешно отрази атаку. При частичном результате задача не закрывается.',progress:'Успешно отражённых тревог сегодня'}
  };
  const cards=(data.operations||[]).map(op=>{
   const done=Number(op.progress)>=Number(op.target||1),claimed=!!op.claimed,pct=Math.min(100,Math.round(Number(op.progress)/Math.max(1,Number(op.target)||1)*100)),r=op.reward||{},g=guide[op.id]||{};
   const status=claimed?'НАГРАДА ПОЛУЧЕНА':done?'МОЖНО ЗАБРАТЬ':'ОЖИДАЕТ ВЫПОЛНЕНИЯ';
   return '<article class="bc-cc-operation '+(claimed?'is-claimed':done?'is-complete':'')+'"><div class="bc-cc-operation-head"><span>'+icons[op.id]+'</span><div><small>'+esc(op.department)+'</small><b>'+esc(op.title)+'</b></div><strong>'+(claimed?'ЗАБРАНО':done?'ГОТОВО':'В ПРОЦЕССЕ')+'</strong></div><p>'+esc(op.description)+'</p><div class="bc-cc-operation-guide"><div><small>КУДА ИДТИ</small><b>'+esc(g.where||'Смотри описание задания')+'</b></div><div><small>ЧТО НУЖНО СДЕЛАТЬ</small><p>'+esc(g.steps||op.description)+'</p></div></div><div class="bc-cc-operation-progress"><i style="width:'+pct+'%"></i></div><div class="bc-cc-operation-meta"><span>'+esc(g.progress||'ПРОГРЕСС')+': '+fmt(Math.min(Number(op.progress)||0,Math.max(1,Number(op.target)||1)))+' / '+fmt(Math.max(1,Number(op.target)||1))+'</span><span>▰ '+fmt(r.alloy)+' · ⌘ '+fmt(r.data)+' · ϟ '+fmt(r.energy)+'</span></div>'+(op.bonusPreview?'<div class="bc-cc-operation-bonus">БОНУС ЗА 5-Е ПОРУЧЕНИЕ: +100 СПЛАВА · +50 ДАННЫХ · +50 ЭНЕРГИИ</div>':'')+'<div class="bc-cc-operation-footer"><small>'+status+(claimed?' · Следующий сброс — новый игровой день.':done?' · Награда выдаётся только после проверки сервера.':' · Выполнение засчитывается автоматически.')+'</small><button type="button" class="bc-cc-operation-hikari" data-cc-operation-hikari="'+esc(op.id)+'">СПРОСИТЬ ХИКАРИ</button><button type="button" data-cc-operation="'+esc(op.id)+'" '+(!done||claimed?'disabled':'')+'>'+(claimed?'НАГРАДА ПОЛУЧЕНА ✓':done?'ПОЛУЧИТЬ НАГРАДУ':'СНАЧАЛА ВЫПОЛНИ ЗАДАНИЕ')+'</button></div></article>'
  }).join('');
  const points=Number(data.commendationPoints)||0,next=Number(data.nextCommendation)||5;
  host.innerHTML='<div class="bc-cc-ops-banner"><div><small>COMMANDER COMMENDATIONS · ЕЖЕДНЕВНЫЕ ПОРУЧЕНИЯ</small><b>'+fmt(points)+' <i>/</i> '+fmt(points+next)+' ОЧКОВ</b><span>До следующего бонусного снабжения: '+fmt(next)+' очк. · каждые 5 выполненных поручений</span></div><div class="bc-cc-ops-medal">✦ '+Math.floor(points/5)+'</div><button type="button" class="bc-cc-ops-refresh" data-cc-ops-refresh>↻ ОБНОВИТЬ</button></div><div class="bc-cc-ops-note">Это пять независимых поручений, а не одна сюжетная цепочка. Можно выполнять в любом порядке. Прогресс обновляется автоматически после действия в соответствующем режиме; забрать награду можно здесь.</div><div class="bc-cc-operations-grid">'+cards+'</div>';
  renderDailyPlan();
 }


 function appendDefenseGoal(host){
  if(!host||!defenseData)return;
  host.querySelector('[data-cc-defense-goal]')?.remove();
  const d=defenseData;
  if(!d.alertAvailable){updateGoalCount(host);return}
  let list=host.querySelector('.bc-cc-goals-list');
  if(!list){host.querySelector('.bc-cc-goals-empty')?.remove();list=document.createElement('div');list.className='bc-cc-goals-list';host.appendChild(list)}
  const power=Number(d.defensePower)||0,threat=Number(d.threatPower)||0,missing=Math.max(0,threat-power);
  const detail=missing?'Усиль оборонные модули: сейчас не хватает '+fmt(missing)+' мощности. Затем разверни защиту и отрази ежедневную тревогу.':'Мощности достаточно для текущей угрозы. Перейди в оборону и разверни защиту, чтобы закрыть ежедневное событие.';
  list.insertAdjacentHTML('beforeend','<article class="bc-cc-goal" data-cc-defense-goal><div class="bc-cc-goal-index">↗</div><div class="bc-cc-goal-copy"><small>ЕЖЕДНЕВНАЯ ЦЕЛЬ · БЕЗОПАСНОСТЬ</small><b>Отразить тревогу периметра</b><p>'+esc(detail)+'</p><span>РЕЗУЛЬТАТ · НАГРАДА ОБОРОНЫ И ПРОГРЕСС ПОРУЧЕНИЯ</span></div><button type="button" data-cc-goal-target="bcCcDefense">К ОБОРОНЕ</button></article>');
  updateGoalCount(host);
 }
 function updateGoalCount(host){const counter=host?.querySelector('.bc-cc-goals-head strong');if(counter)counter.textContent=host.querySelectorAll('.bc-cc-goal').length+' ЦЕЛИ'}
 function appendDepartmentOpsGoal(host){
  if(!host||!departmentOpsData)return;
  host.querySelector('[data-cc-department-ops-goal]')?.remove();
  const updateCount=()=>updateGoalCount(host);
  const ops=Array.isArray(departmentOpsData.operations)?departmentOpsData.operations:[];
  if(!ops.length){updateCount();return}
  const claimed=ops.filter(op=>!!op.claimed).length,ready=ops.filter(op=>!op.claimed&&Number(op.progress)>=Number(op.target||1)).length,inProgress=ops.length-claimed-ready;
  if(claimed===ops.length){updateCount();return}
  const pendingRewards=ops.filter(op=>!op.claimed).reduce((sum,op)=>{const r=op.reward||{};sum.alloy+=Number(r.alloy)||0;sum.data+=Number(r.data)||0;sum.energy+=Number(r.energy)||0;return sum},{alloy:0,data:0,energy:0});
  let list=host.querySelector('.bc-cc-goals-list');
  if(!list){host.querySelector('.bc-cc-goals-empty')?.remove();list=document.createElement('div');list.className='bc-cc-goals-list';host.appendChild(list)}
  const nextActions={intel:'найди секретную находку в BCOIN UNDERGROUND',laboratory:'заверши исследование и забери технологию в COMMAND CENTER',arsenal:'победи босса в BCOIN UNDERGROUND',logistics:'заверши операцию UNDERGROUND и забери награду',security:'отрази ежедневную тревогу в обороне COMMAND CENTER'};
  const plan=ops.filter(op=>!op.claimed).map(op=>{const progress=Math.min(Number(op.progress)||0,Math.max(1,Number(op.target)||1)),target=Math.max(1,Number(op.target)||1),done=progress>=target;return String(op.department||op.id).toUpperCase()+': '+(done?'готово — забери награду':progress+' / '+target+' — '+(nextActions[op.id]||String(op.description||'выполни поручение')))}).join(' · ');
  const detail='Получено наград: '+claimed+' / '+ops.length+'. Можно забрать: '+ready+'. Ещё выполняется: '+inProgress+'. Ближайшие действия: '+(plan||'все поручения закрыты')+'. За все оставшиеся поручения предусмотрено: +'+fmt(pendingRewards.alloy)+' сплава · +'+fmt(pendingRewards.data)+' данных · +'+fmt(pendingRewards.energy)+' энергии.';
  list.insertAdjacentHTML('beforeend','<article class="bc-cc-goal" data-cc-department-ops-goal><div class="bc-cc-goal-index">↗</div><div class="bc-cc-goal-copy"><small>ОБЩАЯ ЦЕЛЬ · ПОРУЧЕНИЯ ОТДЕЛОВ</small><b>Закрыть поручения штаба</b><p>'+esc(detail)+'</p><span>РЕЗУЛЬТАТ · СПЛАВ · ДАННЫЕ · ЭНЕРГИЯ</span></div><button type="button" data-cc-goal-target="bcCcDepartmentOps">К ОПЕРАЦИЯМ</button></article>');
  updateCount();
 }
 async function claimDepartmentOperation(id,button){
  if(!authenticated||opsBusy||!button||button.disabled)return;
  const guard=makeRpcGuard(),accountId=guard.accountId,operationLabel=(departmentOpsData?.operations||[]).find(item=>String(item.id)===String(id))?.title||'Поручение отдела';
  opsBusy=true;button.disabled=true;button.textContent='ПРОВЕРЯЕМ…';
  const card=button.closest('.bc-cc-operation'),oldFeedback=card?.querySelector('.bc-cc-operation-feedback');if(oldFeedback)oldFeedback.remove();
  try{
   const r=await guard.wait(window.BloodChaosDepartmentOperationsAPI.action('claim',id,{signal:guard.controller.signal}));
   if(guard.accountChanged())return;
   if(r?.error)throw r.error;if(!r?.data)throw new Error('Сервер не подтвердил награду.');
   renderDepartmentOps(r.data);window.dispatchEvent(new CustomEvent('bc:game-event',{detail:{type:'department_operation_claimed',label:operationLabel}}));await refresh(true);
  }catch(e){
   if(guard.accountChanged())return;
   const errorText=String(e?.message||'Не удалось подтвердить награду.');
   const timedOut=guard.controller.signal.aborted;
   if(timedOut||/уже получена сегодня|already_claimed/i.test(errorText)){
    const confirmed=await verifyDepartmentOperation(id,accountId);
    if(guard.accountChanged())return;
    if(confirmed){await refresh(true);return}
   }
   const message=timedOut?'Ответ сервера не получен за 12 секунд. Статус награды неизвестен. Нажми «ПОВТОРИТЬ ПРОВЕРКУ» один раз.':errorText;
   button.disabled=false;button.textContent='ПОВТОРИТЬ ПРОВЕРКУ';
   const hostCard=button.closest('.bc-cc-operation');
   if(hostCard){let feedback=hostCard.querySelector('.bc-cc-operation-feedback');if(!feedback){feedback=document.createElement('small');feedback.className='bc-cc-operation-feedback';hostCard.appendChild(feedback)}feedback.textContent=message}
   const error=$('bcCcError');if(error){error.textContent=message;error.classList.remove('hidden')}
  }finally{guard.finish();opsBusy=false}
 }
 async function refreshArmory(){
  const api=window.BloodChaosArmoryAPI,host=$('bcCcArmory');if(!authenticated||!api?.action||!host)return;
  const guard=makeRpcGuard();
  try{const r=await guard.wait(api.action('load',null,{signal:guard.controller.signal}));if(guard.accountChanged())return;if(r?.error)throw r.error;if(!r?.data)throw new Error('Архив не вернул данные.');renderArmory(r.data)}
  catch(e){if(guard.accountChanged())return;host.innerHTML='<div class="bc-cc-armory-error">'+esc(guard.controller.signal.aborted?'Сервер не ответил за 12 секунд. Повтори загрузку.':e?.message||'Не удалось загрузить архив.')+'</div>'}
  finally{guard.finish()}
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
  const guard=makeRpcGuard();button.disabled=true;const label=button.textContent;button.textContent='ОБРАБОТКА…';
  try{const r=await guard.wait(window.BloodChaosArmoryAPI.action(action,kitId||null,{signal:guard.controller.signal}));if(guard.accountChanged())return;if(r?.error)throw r.error;if(!r?.data)throw new Error('Сервер не подтвердил операцию.');renderArmory(r.data)}
  catch(e){if(guard.accountChanged())return;const message=guard.controller.signal.aborted?'Сервер не ответил за 12 секунд. Проверь состояние комплекта перед повтором.':e?.message||'Не удалось изменить комплект.';$('bcCcError').textContent=message;$('bcCcError').classList.remove('hidden');button.disabled=false;button.textContent=label}
  finally{guard.finish()}
 }
 async function refreshDefense(){
  const api=window.BloodChaosDefenseAPI,host=$('bcCcDefense');if(!authenticated||!api?.action||!host)return;
  const guard=makeRpcGuard();
  try{const r=await guard.wait(api.action('load',null,{signal:guard.controller.signal}));if(guard.accountChanged())return;if(r?.error)throw r.error;if(!r?.data)throw new Error('Оборонный контур не вернул данные.');renderDefense(r.data)}
  catch(e){if(guard.accountChanged())return;host.innerHTML='<div class="bc-cc-armory-error">'+esc(guard.controller.signal.aborted?'Сервер не ответил за 12 секунд. Повтори загрузку.':e?.message||'Не удалось загрузить оборону.')+'</div>'}
  finally{guard.finish()}
 }
 function renderDefense(d){const host=$('bcCcDefense');if(!host||!d)return;defenseData=d;const names={turret:['АВТОМАТИЧЕСКИЕ ТУРЕЛИ','TURRET GRID','⌖'],shield:['ЭНЕРГОЩИТ','SHIELD ARRAY','⬡'],sensor:['СЕНСОРНАЯ СЕТЬ','EARLY WARNING','⌁']};const cards=Object.entries(names).map(([id,n])=>{const lv=Number(d.modules?.[id])||0,c=d.moduleCosts?.[id]||{},locked=Number(d.securityLevel||0)<Math.max(1,lv+1);return '<article class="bc-cc-defense-module"><div class="bc-cc-defense-module-top"><span>'+n[2]+'</span><div><small>'+n[1]+'</small><b>'+n[0]+'</b></div><strong>LVL '+lv+'/5</strong></div><div class="bc-cc-levelbar"><i style="width:'+lv*20+'%"></i></div><small>▰ '+fmt(c.alloy)+' · ⌘ '+fmt(c.data)+' · ϟ '+fmt(c.energy)+'</small><button type="button" data-cc-defense-upgrade="'+id+'" '+(lv>=5||locked?'disabled':'')+'>'+(lv>=5?'МАКСИМУМ':locked?'НУЖЕН SECURITY LVL '+Math.max(1,lv+1):'УСИЛИТЬ МОДУЛЬ')+'</button></article>'}).join('');const a=d.lastAlert,status=a?(a.success?'ТРЕВОГА ОТБИТА':'ПЕРИМЕТР УДЕРЖАН ЧАСТИЧНО'):'СИГНАЛ НЕ ОБРАБОТАН';host.innerHTML='<div class="bc-cc-defense-overview"><div><small>БОЕВАЯ МОЩЬ / УРОВЕНЬ УГРОЗЫ</small><b>'+fmt(d.defensePower)+' <i>/</i> '+fmt(d.threatPower)+'</b></div><span class="'+(d.defensePower>=d.threatPower?'is-strong':'')+'">'+(d.defensePower>=d.threatPower?'ПРЕВОСХОДСТВО':'УГРОЗА ОБНАРУЖЕНА')+'</span></div><div class="bc-cc-defense-modules">'+cards+'</div><div class="bc-cc-alert"><div><small>ЕЖЕДНЕВНОЕ СОБЫТИЕ · ПЕРИМЕТР</small><b>'+status+'</b><p>'+(a?'Мощность обороны: '+fmt(a.power)+' · Угроза: '+fmt(a.threat):'Разверни защитные протоколы и отрази ежедневную атаку на штаб.')+'</p>'+(a?'<span>НАГРАДА: ▰ '+fmt(a.reward?.alloy)+' · ⌘ '+fmt(a.reward?.data)+' · ϟ '+fmt(a.reward?.energy)+'</span>':'')+'</div><button type="button" data-cc-defense-deploy="1" '+(!d.alertAvailable?'disabled':'')+'>'+(!d.alertAvailable?'ТРЕВОГА УЖЕ ОТРАЖЕНА':'РАЗВЕРНУТЬ ОБОРОНУ')+'</button></div>';appendDefenseGoal($('bcCcGoals'))}
 async function defenseAction(action,module,button){
  if(!authenticated||!button||button.disabled||defenseBusy)return;
  const guard=makeRpcGuard();defenseBusy=true;button.disabled=true;const label=button.textContent;button.textContent='ОБРАБОТКА…';
  try{
   const r=await guard.wait(window.BloodChaosDefenseAPI.action(action,module||null,{signal:guard.controller.signal}));
   if(guard.accountChanged())return;
   if(r?.error)throw r.error;if(!r?.data)throw new Error('Сервер не подтвердил действие обороны.');renderDefense(r.data);
   const cc=await guard.wait(window.BloodChaosCommandCenterAPI.action('load',null,null,{signal:guard.controller.signal}));
   if(guard.accountChanged())return;if(cc?.error)throw cc.error;if(cc?.data)render(cc.data);
  }catch(e){
   if(guard.accountChanged())return;
   const message=guard.controller.signal.aborted?'Сервер не ответил за 12 секунд. Обнови состояние периметра перед повтором.':e?.message||'Операция обороны не выполнена.';
   $('bcCcError').textContent=message;$('bcCcError').classList.remove('hidden');button.disabled=false;button.textContent=label;
  }finally{guard.finish();defenseBusy=false}
 }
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
 function startResearchTimer(){if(researchTimer)return;updateResearchTimers();researchTimer=setInterval(()=>{if(isCommandCenterActive())updateResearchTimers()},1000)}
 function stopResearchTimer(){if(researchTimer){clearInterval(researchTimer);researchTimer=0}}
 async function refresh(force=false){
  if(!authenticated||!isCommandCenterActive())return false;
  const requestUserId=String(window.BloodChaosAuth?.userId||'');if(!requestUserId||requestUserId!==activeUserId)return false;
  if(busy)return false;
  if(!force&&state&&stateUserId===requestUserId&&lastRefreshUserId===requestUserId&&lastRefreshAt&&Date.now()-lastRefreshAt<45000)return true;
  if(force){lastRefreshAt=0;lastRefreshUserId=''}
  const generation=++refreshGeneration,guard=makeRpcGuard();busy=true;
  const needsBootstrap=stateUserId!==requestUserId;
  if(needsBootstrap){$('bcCcContent').classList.add('hidden');$('bcCcCommandDashboard')?.classList.add('hidden');const error=$('bcCcError');if(error){error.textContent='ПОДКЛЮЧАЕМ ДАННЫЕ КОМАНДНОГО ЦЕНТРА…';error.classList.remove('hidden')}}
  try{
   const r=await guard.wait(window.BloodChaosCommandCenterAPI.action('load',null,null,{signal:guard.controller.signal}));
   if(guard.accountChanged()||generation!==refreshGeneration)return false;
   if(r?.error)throw r.error;if(!r?.data)throw new Error('Штаб не вернул данные.');
   render(r.data);
   await Promise.allSettled([refreshArmory(),refreshDefense(),refreshDepartmentOps()]);
   if(guard.accountChanged()||generation!==refreshGeneration)return false;
   $('bcCcContent').classList.remove('hidden');$('bcCcLogin').classList.add('hidden');$('bcCcCommandDashboard')?.classList.remove('hidden');
   const error=$('bcCcError');if(error)error.classList.add('hidden');
   lastRefreshAt=Date.now();lastRefreshUserId=requestUserId;return true;
  }catch(e){
   if(guard.accountChanged()||generation!==refreshGeneration)return false;
   const error=$('bcCcError');if(error){error.textContent=guard.controller.signal.aborted?'Сервер штаба не ответил за 12 секунд. Нажми «ОБНОВИТЬ ДАННЫЕ» и повтори проверку.':e?.message||'Не удалось загрузить командный центр.';error.classList.remove('hidden')}
   if(stateUserId!==requestUserId){$('bcCcContent').classList.add('hidden');$('bcCcCommandDashboard')?.classList.add('hidden')}
   lastRefreshAt=0;lastRefreshUserId='';return false;
  }finally{guard.finish();if(generation===refreshGeneration)busy=false}
 }
 function getActiveResearchId(data){
  const active=data?.activeResearch;
  return typeof active==='string'?active:(active?.id||active?.projectId||active?.project_id||null);
 }
 function captureCommandActionSnapshot(action,id){
  const dept=(state?.departments||[]).find(item=>String(item.id)===String(id));
  return {level:Number(dept?.level)||0,claimed:Array.isArray(state?.claimedMissions)?state.claimedMissions.map(String):[],activeResearchId:getActiveResearchId(state),unlocked:Array.isArray(state?.unlockedTechnologies)?state.unlockedTechnologies.map(String):[]};
 }
 function commandActionCommitted(action,id,before,data){
  const unlocked=Array.isArray(data?.unlockedTechnologies)?data.unlockedTechnologies.map(String):[];
  if(action==='upgrade'){const dept=(data?.departments||[]).find(item=>String(item.id)===String(id));return Number(dept?.level||0)>before.level}
  if(action==='claim_mission'){const claimed=Array.isArray(data?.claimedMissions)?data.claimedMissions.map(String):[];return claimed.includes(String(id))&&!before.claimed.includes(String(id))}
  if(action==='start_research')return getActiveResearchId(data)===String(id)||unlocked.includes(String(id));
  if(action==='claim_research'){const project=before.activeResearchId||String(id);return unlocked.includes(String(project))}
  return false;
 }
 async function verifyCommandCenterAction(action,id,before,accountId){
  if(String(window.BloodChaosAuth?.userId||'')!==accountId)return null;
  const api=window.BloodChaosCommandCenterAPI;if(!api?.action)return null;
  const guard=makeRpcGuard(8000);
  if(guard.accountId!==accountId){guard.finish();return null}
  try{
   const r=await guard.wait(api.action('load',null,null,{signal:guard.controller.signal}));
   if(guard.accountChanged()||r?.error||!r?.data)return null;
   return {data:r.data,committed:commandActionCommitted(action,id,before,r.data)};
  }catch(e){return null}finally{guard.finish()}
 }
 function findCommandActionButton(action,id){
  const safe=CSS.escape(String(id));
  if(action==='upgrade')return root.querySelector('[data-cc-upgrade="'+safe+'"]');
  if(action==='claim_mission')return root.querySelector('[data-cc-mission="'+safe+'"]');
  if(action==='start_research'||action==='claim_research')return root.querySelector('[data-cc-research="'+action+'"][data-cc-project="'+safe+'"]');
  return null;
 }
 function showCommandActionFeedback(button,message){
  const card=button?.closest('.bc-cc-dept-card,.bc-cc-project,.bc-cc-mission')||button?.parentElement;
  if(!card)return;
  let feedback=card.querySelector('.bc-cc-action-feedback');
  if(!feedback){feedback=document.createElement('small');feedback.className='bc-cc-action-feedback';card.appendChild(feedback)}
  feedback.textContent=message;
 }
 async function verifyPendingCommandAction(button){
  const pending=pendingActionChecks.get(button);
  if(!pending||button.disabled||busy)return;
  if(String(window.BloodChaosAuth?.userId||'')!==pending.accountId)return;
  busy=true;button.disabled=true;button.textContent='СВЕРЯЕМ С СЕРВЕРОМ…';
  try{
   const result=await verifyCommandCenterAction(pending.action,pending.id,pending.before,pending.accountId);
   if(String(window.BloodChaosAuth?.userId||'')!==pending.accountId)return;
   if(!result){button.disabled=false;button.textContent='ПРОВЕРИТЬ СТАТУС';showCommandActionFeedback(button,'Статус пока неизвестен. Не повторяй действие; нажми проверку ещё раз.');return}
   pendingActionChecks.delete(button);
   render(result.data);
   if(!result.committed){
    const current=findCommandActionButton(pending.action,pending.id);
    if(current){current.disabled=false;current.textContent=pending.label;showCommandActionFeedback(current,'Сервер подтвердил: действие не завершено. Теперь его можно повторить.')}
   }
  }finally{busy=false}
 }
 function getActiveResearchId(data){
  const active=data?.activeResearch;
  return typeof active==='string'?active:(active?.id||active?.projectId||active?.project_id||null);
 }
 function captureCommandActionSnapshot(action,id){
  const dept=(state?.departments||[]).find(item=>String(item.id)===String(id));
  return {level:Number(dept?.level)||0,claimed:Array.isArray(state?.claimedMissions)?state.claimedMissions.map(String):[],activeResearchId:getActiveResearchId(state),unlocked:Array.isArray(state?.unlockedTechnologies)?state.unlockedTechnologies.map(String):[]};
 }
 function commandActionCommitted(action,id,before,data){
  const unlocked=Array.isArray(data?.unlockedTechnologies)?data.unlockedTechnologies.map(String):[];
  if(action==='upgrade'){const dept=(data?.departments||[]).find(item=>String(item.id)===String(id));return Number(dept?.level||0)>before.level}
  if(action==='claim_mission'){const claimed=Array.isArray(data?.claimedMissions)?data.claimedMissions.map(String):[];return claimed.includes(String(id))&&!before.claimed.includes(String(id))}
  if(action==='start_research')return getActiveResearchId(data)===String(id)||unlocked.includes(String(id));
  if(action==='claim_research'){const project=before.activeResearchId||String(id);return unlocked.includes(String(project))}
  return false;
 }
 async function verifyCommandCenterAction(action,id,before,accountId){
  if(String(window.BloodChaosAuth?.userId||'')!==accountId)return null;
  const api=window.BloodChaosCommandCenterAPI;if(!api?.action)return null;
  const guard=makeRpcGuard(8000);
  if(guard.accountId!==accountId){guard.finish();return null}
  try{
   const r=await guard.wait(api.action('load',null,null,{signal:guard.controller.signal}));
   if(guard.accountChanged()||r?.error||!r?.data)return null;
   return {data:r.data,committed:commandActionCommitted(action,id,before,r.data)};
  }catch(e){return null}finally{guard.finish()}
 }
 function findCommandActionButton(action,id){
  const safe=CSS.escape(String(id));
  if(action==='upgrade')return root.querySelector('[data-cc-upgrade="'+safe+'"]');
  if(action==='claim_mission')return root.querySelector('[data-cc-mission="'+safe+'"]');
  if(action==='start_research'||action==='claim_research')return root.querySelector('[data-cc-research="'+action+'"][data-cc-project="'+safe+'"]');
  return null;
 }
 function showCommandActionFeedback(button,message){
  const card=button?.closest('.bc-cc-dept-card,.bc-cc-project,.bc-cc-mission')||button?.parentElement;
  if(!card)return;
  let feedback=card.querySelector('.bc-cc-action-feedback');
  if(!feedback){feedback=document.createElement('small');feedback.className='bc-cc-action-feedback';card.appendChild(feedback)}
  feedback.textContent=message;
 }
 async function verifyPendingCommandAction(button){
  const pending=pendingActionChecks.get(button);
  if(!pending||button.disabled||busy)return;
  if(String(window.BloodChaosAuth?.userId||'')!==pending.accountId)return;
  busy=true;button.disabled=true;button.textContent='СВЕРЯЕМ С СЕРВЕРОМ…';
  try{
   const result=await verifyCommandCenterAction(pending.action,pending.id,pending.before,pending.accountId);
   if(String(window.BloodChaosAuth?.userId||'')!==pending.accountId)return;
   if(!result){button.disabled=false;button.textContent='ПРОВЕРИТЬ СТАТУС';showCommandActionFeedback(button,'Статус пока неизвестен. Не повторяй действие; нажми проверку ещё раз.');return}
   pendingActionChecks.delete(button);
   render(result.data);
   if(!result.committed){
    const current=findCommandActionButton(pending.action,pending.id);
    if(current){current.disabled=false;current.textContent=pending.label;showCommandActionFeedback(current,'Сервер подтвердил: действие не завершено. Теперь его можно повторить.')}
   }
  }finally{busy=false}
 }
 async function act(action,id,button){
  if(!authenticated||!button||button.disabled||busy)return;
  const api=window.BloodChaosCommandCenterAPI;if(!api?.action)return;
  const guard=makeRpcGuard(),accountId=guard.accountId,before=captureCommandActionSnapshot(action,id);
  busy=true;button.disabled=true;const label=button.textContent;button.textContent='ОБРАБОТКА…';
  const oldFeedback=button.closest('.bc-cc-dept-card,.bc-cc-project,.bc-cc-mission')?.querySelector('.bc-cc-action-feedback');if(oldFeedback)oldFeedback.remove();
  try{
   const r=await guard.wait(api.action(action,action==='upgrade'?id:null,['claim_mission','start_research'].includes(action)?id:null,{signal:guard.controller.signal}));
   if(guard.accountChanged())return;
   if(r?.error)throw r.error;if(!r?.data)throw new Error('Сервер не подтвердил операцию.');
   render(r.data);
   const gameEventType=({upgrade:'base_upgrade',claim_mission:'mission_claimed',start_research:'research_started',claim_research:'research_completed'})[action];
   if(gameEventType)window.dispatchEvent(new CustomEvent('bc:game-event',{detail:{type:gameEventType,label:({upgrade:'Улучшение базы',claim_mission:'Поставка получена',start_research:'Исследование запущено',claim_research:'Исследование завершено'})[action]}}));
  }catch(e){
   if(guard.accountChanged())return;
   const errorText=String(e?.message||'Операция не выполнена.');
   const needsVerification=guard.controller.signal.aborted||/already_claimed|уже получ|уже выполн|уже запущен/i.test(errorText);
   if(needsVerification){
    const verified=await verifyCommandCenterAction(action,id,before,accountId);
    if(guard.accountChanged())return;
    if(verified){
     render(verified.data);
     if(verified.committed)return;
     const current=findCommandActionButton(action,id);
     if(current){current.disabled=false;current.textContent=label;showCommandActionFeedback(current,'Сервер подтвердил: действие не завершено. Теперь его можно повторить.')}
     return;
    }
    button.disabled=false;button.textContent='ПРОВЕРИТЬ СТАТУС';button.dataset.ccCheckAction='1';
    pendingActionChecks.set(button,{action,id,label,accountId,before});
    showCommandActionFeedback(button,'Ответ сервера потерян. Не повторяй улучшение или исследование; сначала проверь статус.');
    return;
   }
   button.disabled=false;button.textContent=label;
   showCommandActionFeedback(button,errorText);
   const error=$('bcCcError');if(error){error.textContent=errorText;error.classList.remove('hidden')}
  }finally{guard.finish();busy=false}
 }
 centralRoot.addEventListener('click',e=>{const checkAction=e.target.closest('[data-cc-check-action]');if(checkAction){verifyPendingCommandAction(checkAction);return}const opsRefresh=e.target.closest('[data-cc-ops-refresh]');if(opsRefresh){refreshDepartmentOps();return}const operationAsk=e.target.closest('[data-cc-operation-hikari]');if(operationAsk){const card=operationAsk.closest('.bc-cc-operation'),title=card?.querySelector('.bc-cc-operation-head b')?.textContent||'поручение',description=card?.querySelector(':scope > p')?.textContent||'',guide=card?.querySelector('.bc-cc-operation-guide')?.textContent||'',progress=card?.querySelector('.bc-cc-operation-meta')?.textContent||'';if(window.HikariAI?.ask)window.HikariAI.ask('Хикари, помоги выполнить поручение «'+title+'». Описание: '+description+'. Инструкция: '+guide+'. Прогресс и награды: '+progress+'. Сверь с подтверждённым прогрессом аккаунта и объясни следующие шаги с точными названиями кнопок. Не забирай награду вместо меня.');else{const error=$('bcCcError');if(error){error.textContent='Хикари ещё подключается. Попробуй через секунду.';error.classList.remove('hidden')}}return}const ask=e.target.closest('[data-cc-hikari-research]');if(ask){const card=ask.closest('[data-cc-project-card]'),title=card?.querySelector('.bc-cc-project-head b')?.textContent||'технология',description=card?.querySelector(':scope > p')?.textContent||'',effect=card?.querySelector('.bc-cc-project-effect span')?.textContent||'',meta=card?.querySelector('.bc-cc-project-meta')?.textContent||'',status=card?.querySelector('.bc-cc-project-head > span')?.textContent||'';if(window.HikariAI?.ask)window.HikariAI.ask('Хикари, объясни технологию «'+title+'». Описание: '+description+'. Эффект: '+effect+'. Условия и цена: '+meta+'. Статус: '+status+'. Сверь с подтверждённым прогрессом моего COMMAND CENTER, подскажи ближайшие шаги и точные названия кнопок. Не запускай исследование и не трать ресурсы.');else{const error=$('bcCcError');if(error){error.textContent='Хикари ещё подключается. Попробуй через секунду.';error.classList.remove('hidden')}}return}const op=e.target.closest('[data-cc-operation]');if(op){claimDepartmentOperation(op.dataset.ccOperation,op);return}const deptSelect=e.target.closest('[data-cc-dept-select]');if(deptSelect){selectedDepartment=deptSelect.dataset.ccDeptSelect;if(state)render(state);return}const deptTech=e.target.closest('[data-cc-dept-tech]');if(deptTech){const card=root.querySelector('[data-cc-project-card="'+CSS.escape(deptTech.dataset.ccDeptTech)+'"]');if(card){const details=card.closest('details');if(details)details.open=true;card.scrollIntoView({behavior:'smooth',block:'center'});const actionButton=card.querySelector('[data-cc-research]');if(actionButton&&!actionButton.disabled)actionButton.focus({preventScroll:true});card.classList.remove('bc-room-target-pulse');void card.offsetWidth;card.classList.add('bc-room-target-pulse')}return}const advisor=e.target.closest('[data-cc-advisor-upgrade]');if(advisor){selectedDepartment=advisor.dataset.ccAdvisorUpgrade;if(state)render(state);const target=root.querySelector('[data-cc-upgrade=\"'+advisor.dataset.ccAdvisorUpgrade+'\"]');if(target){target.scrollIntoView({behavior:'smooth',block:'center'});target.focus({preventScroll:true})}return}const dailyAction=e.target.closest('[data-cc-daily-target]');if(dailyAction){const target=$(dailyAction.dataset.ccDailyTarget);if(target){let p=target;while(p&&p!==centralRoot){if(p.tagName==='DETAILS')p.open=true;p=p.parentElement}target.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'center'});target.classList.remove('bc-room-target-pulse');void target.offsetWidth;target.classList.add('bc-room-target-pulse')}return}const dashboardAction=e.target.closest('[data-cc-dashboard-target]');if(dashboardAction){const target=$(dashboardAction.dataset.ccDashboardTarget);if(target){let p=target;while(p&&p!==centralRoot){if(p.tagName==='DETAILS')p.open=true;p=p.parentElement}target.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'center'});target.classList.remove('bc-room-target-pulse');void target.offsetWidth;target.classList.add('bc-room-target-pulse')}return}const goal=e.target.closest('[data-cc-goal-target]');if(goal){const target=$(goal.dataset.ccGoalTarget);if(target){let p=target;while(p&&p!==centralRoot){if(p.tagName==='DETAILS')p.open=true;p=p.parentElement}target.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'center'});target.classList.remove('bc-room-target-pulse');void target.offsetWidth;target.classList.add('bc-room-target-pulse')}return}const u=e.target.closest('[data-cc-upgrade]');if(u){act('upgrade',u.dataset.ccUpgrade,u);return}const m=e.target.closest('[data-cc-mission]');if(m){act('claim_mission',m.dataset.ccMission,m);return}const p=e.target.closest('[data-cc-research]');if(p)act(p.dataset.ccResearch,p.dataset.ccProject,p);const du=e.target.closest('[data-cc-defense-upgrade]');if(du){defenseAction('upgrade',du.dataset.ccDefenseUpgrade,du);return}const dd=e.target.closest('[data-cc-defense-deploy]');if(dd){defenseAction('deploy',null,dd);return}const k=e.target.closest('[data-cc-kit]');if(k){armoryAction('equip',k.dataset.ccKit,k);return}const un=e.target.closest('[data-cc-unequip]');if(un){armoryAction('unequip',null,un);return}});
 const resetCommandCenterAccount=()=>{refreshGeneration++;busy=false;defenseBusy=false;opsBusy=false;selectedDepartment='intel';state=null;stateUserId='';departmentOpsData=null;defenseData=null;lastRefreshAt=0;lastRefreshUserId='';$('bcCcContent').classList.add('hidden');$('bcCcCommandDashboard')?.classList.add('hidden');const error=$('bcCcError');if(error){error.textContent='ПОДКЛЮЧАЕМ ДАННЫЕ НОВОГО АККАУНТА…';error.classList.remove('hidden')}};
 window.addEventListener('bc:auth-state',e=>{const nextAuthenticated=!!e.detail?.authenticated,nextUserId=nextAuthenticated?String(window.BloodChaosAuth?.userId||e.detail?.userId||''):'';if(!nextAuthenticated||nextUserId!==activeUserId){activeUserId=nextUserId;resetCommandCenterAccount()}authenticated=nextAuthenticated;$('bcCcLogin').classList.toggle('hidden',authenticated);if(!authenticated){$('bcCcContent').classList.add('hidden');stopResearchTimer()}else if(isCommandCenterActive()){startResearchTimer();refresh()}});
 window.addEventListener('bc:auth-identity',e=>{const next=String(window.BloodChaosAuth?.userId||e.detail?.userId||'');if(next===activeUserId)return;activeUserId=next;authenticated=!!window.BloodChaosAuth?.isAuthenticated&&!!next;resetCommandCenterAccount();if(authenticated&&isCommandCenterActive()){startResearchTimer();refresh(true)}else stopResearchTimer()});
 window.addEventListener('bc-view-changed',()=>{if(isCommandCenterActive()){startResearchTimer();refresh()}else stopResearchTimer()});
 window.addEventListener('bc:command-center-updated',()=>{if(isCommandCenterActive())refresh(true)});
 window.addEventListener('bc:central-daily-ready',()=>{if(isCommandCenterActive())renderDailyPlan()});
 window.addEventListener('bc:hikari-companion-update',()=>{if(isCommandCenterActive())renderDailyPlan()});
 window.addEventListener('focus',()=>{if(isCommandCenterActive()&&document.visibilityState!=='hidden'){startResearchTimer();refresh()}});
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')stopResearchTimer();else if(isCommandCenterActive()){startResearchTimer();refresh()}});
 if(authenticated&&isCommandCenterActive()){startResearchTimer();refresh(true)}else{$('bcCcLogin').classList.remove('hidden');$('bcCcContent').classList.add('hidden');stopResearchTimer()}
})();