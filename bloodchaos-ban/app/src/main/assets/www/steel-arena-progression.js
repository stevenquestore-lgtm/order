(()=>{'use strict';
const API=()=>window.parent?.BloodChaosSteelProgressionAPI;
const $=id=>document.getElementById(id);
const uid=()=>window.parent?.BloodChaosAuth?.userId||'unknown';
const requestId=()=>window.crypto?.randomUUID?.()||'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=Math.random()*16|0;return(c==='x'?r:(r&3|8)).toString(16)});
let state=null,busy=false;
const contracts=[
 {id:'first_deployment',icon:'◈'},
 {id:'steel_hunter',icon:'✦'},
 {id:'wavebreaker',icon:'⬡'},
 {id:'boss_breaker',icon:'♜'},
 {id:'veteran',icon:'◆'}
];
function status(message){const n=$('steelProgressionStatus');if(n)n.textContent=message}
function render(){
 const root=$('steelProgressionGrid');if(!root)return;
 root.replaceChildren();
 if(!state){root.textContent='ВОЙДИ В АККАУНТ, ЧТОБЫ ЗАГРУЗИТЬ ПРОГРЕСС';return}
 const summary=document.createElement('section');summary.className='steel-progression-summary';
 const rank=document.createElement('div'),rankLabel=document.createElement('small'),rankValue=document.createElement('b');
 rankLabel.textContent='ТЕКУЩИЙ РАНГ';rankValue.textContent=state.rank||'НОВИЧОК';rank.append(rankLabel,rankValue);
 const ops=document.createElement('div'),opsLabel=document.createElement('small'),opsValue=document.createElement('b');
 opsLabel.textContent='ПОДТВЕРЖДЁННЫЕ ОПЕРАЦИИ';opsValue.textContent=String(state.verified_runs||0);ops.append(opsLabel,opsValue);
 summary.append(rank,ops);root.append(summary);
 const daily=state.today||{};
 const strip=document.createElement('div');strip.className='steel-progression-today';
 for(const [label,value] of [['ВЫЛЕТЫ',daily.runs||0],['УНИЧТОЖЕНИЯ',daily.kills||0],['ЛУЧШАЯ ВОЛНА',daily.best_wave||0],['БОССЫ',daily.bosses||0]]){
  const cell=document.createElement('div'),small=document.createElement('small'),b=document.createElement('b');small.textContent=label;b.textContent=String(value);cell.append(small,b);strip.append(cell)
 }
 root.append(strip);
 const heading=document.createElement('div');heading.className='steel-progression-heading';heading.textContent='ЕЖЕДНЕВНЫЕ КОНТРАКТЫ';root.append(heading);
 for(const item of state.contracts||[]){
  const card=document.createElement('article');card.className='steel-contract-card';
  const top=document.createElement('div'),name=document.createElement('b'),reward=document.createElement('strong');
  name.textContent=item.title;reward.textContent='+'+item.reward+' BC';top.append(name,reward);
  const desc=document.createElement('p');desc.textContent=item.description;
  const progress=document.createElement('div');progress.className='steel-contract-progress';
  const bar=document.createElement('span');bar.style.width=(Math.max(0,Math.min(100,Number(item.progress)/Math.max(1,Number(item.target))*100)))+'%';progress.append(bar);
  const count=document.createElement('small');count.textContent=Math.min(item.target,item.progress)+' / '+item.target;
  const button=document.createElement('button');button.type='button';
  button.disabled=busy||item.claimed||Number(item.progress)<Number(item.target);
  button.textContent=item.claimed?'ПОЛУЧЕНО':Number(item.progress)>=Number(item.target)?'ЗАБРАТЬ НАГРАДУ':'ВЫПОЛНИ УСЛОВИЕ';
  button.addEventListener('click',()=>claim(item.id));
  card.append(top,desc,progress,count,button);root.append(card)
 }
}
async function load(){
 if(busy)return;busy=true;status('СИНХРОНИЗАЦИЯ ПРОГРЕССА С СЕРВЕРОМ…');
 const api=API();if(!api?.action){state=null;busy=false;render();status('НЕТ СОЕДИНЕНИЯ С СЕРВЕРОМ ПРОГРЕССА');return}
 try{const result=await api.action('load',null,null);if(result?.error)throw new Error(result.error.message||'Не удалось загрузить прогресс');
 state=result?.data?.state||null;
 const wallet=$('garageCredits');if(wallet&&Number.isFinite(Number(state?.balance)))wallet.textContent=String(state.balance);
 status('ПРОГРЕСС СОХРАНЁН · РАНГ '+(state?.rank||'НОВИЧОК'));
 }catch(e){status(e?.message||'ОШИБКА ЗАГРУЗКИ ПРОГРЕССА')}finally{busy=false;render()}
}
async function claim(id){
 if(busy)return;busy=true;render();status('ПРОВЕРКА КОНТРАКТА И НАЧИСЛЕНИЕ BCOIN…');
 const key='bc_steel_contract_pending:'+uid()+':'+id;let req=null;
 try{req=localStorage.getItem(key)}catch(e){}
 if(!req){req=requestId();try{localStorage.setItem(key,req)}catch(e){}}
 try{
  const service=API();if(!service?.action)throw new Error('Сервер прогрессии недоступен. Войди в аккаунт и повтори попытку.');
  const result=await service.action('claim',id,req);
  if(result?.error)throw new Error(result.error.message||'Сервер не подтвердил контракт');
  try{localStorage.removeItem(key)}catch(e){}
  const reward=Math.max(0,Number(result?.data?.reward_bc)||0);
  if(Number.isFinite(Number(result?.data?.state?.balance))){const wallet=$('garageCredits');if(wallet)wallet.textContent=String(result.data.state.balance)}
  status('КОНТРАКТ ВЫПОЛНЕН · +'+reward+' BCOIN');
  try{window.parent.postMessage({type:'bc-steel-wallet-updated',rewardBC:reward},'*')}catch(e){}
  busy=false;await load();return;
 }catch(e){status(e?.message||'КОНТРАКТ НЕ ПОЛУЧЕН · ПОВТОРИ ПОЗЖЕ')}
 busy=false;render()
}
function open(){if($('steelProgressionGrid'))load()}
document.addEventListener('click',e=>{if(e.target.closest('[data-sa-tab="progression"]'))open()});
const refreshIfVisible=()=>{if($('steelProgressionGrid')&&!$('saPanelProgression')?.hidden)load()};
window.addEventListener('bc-steel-wallet-updated',refreshIfVisible);
window.addEventListener('message',event=>{if(event.data?.type==='bc-steel-wallet-updated')refreshIfVisible()});
window.BCSteelProgression={load,open};
})();
