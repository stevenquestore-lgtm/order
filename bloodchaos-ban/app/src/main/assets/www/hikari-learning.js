/* HIKARI 3.0 · account-scoped learning progress
 * Tracks visits and user-confirmed learning only. It never claims server/game completion.
 * Does not write to game saves, BCoin, pet progression, or Supabase.
 */
(()=>{'use strict';
 if(window.HikariLearning)return;
 const VERSION=1,MAX_VISITS=60,MAX_COMPLETED=80;
 const clean=s=>String(s??'').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,180);
 const authId=()=>{try{const a=window.BloodChaosAuth;return a?.isAuthenticated&&a.userId?String(a.userId):'guest'}catch(e){return 'guest'}};
 const key=id=>'bc_hikari_learning_v'+VERSION+':'+id;
 const sections=()=>Array.isArray(window.HikariGuide?.sections)?window.HikariGuide.sections:[];
 const sectionById=id=>sections().find(x=>x.id===id)||null;
 const fresh=()=>({version:VERSION,visits:[],completed:[]});
 let uid=authId(),state=load(uid),list=null,count=null,status=null;
 let serverSnapshot=null,serverSnapshotAt=0,serverSnapshotAttemptAt=0,serverSnapshotPromise=null,serverSnapshotAccount=uid,serverSnapshotGeneration=0;
 function load(id){
  try{const x=JSON.parse(localStorage.getItem(key(id))||'null');if(!x||x.version!==VERSION)return fresh();
   const visits=Array.isArray(x.visits)?x.visits.filter(v=>v&&typeof v.id==='string'&&sectionById(v.id)).slice(0,MAX_VISITS).map(v=>({id:v.id,count:Math.max(1,Number(v.count)||1),lastAt:Number(v.lastAt)||Date.now()})):[];
   const completed=Array.isArray(x.completed)?x.completed.filter(v=>v&&typeof v.id==='string'&&sectionById(v.id)).slice(0,MAX_COMPLETED).map(v=>({id:v.id,confirmedAt:Number(v.confirmedAt)||Date.now(),source:'user-confirmed'})):[];
   return {version:VERSION,visits,completed};
  }catch(e){return fresh()}
 }
 function save(){try{localStorage.setItem(key(uid),JSON.stringify(state));return true}catch(e){setStatus('Не удалось сохранить учебный прогресс на устройстве.');return false}}
 function current(){try{return window.HikariGuide?.getCurrentSection?.()||''}catch(e){return ''}}
 function track(id=current()){
  const section=sectionById(id);if(!section)return false;
  const now=Date.now(),old=state.visits.find(x=>x.id===id);
  if(old){if(now-old.lastAt<15000)return false;old.count=Math.min(999,old.count+1);old.lastAt=now;state.visits=[old,...state.visits.filter(x=>x.id!==id)]}
  else state.visits.unshift({id,count:1,lastAt:now});
  state.visits=state.visits.slice(0,MAX_VISITS);save();render();return true;
 }
 function markComplete(id=current()){
  const section=sectionById(id);if(!section)return {ok:false,reason:'unknown-section'};
  const old=state.completed.find(x=>x.id===id);
  if(old){old.confirmedAt=Date.now();state.completed=[old,...state.completed.filter(x=>x.id!==id)]}
  else state.completed.unshift({id,confirmedAt:Date.now(),source:'user-confirmed'});
  state.completed=state.completed.slice(0,MAX_COMPLETED);track(id);save();render();
  return {ok:true,label:section.label};
 }
 function clear(){state=fresh();try{localStorage.removeItem(key(uid))}catch(e){}render();setStatus('Учебный прогресс Хикари очищен только на этом устройстве.')}
 function progress(){
  const completed=new Set(state.completed.map(x=>x.id));
  return {visited:state.visits.map(v=>({id:v.id,label:sectionById(v.id)?.label||v.id,count:v.count,lastAt:v.lastAt})),
   completed:state.completed.map(v=>({id:v.id,label:sectionById(v.id)?.label||v.id,confirmedAt:v.confirmedAt,source:v.source})),
   totalSections:sections().length,visitedCount:state.visits.length,completedCount:state.completed.length,
   unvisited:sections().filter(s=>!state.visits.some(v=>v.id===s.id)).map(s=>({id:s.id,label:s.label}))};
 }
 function resetServerSnapshot(){
  serverSnapshot=null;serverSnapshotAt=0;serverSnapshotAttemptAt=0;serverSnapshotPromise=null;serverSnapshotAccount=uid;serverSnapshotGeneration++;
 }
 function snapshotCount(value){
  if(Array.isArray(value))return value.length;
  if(value&&typeof value==='object')return Object.keys(value).length;
  return Math.max(0,Number(value)||0);
 }
 function snapshotValue(value){
  if(typeof value==='string'||typeof value==='number'||typeof value==='boolean')return clean(value);
  if(Array.isArray(value))return value.slice(0,8).map(x=>clean(x&&typeof x==='object'?(x.technologyId||x.id||x.name||'элемент'):x)).join(', ');
  if(value&&typeof value==='object')return Object.entries(value).slice(0,8).map(([k,v])=>clean(k)+': '+clean(v)).join(', ');
  return '';
 }
 function serverSnapshotSummary(data){
  const lines=[],cc=data.commandCenter||{},research=data.research||{},ops=data.departmentOperations||{},weekly=data.weeklyContracts||{},training=data.commanderTraining||{},exam=data.weeklyExam||{},campaign=data.projectBloodCampaign||{},investigation=data.projectBloodInvestigation||{},board=data.projectBloodBoard||{},underground=data.underground||{},profile=underground.profile||{},story=underground.story||{},bosses=underground.bosses||{},steel=data.steelArena||{},defense=data.defense||{};
  if(cc.totalUpgrades!=null)lines.push('Улучшения COMMAND CENTER: '+Number(cc.totalUpgrades||0));
  if(cc.departmentLevels&&Object.keys(cc.departmentLevels).length)lines.push('Уровни отделов: '+snapshotValue(cc.departmentLevels));
  if(cc.activeResearch)lines.push('Активное исследование: '+snapshotValue(cc.activeResearch));
  if(cc.unlockedTechnologies)lines.push('Открытые технологии: '+snapshotCount(cc.unlockedTechnologies));
  if(cc.masteryClaimed!=null)lines.push('Мастерство пяти отделов забрано: '+(cc.masteryClaimed?'да':'нет'));
  if(cc.projectBloodStartedAt)lines.push('PROJECT BLOOD начат: '+snapshotValue(cc.projectBloodStartedAt));
  if(cc.projectBloodCompletedAt)lines.push('PROJECT BLOOD завершён по состоянию штаба');
  lines.push('Завершённые исследования: '+Number(research.completedCount||0));
  if(ops.claimed!=null)lines.push('Выполненные операции отделов: '+snapshotCount(ops.claimed));
  if(ops.commendationPoints!=null)lines.push('Очки поощрения: '+Number(ops.commendationPoints||0));
  if(weekly.claimed!=null)lines.push('Забранные недельные контракты: '+snapshotCount(weekly.claimed));
  if(training.solved!=null)lines.push('Решённые тренировки: '+snapshotCount(training.solved));
  if(training.bonusClaimed!=null)lines.push('Бонус тренировки забран: '+(training.bonusClaimed?'да':'нет'));
  if(exam.completed!=null)lines.push('Недельный экзамен завершён: '+(exam.completed?'да':'нет'));
  if(exam.bestScore!=null)lines.push('Лучший результат экзамена: '+Number(exam.bestScore||0));
  if(campaign.currentPhase!=null)lines.push('PROJECT BLOOD · текущая фаза: '+snapshotValue(campaign.currentPhase));
  if(campaign.completedAt)lines.push('PROJECT BLOOD · кампания завершена');
  if(campaign.secretIdentityRevealed)lines.push('PROJECT BLOOD · тайная личность раскрыта');
  if(campaign.secretEndingUnlocked)lines.push('PROJECT BLOOD · секретная концовка открыта');
  if(campaign.secretClueCount!=null)lines.push('PROJECT BLOOD · найдено секретных улик: '+Number(campaign.secretClueCount||0));
  if(campaign.archivedSceneCount!=null)lines.push('PROJECT BLOOD · архивировано сцен: '+Number(campaign.archivedSceneCount||0));
  if(investigation.inspectedObjectCount!=null)lines.push('PROJECT BLOOD · осмотрено объектов: '+Number(investigation.inspectedObjectCount||0));
  if(investigation.openedContainerCount!=null)lines.push('PROJECT BLOOD · открыто контейнеров: '+Number(investigation.openedContainerCount||0));
  if(investigation.solvedTerminalCount!=null)lines.push('PROJECT BLOOD · решено терминалов: '+Number(investigation.solvedTerminalCount||0));
  if(investigation.documentFragmentCount!=null)lines.push('PROJECT BLOOD · найдено фрагментов документа: '+Number(investigation.documentFragmentCount||0));
  if(investigation.documentAssembled!=null)lines.push('PROJECT BLOOD · документ собран: '+(investigation.documentAssembled?'да':'нет'));
  if(board.verifiedLinkCount!=null)lines.push('PROJECT BLOOD · подтверждённые связи: '+Number(board.verifiedLinkCount||0));
  if(profile.difficulty)lines.push('UNDERGROUND · выбранная сложность: '+snapshotValue(profile.difficulty));
  const storyDifficulty=String(story.difficulty||profile.difficulty||'');
  if(storyDifficulty)lines.push('UNDERGROUND · сложность сюжета: '+snapshotValue(storyDifficulty));
  if(story.currentStage!=null){
   const stage=Math.max(1,Math.min(4,Number(story.currentStage)||1));
   const stageNames={1:'ГОЛОС ИЗ СИСТЕМЫ',2:'ПОСЛЕДНИЙ АРХИВАРИУС',3:'СЕРДЦЕ КОМПЛЕКСА',4:'ПРИКАЗ ОСНОВАТЕЛЯ'};
   lines.push('UNDERGROUND · сюжетная глава: '+stage+' / 4 — '+stageNames[stage]+'.');
   const roomRows=Array.isArray(underground.rooms)?underground.rooms:[];
   const claimedRooms=roomRows.filter(room=>!!room.rewardClaimed&&(!storyDifficulty||room.difficulty===storyDifficulty)).length;
   const requiredRooms=stage-1;
   if(story.endingId||story.completedAt)lines.push('UNDERGROUND · сюжетная кампания завершена; концовка: '+snapshotValue(story.endingId||'завершена')+'.');
   else if(requiredRooms===0)lines.push('UNDERGROUND · первое сюжетное решение доступно без предварительного прохождения секретных комнат.');
   else lines.push('UNDERGROUND · чтобы выбрать решение в главе '+stage+', нужно забрать награды за '+requiredRooms+' секретных комнат(ы) на этой сложности. Подтверждено сервером: '+Math.min(claimedRooms,requiredRooms)+' / '+requiredRooms+'. Сначала открой раздел «Комнаты», заверши исследование и забери награду; затем вернись в «Сюжет».');
  }
  if(story.endingId&&!story.completedAt)lines.push('UNDERGROUND · выбранная концовка: '+snapshotValue(story.endingId));
  if(Array.isArray(underground.rooms)){
   lines.push('UNDERGROUND · комнаты с сохранённым прогрессом: '+underground.rooms.length);
   const claimed=underground.rooms.filter(room=>!!room.rewardClaimed).length;
   lines.push('UNDERGROUND · награды за секретные комнаты получены: '+claimed+' / '+underground.rooms.length+'.');
  }
  if(bosses.battles!=null)lines.push('UNDERGROUND · битвы с боссами: '+Number(bosses.battles||0)+', побед: '+Number(bosses.wins||0));
  if(bosses.latestState)lines.push('UNDERGROUND · состояние последней битвы: '+snapshotValue(bosses.latestState));
  if(underground.achievementCount!=null)lines.push('UNDERGROUND · достижения: '+Number(underground.achievementCount||0));
  if(underground.endingCount!=null)lines.push('UNDERGROUND · открытые концовки: '+Number(underground.endingCount||0));
  if(steel.completedRuns!=null)lines.push('STEEL ARENA · завершённые забеги: '+Number(steel.completedRuns||0)+', победы: '+Number(steel.wins||0));
  if(steel.bestValidatedWave!=null)lines.push('STEEL ARENA · лучшая подтверждённая волна: '+Number(steel.bestValidatedWave||0));
  if(steel.bestValidatedKills!=null)lines.push('STEEL ARENA · лучшее подтверждённое число уничтожений: '+Number(steel.bestValidatedKills||0));
  if(data.arcade&&Object.keys(data.arcade).length)lines.push('Завершённые игровые сессии аркады: '+snapshotValue(data.arcade));
  if(defense.turretLevel!=null||defense.shieldLevel!=null||defense.sensorLevel!=null)lines.push('Оборона базы · турель: '+Number(defense.turretLevel||0)+', щит: '+Number(defense.shieldLevel||0)+', сенсор: '+Number(defense.sensorLevel||0));
  if(defense.lastAlertSuccess!=null)lines.push('Оборона базы · последняя тревога отражена успешно: '+(defense.lastAlertSuccess?'да':'нет'));
  return lines.length?lines.join('\\n'):'Сервер пока не вернул сохранённые показатели игровых разделов.';
 }
 async function loadServerSnapshot(force=false){
  const account=authId();
  if(account==='guest')return null;
  if(account!==serverSnapshotAccount){serverSnapshot=null;serverSnapshotAt=0;serverSnapshotAttemptAt=0;serverSnapshotPromise=null;serverSnapshotAccount=account;serverSnapshotGeneration++}
  if(!force&&serverSnapshot&&Date.now()-serverSnapshotAt<45000)return serverSnapshot;
  if(!force&&serverSnapshotAttemptAt&&Date.now()-serverSnapshotAttemptAt<60000)return serverSnapshot;
  if(serverSnapshotPromise)return serverSnapshotPromise;
  const api=window.BloodChaosHikariLearningSnapshotAPI;
  serverSnapshotAttemptAt=Date.now();
  if(!api||typeof api.load!=='function')return serverSnapshot;
  const generation=serverSnapshotGeneration,controller=typeof AbortController==='function'?new AbortController():null;
  let timeout=null;
  const timeoutPromise=new Promise((resolve,reject)=>{timeout=setTimeout(()=>{try{controller?.abort()}catch(e){}reject(new Error('HIKARI snapshot timeout'))},7000)});
  serverSnapshotPromise=Promise.race([Promise.resolve().then(()=>api.load(controller?{signal:controller.signal}:{})),timeoutPromise]).then(result=>{
   if(result?.error)throw result.error;
   const data=result?.data;
   if(!data||typeof data!=='object')throw new Error('Empty HIKARI snapshot');
   if(generation!==serverSnapshotGeneration||authId()!==account)return null;
   serverSnapshot=data;serverSnapshotAt=Date.now();return data;
  }).catch(()=>serverSnapshot).finally(()=>{if(timeout!==null)clearTimeout(timeout);if(generation===serverSnapshotGeneration)serverSnapshotPromise=null});
  return serverSnapshotPromise;
 }
 function commanderProfileSummary(){
  let profile=null;try{profile=window.BloodChaosCommanderProfileSnapshot?.()||null}catch(e){}
  if(!profile)return 'COMMANDER PROFILE: серверные данные ещё не загружены. Открой BCOIN CENTRAL, дождись загрузки блока «Командир» и повтори вопрос. Не угадывай рейтинг, ранг, достижения или медали.';
  const lines=['COMMANDER PROFILE · подтверждённые данные текущего аккаунта (только чтение):'];
  lines.push('Рейтинг командира: '+Math.max(0,Number(profile.rating)||0)+' очков.');
  if(profile.rank)lines.push('Текущее звание: '+clean(profile.rank.name)+' · ранг '+Number(profile.rank.number||0)+' из 20.');
  if(profile.rank?.max)lines.push('Достигнут максимальный ранг.');
  else if(profile.rank)lines.push('До следующего звания: '+Math.max(0,Number(profile.rank.remainingRating)||0)+' очков рейтинга; порог следующего звания: '+Number(profile.rank.nextRating||0)+' очков рейтинга.');
  const stats=profile.stats||{};
  lines.push('Статистика: аркадные сессии '+Number(stats.arcade||0)+', победы в дуэлях '+Number(stats.duelWins||0)+', Steel Arena '+Number(stats.steel||0)+'.');
  if(Array.isArray(profile.ranks))lines.push('УСЛОВИЯ 20 ЗВАНИЙ (порог рейтинга): '+profile.ranks.slice(0,20).map(r=>Number(r.number)+'. '+clean(r.name)+' — '+Number(r.requiredRating)+' очков').join('; ')+'.');
  const achievements=Array.isArray(profile.achievements)?profile.achievements:[];
  lines.push('ДОСТИЖЕНИЯ: открыто '+Number(profile.unlockedAchievementCount||0)+' из '+achievements.length+'.');
  achievements.slice(0,30).forEach(a=>lines.push('• '+clean(a.title)+' — '+(a.unlocked?'ОТКРЫТО':'ЕЩЁ НЕ ОТКРЫТО')+'. Условие/описание сервера: '+clean(a.description||'сервер не передал описание')+'.'));
  const medals=Array.isArray(profile.medals)?profile.medals:[];
  lines.push('МЕДАЛИ: получено '+medals.length+'.');
  medals.slice(0,20).forEach(m=>lines.push('• '+clean(m.title)+' — '+clean(m.description||'условие не указано')+'.'));
  if(profile.weeklyExam)lines.push('Недельный экзамен: '+(profile.weeklyExam.passed?'сдан':profile.weeklyExam.completed?'попытка завершена':'не завершён')+'; лучший результат '+Number(profile.weeklyExam.bestScore||0)+' из 5; попытка '+Number(profile.weeklyExam.attempt||0)+'; повтор доступен: '+(profile.weeklyExam.canRetry?'да':'нет')+'.');
  lines.push('Используй только эти серверные значения. Не подменяй рейтинг командира сезонным прогрессом или архивом BLOOD PASS. Не обещай достижения, пока сервер не подтвердил их.');
  return lines.join('\\n');
 }
 function readCommanderProfileRequest(question){
  const q=clean(question).toLocaleLowerCase('ru-RU');
  if(!/(командир|зван|ранг|достижен|медал|рейтинг)/i.test(q))return null;
  if(!/(мой|мои|мне|сколько|какой|какие|покажи|услов|требован|прогресс|до следующ|получ)/i.test(q))return null;
  return commanderProfileSummary();
 }
 function summary(){
  const p=progress();
  if(!p.visitedCount&&!p.completedCount)return 'Учебный профиль пока пуст. Когда ты откроешь игровые разделы, я начну отмечать посещения. Пройденный урок можно отдельно подтвердить кнопкой «Отметить изученным».';
  const visited=p.visited.slice(0,10).map(x=>'• '+x.label+' — посещений: '+x.count);
  const completed=p.completed.map(x=>'• '+x.label+' — отмечено тобой как изученное');
  return 'ТВОЙ УЧЕБНЫЙ ПРОФИЛЬ (локальные данные этого аккаунта):\\nПосещено разделов: '+p.visitedCount+' из '+p.totalSections+'\\nПодтверждено изученным: '+p.completedCount+'\\n'+(completed.length?'ИЗУЧЕНО:\\n'+completed.join('\\n')+'\\n':'')+(visited.length?'ПОСЕЩАЛ:\\n'+visited.join('\\n'):'')+'\\nВажно: отметка «изучено» подтверждена тобой, это не серверная отметка о завершении игровой миссии.';
 }
 function recommendation(){
    const p=progress(),done=new Set(p.completed.map(x=>x.id)),activeId=current();
    const active=p.visited.find(x=>x.id===activeId&&x.id!=='home'&&!done.has(x.id));
    if(active)return 'Сейчас открыт раздел «'+active.label+'». Предлагаю сначала изучить его: попроси меня объяснить механику, а после урока подтверди результат.';
    // Prefer a new gameplay area over repeatedly recommending the already-visited home screen.
    const freshSection=p.unvisited.find(x=>x.id!=='home');
    if(freshSection)return 'Следующий незнакомый раздел для изучения: «'+freshSection.label+'». Открой его, и я подстрою объяснение под фактический экран.';
    const next=p.visited.find(x=>x.id!=='home'&&!done.has(x.id));
    if(next)return 'Для повторения предлагаю раздел «'+next.label+'»: ты уже открывал его, но ещё не отмечал изученным. Можешь вернуться туда, попросить объяснение и после обучения подтвердить результат.';
    if(p.completedCount)return 'Ты отметил изученными все разделы, которые сейчас известны Хикари. Можем повторить любой из них или пройти практику.';
    return 'Открой любой раздел BLOODCHAOS, и я помогу разобраться с ним.';
  }
  async function handleRequest(question){
  const q=clean(question).toLocaleLowerCase('ru-RU');
  const commanderAnswer=readCommanderProfileRequest(question);
  if(commanderAnswer)return {handled:true,answer:commanderAnswer};
  if(/^(?:хикари[,! ]*)?(?:покажи мой игровой прогресс|что у меня в игре|сводка игрового прогресса|что уже открыто в игре)[?! .]*$/i.test(q)){
   const data=await loadServerSnapshot(false);
   return {handled:true,answer:data?'АКТУАЛЬНЫЙ ИГРОВОЙ ПРОГРЕСС ИЗ СЕРВЕРА\\n'+serverSnapshotSummary(data):'Серверный игровой прогресс пока недоступен. Я не буду придумывать состояние аккаунта. Открой нужный раздел BCOIN CENTRAL и повтори запрос позже.'};
  }
  if(/^(?:хикари[,! ]*)?(?:обнови игровой прогресс|синхронизируй игровой прогресс|обнови мои игровые данные)[?! .]*$/i.test(q)){
   const data=await loadServerSnapshot(true);
   return {handled:true,answer:data?'Игровой прогресс обновлён по серверным данным.\\n'+serverSnapshotSummary(data):'Не удалось получить серверный снимок. Ничего в игровом аккаунте не изменялось; попробуй позже.'};
  }
  if(/^(?:хикари[,! ]*)?(?:что я изучил|что я уже изучил|мой прогресс обучения|покажи учебный прогресс|мои уроки|что пройдено)[?! .]*$/i.test(q))return {handled:true,answer:summary()};
  if(/^(?:хикари[,! ]*)?(?:что повторить|что мне повторить|что учить дальше|какой урок дальше|что изучать дальше)[?! .]*$/i.test(q))return {handled:true,answer:recommendation()};
  if(/^(?:хикари[,! ]*)?(?:отметь|запиши) (?:этот )?(?:урок|раздел) как (?:пройденный|изученный)[.! ]*$/i.test(q)){
   const result=markComplete();return {handled:true,answer:result.ok?'Записала «'+result.label+'» как изученное по твоему подтверждению. Это учебная отметка Хикари, не серверная награда или завершение миссии.':'Не удалось определить открытый раздел. Сначала открой нужный урок.'};
  }
  return null;
 }
 function bcoinWalletContext(account){
  if(!account||account==='guest'||authId()!==account)return '';
  let snapshot=null;try{snapshot=window.BloodChaosCentralSnapshot?.()||null}catch(e){}
  if(!snapshot)return 'BCOIN CENTRAL · свежий снимок кошелька сейчас недоступен. Не называй баланс, заработок или траты наугад. Попроси командира открыть BCOIN CENTRAL и дождаться загрузки счёта; после этого можно повторить вопрос.';
  const money=value=>new Intl.NumberFormat('ru-RU').format(Math.max(0,Number(value)||0));
  const lines=[
   'BCOIN CENTRAL · подтверждённый локальный снимок уже загруженных серверных данных (только чтение):',
   'Текущий баланс: '+money(snapshot.balance)+' BC.',
   'Всего заработано: '+money(snapshot.earned)+' BC.',
   'Всего потрачено: '+money(snapshot.spent)+' BC.',
   'Заработано сегодня: '+money(snapshot.dailyEarned)+' BC.',
   'Предметов в инвентаре: '+Math.max(0,Number(snapshot.inventoryCount)||0)+'.'
  ];
  const ledger=Array.isArray(snapshot.recentLedger)?snapshot.recentLedger:[];
  if(ledger.length)lines.push('Последние операции: '+ledger.slice(0,5).map(item=>(Number(item.amount)>0?'+':'')+money(Math.abs(Number(item.amount)||0))+' BC — '+clean(item.description||'Операция')+(item.createdAt?' ('+clean(item.createdAt)+')':'')).join('; ')+'.');
  lines.push('Эти сведения получены только из уже загруженного BCOIN CENTRAL; не вызывай покупку, списание, получение награды или обновление кошелька от имени пользователя.');
  return lines.join('\\n');
 }
 async function getContext(){
  const contextUid=uid,contextGeneration=serverSnapshotGeneration;
  track();
  const p=progress(),local=p.visitedCount||p.completedCount?('УЧЕБНЫЙ ПРОФИЛЬ ХИКАРИ (локальные данные; изучено — только подтверждение пользователя):\\n'+
   'Посещённые разделы: '+p.visited.map(x=>x.label+' ('+x.count+' посещ.)').join('; ')+'\\n'+
   'Пользователь отметил изученными: '+p.completed.map(x=>x.label).join('; ')+'\\n'+
   'Рекомендуемое повторение: '+recommendation()):'';
  const commander=commanderProfileSummary();
  const data=await loadServerSnapshot(false);
  if(contextUid!==uid||contextUid!==authId()||contextGeneration!==serverSnapshotGeneration)return '';
  const wallet=bcoinWalletContext(contextUid);
  const remote=data?('ПОДТВЕРЖДЁННЫЙ ИГРОВОЙ ПРОГРЕСС ИЗ СЕРВЕРА (только чтение, аккаунт '+uid+'):\\n'+serverSnapshotSummary(data)+'\\nИспользуй этот снимок как фактическое состояние игрового аккаунта, а механику объясняй по руководству HIKARI. Не смешивай локальные учебные отметки с игровым прогрессом. Снимок не содержит BCoin, покупки или данные наград. Не выполняй игровые действия.'):'СЕРВЕРНЫЙ ИГРОВОЙ СНИМОК СЕЙЧАС НЕДОСТУПЕН. Не выдумывай прогресс, завершённые задания или награды; используй только доступные инструкции и спроси игрока, если состояние экрана важно.';
  return [local,commander,remote,wallet].filter(Boolean).join('\\n\\n');
 }
 function render(){
  if(count)count.textContent=state.completed.length+' изучено · '+state.visits.length+' посещено';
  if(!list)return;list.replaceChildren();
  const p=progress(),rows=p.visited.slice(0,8);
  if(!rows.length){const empty=document.createElement('p');empty.className='hikari-learning-empty';empty.textContent='Здесь появятся разделы, которые ты открывал. Прогресс обучения ведётся отдельно от игровых сохранений.';list.append(empty);return}
  rows.forEach(item=>{const row=document.createElement('div');row.className='hikari-learning-row';const label=document.createElement('span');label.textContent=item.label;const meta=document.createElement('small');meta.textContent=state.completed.some(x=>x.id===item.id)?'ИЗУЧЕНО · подтверждено тобой':'ПОСЕЩЕНО · '+item.count+' раз';row.append(label,meta);list.append(row)});
 }
 function setStatus(value){if(status)status.textContent=value}
 function changeAccount(){const next=authId();if(next===uid)return;uid=next;state=load(uid);resetServerSnapshot();render();setStatus(uid==='guest'?'Гостевой учебный профиль':'Учебный профиль текущего аккаунта')}
 function mount(){list=document.getElementById('hikariLearningList');count=document.getElementById('hikariLearningCount');status=document.getElementById('hikariLearningStatus');document.getElementById('hikariLearningSync')?.addEventListener('click',async event=>{const button=event.currentTarget;button.disabled=true;button.textContent='СИНХРОНИЗИРУЮ…';const data=await loadServerSnapshot(true);button.disabled=false;button.textContent='СИНХРОНИЗИРОВАТЬ ИГРУ';setStatus(data?'Игровой прогресс синхронизирован с сервером.':'Серверный снимок пока недоступен. Игровые данные не изменялись.')});document.getElementById('hikariLearningMark')?.addEventListener('click',()=>{const result=markComplete();setStatus(result.ok?'Отмечено как изученное по твоему подтверждению.':'Сначала открой поддерживаемый раздел.')});document.getElementById('hikariLearningClear')?.addEventListener('click',()=>{if(window.confirm('Очистить только учебный профиль Хикари для текущего аккаунта на этом устройстве? Игровой прогресс и сохранения не затрагиваются.'))clear()});track();render()}
 window.addEventListener('bc-view-changed',()=>track());
 document.addEventListener('click',event=>{if(event.target?.closest?.('#hikari-dialogue,[data-hikari-private]'))return;if(typeof window.setTimeout==='function')window.setTimeout(()=>track(),140)},true);window.addEventListener('bc:auth-state',changeAccount);window.addEventListener('bc:auth-identity',changeAccount);window.addEventListener('focus',()=>{changeAccount();track()});
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
 window.HikariLearning=Object.freeze({handleRequest,track,markComplete,progress,summary,recommendation,getContext,refreshServerSnapshot:()=>loadServerSnapshot(true),clear});
})();