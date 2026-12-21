(()=> {
 const root=document.getElementById('bcoin-central');if(!root)return;
 const $=id=>document.getElementById(id);
 let busy=false,authenticated=!!window.BloodChaosAuth?.isAuthenticated,state=null,seq=0,commanderState=null,season2State=null,undergroundState=null,roomState=null,trainingState=null,examState=null,contractsState=null,contractsLoadedAt=0,contractsUserId='',trainingLoadedAt=0,trainingUserId='',activeRoomId='room01',roomNotice='',activeUserId=String(window.BloodChaosAuth?.userId||''),stateUserId='',stateLoadedAt=0,lastLoadedAt=0,lastLoadedUserId='';
  const activePanelControllers=new Set();
  function cancelPanelRequests(){seq++;if(busy){lastLoadedAt=0;lastLoadedUserId=''}for(const controller of activePanelControllers){try{controller.abort()}catch(e){}}activePanelControllers.clear();busy=false;const refreshButton=$('bcCentralRefresh');if(refreshButton)refreshButton.disabled=false;}
 async function centralAction(api,...args){
  if(!api || !api.action) throw new Error('Сервис пока недоступен');
  const positions=new Map([[window.BloodChaosUndergroundStoryAPI,2],[window.BloodChaosUndergroundCodexAPI,0],[window.BloodChaosUndergroundRoomsAPI,3],[window.BloodChaosUndergroundAPI,3],[window.BloodChaosUndergroundBossAPI,4],[window.BloodChaosCommanderTrainingAPI,3],[window.BloodChaosCommanderWeeklyExamAPI,2],[window.BloodChaosCoinContractsAPI,2]]);
  const optionIndex=positions.has(api)?positions.get(api):args.length;
  while(args.length<optionIndex)args.push(null);
  const previous=args[optionIndex],externalSignal=previous&&typeof previous==='object'?previous.signal:null;
  const controller=new AbortController();let timer=0,removeExternalAbort=()=>{};
  args[optionIndex]=Object.assign({},previous&&typeof previous==='object'&&!Array.isArray(previous)?previous:{},{signal:controller.signal});
  const request=Promise.resolve().then(()=>api.action(...args));
  const deadline=new Promise((resolve,reject)=>{timer=setTimeout(()=>{controller.abort();reject(new Error('Сервер не ответил за 12 секунд. Повтори попытку.'));},12000);});
  const externalAbort=new Promise((resolve,reject)=>{
   if(!externalSignal)return;
   const abort=()=>{controller.abort();reject(new Error('Запрос отменён: изменился аккаунт или состояние раздела.'));};
   if(externalSignal.aborted)abort();
   else{externalSignal.addEventListener('abort',abort,{once:true});removeExternalAbort=()=>externalSignal.removeEventListener('abort',abort);}
  });
  try{return await Promise.race([request,deadline,externalAbort]);}
  finally{clearTimeout(timer);removeExternalAbort();}
 }
 const money=n=>new Intl.NumberFormat('ru-RU').format(Math.max(0,Number(n)||0));
 const commanderRankThresholds=[0,100,250,450,700,1000,1400,1850,2350,2900,3500,4200,5000,5900,6900,8000,9200,10500,12000,14000];
 const commanderRankNames=['РЕКРУТ','БОЕЦ','СЕРЖАНТ','ЛЕЙТЕНАНТ','КАПИТАН','МАЙОР','ПОЛКОВНИК','ГЕНЕРАЛ','ЭЛИТА','ВЕТЕРАН','ШТУРМОВИК','КОМАНДОР','ЧЕМПИОН','ЛЕГЕНДА','ПАЛАЧ','ВОЕВОДА','ВЕРХОВНЫЙ','КРОВАВЫЙ','ИМПЕРАТОР','BLOOD EMPEROR'];
 let commanderStateUserId='';

 function locked(){ $('bcCentralLogin').classList.remove('hidden');$('bcCentralDashboard').classList.add('hidden');$('bcCentralError').classList.add('hidden'); }
 function paintSeason2(data){
  season2State=data||null;
  const level=Math.max(0,Math.min(30,Number(data?.level)||0));
  const points=Math.max(0,Math.min(3000,Number(data?.activityPoints)||0));
  const into=Math.max(0,Math.min(99,Number(data?.pointsIntoLevel)||0));
  const daily=Math.max(0,Number(data?.dailyActivityPoints)||0);
  const status=$('bcSeason2Status'),levelNode=$('bcSeason2Level'),pointsNode=$('bcSeason2Points'),dailyNode=$('bcSeason2Daily'),bar=$('bcSeason2Progress'),next=$('bcSeason2Next'),host=$('bcSeason2Rewards');
  if(status)status.textContent='СЕЗОН СИНХРОНИЗИРОВАН · '+String(data?.seasonKey||'SEASON 2.0').toUpperCase();
  if(levelNode)levelNode.textContent=level+' / 30';
  if(pointsNode)pointsNode.textContent=money(points)+' / 3000';
  if(dailyNode)dailyNode.textContent=money(daily)+' / '+money(data?.dailyActivityCap||100);
  if(bar)bar.style.width=(level>=30?100:into)+'%';
  if(next)next.textContent=level>=30?'СЕЗОН ЗАВЕРШЁН · ВСЕ 30 УРОВНЕЙ ОТКРЫТЫ':'ДО УРОВНЯ '+(level+1)+': '+Math.max(0,100-into)+' ОЧКОВ АКТИВНОСТИ';
  const rewards=Array.isArray(data?.rewards)?data.rewards:[];
  if(host){
   host.replaceChildren();
   host.setAttribute('role','list');
   host.setAttribute('aria-label','Награды Season 2.0');
   rewards.forEach(reward=>{
    const item=document.createElement('div');item.className='bc-season2-reward'+(reward.unlocked?' is-unlocked':'');item.setAttribute('role','listitem');
    const label=document.createElement('span');label.textContent='УРОВЕНЬ '+Number(reward.level||0);
    const value=document.createElement('div');
    const amount=document.createElement('b');amount.textContent='+'+money(reward.amount)+' BC';
    const itemTitle=document.createElement('small');itemTitle.textContent=reward.itemTitle||'BCoin награда';
    const stateLabel=document.createElement('small');stateLabel.textContent=reward.unlocked?'ПОЛУЧЕНО':'ЗАКРЫТО';
    value.append(amount,itemTitle,stateLabel);item.append(label,value);host.append(item);
   });
  }
  // The commander profile's legacy 30-level reward rail had markup but no renderer.
  // Populate it from the same server-owned Season 2 snapshot; these are read-only cards,
  // not claim buttons, so tapping them never starts a second RPC or freezes navigation.
  const commanderRewards=$('bcCentralRewards');
  if(commanderRewards){
   commanderRewards.replaceChildren();
   commanderRewards.setAttribute('role','list');
   commanderRewards.setAttribute('aria-label','Линейка наград командира');
   rewards.forEach(reward=>{
    const item=document.createElement('article');
    item.className='bc-central-reward'+(reward.unlocked?' is-unlocked':'');
    item.setAttribute('role','listitem');
    const level=document.createElement('span');level.className='bc-central-level';level.textContent='УРОВЕНЬ '+Number(reward.level||0);
    const coin=document.createElement('span');coin.className='bc-central-coin';coin.textContent='BC';
    const amount=document.createElement('b');amount.textContent='+'+money(reward.amount)+' BC';
    const title=document.createElement('small');title.textContent=reward.itemTitle||'НАГРАДА BCOIN';
    const status=document.createElement('em');status.textContent=reward.unlocked?'ПОЛУЧЕНО':'ЗАКРЫТО';
    item.append(level,coin,amount,title,status);commanderRewards.append(item);
   });
  }
 }
 function paint(){
  if(!state)return;
  $('bcCentralLogin').classList.toggle('hidden',authenticated);
  $('bcCentralDashboard').classList.toggle('hidden',!authenticated);
  const walletStatus=$('bcCentralWalletStatus');if(walletStatus){walletStatus.textContent='СЧЁТ ПОДКЛЮЧЁН · ДАННЫЕ СЕРВЕРА';walletStatus.className='bc-central-wallet-status is-online'}
  $('bcCentralBalance').textContent=money(state.balance);
  $('bcCentralEarned').textContent=money(state.earned);
  $('bcCentralSpent').textContent=money(state.spent);
  $('bcCentralDaily').textContent=money(state.dailyEarned)+' BC ЗАРАБОТАНО СЕГОДНЯ';
  $('bcCentralInventoryCount').textContent=money(Array.isArray(state.inventory)?state.inventory.length:0)+' ПРЕДМЕТОВ';
 }
async function load(force=false){
  // Re-read the live auth snapshot on every entry; Central may be preloaded before session restore finishes.
  authenticated=!!window.BloodChaosAuth?.isAuthenticated;
  const requestUserId=String(window.BloodChaosAuth?.userId||'');
  if(!authenticated){locked();return false}
  if(requestUserId&&requestUserId!==activeUserId)activeUserId=requestUserId;
  if(!requestUserId||requestUserId!==activeUserId)return false;
  if(busy)return false;
  if(!force&&state&&stateUserId===requestUserId&&lastLoadedUserId===requestUserId&&lastLoadedAt&&Date.now()-lastLoadedAt<45000)return true;
  // A manual refresh supersedes optional background panels from the previous load.
  if(activePanelControllers.size)cancelPanelRequests();
  lastLoadedAt=0;lastLoadedUserId='';stateLoadedAt=0;contractsLoadedAt=0;trainingLoadedAt=0;
  const request=++seq;
  const hasCurrentWallet=!!state&&stateUserId===requestUserId;
  const dashboard=$('bcCentralDashboard'),login=$('bcCentralLogin'),error=$('bcCentralError');
  if(hasCurrentWallet){dashboard.classList.remove('hidden');login.classList.add('hidden');error.classList.add('hidden')}
  else{dashboard.classList.add('hidden');login.classList.add('hidden');showCentralLoadError('ПОДКЛЮЧАЕМ ДАННЫЕ BCOIN CENTRAL…',false)}
  busy=true;
  const refreshButton=$('bcCentralRefresh');if(refreshButton)refreshButton.disabled=true;
  const walletStatus=$('bcCentralWalletStatus');if(walletStatus){walletStatus.textContent='ПОДКЛЮЧАЕМ СЧЁТ…';walletStatus.className='bc-central-wallet-status is-loading'}
  const failures=[];
  const withTimeout=(promise,label,controller)=>new Promise((resolve,reject)=>{
   let settled=false;
   const timer=setTimeout(()=>{if(!settled){settled=true;try{controller.abort()}catch(e){}reject(new Error(label+' · превышено время ожидания'))}},12000);
   Promise.resolve(promise).then(value=>{if(!settled){settled=true;clearTimeout(timer);resolve(value)}},error=>{if(!settled){settled=true;clearTimeout(timer);reject(error)}});
  });
  const loadPanel=async(label,api,args,apply,required=false)=>{
   if(request!==seq)return null;
   const controller=new AbortController();activePanelControllers.add(controller);
   try{
    if(!api?.action)throw new Error('Сервис пока недоступен');
    const sharedCommanderSnapshot=api===window.BloodChaosCommanderAPI&&typeof window.BloodChaosCommanderLoad==='function';
    const pending=sharedCommanderSnapshot
     ?window.BloodChaosCommanderLoad(false)
     :Promise.resolve().then(()=>api.action(...args,{signal:controller.signal}));
    const result=await withTimeout(pending,label,controller);
    if(request!==seq||String(window.BloodChaosAuth?.userId||'')!==requestUserId||activeUserId!==requestUserId)return null;
    if(result?.error)throw result.error;
    if(!result?.data)throw new Error('Сервер не вернул данные');
    apply(result.data);
    return null;
   }catch(error){
    if(request===seq){
     if(required){const walletStatus=$('bcCentralWalletStatus');if(walletStatus){walletStatus.textContent='СЧЁТ НЕ ОБНОВИЛСЯ · '+String(error?.message||'ПОВТОРИ ЗАГРУЗКУ').slice(0,70);walletStatus.className='bc-central-wallet-status is-error'}}
     failures.push(label+': '+(error?.message||'ошибка загрузки'));
     console.warn('[BCOIN CENTRAL] panel load failed:',label,error);
    }
    return null;
   }finally{activePanelControllers.delete(controller)}
  };
  try{
   $('bcCentralDashboard').classList.remove('hidden');
   $('bcCentralLogin').classList.add('hidden');
   $('bcCentralError').classList.add('hidden');
   await loadPanel('BCoin',window.BloodChaosCoinAPI,['load',{},null],data=>{state=data?.state||data;stateUserId=requestUserId;stateLoadedAt=Date.now();paint()},true);
   if(request!==seq)return;
   const walletReady=!!state&&stateUserId===requestUserId;
   if(!walletReady){
    // The retry/error host lives inside the dashboard. Hiding its parent here
    // produced a blank Central screen that looked like a frozen app.
    dashboard.classList.remove('hidden');login.classList.add('hidden');
    lastLoadedAt=0;lastLoadedUserId='';
    showCentralLoadError('Не удалось подключить счёт BCoin. '+(failures.length?failures.join(' · '):'Проверь соединение и повтори загрузку.'),true);
    return false;
   }
   // The wallet is the critical path. Keep Central interactive while optional panels
   // load in the background; a slow contracts/commander/season endpoint must not
   // hold the whole screen in a busy state.
   dashboard.classList.remove('hidden');login.classList.add('hidden');
   lastLoadedAt=Date.now();lastLoadedUserId=requestUserId;
   const panelJobs=[
    ()=>loadPanel('Контракты',window.BloodChaosCoinContractsAPI,['load',null],data=>paintContracts(data)),
    ()=>loadPanel('Командир',window.BloodChaosCommanderAPI,['load'],data=>{commanderState=data;commanderStateUserId=String(window.BloodChaosAuth?.userId||'');paintCommander(data)}),
    ()=>loadPanel('Season 2.0',window.BloodChaosCoinSeason2API,['load'],data=>paintSeason2(data))
   ];
   // UNDERGROUND remains lazy until its fold is opened.
   void Promise.all(panelJobs.map(job=>job())).then(()=>{
    if(request!==seq||String(window.BloodChaosAuth?.userId||'')!==requestUserId)return;
    window.dispatchEvent(new Event('bc:central-daily-ready'));
    if(failures.length)showCentralLoadError('Не удалось загрузить некоторые блоки: '+failures.join(' · ')+'. Остальные разделы доступны; можно повторить загрузку.',true);
    else error.classList.add('hidden');
   }).catch(error=>{
    if(request===seq)showCentralLoadError(error?.message||'Не удалось загрузить дополнительные блоки BCOIN CENTRAL.',true);
   });
   return true;
  }catch(error){
   if(request===seq){
    // Keep the dashboard visible: bcCentralError is nested inside it and
    // must remain visible together with its retry action after a wallet failure.
    $('bcCentralDashboard').classList.remove('hidden');
    $('bcCentralLogin').classList.add('hidden');
    lastLoadedAt=0;lastLoadedUserId='';
    showCentralLoadError(error?.message||'Не удалось загрузить данные BCOIN CENTRAL.',true);
   }
  }finally{if(request===seq)busy=false;if(request===seq){const refreshButton=$('bcCentralRefresh');if(refreshButton)refreshButton.disabled=false}}
 }
 const deferredLoaded={underground:'',tasks:''},deferredPending={underground:null,tasks:null};
 window.BloodChaosCentralLoadDeferred=async group=>{
  if(!['underground','tasks'].includes(group))return false;
  const uid=String(window.BloodChaosAuth?.userId||'');
  if(!uid||uid!==activeUserId||!authenticated)return false;
  if(deferredLoaded[group]===uid)return true;
  if(deferredPending[group])return deferredPending[group];
  const jobs=group==='underground'?[
   ['UNDERGROUND',window.BloodChaosUndergroundAPI,['load',null,null],data=>{undergroundState=data;paintUnderground(data)}],
   ['Боссы',window.BloodChaosUndergroundBossAPI,['load',null,null,null],data=>paintBosses(data)],
   ['Секретные комнаты',window.BloodChaosUndergroundRoomsAPI,['load',null,null],data=>{roomState=data;paintSecretRooms(data)}],
   ['Досье',window.BloodChaosUndergroundCodexAPI,[],data=>paintSecretCodex(data)],
   ['Сюжет',window.BloodChaosUndergroundStoryAPI,['load',null],data=>paintUndergroundStory(data)]
  ]:[
   ['Тренировка',window.BloodChaosCommanderTrainingAPI,['load',null,null],data=>{trainingState=data;trainingLoadedAt=Date.now();trainingUserId=uid;paintCommanderTraining(data)}],
   ['Недельный экзамен',window.BloodChaosCommanderWeeklyExamAPI,['load',null],data=>paintCommanderWeeklyExam(data)]
  ];
  const deferredTargetIds={
   'UNDERGROUND':['bcUndergroundMissions'],'Боссы':['bcUndergroundBossList'],'Секретные комнаты':['bcUndergroundRooms','bcUndergroundRoomExplorer'],
   'Досье':['bcUndergroundSecretCodex'],'Сюжет':['bcUndergroundStory'],'Тренировка':['bcCommanderTraining'],'Недельный экзамен':['bcCommanderWeeklyExam']
  };
  const showDeferredFailure=(group,label,error)=>{
   const ids=deferredTargetIds[label]||[];
   for(const id of ids){
    const host=$(id);if(!host)continue;
    const message=document.createElement('div');message.className='bc-central-load-error';
    message.textContent=label+': '+String(error?.message||'Не удалось загрузить раздел.');
    const retry=document.createElement('button');retry.type='button';retry.dataset.bcCentralRetryDeferred=group;retry.disabled=true;retry.textContent='ПОВТОРИТЬ ЗАГРУЗКУ';
    host.replaceChildren(message,retry);
   }
  };
  const runDeferredJob=async(group,[label,api,args,apply])=>{
   try{
    const result=await centralAction(api,...args);
    if(String(window.BloodChaosAuth?.userId||'')!==uid||uid!==activeUserId)return false;
    if(result?.error)throw result.error;
    if(!result?.data)throw new Error('Сервер не вернул данные');
    apply(result.data);return true;
   }catch(error){if(String(window.BloodChaosAuth?.userId||'')===uid){console.warn('[BCOIN CENTRAL] deferred panel failed:',label,error);showDeferredFailure(group,label,error)}return false}
  };
  const pending=(async()=>{
   const results=new Array(jobs.length);let cursor=0;
   await Promise.all(Array.from({length:Math.min(2,jobs.length)},async()=>{
    while(cursor<jobs.length){const index=cursor++;results[index]=await runDeferredJob(group,jobs[index])}
   }));
   return results;
  })().then(results=>{
   if(String(window.BloodChaosAuth?.userId||'')!==uid||uid!==activeUserId)return false;
   const ok=results.every(Boolean);if(ok)deferredLoaded[group]=uid;
   window.dispatchEvent(new CustomEvent('bc:central-deferred-ready',{detail:{group,ok}}));
   return ok;
  });
  const tracked=pending.finally(()=>{
   if(deferredPending[group]!==tracked)return;
   deferredPending[group]=null;
   document.querySelectorAll('[data-bc-central-retry-deferred="'+group+'"]').forEach(button=>button.disabled=false);
  });
  deferredPending[group]=tracked;
  return tracked;
 };
 window.BloodChaosCentralReload=load;
 function showCentralLoadError(message,retry){
  const host=$('bcCentralError');if(!host)return;
  host.textContent=message;
  if(retry){const button=document.createElement('button');button.type='button';button.id='bcCentralRetryWallet';button.textContent='ПОВТОРИТЬ ЗАГРУЗКУ';host.appendChild(button)}
  host.classList.remove('hidden');
 }
 // Read-only daily activity data; it reuses already loaded panels and never makes RPC calls.
 window.BloodChaosCentralDailySnapshot=()=>{
  const uid=String(window.BloodChaosAuth?.userId||''),now=Date.now();
  if(!authenticated||!window.BloodChaosAuth?.isAuthenticated||!uid||uid!==activeUserId||stateUserId!==uid||!state||!stateLoadedAt||now-stateLoadedAt>90000)return null;
  const contractsFresh=contractsUserId===uid&&contractsLoadedAt&&now-contractsLoadedAt<=90000;
  const trainingFresh=trainingUserId===uid&&trainingLoadedAt&&now-trainingLoadedAt<=90000;
  const dailyContracts=contractsFresh&&Array.isArray(contractsState?.contracts)?contractsState.contracts.filter(c=>String(c.id||'').startsWith('daily_')).map(c=>({id:String(c.id||''),title:String(c.title||'Ежедневный контракт').slice(0,90),description:String(c.description||'').slice(0,160),progress:Math.max(0,Number(c.progress)||0),target:Math.max(1,Number(c.target)||1),claimed:!!c.claimed,available:!!c.available,reward:Math.max(0,Number(c.reward)||0)})):null;
  const challenges=trainingFresh&&Array.isArray(trainingState?.challenges)?trainingState.challenges.map(ch=>({id:String(ch.id||''),title:String(ch.title||'Ежедневное испытание').slice(0,90),solved:!!ch.solved||(Array.isArray(trainingState.solved)&&trainingState.solved.includes(ch.id)),attempts:Math.max(0,Number(ch.attempts)||0),reward:Math.max(0,Number(ch.reward)||0)})):null;
  return {dailyEarned:Math.max(0,Number(state.dailyEarned)||0),dailyContracts,training:challenges?{date:String(trainingState.date||''),completed:!!trainingState.completed,solvedCount:Array.isArray(trainingState.solved)?trainingState.solved.length:challenges.filter(c=>c.solved).length,challenges}:null,generatedAt:Math.min(stateLoadedAt,contractsFresh?contractsLoadedAt:stateLoadedAt,trainingFresh?trainingLoadedAt:stateLoadedAt)};
 };
 function escapeText(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
 function commanderRank(rating){
  let rank=1;for(let i=1;i<commanderRankThresholds.length;i++)if(rating>=commanderRankThresholds[i])rank=i+1;
  return {rank,name:commanderRankNames[rank-1],current:commanderRankThresholds[rank-1],next:commanderRankThresholds[rank]||commanderRankThresholds[19]};
 }
 function paintCommander(data){
  const rating=Math.max(0,Number(data.rating)||0),r=commanderRank(rating),max=r.rank===20;
  $('bcCommanderRankNo').textContent='RANK '+String(r.rank).padStart(2,'0')+' / 20';
  $('bcCommanderRankName').textContent=r.name;
  $('bcCommanderRating').textContent=money(rating)+' ОЧКОВ';
  $('bcCommanderNext').textContent=max?'МАКСИМАЛЬНЫЙ РАНГ ДОСТИГНУТ':'До следующего ранга: '+money(Math.max(0,r.next-rating))+' очков рейтинга';
  $('bcCommanderProgressBar').style.width=(max?100:Math.max(0,Math.min(100,(rating-r.current)/Math.max(1,r.next-r.current)*100)))+'%';
  $('bcCommanderArcade').textContent=money(data.stats?.arcade||0);
  $('bcCommanderDuels').textContent=money(data.stats?.duelWins||0);
  $('bcCommanderSteel').textContent=money(data.stats?.steel||0);
  const rankTree=$('bcCommanderRankTree');
  if(rankTree){
   rankTree.innerHTML='<div class="bc-rank-tree-summary"><span>ТВОЙ РАНГ <b>'+String(r.rank).padStart(2,'0')+' / 20</b></span><span>ДО СЛЕДУЮЩЕГО <b>'+(max?'МАКСИМУМ':money(Math.max(0,r.next-rating))+' ОЧКОВ')+'</b></span></div><div class="bc-rank-tree-grid">'+commanderRankNames.map((name,i)=>{
    const reached=rating>=commanderRankThresholds[i],current=i===r.rank-1,next=i===r.rank&&!max;
    return '<article class="bc-rank-node '+(reached?'is-reached':'')+(current?' is-current':'')+(next?' is-next':'')+'"><span class="bc-rank-node-index">'+String(i+1).padStart(2,'0')+'</span><b>'+name+'</b><small>'+(i===0?'СТАРТ':money(commanderRankThresholds[i])+' ОЧКОВ')+'</small><em>'+(current?'ТЕКУЩИЙ РАНГ':reached?'ОТКРЫТО':'ЗАКРЫТО')+'</em></article>';
   }).join('')+'</div>';
  }
  const achievements=Array.isArray(data.achievements)?data.achievements:[];
  const unlocked=achievements.filter(a=>a.unlocked).length;
  $('bcCommanderAchievementCount').textContent=unlocked+' / '+achievements.length+' открыто';
  $('bcCommanderAchievements').innerHTML=achievements.map(a=>'<article class="bc-achievement '+(a.unlocked?'is-unlocked':'')+' rarity-'+escapeText(a.rarity)+'"><span class="bc-achievement-icon">'+(a.unlocked?'✦':a.secret?'?':'◇')+'</span><div><b>'+escapeText(a.title)+'</b><small>'+escapeText(a.description)+'</small></div><em>'+(a.unlocked?'ОТКРЫТО':a.secret?'СЕКРЕТ':'ЗАКРЫТО')+'</em></article>').join('');
  const leaders=Array.isArray(data.leaderboard)?data.leaderboard:[];
  $('bcCommanderLeaderboard').innerHTML=leaders.length?leaders.map((p,i)=>{const lr=commanderRank(Number(p.rating)||0);return '<div class="bc-leader-row"><span class="bc-leader-place">'+(i+1)+'</span><div><b>'+escapeText(p.username||'Командир')+'</b><small>'+escapeText(lr.name)+'</small></div><strong>'+money(p.rating)+' РЕЙТИНГ</strong></div>'}).join(''):'<div class="bc-central-loading">ПОКА НЕТ ДАННЫХ ДЛЯ РЕЙТИНГА</div>';
 }

 // HIKARI reads only commander data already loaded by this screen. No RPC, claims or mutations.
 window.BloodChaosCommanderProfileSnapshot=()=>{
  const currentUserId=String(window.BloodChaosAuth?.userId||'');
  if(!authenticated||!window.BloodChaosAuth?.isAuthenticated||!commanderState||!currentUserId||commanderStateUserId!==currentUserId)return null;
  const rating=Math.max(0,Number(commanderState.rating)||0),rank=commanderRank(rating),max=rank.rank===20;
  const achievements=Array.isArray(commanderState.achievements)?commanderState.achievements.slice(0,40).map(a=>({
   id:String(a?.id||'').slice(0,80),title:escapeText(a?.title||'Достижение').slice(0,120),
   description:escapeText(a?.description||'Условие не указано сервером.').slice(0,240),
   rarity:String(a?.rarity||'common').slice(0,24),unlocked:!!a?.unlocked,secret:!!a?.secret
  })):[];
  const medals=Array.isArray(examState?.medals)?examState.medals.slice(0,30).map(m=>({
   id:String(m?.id||'').slice(0,80),title:escapeText(m?.title||'Медаль').slice(0,120),
   description:escapeText(m?.description||'Условие не указано сервером.').slice(0,240),
   rarity:String(m?.rarity||'rare').slice(0,24),unlockedAt:String(m?.unlockedAt||'').slice(0,40)
  })):[];
  return {
   rating,rank:{number:rank.rank,name:rank.name,currentRating:rank.current,nextRating:max?null:rank.next,remainingRating:max?0:Math.max(0,rank.next-rating),max},
   ranks:commanderRankNames.map((name,i)=>({number:i+1,name,requiredRating:commanderRankThresholds[i]})),
   stats:{arcade:Math.max(0,Number(commanderState.stats?.arcade)||0),duelWins:Math.max(0,Number(commanderState.stats?.duelWins)||0),steel:Math.max(0,Number(commanderState.stats?.steel)||0)},
   achievements,unlockedAchievementCount:achievements.filter(a=>a.unlocked).length,
   medals,weeklyExam:examState?{completed:!!examState.completed,passed:!!examState.passed,bestScore:Math.max(0,Number(examState.bestScore)||0),attempt:Math.max(0,Number(examState.attempt)||0),canRetry:!!examState.canRetry}:null,
   generatedAt:Date.now()
  };
 };
 function paintUnderground(data){
  const host=$('bcUndergroundMissions');if(!host||!data)return;
  const difficulty=data.difficulty||'normal';
  document.querySelectorAll('[data-underground-difficulty]').forEach(button=>{
   const active=button.getAttribute('data-underground-difficulty')===difficulty;
   button.classList.toggle('is-active',active);button.setAttribute('aria-pressed',active?'true':'false');
  });
  const missions=Array.isArray(data.missions)?data.missions:[];
  const factor=difficulty==='hard'?2:difficulty==='nightmare'?3:1;
  const stories={
   op01:'В заброшенном комплексе самопроизвольно включился аварийный маяк. Штаб отправляет тебя проверить источник сигнала.',
   op02:'На старом полигоне обнаружены следы неизвестного подразделения. Система безопасности требует повторной калибровки.',
   op03:'Доступ к внутренним секторам закрыт шифром. В архиве остались фрагменты ключа, но восстановить его можно только через тактические испытания.',
   op04:'Стальной коридор ведёт к нижним уровням. Защитные системы комплекса снова активны.',
   op05:'В логах зафиксировано движение внутри бункера. Нужно зачистить сектор и восстановить контроль.',
   op06:'Система обороны вышла на автономный режим. Переживи новые волны и доберись до запечатанного архива.',
   op07:'Первый страж охраняет хранилище данных. Его поражение подтвердит, что комплекс можно открыть глубже.',
   op08:'В чёрном архиве хранятся записи о проекте BLOODCHAOS. Доступ выдаётся только проверенным командирам.',
   op09:'В центре комплекса обнаружено нестабильное ядро. Три стража блокируют путь к последнему сектору.',
   op10:'Финальный протокол активирован. Комплекс признает только командира, доказавшего мастерство во всех испытаниях.'
  };
  const dossierNotes={
   file01:'Первый сигнал пришёл из сектора, отключённого много лет назад.',
   file02:'На карте отмечены тренировочные зоны и скрытый переход к нижним уровням.',
   file03:'Фрагмент шифра указывает на три запечатанные комнаты.',
   file04:'Стальной коридор соединяет полигон с центральным хранилищем.',
   file05:'Список целей подтверждает присутствие охранных дронов в комплексе.',
   file06:'Записи показывают, что система усиливает сопротивление с каждой волной.',
   file07:'Страж был создан для защиты ядра и не реагирует на обычные команды доступа.',
   file08:'Чёрный архив содержит историю первых испытаний проекта.',
   file09:'Ядро управляет всеми защитными системами подземного комплекса.',
   file10:'Финальный протокол завершён. Командир получил полный доступ к архиву BLOODCHAOS.'
  };
  const completed=missions.filter(m=>m.claimed).length;
  $('bcUndergroundCompleted').textContent=completed+' / 10';
  $('bcUndergroundBosses').textContent=money(data.stats?.bosses||0);
  $('bcUndergroundKills').textContent=money(data.stats?.kills||0);
  host.innerHTML=missions.map((m,i)=>{
   const progress=Math.max(0,Number(m.progress)||0),target=Math.max(1,Number(m.target)||1);
   const pct=Math.min(100,Math.round(progress/target*100));
   const claimed=!!m.claimed,boss=!!m.boss,ready=!!m.available&&(m.id!=='op10'||((Number(data.stats?.wins)||0)>=5*factor&&(Number(data.stats?.arcade)||0)>=20*factor));
   const state=claimed?'НАГРАДА ПОЛУЧЕНА':ready?'ОПЕРАЦИЯ ВЫПОЛНЕНА':'ВЫПОЛНЯЕТСЯ';
   const action=claimed?'<button type="button" class="bc-underground-claim is-claimed" disabled>ЗАБРАНО ✓</button>':ready?'<button type="button" class="bc-underground-claim" data-underground-claim="'+escapeText(m.id)+'">ЗАБРАТЬ +'+money(m.reward)+' BC</button>':'<button type="button" class="bc-underground-claim is-locked" disabled>ЕЩЁ '+Math.max(0,target-progress)+' / '+target+'</button>';
   return '<article class="bc-underground-mission '+(claimed?'is-claimed ':'')+(ready?'is-ready ':'')+(boss?'is-boss':'')+'"><div class="bc-underground-mission-top"><span>ОПЕРАЦИЯ '+String(i+1).padStart(2,'0')+(boss?' · BOSS':'')+'</span><b>'+state+'</b></div><h4>'+escapeText(m.title)+'</h4><p>'+escapeText(m.description)+'</p><div class="bc-underground-story">'+escapeText(stories[m.id]||'Данные операции загружены из штаба.')+'</div><div class="bc-underground-dossier-tag">'+escapeText(m.dossier)+'</div><div class="bc-underground-track"><i style="width:'+pct+'%"></i></div><div class="bc-underground-mission-foot"><span>'+money(progress)+' / '+money(target)+'</span><strong>◈ +'+money(m.reward)+' BC</strong></div>'+action+'</article>';
  }).join('');

  const dossier=Array.isArray(data.dossier)?data.dossier:[];
  $('bcUndergroundDossier').innerHTML=dossier.map(file=>'<div class="bc-underground-file '+(file.unlocked?'is-unlocked':'')+'"><span>'+(file.unlocked?'▤':'?')+'</span><b>'+(file.unlocked?escapeText(file.title):'ЗАСЕКРЕЧЕНО')+'</b><small>'+(file.unlocked?escapeText(dossierNotes[file.id]||'Архивная запись восстановлена.'):'НЕТ ДОСТУПА')+'</small></div>').join('');
 }

 function paintSecretRooms(data){
  const list=$('bcUndergroundRooms'),panel=$('bcUndergroundRoomExplorer');if(!list||!panel||!data)return;
  const rooms=Array.isArray(data.rooms)?data.rooms:[];
  if(!rooms.some(r=>r.id===activeRoomId&&r.unlocked))activeRoomId=(rooms.find(r=>r.unlocked)||rooms[0]||{}).id||'room01';
  list.innerHTML=rooms.map(room=>'<button type="button" class="bc-underground-room '+(room.unlocked?'is-unlocked':'')+' '+(room.id===activeRoomId?'is-selected':'')+'" data-room-open="'+escapeText(room.id)+'" '+(!room.unlocked?'disabled':'')+'><span>'+(room.unlocked?'✦':'▣')+'</span><div><b>'+escapeText(room.title)+'</b><small>'+(room.unlocked?'НАЙДЕНО '+(room.foundItems||[]).length+' / '+(room.items||[]).length+' · НАГРАДА '+money(room.reward)+' BC':'ТРЕБУЕТСЯ '+escapeText(room.requires))+'</small></div><em>'+(room.rewardClaimed?'ЗАБРАНО':room.allFound?'ГОТОВО':room.unlocked?'ИССЛЕДОВАТЬ':'ЗАПЕЧАТАНО')+'</em></button>').join('');
  const room=rooms.find(r=>r.id===activeRoomId);
  if(!room){panel.innerHTML='<div class="bc-room-empty">СЕКТОРЫ ЗАГРУЖАЮТСЯ…</div>';return}
  if(!room.unlocked){panel.innerHTML='<div class="bc-room-locked"><b>ДОСТУП ЗАКРЫТ</b><p>'+escapeText(room.requires)+'</p></div>';return}
  const found=Array.isArray(room.foundItems)?room.foundItems:[];
  const items=Array.isArray(room.items)?room.items:[];
  panel.innerHTML='<article class="bc-room-explorer"><div class="bc-room-explorer-head"><div><small>АКТИВНЫЙ СЕКТОР · '+escapeText(room.id.toUpperCase())+'</small><h3>'+escapeText(room.title)+'</h3></div><b>'+found.length+' / '+items.length+'</b></div><p>'+escapeText(room.description)+'</p><div class="bc-room-objects">'+items.map(item=>{const done=found.includes(item.id);return '<div class="bc-room-object '+(done?'is-found':'')+'"><div><b>'+escapeText(item.title)+'</b><small>'+(done?escapeText(item.description):'Объект не изучен. Проверь его.')+'</small></div><button type="button" data-room-search="'+escapeText(item.id)+'" '+(done?'disabled':'')+'>'+(done?'НАЙДЕНО ✓':'ОБЫСКАТЬ')+'</button></div>'}).join('')+'</div>'+(roomNotice?'<div class="bc-room-notice">'+escapeText(roomNotice)+'</div>':'')+(room.rewardClaimed?'<div class="bc-room-reward is-claimed">НАГРАДА ПОЛУЧЕНА ✓</div>':room.allFound?'<button type="button" class="bc-room-claim" data-room-claim="'+escapeText(room.id)+'">ЗАБРАТЬ НАГРАДУ · +'+money(room.reward)+' BC</button>':'<div class="bc-room-reward">ИССЛЕДУЙ ВСЕ ОБЪЕКТЫ, ЧТОБЫ ОТКРЫТЬ ТАЙНИК</div>')+'</article>';
 }


 function showUndergroundCinematic(scene){
  const scenes={
   room01:{kicker:'UNDERGROUND · СЕКТОР 01',title:'ШИФРОВАЯ КОМНАТА',lines:['Тяжёлая дверь отходит с глухим металлическим скрежетом. Красный аварийный свет выхватывает из темноты пыльные терминалы.','На стене проступает старая маркировка: «ПЕРВЫЙ ПРОТОКОЛ». Кто-то был здесь до тебя — и очень не хотел, чтобы его нашли.','Система фиксирует присутствие командира. Исследуй сектор. Каждая найденная деталь приближает тебя к правде.']},
   room02:{kicker:'UNDERGROUND · СЕКТОР 02',title:'ЗАПЕЧАТАННЫЙ АРХИВ',lines:['Замки архива отключаются один за другим. За дверью — ряды серверных стоек и контейнеры с грифом «СТРОГО СЕКРЕТНО».','В журнале доступа повторяется одно имя: «НУЛЕВОЙ ПРОТОКОЛ». Записи были удалены, но не уничтожены полностью.','Архив открыт. Ищи уцелевшие носители — они объяснят, почему комплекс продолжал работать без экипажа.']},
   room03:{kicker:'UNDERGROUND · СЕКТОР 03',title:'ЯДРО БУНКЕРА',lines:['Последний шлюз раскрывается. В центре зала пульсирует энергетическое ядро, а по стенам бегут строки аварийного кода.','Голос основателя звучит из старого динамика: «Если ты слышишь это сообщение, значит, система выбрала нового командира».','Ядро допускает тебя к последнему тайнику. Забери капсулу основателя — и узнай, что на самом деле скрывает BLOODCHAOS.']},
   finale:{kicker:'BLOODCHAOS · ФИНАЛЬНЫЙ ПРОТОКОЛ',title:'ПРАВДА РАСКРЫТА',lines:['Три реликвии собраны. Три части истории больше не противоречат друг другу. Комплекс не был заброшен — он ждал подходящего командира.','Основатель создал UNDERGROUND как испытание и одновременно как архив памяти. Каждая операция проверяла не силу оружия, а способность увидеть целую картину.','Система снимает блокировки. Архив BLOODCHAOS открыт. Ты завершил секретную кампанию и стал ХОЗЯИНОМ ПОДЗЕМЕЛЬЯ.']}
  };
  const data=scenes[scene];if(!data)return;
  let index=0,overlay=document.getElementById('bcUndergroundCinematic');
  if(!overlay){overlay=document.createElement('div');overlay.id='bcUndergroundCinematic';overlay.className='bc-cinematic-overlay';overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');overlay.setAttribute('aria-label','Сюжетная сцена UNDERGROUND');document.body.appendChild(overlay)}
  const paintFrame=()=>{
   overlay.innerHTML='<div class="bc-cinematic-scan"></div><article class="bc-cinematic-card"><div class="bc-cinematic-top"><span>'+escapeText(data.kicker)+'</span><button type="button" data-cine-close aria-label="Закрыть сцену">×</button></div><div class="bc-cinematic-symbol">'+(scene==='finale'?'◈':'▣')+'</div><small class="bc-cinematic-chapter">ЗАПИСЬ '+String(index+1).padStart(2,'0')+' / '+String(data.lines.length).padStart(2,'0')+'</small><h2>'+escapeText(data.title)+'</h2><p>'+escapeText(data.lines[index])+'</p><div class="bc-cinematic-progress">'+data.lines.map((_,i)=>'<i class="'+(i<=index?'is-active':'')+'"></i>').join('')+'</div><button type="button" class="bc-cinematic-next" data-cine-next>'+(index===data.lines.length-1?'ЗАВЕРШИТЬ СЦЕНУ':'ПРОДОЛЖИТЬ')+'</button><span class="bc-cinematic-hint">BLOODCHAOS · SOLO STORY</span></article>';
   overlay.classList.add('is-visible');
  };
  paintFrame();
  overlay.onclick=event=>{
   if(event.target===overlay||event.target.closest('[data-cine-close]')){overlay.classList.remove('is-visible');return}
   if(event.target.closest('[data-cine-next]')){if(index<data.lines.length-1){index++;paintFrame()}else overlay.classList.remove('is-visible')}
  };
 }


 function paintUndergroundStory(data){
  const host=$('bcUndergroundStory');if(!host||!data)return;
  const stage=Math.max(1,Math.min(4,Number(data.stage)||1));
  const names={1:'ЭХО · ИСКУССТВЕННЫЙ ИНТЕЛЛЕКТ',2:'АРХИВАРИУС-7 · ХРАНИТЕЛЬ ЗАПИСЕЙ',3:'ЯДРО · ГОЛОС ОСНОВАТЕЛЯ',4:'ОСНОВАТЕЛЬ · ПОСЛЕДНИЙ ПРИКАЗ'};
  const icons={1:'◉',2:'▤',3:'⬡',4:'✦'};
  const decisions=data.decisions&&typeof data.decisions==='object'?data.decisions:{};
  const decisionLabels={trust_ai:'ДОВЕРИЛСЯ ИИ',distrust_ai:'ОТКАЗАЛ ИИ',save_archive:'СОХРАНИЛ АРХИВ',erase_archive:'УДАЛИЛ ЛИЧНЫЕ ДАННЫЕ',free_core:'ОСВОБОДИЛ ЯДРО',contain_core:'СОХРАНИЛ ОГРАНИЧИТЕЛИ',publish_truth:'ОТКРЫЛ ПРАВДУ',seal_truth:'ЗАПЕЧАТАЛ ПРАВДУ'};
  const decisionRows=[['first_contact','ПЕРВЫЙ КОНТАКТ'],['archive','АРХИВ'],['core','ЯДРО'],['final_order','ПОСЛЕДНИЙ ПРИКАЗ']];
  if(data.completed){
   host.innerHTML='<article class="bc-story-finale"><small>ИТОГИ ТВОЕЙ КАМПАНИИ · '+escapeText(String(data.difficulty||'normal').toUpperCase())+'</small><div class="bc-story-finale-icon">✦</div><h3>'+escapeText(data.endingTitle||'СЮЖЕТ ЗАВЕРШЁН')+'</h3><p>'+escapeText(data.endingText||'Твои решения изменили судьбу комплекса.')+'</p><div class="bc-story-decisions">'+decisionRows.filter(([key])=>decisions[key]).map(([key,label])=>'<div><small>'+label+'</small><b>'+escapeText(decisionLabels[decisions[key]]||decisions[key])+'</b></div>').join('')+'</div><span class="bc-story-complete">КАМПАНИЯ ЗАВЕРШЕНА ✓</span></article>';
   return;
  }
  const choices=Array.isArray(data.choices)?data.choices:[];
  const locked=!data.canChoose;
  host.innerHTML='<article class="bc-story-card '+(locked?'is-locked':'')+'"><div class="bc-story-top"><span>ГЛАВА '+String(stage).padStart(2,'0')+' / 04</span><b>'+escapeText(String(data.difficulty||'normal').toUpperCase())+'</b></div><div class="bc-story-progress">'+[1,2,3,4].map(n=>'<i class="'+(n<stage?'is-done':n===stage?'is-current':'')+'"></i>').join('')+'</div><div class="bc-story-speaker"><span>'+icons[stage]+'</span><div><small>ПЕРЕДАЧА СООБЩЕНИЯ</small><b>'+names[stage]+'</b></div></div><h3>'+escapeText(data.title||'НОВАЯ ГЛАВА')+'</h3><p class="bc-story-dialogue">'+escapeText(data.intro||'Сюжетная запись повреждена.')+'</p>'+(locked?'<div class="bc-story-lock">ГЛАВА ЗАПЕЧАТАНА. ЗАВЕРШИ СЕКРЕТНУЮ КОМНАТУ '+String(stage-1).padStart(2,'0')+' И ЗАБЕРИ НАГРАДУ, ЧТОБЫ ПРОДОЛЖИТЬ.</div>':'<div class="bc-story-choice-title">ТВОЁ РЕШЕНИЕ ИЗМЕНИТ ХОД ИСТОРИИ</div><div class="bc-story-choices">'+choices.map(choice=>'<button type="button" class="bc-story-choice" data-story-choice="'+escapeText(choice.id)+'"><b>'+escapeText(choice.title)+'</b><small>'+escapeText(choice.description)+'</small><em>ВЫБРАТЬ ↗</em></button>').join('')+'</div>')+'<div class="bc-story-history"><small>УЖЕ ПРИНЯТЫЕ РЕШЕНИЯ</small>'+decisionRows.filter(([key])=>decisions[key]).map(([key,label])=>'<span>'+label+': <b>'+escapeText(decisionLabels[decisions[key]]||decisions[key])+'</b></span>').join('')+'<span>ОТКРЫТО СЕКРЕТНЫХ КОМНАТ: '+Number(data.roomClaims||0)+' / 3</span></div></article>';
 }
 async function chooseUndergroundStory(choiceId,button){
  if(!choiceId||!button||button.disabled)return;
  const accountId=String(window.BloodChaosAuth?.userId||'');
  button.disabled=true;button.classList.add('is-loading');
  try{
   const result=await centralAction(window.BloodChaosUndergroundStoryAPI,'choose',choiceId);
   if(String(window.BloodChaosAuth?.userId||'')!==accountId)return;
   if(result?.error)throw result.error;
   if(!result?.data)throw new Error('Сервер не подтвердил решение.');
   window.dispatchEvent(new CustomEvent('bc:game-event',{detail:{type:'underground_story_choice',label:'Выбор командира в UNDERGROUND'}}));
   await load(true);
  }catch(error){
   button.disabled=false;button.classList.remove('is-loading');
   const host=$('bcCentralError');host.textContent=error?.message||'Не удалось сохранить решение.';host.classList.remove('hidden');
  }
 }

 function paintSecretCodex(data){
  const host=$('bcUndergroundSecretCodex');if(!host||!data)return;
  const collection=Array.isArray(data.collection)?data.collection:[];
  const achievements=Array.isArray(data.achievements)?data.achievements:[];
  const endings=Array.isArray(data.endings)?data.endings:[];
  const items=[
   {id:'engineer_token',title:'ЖЕТОН ПЕРВОГО ИНЖЕНЕРА',desc:'Металлический жетон с выцветшей маркировкой сектора 9.',icon:'◉'},
   {id:'zero_protocol_file',title:'ДОСЬЕ «НУЛЕВОЙ ПРОТОКОЛ»',desc:'Засекреченная запись о настоящем назначении комплекса.',icon:'▤'},
   {id:'founder_capsule',title:'КАПСУЛА ОСНОВАТЕЛЯ',desc:'Последний приказ создателя BLOODCHAOS.',icon:'⬡'}
  ];
  const badges=[
   {id:'cipher_hunter',title:'ОХОТНИК ЗА ШИФРАМИ',desc:'Полностью исследована Шифровая комната.'},
   {id:'archive_rat',title:'АРХИВНЫЙ КРЫС',desc:'Найден каждый секрет Запечатанного архива.'},
   {id:'core_diver',title:'ПОГРУЖЕНИЕ В ЯДРО',desc:'Раскрыты все тайники Ядра бункера.'},
   {id:'underground_master',title:'ХОЗЯИН ПОДЗЕМЕЛЬЯ',desc:'Все три секретные комнаты завершены.'}
  ];
  const has=(arr,id)=>arr.some(x=>x.id===id);
  host.innerHTML='<div class="bc-secret-codex-head"><div><small>ЛИЧНОЕ ХРАНИЛИЩЕ · '+escapeText(String(data.difficulty||'normal').toUpperCase())+'</small><b>КОЛЛЕКЦИЯ '+collection.length+' / 3</b></div><span>'+endings.length+' / 1 КОНЦОВКА</span></div><div class="bc-secret-collectibles">'+items.map(x=>{const found=has(collection,x.id);return '<article class="bc-secret-collectible '+(found?'is-found':'')+'"><i>'+x.icon+'</i><div><b>'+x.title+'</b><small>'+(found?x.desc:'??? · Предмет ещё не обнаружен')+'</small></div><em>'+(found?'НАЙДЕНО':'СКРЫТО')+'</em></article>'}).join('')+'</div><div class="bc-secret-achievements-head">СЕКРЕТНЫЕ ДОСТИЖЕНИЯ · '+achievements.length+' / 4</div><div class="bc-secret-achievements">'+badges.map(x=>{const unlocked=has(achievements,x.id);return '<article class="'+(unlocked?'is-unlocked':'')+'"><span>'+(unlocked?'✦':'◇')+'</span><div><b>'+x.title+'</b><small>'+x.desc+'</small></div><em>'+(unlocked?'ОТКРЫТО':'ЗАКРЫТО')+'</em></article>'}).join('')+'</div><div class="bc-secret-ending '+(endings.length?'is-unlocked':'')+'"><small>СЕКРЕТНАЯ КОНЦОВКА</small><b>'+(endings.length?'ПРАВДА РАСКРЫТА':'ПРОТОКОЛ «ИСТИНА»')+'</b><p>'+(endings.length?'Ты собрал все три реликвии и раскрыл истинное назначение комплекса. История UNDERGROUND завершена.':'Собери три реликвии из всех секретных комнат на выбранной сложности, чтобы открыть истинную концовку.')+'</p><span>'+(endings.length?'КОНЦОВКА ОТКРЫТА ✓':'ТРЕБУЕТСЯ 3 / 3 РЕЛИКВИИ')+'</span>'+(endings.length?'<button type="button" class="bc-cinematic-replay" data-cinematic-finale>ПЕРЕСМОТРЕТЬ ФИНАЛЬНУЮ СЦЕНУ</button>':'')+'</div>';
 }

 async function refreshSecretRooms(){
  const r=await centralAction(window.BloodChaosUndergroundRoomsAPI,'load');
  if(r?.error)throw r.error;
  roomState=r.data;paintSecretRooms(roomState);
 }
 async function searchSecretRoom(itemId,button){
  if(!activeRoomId||!itemId||button.disabled)return;
  button.disabled=true;button.textContent='ИЗУЧЕНИЕ…';
  try{
   const r=await centralAction(window.BloodChaosUndergroundRoomsAPI,'search',activeRoomId,itemId);
   if(r?.error)throw r.error;
   roomNotice=r?.data?.message||'Объект исследован.';
   await refreshSecretRooms();
  }catch(e){
   button.disabled=false;button.textContent='ПОВТОРИТЬ';
   const host=$('bcCentralError');host.textContent=e?.message||'Не удалось исследовать объект.';host.classList.remove('hidden');
  }
 }
 async function claimSecretRoom(roomId,button){
  if(!roomId||button.disabled)return;
  const accountId=String(window.BloodChaosAuth?.userId||'');
  button.disabled=true;button.textContent='ПРОВЕРКА…';
  try{
   const r=await centralAction(window.BloodChaosUndergroundRoomsAPI,'claim',roomId);
   if(String(window.BloodChaosAuth?.userId||'')!==accountId)return;
   if(r?.error)throw r.error;
   if(!r?.data?.claimed&&r?.data?.reason!=='already_claimed')throw new Error('Тайник ещё не готов к открытию.');
   roomNotice='Тайник открыт. Награда зачислена на баланс.';
   if(r?.data?.reason!=='already_claimed')window.dispatchEvent(new CustomEvent('bc:game-event',{detail:{type:'secret_room_opened',label:'Тайная комната открыта'}}));
   window.dispatchEvent(new Event('bc:coins-updated'));
   await load(true);
  }catch(e){
   button.disabled=false;button.textContent='ПОВТОРИТЬ';
   const host=$('bcCentralError');host.textContent=e?.message||'Не удалось получить награду комнаты.';host.classList.remove('hidden');
  }
 }

 async function setUndergroundDifficulty(difficulty,button){
  if(!authenticated||!['normal','hard','nightmare'].includes(difficulty)||button?.disabled)return;
  document.querySelectorAll('[data-underground-difficulty]').forEach(b=>b.disabled=true);
  try{
   const result=await centralAction(window.BloodChaosUndergroundAPI,'difficulty',difficulty);
   if(result?.error)throw result.error;
   await load(true);
  }catch(error){
   const host=$('bcCentralError');host.textContent=error?.message||'Не удалось сменить сложность.';host.classList.remove('hidden');
  }finally{document.querySelectorAll('[data-underground-difficulty]').forEach(b=>b.disabled=false)}
 }
 async function claimUnderground(id,button){
  if(!authenticated||!id||button.disabled)return;
  const accountId=String(window.BloodChaosAuth?.userId||'');
  button.disabled=true;button.textContent='ПРОВЕРКА…';
  try{
   const result=await centralAction(window.BloodChaosUndergroundAPI,'claim',null,id);
   if(String(window.BloodChaosAuth?.userId||'')!==accountId)return;
   if(result?.error)throw result.error;
   if(!result?.data?.claimed&&result?.data?.reason!=='already_claimed')throw new Error('Операция пока не подтверждена сервером.');
   if(result?.data?.reason!=='already_claimed')window.dispatchEvent(new CustomEvent('bc:game-event',{detail:{type:'underground_operation_claimed',label:'Операция UNDERGROUND завершена'}}));
   window.dispatchEvent(new Event('bc:coins-updated'));
   await load(true);
  }catch(error){
   button.disabled=false;button.textContent='ПОВТОРИТЬ';
   const host=$('bcCentralError');host.textContent=error?.message||'Не удалось получить награду.';host.classList.remove('hidden');
  }
 }


 function bossTitle(id){return ({guardian:'СТРАЖ АРХИВА',warden:'СБОРЩИК',core:'ЯДРО БУНКЕРА'})[id]||'НЕИЗВЕСТНЫЙ БОСС'}
 function paintBosses(data){
  const host=$('bcUndergroundBossList'),panel=$('bcUndergroundBattle');if(!host||!panel||!data)return;
  const bosses=Array.isArray(data.bosses)?data.bosses:[];
  const active=data.activeBattle||null;
  window.__bcUndergroundActiveBattle=active;
  host.innerHTML=bosses.map(b=>{
   const disabled=!b.unlocked||!!active;
   const label=b.rewardClaimed?'НАГРАДА ПОЛУЧЕНА':b.defeated?'БОСС ПОВЕРЖЕН':'НАГРАДА '+money(b.reward)+' BC';
   return '<article class="bc-underground-boss-card '+(b.unlocked?'is-unlocked':'')+' '+(b.defeated?'is-defeated':'')+'"><div class="bc-underground-boss-icon">'+(b.id==='guardian'?'♜':b.id==='warden'?'☠':'◈')+'</div><div class="bc-underground-boss-copy"><b>'+escapeText(b.title)+'</b><p>'+escapeText(b.description)+'</p><small>'+label+'</small></div><button type="button" data-boss-start="'+escapeText(b.id)+'" '+(disabled?'disabled':'')+'>'+(active?'БОЙ ИДЁТ':b.unlocked?(b.defeated?'РЕВАНШ':'НАЧАТЬ БОЙ'):'ЗАКРЫТО')+'</button></article>';
  }).join('');
  if(!active){panel.classList.add('hidden');return}
  panel.classList.remove('hidden');
  const boss=bosses.find(b=>b.id===active.bossId)||{};
  $('bcUndergroundBattleTitle').textContent=boss.title||bossTitle(active.bossId);
  $('bcUndergroundBattleTurn').textContent='ХОД '+money(active.turn);
  $('bcUndergroundPlayerHpText').textContent=money(active.playerHp)+' / 100';
  $('bcUndergroundBossHpText').textContent=money(active.bossHp)+' HP';
  $('bcUndergroundPlayerHp').style.width=Math.max(0,Math.min(100,active.playerHp))+'%';
  const maxBoss=active.bossId==='guardian'?105:active.bossId==='warden'?145:190;
  const scale=active.difficulty==='hard'?1.35:active.difficulty==='nightmare'?1.75:1;
  $('bcUndergroundBossHp').style.width=Math.max(0,Math.min(100,active.bossHp/(maxBoss*scale)*100))+'%';
  $('bcUndergroundEnergy').textContent=Array.from({length:5},(_,i)=>i<active.energy?'◆':'◇').join(' ');
  $('bcUndergroundBattleLog').textContent=active.lastAction||'Бой начался. Выбери действие.';
  const actions=$('bcUndergroundBattleActions'),result=$('bcUndergroundBattleResult');
  if(active.state==='active'){
   actions.classList.remove('hidden');
   actions.querySelector('[data-boss-action="pulse"]').disabled=active.energy<2;
   result.innerHTML='';
  }else{
   actions.classList.add('hidden');
   if(active.state==='won'){
    const claimed=!!boss.rewardClaimed;
    result.innerHTML=claimed?'<b>ПОБЕДА ПОДТВЕРЖДЕНА · НАГРАДА УЖЕ ПОЛУЧЕНА</b>':'<b>БОСС ПОВЕРЖЕН!</b><button type="button" data-boss-claim="'+escapeText(active.id)+'">ЗАБРАТЬ '+money(boss.reward)+' BC</button>';
   }else{
    result.innerHTML='<b>ПОРАЖЕНИЕ</b><button type="button" data-boss-retry="'+escapeText(active.bossId)+'">ПОПРОБОВАТЬ СНОВА</button>';
   }
  }
 }
 async function refreshBosses(){
  const result=await centralAction(window.BloodChaosUndergroundBossAPI,'load');
  if(result?.error)throw result.error;
  paintBosses(result.data);
 }
 async function startBoss(id,button){
  if(button.disabled)return;button.disabled=true;button.textContent='ЗАПУСК…';
  try{const r=await centralAction(window.BloodChaosUndergroundBossAPI,'start',id);if(r?.error)throw r.error;await refreshBosses();}
  catch(e){button.disabled=false;button.textContent='ПОВТОРИТЬ';const host=$('bcCentralError');host.textContent=e?.message||'Не удалось начать бой.';host.classList.remove('hidden')}
 }
 async function bossTurn(action,button){
  const activeBossId=$('bcUndergroundBattle')?.dataset?.battleId;
  const active=window.__bcUndergroundActiveBattle;
  if(!active?.id||button.disabled)return;
  $('bcUndergroundBattleActions').querySelectorAll('button').forEach(b=>b.disabled=true);
  try{const r=await centralAction(window.BloodChaosUndergroundBossAPI,'turn',null,active.id,action);if(r?.error)throw r.error;await refreshBosses();}
  catch(e){const host=$('bcCentralError');host.textContent=e?.message||'Ход не выполнен.';host.classList.remove('hidden');$('bcUndergroundBattleActions').querySelectorAll('button').forEach(b=>b.disabled=false)}
 }
 async function claimBoss(id,button){
  if(button.disabled)return;const accountId=String(window.BloodChaosAuth?.userId||'');button.disabled=true;button.textContent='ПРОВЕРКА…';
  try{const r=await centralAction(window.BloodChaosUndergroundBossAPI,'claim',null,id);if(String(window.BloodChaosAuth?.userId||'')!==accountId)return;if(r?.error)throw r.error;if(!r?.data?.claimed&&r?.data?.reason!=='already_claimed')throw new Error('Победа ещё не подтверждена.');if(r?.data?.reason!=='already_claimed')window.dispatchEvent(new CustomEvent('bc:game-event',{detail:{type:'boss_victory',label:bossTitle(id)}}));window.dispatchEvent(new Event('bc:coins-updated'));await load(true);}
  catch(e){button.disabled=false;button.textContent='ПОВТОРИТЬ';const host=$('bcCentralError');host.textContent=e?.message||'Не удалось забрать награду.';host.classList.remove('hidden')}
 }

 function paintCommanderTraining(data){
  const host=$('bcCommanderTraining');if(!host||!data)return;
  const challenges=Array.isArray(data.challenges)?data.challenges:[];
  const solved=Array.isArray(data.solved)?data.solved:[];
  const result=data.lastResult;
  const labels={logic:'ЛОГИКА',cipher:'КРИПТОГРАФИЯ',tactics:'ТАКТИКА'};
  const cards=challenges.map(ch=>{
   const done=!!ch.solved||solved.includes(ch.id),attempts=Math.max(0,Number(ch.attempts)||0),locked=attempts>=2&&!done;
   const opts=Array.isArray(ch.options)?ch.options:[];
   return '<article class="bc-training-card '+(done?'is-solved':'')+(locked?' is-locked':'')+'"><div class="bc-training-card-top"><span>'+escapeText(labels[ch.id]||ch.category||'ИСПЫТАНИЕ')+'</span><b>'+(done?'ВЫПОЛНЕНО ✓':locked?'ПОПЫТКИ ИСЧЕРПАНЫ':'+ '+money(ch.reward)+' BC')+'</b></div><h4>'+escapeText(ch.title||'ЕЖЕДНЕВНОЕ ИСПЫТАНИЕ')+'</h4><p>'+escapeText(ch.question||'Задание недоступно.')+'</p><div class="bc-training-options">'+opts.map(o=>'<button type="button" data-training-challenge="'+escapeText(ch.id)+'" data-training-answer="'+escapeText(o.id)+'" '+(done||locked?'disabled':'')+'>'+escapeText(o.label)+'</button>').join('')+'</div><div class="bc-training-card-foot"><span>ПОПЫТКИ: '+attempts+' / 2</span><span>'+(done?'НАГРАДА ЗАЧИСЛЕНА':locked?'НОВЫЕ ПОПЫТКИ ЗАВТРА':'ВЫБЕРИ ОТВЕТ')+'</span></div></article>';
  }).join('');
  const feedback=result?'<div class="bc-training-feedback '+(result.correct?'is-correct':'is-wrong')+'"><b>'+(result.correct?'ОТВЕТ ПРИНЯТ · +'+money(result.reward)+' BC':'НЕВЕРНО · ПОПРОБУЙ ЕЩЁ РАЗ')+'</b><span>'+escapeText(result.explanation||'')+'</span>'+(Number(result.bonus)>0?'<strong>БОНУС ЗА ВСЕ ТРИ ИСПЫТАНИЯ · +'+money(result.bonus)+' BC</strong>':'')+'</div>':'';
  host.innerHTML='<div class="bc-training-hero"><div><small>DAILY COMMAND PROTOCOL · '+escapeText(String(data.date||'').replace(/-/g,'.'))+'</small><b>ПРОВЕРЬ СВОЮ ГОТОВНОСТЬ</b><span>Задания меняются ежедневно. На каждое испытание даётся две попытки.</span></div><div class="bc-training-progress"><b>'+solved.length+' / 3</b><small>ЗАКРЫТО</small></div></div><div class="bc-training-cards">'+cards+'</div>'+feedback+'<div class="bc-training-footer"><span>'+(data.completed?'ВСЕ ИСПЫТАНИЯ ПРОЙДЕНЫ · ЖДИ НОВУЮ СМЕНУ':'ЗА ВСЕ ТРИ ИСПЫТАНИЯ — ДОПОЛНИТЕЛЬНЫЕ +10 BC')+'</span><b>НАГРАДА: 5 + 7 + 8 BC</b></div>';
 }
 async function answerCommanderTraining(challengeId,answerId,button){
  if(!challengeId||!answerId||!button||button.disabled)return;
  const accountId=String(window.BloodChaosAuth?.userId||'');
  const host=$('bcCommanderTraining');host.querySelectorAll('button[data-training-challenge]').forEach(b=>b.disabled=true);
  try{
   const result=await centralAction(window.BloodChaosCommanderTrainingAPI,'answer',challengeId,answerId);
   if(String(window.BloodChaosAuth?.userId||'')!==accountId)return;
   if(result?.error)throw result.error;
   if(!result?.data)throw new Error('Сервер не подтвердил ответ.');
   trainingState=result.data;
   const solved=Array.isArray(result.data.solved)&&result.data.solved.map(String).includes(String(challengeId))||Array.isArray(result.data.challenges)&&result.data.challenges.some(ch=>String(ch.id)===String(challengeId)&&!!ch.solved);
   if(solved)window.dispatchEvent(new CustomEvent('bc:game-event',{detail:{type:'training_completed',label:'Командирское испытание пройдено'}}));
   if(state&&Number.isFinite(Number(result.data.balance)))state.balance=result.data.balance;
   paint();paintCommanderTraining(trainingState);
   const coinHeader=$('bcCoinHeaderValue');if(coinHeader&&Number.isFinite(Number(result.data.balance)))coinHeader.textContent=money(result.data.balance);
   await load(true);
  }catch(error){
   host.querySelectorAll('button[data-training-challenge]').forEach(b=>b.disabled=false);
   const node=$('bcCentralError');node.textContent=error?.message||'Не удалось отправить ответ.';node.classList.remove('hidden');
  }
 }


 function paintCommanderWeeklyExam(data){
  const host=$('bcCommanderWeeklyExam');if(!host||!data)return;
  const question=data.question,medals=Array.isArray(data.medals)?data.medals:[];
  let body='';
  if(data.passed){
   body='<div class="bc-exam-result is-pass"><b>ЭКЗАМЕН СДАН ✓</b><strong>'+money(data.bestScore)+' / 5</strong><span>Недельная награда BLOOD PASS начислена. Возвращайся за новым экзаменом на следующей неделе.</span></div>';
  }else if(data.completed){
   body='<div class="bc-exam-result is-fail"><b>ПОПЫТКА ЗАВЕРШЕНА</b><strong>'+money(data.bestScore)+' / 5</strong><span>'+(data.canRetry?'Нужно минимум 4 правильных ответа. Осталась одна попытка на этой неделе.':'Попытки на этой неделе закончились. Новый экзамен откроется в понедельник.')+'</span>'+(data.canRetry?'<button type="button" data-exam-retry>НАЧАТЬ ВТОРУЮ ПОПЫТКУ</button>':'')+'</div>';
  }else if(question){
   body='<div class="bc-exam-question-top"><span>ПОПЫТКА '+money(data.attempt)+' / 2</span><b>ВОПРОС '+money(question.number)+' / '+money(question.total)+'</b></div><h4>'+escapeText(question.text)+'</h4><div class="bc-exam-options">'+(Array.isArray(question.options)?question.options:[]).map(o=>'<button type="button" data-exam-answer="'+escapeText(o.id)+'">'+escapeText(o.label)+'</button>').join('')+'</div><div class="bc-exam-progress"><i style="width:'+Math.max(0,Math.min(100,(Number(question.number)-1)/5*100))+'%"></i></div>';
  }else{
   body='<div class="bc-exam-result"><b>ЭКЗАМЕН ГОТОВИТСЯ</b><span>Обнови данные штаба, чтобы продолжить.</span></div>';
  }
  host.innerHTML='<div class="bc-exam-hero"><div><small>WEEK OF '+escapeText(String(data.weekStart||'').replace(/-/g,'.'))+'</small><b>ПРОВЕРКА КОМАНДИРСКОЙ ПОДГОТОВКИ</b><span>Пять вопросов на логику, криптографию и тактику. Для сдачи нужно 4 правильных ответа.</span></div><div class="bc-exam-reward"><b>4 / 5</b><small>ДЛЯ МЕДАЛИ</small></div></div>'+body;
  const medalHost=$('bcCommanderMedals');
  if(medalHost)medalHost.innerHTML=medals.length?medals.map(m=>'<article class="bc-medal-card rarity-'+escapeText(m.rarity||'rare')+'"><span>✦</span><div><b>'+escapeText(m.title)+'</b><small>'+escapeText(m.description)+'</small><em>'+escapeText(String(m.unlockedAt||'').slice(0,10))+'</em></div></article>').join(''):'<div class="bc-central-loading">МЕДАЛИ ПОЯВЯТСЯ ПОСЛЕ ПЕРВЫХ ДОСТИЖЕНИЙ</div>';
 }
 async function answerCommanderExam(answerId,button){
  if(!answerId||!button||button.disabled)return;
  const host=$('bcCommanderWeeklyExam');host.querySelectorAll('button[data-exam-answer]').forEach(b=>b.disabled=true);
  try{
   const result=await centralAction(window.BloodChaosCommanderWeeklyExamAPI,'answer',answerId);
   if(result?.error)throw result.error;
   if(!result?.data)throw new Error('Сервер не подтвердил ответ.');
   examState=result.data;paintCommanderWeeklyExam(examState);
   await load(true);
  }catch(error){
   host.querySelectorAll('button[data-exam-answer]').forEach(b=>b.disabled=false);
   const node=$('bcCentralError');node.textContent=error?.message||'Не удалось отправить ответ экзамена.';node.classList.remove('hidden');
  }
 }
 async function retryCommanderExam(button){
  if(!button||button.disabled)return;button.disabled=true;button.textContent='ПОДГОТОВКА…';
  try{
   const result=await centralAction(window.BloodChaosCommanderWeeklyExamAPI,'retry');
   if(result?.error)throw result.error;
   if(!result?.data)throw new Error('Не удалось начать повторную попытку.');
   examState=result.data;paintCommanderWeeklyExam(examState);
  }catch(error){
   button.disabled=false;button.textContent='ПОВТОРИТЬ ЭКЗАМЕН';
   const node=$('bcCentralError');node.textContent=error?.message||'Повторная попытка недоступна.';node.classList.remove('hidden');
  }
 }
 function contractRoute(id){
  if(id==='daily_two_modes')return '<div class="bc-contract-routes"><button type="button" data-contract-go="range">ОТКРЫТЬ ТИР</button><button type="button" data-contract-go="quiz">ОТКРЫТЬ ВИКТОРИНУ</button></div>';
  if(id==='weekly_duel_wins')return '<div class="bc-contract-routes"><button type="button" data-contract-go="duel">ПЕРЕЙТИ К ДУЭЛЯМ</button></div>';
  if(id==='weekly_steel_ops')return '<div class="bc-contract-routes"><button type="button" data-contract-go="steel">ЗАПУСТИТЬ STEEL ARENA</button></div>';
  return '';
 }
 function contractClock(ms){
  const total=Math.max(0,Math.floor(ms/1000)),days=Math.floor(total/86400),hours=Math.floor(total%86400/3600),minutes=Math.floor(total%3600/60);
  return (days?days+' д ':'')+String(hours).padStart(2,'0')+' ч '+String(minutes).padStart(2,'0')+' мин';
 }
 let contractResetAt=0,contractClockTimer=0,contractServerOffset=0,contractClockUpdate=null;
 function startContractClock(){if(!contractClockUpdate)return;if(contractClockTimer)clearInterval(contractClockTimer);contractClockUpdate();contractClockTimer=setInterval(contractClockUpdate,60000)}
 function stopContractClock(){if(contractClockTimer)clearInterval(contractClockTimer);contractClockTimer=0}
 function resetAccountState(){const seasonStatus=$('bcSeason2Status'),seasonLevel=$('bcSeason2Level'),seasonPoints=$('bcSeason2Points'),seasonDaily=$('bcSeason2Daily'),seasonNext=$('bcSeason2Next'),seasonBar=$('bcSeason2Progress'),seasonRewards=$('bcSeason2Rewards');if(seasonStatus)seasonStatus.textContent='ВОЙДИ В АККАУНТ';if(seasonLevel)seasonLevel.textContent='— / 30';if(seasonPoints)seasonPoints.textContent='— / 3000';if(seasonDaily)seasonDaily.textContent='— / 100';if(seasonNext)seasonNext.textContent='ПРОГРЕСС ПОЯВИТСЯ ПОСЛЕ ВХОДА';if(seasonBar)seasonBar.style.width='0%';if(seasonRewards)seasonRewards.replaceChildren();deferredLoaded.underground='';deferredLoaded.tasks='';deferredPending.underground=null;deferredPending.tasks=null;state=null;season2State=null;stateUserId='';stateLoadedAt=0;lastLoadedAt=0;lastLoadedUserId='';commanderState=null;commanderStateUserId='';undergroundState=null;roomState=null;trainingState=null;examState=null;contractsState=null;contractsLoadedAt=0;contractsUserId='';trainingLoadedAt=0;trainingUserId='';activeRoomId='room01';roomNotice='';contractResetAt=0;contractServerOffset=0;contractClockUpdate=null;stopContractClock()}
 function paintContractClock(){
  const node=$('bcContractsReset');if(!node||!contractResetAt)return;
  node.textContent=contractClock(contractResetAt-(Date.now()+contractServerOffset));
 }
 function paintContracts(data){
  contractsState=data;contractsLoadedAt=Date.now();contractsUserId=String(window.BloodChaosAuth?.userId||'');
  const host=$('bcCentralContracts');if(!host)return;
  const items=Array.isArray(data.contracts)?data.contracts:[];
  const serverNow=Date.parse(data.serverTime||'')||Date.now();contractServerOffset=serverNow-Date.now();
  const weekStart=Date.parse(String(data.weekStarts||'')+'T00:00:00Z');
  const weeklyReset=Number.isFinite(weekStart)?weekStart+7*86400000:serverNow+7*86400000;
  const dailyReset=Date.UTC(new Date(serverNow).getUTCFullYear(),new Date(serverNow).getUTCMonth(),new Date(serverNow).getUTCDate()+1);
  contractResetAt=items.some(c=>String(c.id).startsWith('weekly_'))?weeklyReset:dailyReset;
  if(contractClockTimer)clearInterval(contractClockTimer);
  const daily=items.filter(c=>String(c.id).startsWith('daily_')),weekly=items.filter(c=>String(c.id).startsWith('weekly_'));
  const render=(c)=>{
   const progress=Math.max(0,Number(c.progress)||0),target=Math.max(1,Number(c.target)||1),pct=Math.min(100,Math.round(progress/target*100));
   const claimed=!!c.claimed,available=!!c.available;
   const status=claimed?'НАГРАДА ПОЛУЧЕНА':available?'ГОТОВ К ПОЛУЧЕНИЮ':'В ПРОЦЕССЕ';
   const remaining=Math.max(0,target-progress);
   const button=claimed?'<button type="button" disabled class="bc-contract-claim is-claimed">ПОЛУЧЕНО ✓</button>':available?'<button type="button" class="bc-contract-claim" data-contract-claim="'+escapeText(c.id)+'">ЗАБРАТЬ +'+money(c.reward)+' BC</button>':'<button type="button" disabled class="bc-contract-claim is-locked">ОСТАЛОСЬ: '+remaining+'</button>';
   const askButton='<button type="button" class="bc-contract-hikari" data-contract-hikari="'+escapeText(c.id)+'">СПРОСИТЬ ХИКАРИ</button>';
   return '<article class="bc-contract-card bc-contract-v2 '+(claimed?'is-claimed':'')+(available?'is-ready':'')+'" data-contract-id="'+escapeText(c.id)+'"><div class="bc-contract-top"><span>'+escapeText(c.period||'ОПЕРАЦИЯ')+'</span><b>'+escapeText(status)+'</b></div><h4>'+escapeText(c.title)+'</h4><p>'+escapeText(c.description)+'</p><div class="bc-contract-progress"><i style="width:'+pct+'%"></i></div><div class="bc-contract-bottom"><span>'+progress+' / '+target+' · '+(claimed?'ЗАКРЫТО':available?'МОЖНО ЗАБРАТЬ':'ЕЩЁ '+remaining)+'</span><strong>◈ +'+money(c.reward)+' BC</strong></div><div class="bc-contract-where"><small>ГДЕ ВЫПОЛНЯТЬ</small><span>'+ (c.id==='daily_two_modes'?'Боевая игра → Тир и тактическая викторина':c.id==='weekly_duel_wins'?'ONLINE → Танковая дуэль':'Игры → Стальная арена')+'</span></div>'+contractRoute(c.id)+askButton+button+'</article>';
  };
  host.innerHTML='<div class="bc-contracts-overview"><div><small>АКТИВНЫЕ ЗАДАЧИ</small><b>'+items.filter(c=>!c.claimed).length+' / '+items.length+'</b></div><div><small>НАГРАДЫ ДОСТУПНЫ</small><b>'+items.filter(c=>c.available).length+'</b></div><div><small>ВСЕГО BC</small><b>◈ '+money(items.reduce((n,c)=>n+(Number(c.reward)||0),0))+'</b></div></div><div class="bc-contracts-period"><div><b>ЕЖЕДНЕВНЫЙ КОНТРАКТ</b><small>СБРОС ПО СЕРВЕРНОМУ ВРЕМЕНИ</small></div><span>ДО СБРОСА: <b id="bcContractsDailyReset">—</b></span></div><div class="bc-contracts-grid">'+(daily.map(render).join('')||'<div class="bc-central-loading">ЕЖЕДНЕВНЫХ КОНТРАКТОВ НЕТ</div>')+'</div><div class="bc-contracts-period"><div><b>ЕЖЕНЕДЕЛЬНЫЕ КОНТРАКТЫ</b><small>ПРОГРЕСС И НАГРАДЫ ЗА НЕДЕЛЮ</small></div><span>ДО СБРОСА: <b id="bcContractsWeeklyReset">—</b></span></div><div class="bc-contracts-grid">'+(weekly.map(render).join('')||'<div class="bc-central-loading">ЕЖЕНЕДЕЛЬНЫХ КОНТРАКТОВ НЕТ</div>')+'</div>';
  const dailyNode=$('bcContractsDailyReset'),weeklyNode=$('bcContractsWeeklyReset');
  const updateClocks=()=>{const now=Date.now()+contractServerOffset;if(dailyNode)dailyNode.textContent=contractClock(dailyReset-now);if(weeklyNode)weeklyNode.textContent=contractClock(weeklyReset-now)};
  contractClockUpdate=updateClocks;startContractClock();
 }
 async function claimContract(id,button){
  if(!authenticated||!id||button.disabled)return;
  const accountId=String(window.BloodChaosAuth?.userId||''),contractLabel=contractsState?.contracts?.find(item=>String(item.id)===String(id))?.title||'Контракт BCoin';
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),12000);
  const onAuthChange=()=>{if(String(window.BloodChaosAuth?.userId||'')!==accountId)controller.abort()};
  window.addEventListener('bc:auth-state',onAuthChange);
  window.addEventListener('bc:auth-identity',onAuthChange);
  button.disabled=true;button.textContent='ПРОВЕРЯЕМ…';
  const oldFeedback=button.parentElement?.querySelector('.bc-contract-feedback');if(oldFeedback)oldFeedback.textContent='';
  try{
   const result=await centralAction(window.BloodChaosCoinContractsAPI,'claim',id,{signal:controller.signal});
   if(String(window.BloodChaosAuth?.userId||'')!==accountId)return;
   if(result?.error)throw result.error;
   if(!result?.data?.claimed&&result?.data?.reason!=='already_claimed')throw new Error('Контракт пока нельзя забрать.');
   if(result?.data?.reason!=='already_claimed')window.dispatchEvent(new CustomEvent('bc:game-event',{detail:{type:'contract_claimed',label:contractLabel}}));
   window.dispatchEvent(new Event('bc:coins-updated'));
   await load(true);
  }catch(error){
   if(String(window.BloodChaosAuth?.userId||'')!==accountId)return;
   button.disabled=false;button.textContent='ПОВТОРИТЬ ПРОВЕРКУ';
   const message=controller.signal.aborted?'Сервер не ответил за 12 секунд. Повтори проверку — серверная запись не выдаст награду дважды.':String(error?.message||'Не удалось подтвердить награду.');
   let feedback=button.parentElement?.querySelector('.bc-contract-feedback');
   if(!feedback){feedback=document.createElement('small');feedback.className='bc-contract-feedback';button.insertAdjacentElement('afterend',feedback)}
   feedback.textContent=message;
   const host=$('bcCentralError');host.textContent='Не удалось подтвердить контракт: '+message;host.classList.remove('hidden');
  }finally{
   clearTimeout(timeout);
   window.removeEventListener('bc:auth-state',onAuthChange);
   window.removeEventListener('bc:auth-identity',onAuthChange);
  }
 }
 $('bcUndergroundBossSection')?.addEventListener('click',event=>{
  const start=event.target.closest('[data-boss-start],[data-boss-retry]');
  if(start){startBoss(start.getAttribute('data-boss-start')||start.getAttribute('data-boss-retry'),start);return}
  const action=event.target.closest('[data-boss-action]');
  if(action){bossTurn(action.getAttribute('data-boss-action'),action);return}
  const claim=event.target.closest('[data-boss-claim]');
  if(claim)claimBoss(claim.getAttribute('data-boss-claim'),claim);
 });
 $('bcUnderground')?.addEventListener('click',event=>{
  const storyChoice=event.target.closest('[data-story-choice]');if(storyChoice){chooseUndergroundStory(storyChoice.getAttribute('data-story-choice'),storyChoice);return}
  const finale=event.target.closest('[data-cinematic-finale]');if(finale){showUndergroundCinematic('finale');return}
  const roomOpen=event.target.closest('[data-room-open]');
  if(roomOpen){activeRoomId=roomOpen.getAttribute('data-room-open');roomNotice='';paintSecretRooms(roomState);showUndergroundCinematic(activeRoomId);return}
  const roomSearch=event.target.closest('[data-room-search]');
  if(roomSearch){searchSecretRoom(roomSearch.getAttribute('data-room-search'),roomSearch);return}
  const roomClaim=event.target.closest('[data-room-claim]');
  if(roomClaim){claimSecretRoom(roomClaim.getAttribute('data-room-claim'),roomClaim);return}
  const difficultyButton=event.target.closest('[data-underground-difficulty]');
  if(difficultyButton){setUndergroundDifficulty(difficultyButton.getAttribute('data-underground-difficulty'),difficultyButton);return}
  const claimButton=event.target.closest('[data-underground-claim]');
  if(claimButton)claimUnderground(claimButton.getAttribute('data-underground-claim'),claimButton);
 });
 $('bcCommanderTraining')?.addEventListener('click',event=>{
  const button=event.target.closest('[data-training-challenge]');
  if(button)answerCommanderTraining(button.getAttribute('data-training-challenge'),button.getAttribute('data-training-answer'),button);
 });
 $('bcCommanderWeeklyExam')?.addEventListener('click',event=>{
  const answer=event.target.closest('[data-exam-answer]');
  if(answer){answerCommanderExam(answer.getAttribute('data-exam-answer'),answer);return}
  const retry=event.target.closest('[data-exam-retry]');
  if(retry)retryCommanderExam(retry);
 });
 $('bcCentralContracts')?.addEventListener('click',event=>{
  const ask=event.target.closest('[data-contract-hikari]');
  if(ask){const card=ask.closest('[data-contract-id]'),title=card?.querySelector('h4')?.textContent||'контракт',description=card?.querySelector('p')?.textContent||'',progress=card?.querySelector('.bc-contract-bottom')?.textContent||'';if(window.HikariAI?.ask)window.HikariAI.ask('Хикари, помоги выполнить контракт «'+title+'». Описание: '+description+'. Текущий статус: '+progress+'. Сверь это с подтверждённым прогрессом аккаунта и объясни следующие шаги с точными названиями кнопок. Не забирай награду вместо меня.');else toast('Хикари ещё подключается. Попробуй через секунду.');return}
  const route=event.target.closest('[data-contract-go]');
  if(route){
   const target=route.getAttribute('data-contract-go');
   if(target==='range'){document.querySelector('[data-tab="games"]')?.click();document.getElementById('arcadeBoard')?.scrollIntoView({behavior:'smooth',block:'center'});}
   else if(target==='quiz'){document.querySelector('[data-tab="games"]')?.click();document.getElementById('quizStart')?.click();}
   else if(target==='duel')document.querySelector('[data-tab="online"]')?.click();
   else if(target==='steel'){document.querySelector('[data-tab="games"]')?.click();document.getElementById('launchSteelArena')?.click();}
   return;
  }
  const button=event.target.closest('[data-contract-claim]');if(button)claimContract(button.getAttribute('data-contract-claim'),button);
 });
 document.addEventListener('click',event=>{const retry=event.target.closest('[data-bc-central-retry-deferred]');if(!retry)return;const group=retry.dataset.bcCentralRetryDeferred;retry.disabled=true;window.BloodChaosCentralLoadDeferred?.(group).then(ok=>{if(!ok&&retry.isConnected)retry.disabled=false})});
 $('bcCentralRefresh')?.addEventListener('click',()=>load(true));
 $('bcCentralError')?.addEventListener('click',event=>{if(event.target?.closest?.('#bcCentralRetryWallet'))load(true)});
 $('bcCentralOpenOnline')?.addEventListener('click',()=>document.querySelector('[data-tab="online"]')?.click());
 $('bcCentralOpenStore')?.addEventListener('click',()=>document.querySelector('[data-tab="bcoins"]')?.click());
 window.addEventListener('bc:auth-state',e=>{cancelPanelRequests();authenticated=!!e.detail?.authenticated;activeUserId=authenticated?String(window.BloodChaosAuth?.userId||e.detail?.userId||''):'';resetAccountState();if(!authenticated)locked();else if(!root.classList.contains('hidden'))load(true)});
  window.addEventListener('bc:auth-identity',e=>{const next=String(window.BloodChaosAuth?.userId||e.detail?.userId||'');if(next===activeUserId)return;cancelPanelRequests();activeUserId=next;authenticated=!!window.BloodChaosAuth?.isAuthenticated&&!!next;resetAccountState();if(!authenticated)locked();else if(!root.classList.contains('hidden'))load(true)});
  window.addEventListener('bc:coins-updated',()=>{lastLoadedAt=0;lastLoadedUserId='';stateLoadedAt=0;if(authenticated&&!root.classList.contains('hidden')&&document.visibilityState!=='hidden'){cancelPanelRequests();load(true)}});
  window.addEventListener('bc-view-changed',()=>{if(root.classList.contains('hidden')){cancelPanelRequests();stopContractClock()}else{startContractClock();load()}});
  window.addEventListener('focus',()=>{if(!root.classList.contains('hidden')&&document.visibilityState!=='hidden'){startContractClock();load()}});
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')stopContractClock();else if(!root.classList.contains('hidden')){startContractClock();load()}});
 window.BloodChaosCentralRefresh=(force=true)=>load(!!force);
 window.addEventListener('bc:lazy-modules-loaded',event=>{
  if(event.detail?.name==='bcoin-central'&&!root.classList.contains('hidden'))load(true);
 });
 if(!authenticated)locked();else if(!root.classList.contains('hidden'))load(true);else stopContractClock();
})();