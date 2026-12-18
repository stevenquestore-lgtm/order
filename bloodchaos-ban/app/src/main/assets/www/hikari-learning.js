/* HIKARI 3.0 · account-scoped learning progress
 * Tracks visits and user-confirmed learning only. It never claims server/game completion.
 * Does not write to game saves, BCoin, pet progression, or Supabase.
 */
(()=>{'use strict';
 if(window.HikariLearning)return;
 const VERSION=1,MAX_VISITS=60,MAX_COMPLETED=80;
 const clean=s=>String(s??'').replace(/[\\u0000-\\u001f\\u007f]/g,' ').replace(/\\s+/g,' ').trim().slice(0,180);
 const authId=()=>{try{const a=window.BloodChaosAuth;return a?.isAuthenticated&&a.userId?String(a.userId):'guest'}catch(e){return 'guest'}};
 const key=id=>'bc_hikari_learning_v'+VERSION+':'+id;
 const sections=()=>Array.isArray(window.HikariGuide?.sections)?window.HikariGuide.sections:[];
 const sectionById=id=>sections().find(x=>x.id===id)||null;
 const fresh=()=>({version:VERSION,visits:[],completed:[]});
 let uid=authId(),state=load(uid),list=null,count=null,status=null;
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
  function handleRequest(question){
  const q=clean(question).toLocaleLowerCase('ru-RU');
  if(/^(?:хикари[,! ]*)?(?:что я изучил|что я уже изучил|мой прогресс обучения|покажи учебный прогресс|мои уроки|что пройдено)[?! .]*$/i.test(q))return {handled:true,answer:summary()};
  if(/^(?:хикари[,! ]*)?(?:что повторить|что мне повторить|что учить дальше|какой урок дальше|что изучать дальше)[?! .]*$/i.test(q))return {handled:true,answer:recommendation()};
  if(/^(?:хикари[,! ]*)?(?:какие у меня контракты|что по контрактам|покажи контракты|что делать по контрактам|что мне делать сегодня|какие задания активны|что осталось выполнить)[?! .]*$/i.test(q)){
   let snapshot=null;try{snapshot=window.BloodChaosContractsSnapshot?.()||null}catch(e){}
   if(!snapshot)return {handled:true,answer:'Контракты Blood Central ещё не загрузились. Открой раздел «Контракты» в Blood Central и дождись карточек заданий — тогда я смогу разобрать их по фактическому прогрессу.'};
   const items=Array.isArray(snapshot.contracts)?snapshot.contracts:[];
   const ready=items.filter(x=>x.available&&!x.claimed);
   const active=items.filter(x=>!x.available&&!x.claimed);
   const claimed=items.filter(x=>x.claimed);
   const fmt=n=>new Intl.NumberFormat('ru-RU').format(Math.max(0,Number(n)||0));
   const lines=[];
   ready.slice(0,4).forEach(x=>lines.push('ГОТОВ К ПОЛУЧЕНИЮ: '+x.title+' — награда '+fmt(x.reward)+' BC. Забрать можно кнопкой в карточке контракта.'));
   active.slice(0,4).forEach(x=>lines.push('В ПРОЦЕССЕ: '+x.title+' — '+fmt(x.progress)+' из '+fmt(x.target)+', осталось '+fmt(Math.max(0,Number(x.target)-Number(x.progress)))+'. '+(x.description||'')));
   if(!lines.length)lines.push(claimed.length?'Все загруженные контракты уже отмечены полученными.':'Сейчас нет активных контрактов в загруженном списке.');
   return {handled:true,answer:'По данным последней загрузки Blood Central: '+ready.length+' готовы к получению, '+active.length+' выполняются, '+claimed.length+' получены.\\n'+lines.join('\\n')+'\\nЯ могу подсказать маршрут и условия, но получение награды подтверждай кнопкой в Blood Central.'};
  }
  if(/^(?:хикари[,! ]*)?(?:сколько у меня бкоин|сколько у меня bcoin|мой баланс|покажи баланс|сколько у меня bc|сколько bc)[?! .]*$/i.test(q)){
   let wallet=null;try{wallet=window.BloodChaosCentralSnapshot?.()||null}catch(e){}
   if(!wallet)return {handled:true,answer:'Кошелёк Blood Central ещё не загрузился. Открой Blood Central, дождись появления баланса и повтори вопрос. Я не буду угадывать сумму.'};
   const fmt=n=>new Intl.NumberFormat('ru-RU').format(Math.max(0,Number(n)||0));
   return {handled:true,answer:'Сейчас в твоём кошельке '+fmt(wallet.balance)+' BCoin. Всего заработано: '+fmt(wallet.earned)+' BC, потрачено: '+fmt(wallet.spent)+' BC. Сегодня заработано: '+fmt(wallet.dailyEarned)+' BC. В инвентаре '+fmt(wallet.inventoryCount)+' предметов. Это данные последней загрузки Blood Central.'};
  }
  if(/^(?:хикари[,! ]*)?(?:отметь|запиши) (?:этот )?(?:урок|раздел) как (?:пройденный|изученный)[.! ]*$/i.test(q)){
   const result=markComplete();return {handled:true,answer:result.ok?'Записала «'+result.label+'» как изученное по твоему подтверждению. Это учебная отметка Хикари, не серверная награда или завершение миссии.':'Не удалось определить открытый раздел. Сначала открой нужный урок.'};
  }
  return null;
 }
 function getContext(){
  track();
  const p=progress();
  const parts=[];
  if(p.visitedCount||p.completedCount)parts.push('УЧЕБНЫЙ ПРОФИЛЬ ХИКАРИ (данные локальны; изучено — только подтверждение пользователя, не серверная игровая статистика):\\n'+
   'Посещённые разделы: '+p.visited.map(x=>x.label+' ('+x.count+' посещ.)').join('; ')+'\\n'+
   'Пользователь отметил изученными: '+p.completed.map(x=>x.label).join('; ')+'\\n'+
   'Рекомендуемое повторение: '+recommendation());
  let wallet=null;try{wallet=window.BloodChaosCentralSnapshot?.()||null}catch(e){}
  if(wallet)parts.push('АКТУАЛЬНЫЙ СНИМОК BCOIN CENTRAL (только чтение; получен из уже загруженного экрана, не инициируй операции): баланс '+Number(wallet.balance||0)+' BC; заработано всего '+Number(wallet.earned||0)+' BC; потрачено '+Number(wallet.spent||0)+' BC; заработано сегодня '+Number(wallet.dailyEarned||0)+' BC; предметов в инвентаре '+Number(wallet.inventoryCount||0)+'. Последние операции: '+(Array.isArray(wallet.ledger)?wallet.ledger.map(x=>(x.description||'Операция')+' '+(Number(x.amount)>0?'+':'')+Number(x.amount||0)+' BC').join('; '):'нет данных')+'.');
  let contracts=null;try{contracts=window.BloodChaosContractsSnapshot?.()||null}catch(e){}
  if(contracts)parts.push('АКТУАЛЬНЫЕ КОНТРАКТЫ BLOOD CENTRAL (серверный снимок только для чтения): '+Number(contracts.readyCount||0)+' готовы к получению; '+Number(contracts.activeCount||0)+' выполняются; '+Number(contracts.claimedCount||0)+' получены. Список: '+(Array.isArray(contracts.contracts)?contracts.contracts.map(x=>x.title+': '+(x.claimed?'получено':x.available?'готово к получению':'прогресс '+Number(x.progress||0)+' из '+Number(x.target||1))+'; награда '+Number(x.reward||0)+' BC; '+(x.description||'')).join(' | '):'нет данных')+'. Не объявляй контракт завершённым и не получай награду самостоятельно; для награды нужна кнопка игрока в Blood Central.');
  if(!parts.length)return '';
  return parts.join('\\n\\n')+'\\nНе утверждай, что серверная миссия, награда или исследование завершены, если этого нет в актуальном видимом/серверном контексте. Не совершай покупки, переводы или получение наград по данным этого снимка.';
 }
 function render(){
  if(count)count.textContent=state.completed.length+' изучено · '+state.visits.length+' посещено';
  if(!list)return;list.replaceChildren();
  const p=progress(),rows=p.visited.slice(0,8);
  if(!rows.length){const empty=document.createElement('p');empty.className='hikari-learning-empty';empty.textContent='Здесь появятся разделы, которые ты открывал. Прогресс обучения ведётся отдельно от игровых сохранений.';list.append(empty);return}
  rows.forEach(item=>{const row=document.createElement('div');row.className='hikari-learning-row';const label=document.createElement('span');label.textContent=item.label;const meta=document.createElement('small');meta.textContent=state.completed.some(x=>x.id===item.id)?'ИЗУЧЕНО · подтверждено тобой':'ПОСЕЩЕНО · '+item.count+' раз';row.append(label,meta);list.append(row)});
 }
 function setStatus(value){if(status)status.textContent=value}
 function changeAccount(){const next=authId();if(next===uid)return;uid=next;state=load(uid);render();setStatus(uid==='guest'?'Гостевой учебный профиль':'Учебный профиль текущего аккаунта')}
 function mount(){list=document.getElementById('hikariLearningList');count=document.getElementById('hikariLearningCount');status=document.getElementById('hikariLearningStatus');document.getElementById('hikariLearningMark')?.addEventListener('click',()=>{const result=markComplete();setStatus(result.ok?'Отмечено как изученное по твоему подтверждению.':'Сначала открой поддерживаемый раздел.')});document.getElementById('hikariLearningClear')?.addEventListener('click',()=>{if(window.confirm('Очистить только учебный профиль Хикари для текущего аккаунта на этом устройстве? Игровой прогресс и сохранения не затрагиваются.'))clear()});track();render()}
 window.addEventListener('bc-view-changed',()=>track());
 document.addEventListener('click',event=>{if(event.target?.closest?.('#hikari-dialogue,[data-hikari-private]'))return;if(typeof window.setTimeout==='function')window.setTimeout(()=>track(),140)},true);window.addEventListener('bc:auth-state',changeAccount);window.addEventListener('bc:auth-identity',changeAccount);window.addEventListener('focus',()=>{changeAccount();track()});
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
 window.HikariLearning=Object.freeze({handleRequest,track,markComplete,progress,summary,recommendation,getContext,clear});
})();