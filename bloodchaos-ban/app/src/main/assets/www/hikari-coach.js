/* HIKARI 2.0 · session coach: read-only action and error awareness */
(()=>{'use strict';
 const MAX_ACTIONS=16,MAX_EVENTS=10;
 const actions=[],events=[];
 let steelDocument=null;
 const errorPattern=/(ошибк|не удалось|не получилось|отказано|недоступ|недостаточно|истек|тайм.?аут|timeout|failed|failure|denied|invalid|неверн|не совпад|прерван|ошибка сети|повторите попытку)/i;
 const successPattern=/(успешно|готово|завершен|завершена|подтвержден|сохранен|сохранена|верно|победа|операция завершена|сессия зарегистрирована)/i;
 const sensitivePattern=/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}|\b(?:\+?\d[\d\s().-]{7,}\d)\b/gi;
 const redact=value=>String(value||'').replace(sensitivePattern,'[скрыто]').replace(/\b[0-9a-f]{24,}\b/gi,'[идентификатор скрыт]').replace(/\s+/g,' ').trim().slice(0,220);
 const now=()=>Date.now();
 const section=()=>{try{return window.HikariGuide?.getCurrentSection?.()||'не определён'}catch(e){return 'не определён'}};
 const label=el=>{
  if(!el)return '';
  const raw=el.getAttribute?.('aria-label')||el.getAttribute?.('title')||el.innerText||el.textContent||el.value||el.id||el.name||'';
  return redact(raw).slice(0,90);
 };
 const visible=el=>{
  if(!el||el.hidden||el.disabled)return false;
  try{const s=getComputedStyle(el),r=el.getBoundingClientRect?.();return s.display!=='none'&&s.visibility!=='hidden'&&(!r||r.width>0||r.height>0)}catch(e){return true}
 };
 const remember=(list,item,max)=>{list.push(item);if(list.length>max)list.splice(0,list.length-max)};
 function recordAction(el){
  if(!el||!visible(el)||el.closest?.('#hikari-dialogue,[data-hikari-private]'))return;
  if(el.matches?.('input,textarea,select,[contenteditable="true"]'))return;
  const text=label(el);if(!text||text.length<2)return;
  remember(actions,{at:now(),section:section(),action:text},MAX_ACTIONS);
 }
 function recordMessage(node){
  if(!node||node.nodeType!==1||!visible(node))return;
  const id=String(node.id||'');
  const role=node.getAttribute?.('role')||'';
  const cls=String(node.className?.baseVal||node.className||'');
  const text=redact(node.innerText||node.textContent||'');
  if(!text||text.length<3)return;
  const gameState=/^(resultText|objectiveValue|objectiveHint|waveValue|waveTimerValue|hpValue|killsValue|radarThreat)$/i.test(id);
  const isKnownStatus=/(error|ошиб|status|статус|feedback|результат|alert)/i.test(id+' '+cls)||role==='alert'||role==='status'||gameState;
  if(!isKnownStatus)return;
  const failed=errorPattern.test(text),success=successPattern.test(text);
  if(!failed&&!success&&!gameState)return;
  const kind=failed?'error':success?'result':'progress';
  const key=kind+'|'+id+'|'+text;
  const last=events[events.length-1];
  if(last&&last.key===key&&now()-last.at<1500)return;
  remember(events,{at:now(),section:section(),kind,id:id||cls.slice(0,50),text,key},MAX_EVENTS);
 }
 function inspectMutation(target){
  if(!target)return;
  const el=target.nodeType===1?target:target.parentElement;
  if(!el)return;
  recordMessage(el);
  const parent=el.closest?.('[role="alert"],[role="status"],[id*="Error" i],[id*="Status" i],[class*="error" i],[class*="feedback" i]');
  if(parent)recordMessage(parent);
  if(el.querySelectorAll)el.querySelectorAll('[role="alert"],[role="status"],[id*="Error" i],[id*="Status" i],[class*="error" i],[class*="feedback" i],[id="resultText"],[id="objectiveValue"],[id="objectiveHint"],[id="waveValue"],[id="waveTimerValue"],[id="hpValue"],[id="killsValue"],[id="radarThreat"]').forEach(recordMessage);
 }
 function relative(at){const seconds=Math.max(0,Math.round((now()-at)/1000));return seconds<60?seconds+' сек. назад':Math.floor(seconds/60)+' мин. назад'}
 function getDiagnostics(){
  const recent=actions.slice(-8).map(x=>'• '+relative(x.at)+' · '+x.section+' · '+x.action);
  const latestErrors=events.filter(x=>x.kind==='error').slice(-4).map(x=>'• '+relative(x.at)+' · '+x.section+' · '+x.text);
  const outcomes=events.filter(x=>x.kind==='result').slice(-4).map(x=>'• '+relative(x.at)+' · '+x.section+' · '+x.text);
  const repeats=actions.slice(-8).reduce((n,x,i,a)=>n+(i>0&&x.action===a[i-1].action?1:0),0);
  return [
   'ПОСЛЕДНИЕ ДЕЙСТВИЯ В ЭТОМ СЕАНСЕ:',
   recent.length?recent.join('\n'):'Действия ещё не зафиксированы.',
   'ОШИБКИ И ПРЕДУПРЕЖДЕНИЯ:',
   latestErrors.length?latestErrors.join('\n'):'Я пока не обнаружила видимого сообщения об ошибке.',
   'ПОСЛЕДНИЕ РЕЗУЛЬТАТЫ И ПРОГРЕСС:',
   outcomes.length?outcomes.join('\n'):'Я пока не увидела подтверждённого результата.',
   repeats?'Похоже, одна и та же кнопка нажималась повторно. Сначала проверь статус операции; не повторяй покупку или получение награды вслепую.':''
  ].filter(Boolean).join('\n');
 }
 function getContext(){
  return 'НАБЛЮДЕНИЕ HIKARI ЗА ДЕЙСТВИЯМИ (только текущий сеанс, без сохранения на сервере):\n'+getDiagnostics()+
   '\nОГРАНИЧЕНИЯ НАБЛЮДЕНИЯ: фиксируются только подписи нажатых кнопок/ссылок и видимые статусы интерфейса. Вводимые тексты, пароли, поля форм, переписка и содержимое сохранений не записываются. Отсутствие события не доказывает, что действие не выполнялось.';
 }
 function explainLastError(){
  const error=events.filter(x=>x.kind==='error').slice(-1)[0];
  if(!error)return 'Я пока не поймала видимую ошибку в этом сеансе. Открой экран, где возникла проблема, и скажи точный текст сообщения или пришли скриншот. Я сопоставлю его с текущей миссией и последними действиями.';
  const prior=actions.filter(x=>x.at<=error.at).slice(-4);
  const repeated=prior.length>=2&&prior[prior.length-1].action===prior[prior.length-2].action;
  return 'Последняя обнаруженная ошибка ('+relative(error.at)+') в разделе «'+error.section+'»:\n«'+error.text+'»\n'+
   (prior.length?'Перед ней были действия:\n'+prior.map(x=>'• '+x.action).join('\n')+'\n':'')+
   (repeated?'Одна и та же кнопка нажималась повторно. Не повторяй операцию, пока не проверен её результат. ':'')+
   'Я могу объяснить вероятную причину по этому сообщению, но не буду выдавать предположение за факт. Если ошибка относится к серверной операции, сначала сверим видимый статус, баланс и историю.';
 }
 document.addEventListener('click',event=>{
  const el=event.target?.closest?.('button,a,[role="button"]');
  if(el)recordAction(el);
 },true);
 document.addEventListener('change',event=>{
  const el=event.target;
  if(!el||el.matches?.('input[type="password"],input[type="email"],input[type="text"],textarea,[contenteditable="true"]'))return;
  if(el.matches?.('select,input[type="checkbox"],input[type="radio"]'))recordAction(el);
 },true);
 if(typeof MutationObserver!=='undefined'&&document.body){
  const observer=new MutationObserver(records=>records.forEach(m=>inspectMutation(m.target)));
  observer.observe(document.body,{subtree:true,childList:true,characterData:true});
 }
 const steelFrame=document.getElementById?.('steelArenaFrame');
 function attachSteelFrame(){
  try{
   const doc=steelFrame?.contentDocument;if(!doc||doc===steelDocument)return;steelDocument=doc;
   doc.addEventListener('click',event=>{const el=event.target?.closest?.('button,a,[role="button"]');if(el)recordAction(el)},true);
   doc.addEventListener('change',event=>{const el=event.target;if(el?.matches?.('select,input[type="checkbox"],input[type="radio"]'))recordAction(el)},true);
   if(doc.body&&typeof MutationObserver!=='undefined'){const observer=new MutationObserver(records=>records.forEach(m=>inspectMutation(m.target)));observer.observe(doc.body,{subtree:true,childList:true,characterData:true})}
  }catch(e){}
 }
 if(steelFrame){steelFrame.addEventListener('load',attachSteelFrame);attachSteelFrame()}
 window.HikariCoach=Object.freeze({version:'1.0.0',getContext,getDiagnostics,explainLastError,recordActionForTest:recordAction});
})();