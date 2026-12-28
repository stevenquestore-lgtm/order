(()=>{'use strict';
 const $=id=>document.getElementById(id);
 const open=$('treeRiddleOpen'),panel=$('treeRiddlePanel'),status=$('treeRiddleStatus'),content=$('treeRiddleContent'),count=$('treeRiddleCount'),question=$('treeRiddleQuestion'),options=$('treeRiddleOptions'),retry=$('treeRiddleRetry'),progress=$('treeRiddleProgress');
 if(!open||!panel||!status||!content||!count||!question||!options)return;
 let state=null,busy=false,pending=null;
 const api=()=>window.BloodChaosTreeRiddleAPI;
 function uuid(){try{return crypto.randomUUID()}catch(_){return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=Math.random()*16|0;return(c==='x'?r:(r&3|8)).toString(16)})}}
 function showStatus(text){status.textContent=text;status.hidden=false}
 function render(){
  const p=state?.progress||{total:10,answered:0,correct:0,rewarded:0};
  progress.textContent=p.answered+'/'+p.total+' решено · '+p.correct+' верно · '+p.rewarded+' BC получено';
  if(!state){content.hidden=true;retry.hidden=true;return}
  if(state.complete||!state.current){
   content.hidden=true;showStatus('✦ Все 10 загадок на сегодня пройдены. Ты получил '+p.rewarded+' BC из возможных 500. Возвращайся завтра!');
   retry.hidden=true;return;
  }
  const q=state.current;content.hidden=false;status.hidden=!status.textContent;
  count.textContent='ЗАГАДКА '+(p.answered+1)+' / '+p.total;
  question.textContent=q.prompt;
  options.replaceChildren();
  q.options.forEach(option=>{
   const button=document.createElement('button');button.type='button';button.textContent=option.text;button.disabled=busy||!!pending;
   button.addEventListener('click',()=>submit(q.id,option.id));options.appendChild(button);
  });
  retry.hidden=!pending;retry.disabled=busy;
 }
 async function load(){
  if(busy)return;busy=true;open.disabled=true;showStatus('ЗАГРУЖАЕМ ТВОИ ЗАГАДКИ…');
  try{
   const result=await api()?.action('load');
   if(!result||result.error||!result.data)throw result?.error||new Error('Сервис загадок временно недоступен.');
   state=result.data;pending=null;status.textContent='';render();
  }catch(error){showStatus(error?.message||'Не удалось загрузить загадки. Проверь интернет и повтори.')}
  finally{busy=false;open.disabled=false;render()}
 }
 async function sendPending(){
  if(busy||!pending)return;busy=true;open.disabled=true;retry.disabled=true;
  options.querySelectorAll('button').forEach(button=>button.disabled=true);
  showStatus('ПРОВЕРЯЕМ ОТВЕТ НА СЕРВЕРЕ…');
  try{
   const p=pending;
   const result=await api()?.action('answer',p.questionId,p.answerId,p.requestId);
   if(!result||result.error||!result.data)throw result?.error||new Error('Сервис не подтвердил ответ.');
   state=result.data;pending=null;
   if(result.data.already_answered)showStatus('Эта загадка уже была засчитана. Продолжаем.');
   else if(result.data.correct)showStatus('ВЕРНО! +'+(Number(result.data.reward_bc)||0)+' BC. Следующая загадка готова.');
   else showStatus('Пока неверно — ничего страшного. Переходим к следующей загадке!');
   if(Number(result.data.reward_bc)>0)window.dispatchEvent(new Event('bc:coins-updated'));
   render();
  }catch(error){
   showStatus((error?.message||'Не удалось подтвердить ответ.')+' Нажми «ПОВТОРИТЬ ОТВЕТ»: повтор уйдёт с тем же ID и не начислит награду дважды.');
   retry.hidden=false;options.querySelectorAll('button').forEach(button=>button.disabled=true);
  }finally{busy=false;open.disabled=false;retry.disabled=false}
 }
 function submit(questionId,answerId){
  if(busy)return;
  if(!pending)pending={questionId,answerId,requestId:uuid()};
  if(pending.questionId!==questionId||pending.answerId!==answerId)return;
  sendPending();
 }
 open.addEventListener('click',()=>{
  const expanded=open.getAttribute('aria-expanded')==='true';
  open.setAttribute('aria-expanded',String(!expanded));panel.hidden=expanded;
  open.textContent=expanded?'ОТКРЫТЬ':'СВЕРНУТЬ';
  if(!expanded&&!state)load();
 });
 retry?.addEventListener('click',sendPending);
})();
