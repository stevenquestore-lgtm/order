(()=>{'use strict';
if(window.__BC_COIN_STORE__)return;window.__BC_COIN_STORE__=true;
const $=id=>document.getElementById(id);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uuid=()=>window.crypto?.randomUUID?.()||'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=Math.random()*16|0;return(c==='x'?r:(r&3|8)).toString(16)});
let state=null,busy=false,toastTimer=null,casesState=null,caseBusy=false,loadedUserId=null,extrasLoadedUserId=null,loadPromise=null,loadGeneration=0;
const money=n=>new Intl.NumberFormat('ru-RU').format(Math.max(0,Number(n)||0));
const ACTION_TIMEOUT_MS=15000;
let catalogFilter='all',catalogQuery='',catalogSort='featured';
const pendingRequestIds=new Map();
function actionWithTimeout(run,label){
 return new Promise((resolve,reject)=>{
  let settled=false;
  const timer=setTimeout(()=>{if(!settled){settled=true;reject(new Error(label+' · сервер не ответил за 15 секунд. Повтори действие — запрос будет безопасно повторён.'))}},ACTION_TIMEOUT_MS);
  Promise.resolve().then(run).then(value=>{if(!settled){settled=true;clearTimeout(timer);resolve(value)}},error=>{if(!settled){settled=true;clearTimeout(timer);reject(error)}});
 });
}
function pendingRequest(actionKey){
 const uid=String(window.BloodChaosAuth?.userId||'unknown');
 const key='bc_coin_pending_v1:'+uid+':'+actionKey;
 let id=pendingRequestIds.get(key);
 try{id=localStorage.getItem(key)||id||null}catch(e){}
 if(!id){id=uuid();pendingRequestIds.set(key,id);try{localStorage.setItem(key,id)}catch(e){}}
 return {id,clear(){pendingRequestIds.delete(key);try{localStorage.removeItem(key)}catch(e){}}};
}

function toast(message,error=false){
 const node=$('bcCoinToast');if(!node)return;node.textContent=message;node.classList.toggle('is-error',!!error);node.classList.add('visible');
 clearTimeout(toastTimer);toastTimer=setTimeout(()=>node.classList.remove('visible'),3200);
}
function setHeaderBalance(value){
 const node=$('bcCoinHeaderValue');if(node)node.textContent=state?money(value):'—';
 const header=$('bcCoinHeader');if(header)header.classList.toggle('is-ready',!!state);
}
window.BloodChaosCoinSnapshot=()=>state?{balance:Number(state.balance)||0,earned:Number(state.earned)||0,spent:Number(state.spent)||0,dailyEarned:Number(state.dailyEarned)||0,dailySessions:Number(state.dailySessions)||0,dailyMissionClaimed:!!state.dailyMissionClaimed,equippedFrame:state.equippedFrame||null}:null;
function publishCoinSnapshot(){window.dispatchEvent(new Event('bc:coin-snapshot-updated'))}

function coinArt(item){return ({
 anime_gold:{emoji:'👸🏻',image:'assets/bcoin/anime-gold.svg',ribbon:'GOLD EDITION',rarity:'ЛЕГЕНДАРНАЯ',number:'01',style:'gold-art'},
 winter_frost_emblem:{emoji:'❄️',image:'assets/bcoin/frost-emblem.svg',ribbon:'FROST SERIES',rarity:'РЕДКАЯ',number:'02',style:'frost-art'},
 commander_gold_frame:{emoji:'🏅',image:'assets/bcoin/commander-frame.svg',ribbon:'COMMANDER EDITION',rarity:'ЭПИЧЕСКАЯ',number:'03',style:'frame-art'},
 commander_frost_frame:{emoji:'❄️',image:'',ribbon:'FROST FRAME',rarity:'ЭПИЧЕСКАЯ',number:'05',style:'frost-frame-art'},
 commander_ember_frame:{emoji:'🔥',image:'',ribbon:'EMBER FRAME',rarity:'ЛЕГЕНДАРНАЯ',number:'06',style:'ember-frame-art'},
 commander_void_frame:{emoji:'🌌',image:'',ribbon:'VOID FRAME',rarity:'ЛЕГЕНДАРНАЯ',number:'07',style:'void-frame-art'},
 winter_snow_globe:{emoji:'🎄',image:'assets/bcoin/snow-globe.svg',ribbon:'WINTER 2027',rarity:'РЕДКАЯ',number:'04',style:'winter-art'},
 commander_crimson_frame:{emoji:'♜',image:'assets/bcoin/crimson-frame.svg',ribbon:'CRIMSON ORDER',rarity:'ЭПИЧЕСКАЯ',number:'08',style:'crimson-frame-art'},
 commander_aurora_frame:{emoji:'✧',image:'assets/bcoin/aurora-frame.svg',ribbon:'AURORA SERIES',rarity:'ЛЕГЕНДАРНАЯ',number:'09',style:'aurora-frame-art'},
 commander_royal_frame:{emoji:'♛',image:'assets/bcoin/royal-frame.svg',ribbon:'ROYAL COMMAND',rarity:'ЛЕГЕНДАРНАЯ',number:'10',style:'royal-frame-art'},
 hikari_rose_portrait:{emoji:'🌹',image:'assets/bcoin/hikari-rose.svg',ribbon:'HIKARI · ROSE',rarity:'ЛЕГЕНДАРНАЯ',number:'11',style:'rose-art'},
 hikari_night_portrait:{emoji:'🌙',image:'assets/bcoin/hikari-night.svg',ribbon:'HIKARI · NIGHT',rarity:'ЭПИЧЕСКАЯ',number:'12',style:'night-art'},
 emblem_dragon:{emoji:'🐉',image:'assets/bcoin/emblem-dragon.svg',ribbon:'DRAGON CREST',rarity:'ЭПИЧЕСКАЯ',number:'13',style:'dragon-art'},
 emblem_phoenix:{emoji:'🔥',image:'assets/bcoin/emblem-phoenix.svg',ribbon:'PHOENIX ORDER',rarity:'ЛЕГЕНДАРНАЯ',number:'14',style:'phoenix-art'},
 emblem_raven:{emoji:'🐦‍⬛',image:'assets/bcoin/emblem-raven.svg',ribbon:'RAVEN WATCH',rarity:'РЕДКАЯ',number:'15',style:'raven-art'}
})[item.id]||{emoji:'✦',image:'',ribbon:'COLLECTIBLE',rarity:'КОЛЛЕКЦИОННАЯ',number:'—',style:'default-art'}}
function coinCategoryLabel(category){return ({profile:'РАМКИ ПРОФИЛЯ',characters:'ОБРАЗЫ HIKARI',holiday:'ЗИМНЯЯ СЕРИЯ',collectible:'ЭМБЛЕМЫ'})[category]||'КОЛЛЕКЦИЯ'}
function rarityLabel(r){return r==='legendary'?'ЛЕГЕНДАРНАЯ':r==='epic'?'ЭПИЧЕСКАЯ':'РЕДКАЯ'}
function caseEmoji(id){return id==='mythic'?'💠':id==='elite'?'🧊':'🎁'}
function paintCases(data){
 casesState=data||null;
 const host=$('bcCoinCases');if(!host||!data)return;
 const items=Array.isArray(data.cases)?data.cases:[];
 host.innerHTML=items.map(c=>{
  const odds=Array.isArray(c.odds)?c.odds:[];
  const oddsHtml=odds.map(o=>'<div><span>'+esc(o.title)+'</span><b>'+Number(o.chance||0)+'%</b></div>').join('');
  return '<article class="bc-case-card" data-case="'+esc(c.id)+'"><div class="bc-case-art">'+caseEmoji(c.id)+'</div><h3>'+esc(c.title)+'</h3><p>'+esc(c.subtitle)+'</p><strong class="bc-case-price">◈ '+money(c.cost)+' BC</strong><div class="bc-case-odds">'+oddsHtml+'</div><button type="button" class="bc-case-open" data-case-open="'+esc(c.id)+'" '+(caseBusy||busy||Number(data.balance)<Number(c.cost)?'disabled':'')+'>'+(Number(data.balance)<Number(c.cost)?'НЕ ХВАТАЕТ BC':'ОТКРЫТЬ КЕЙС')+'</button></article>';
 }).join('')||'<div class="bc-coin-empty">Кейсы скоро появятся.</div>';
 const history=$('bcCoinCaseHistory'),rows=Array.isArray(data.history)?data.history:[];
 if(history)history.innerHTML=rows.length?rows.map(row=>{
  const duplicate=!!row.duplicate;
  const title=(items.find(c=>c.id===row.caseId)?.title)||'КЕЙС';
  return '<div class="bc-case-history-row"><span>'+caseEmoji(row.caseId)+'</span><div><b>'+escapeCaseRarity(row.rarity)+' · '+esc(row.itemId)+'</b><small>'+esc(title)+' · '+(duplicate?'ДУБЛИКАТ → +'+money(row.compensation)+' BC':'ПРЕДМЕТ ДОБАВЛЕН В КОЛЛЕКЦИЮ')+'</small></div><strong>'+ (duplicate?'+'+money(row.compensation)+' BC':'ПОЛУЧЕНО')+'</strong></div>';
 }).join(''):'<div class="bc-coin-empty">Пока нет открытых кейсов.</div>';
}
function escapeCaseRarity(r){return rarityLabel(r)}
function showCaseResult(result){
 const rarity=String(result.rarity||'rare'),duplicate=!!result.duplicate;
 const overlay=document.createElement('div');overlay.className='bc-case-result';
 overlay.innerHTML='<div class="bc-case-result-card '+esc(rarity)+'"><small>'+(duplicate?'ПОВТОРНАЯ НАГРАДА':'НОВАЯ НАГРАДА')+' · '+esc(rarityLabel(rarity))+'</small><strong>'+ (rarity==='legendary'?'👑':rarity==='epic'?'🏅':'❄️') +'</strong><h3>'+esc(result.title||result.itemId||'НАГРАДА')+'</h3><p>'+(duplicate?'Предмет уже был в коллекции. Сервер автоматически вернул <b>+'+money(result.compensation)+' BC</b>.':'Награда добавлена в твою коллекцию.')+'</p><button type="button">ОТЛИЧНО</button></div>';
 document.body.appendChild(overlay);overlay.addEventListener('click',e=>{if(e.target===overlay||e.target.closest('button'))overlay.remove()});
}
async function openCase(id,button){
 if(caseBusy||busy||!state||!id||!button)return;
 const item=(casesState?.cases||[]).find(c=>c.id===id);if(!item)return;
 if(Number(state.balance)<Number(item.cost)){toast('Недостаточно BCoin для этого кейса.',true);return}
 caseBusy=true;button.disabled=true;
 const card=button.closest('.bc-case-card');card?.classList.add('is-opening');button.textContent='ОТКРЫВАЕМ…';
 try{
  const request=pendingRequest('case:'+id);
  const result=await actionWithTimeout(()=>window.BloodChaosCoinCasesAPI.action('open',id,request.id),'Открытие кейса');
  if(result?.error)throw result.error;
  if(!result?.data?.opened)throw new Error('Сервер не подтвердил открытие кейса.');
  request.clear();
  await new Promise(resolve=>setTimeout(resolve,950));
  showCaseResult(result.data);
  toast(result.data.duplicate?'Дубликат обменян на BCoin.':'Новая награда добавлена в коллекцию!');
  await load(true);
 }catch(error){toast(error?.message||'Не удалось открыть кейс.',true)}
 finally{caseBusy=false;card?.classList.remove('is-opening');if(casesState)paintCases(casesState)}
}

function renderLocked(){
 state=null;setHeaderBalance(0);publishCoinSnapshot();
 const balance=$('bcCoinBalance');if(balance)balance.textContent='—';
 $('bcCoinDashboard')?.classList.add('hidden');
 $('bcCoinError')?.classList.add('hidden');
 $('bcCoinLogin')?.classList.remove('hidden');
}
function render(){
 if(!state){renderLocked();return}
 $('bcCoinLogin')?.classList.add('hidden');$('bcCoinError')?.classList.add('hidden');$('bcCoinDashboard')?.classList.remove('hidden');
 const balance=Number(state.balance)||0;
 $('bcCoinBalance').textContent=money(balance);setHeaderBalance(balance);
 const commanderAvatar=$('commanderAvatar');if(commanderAvatar){['bc-frame-gold','bc-frame-frost','bc-frame-ember','bc-frame-void','bc-frame-crimson','bc-frame-aurora','bc-frame-royal'].forEach(name=>commanderAvatar.classList.remove(name));const frameClass=({'commander_gold_frame':'bc-frame-gold','commander_frost_frame':'bc-frame-frost','commander_ember_frame':'bc-frame-ember','commander_void_frame':'bc-frame-void','commander_crimson_frame':'bc-frame-crimson','commander_aurora_frame':'bc-frame-aurora','commander_royal_frame':'bc-frame-royal'})[state.equippedFrame];if(frameClass)commanderAvatar.classList.add(frameClass)}
 const frameStatus=$('commanderFrameStatus');if(frameStatus){const labels=({'commander_gold_frame':'GOLD FRAME','commander_frost_frame':'FROST FRAME','commander_ember_frame':'EMBER FRAME','commander_void_frame':'VOID FRAME','commander_crimson_frame':'CRIMSON ORDER','commander_aurora_frame':'AURORA SERIES','commander_royal_frame':'ROYAL COMMAND'});frameStatus.textContent=labels[state.equippedFrame]?labels[state.equippedFrame]+' · НАДЕТА':'РАМКА НЕ УСТАНОВЛЕНА'}
 const daily=$('bcCoinDaily');if(daily){daily.disabled=!!state.dailyClaimed||busy;daily.textContent=state.dailyClaimed?'✓ СЕГОДНЯ УЖЕ ПОЛУЧЕНО':'+5 BC · ЗАБРАТЬ';}
 $('bcCoinDailyStatus').textContent=state.dailyClaimed?'Ежедневный бонус уже забран. Возвращайся завтра.':'Забери ежедневные +5 BCoin. Бонус доступен один раз в день.';
 const sessions=Math.min(3,Number(state.dailySessions)||0),missionDone=!!state.dailyMissionClaimed;
 const missionCount=$('bcCoinMissionCount'),missionBar=$('bcCoinMissionBar'),missionStatus=$('bcCoinMissionStatus');
 if(missionCount)missionCount.textContent=(missionDone?3:sessions)+' / 3';
 if(missionBar)missionBar.style.width=(missionDone?100:Math.round(sessions/3*100))+'%';
 if(missionStatus)missionStatus.textContent=missionDone?'✓ ЗАДАНИЕ ВЫПОЛНЕНО · +15 BC ПОЛУЧЕНО':'Заверши 3 подтверждённые мини-игры и получи +15 BC.';
 $('bcCoinLifetimeEarned').textContent=money(state.earned);
 $('bcCoinLifetimeSpent').textContent=money(state.spent);
 $('bcCoinDailyEarned').textContent=money(state.dailyEarned);
 const owned=new Set(Array.isArray(state.inventory)?state.inventory:[]);
 const catalog=Array.isArray(state.catalog)?state.catalog:[];
 const query=String($('bcCoinSearch')?.value??catalogQuery).trim().toLocaleLowerCase('ru-RU');catalogQuery=query;
 let visibleCatalog=catalog.filter(item=>{
  const ownedItem=owned.has(item.id)||!!item.owned;
  if(['profile','characters','holiday','collectible'].includes(catalogFilter)&&item.category!==catalogFilter)return false;
  if(catalogFilter==='owned'&&!ownedItem)return false;
  if(catalogFilter==='available'&&ownedItem)return false;
  return !query||(String(item.title||'')+' '+String(item.description||'')).toLocaleLowerCase('ru-RU').includes(query);
 });
 if(catalogSort==='featured'){const rarity={legendary:3,epic:2,rare:1};visibleCatalog.sort((a,b)=>(rarity[b.rarity]||0)-(rarity[a.rarity]||0)||(Number(a.price)||0)-(Number(b.price)||0));}
 if(catalogSort==='price-low')visibleCatalog.sort((a,b)=>(Number(a.price)||0)-(Number(b.price)||0));
 if(catalogSort==='price-high')visibleCatalog.sort((a,b)=>(Number(b.price)||0)-(Number(a.price)||0));
 document.querySelectorAll('[data-coin-filter]').forEach(button=>{const active=button.dataset.coinFilter===catalogFilter;button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active))});
 $('bcCoinCatalog').innerHTML=visibleCatalog.length?visibleCatalog.map(item=>{
  const has=owned.has(item.id)||item.owned,price=Number(item.price)||0;
  const art=coinArt(item),isGold=item.rarity==='legendary';
  const progress=Math.min(100,Math.round(balance/Math.max(1,price)*100)),missing=Math.max(0,price-balance);
  return '<article class="bc-coin-item '+(isGold?'is-gold':'')+'">'+
   '<div class="bc-coin-item-art '+art.style+'"><span class="bc-coin-art-spark">✦</span>'+(art.image?'<img class="bc-coin-art-image" src="'+art.image+'" alt="'+esc(item.title)+'">':'<span class="bc-coin-art-main">'+art.emoji+'</span>')+'<span class="bc-coin-art-ribbon">'+art.ribbon+'</span></div>'+
   '<div class="bc-coin-item-copy"><div class="bc-coin-item-meta"><span>'+coinCategoryLabel(item.category)+' · '+art.rarity+'</span><b>'+art.number+'</b></div><h3>'+esc(item.title)+'</h3><p>'+esc(item.description)+'</p><div class="bc-coin-progress"><i style="width:'+progress+'%"></i></div><small class="bc-coin-progress-label">'+(has?'НАГРАДА УЖЕ ТВОЯ':missing?'ЕЩЁ '+money(missing)+' BC ДО НАГРАДЫ':'БАЛАНС ДОСТАТОЧЕН')+'</small><div class="bc-coin-item-buy"><strong>◈ '+money(price)+' BC</strong><button type="button" data-buy="'+esc(item.id)+'" '+(has||busy||missing>0?'disabled':'')+'>'+(has?'✓ В КОЛЛЕКЦИИ':missing?'НЕ ХВАТАЕТ BC':'ПОЛУЧИТЬ')+'</button></div></div></article>';
 }).join(''):'<div class="bc-coin-empty">'+(query?'По запросу ничего не найдено. Измени поиск или фильтр.':'В этой категории пока нет наград.')+'</div>';
 document.querySelectorAll('[data-buy]').forEach(button=>button.addEventListener('click',()=>{const item=catalog.find(x=>x.id===button.dataset.buy);if(item&&!item.owned&&!owned.has(item.id))confirmPurchase(item)}));
 const collection=$('bcCoinCollection');
 const ownedItems=catalog.filter(item=>owned.has(item.id)||item.owned);
 if(collection)collection.innerHTML=ownedItems.length?ownedItems.map(item=>{
  const art=coinArt(item);
  const isFrame=item.category==='profile';const isEquipped=state.equippedFrame===item.id;const frameAction=isFrame?'<button type="button" class="bc-coin-equip-button" '+(isEquipped?'data-unequip-frame':'data-equip-frame="'+esc(item.id)+'"')+' '+(busy?'disabled':'')+'>'+(isEquipped?'СНЯТЬ РАМКУ':'НАДЕТЬ РАМКУ')+'</button>':'';
  return '<article class="bc-coin-owned"><div class="bc-coin-owned-art '+art.style+'">'+(art.image?'<img src="'+art.image+'" alt="'+esc(item.title)+'">':'<span>'+art.emoji+'</span>')+'<small>'+art.ribbon+'</small></div><div class="bc-coin-owned-copy"><small>'+art.rarity+' · ПОЛУЧЕНО</small><b>'+esc(item.title)+'</b><p>'+esc(item.description)+'</p><span>✓ ЕСТЬ В ТВОЕЙ КОЛЛЕКЦИИ</span>'+frameAction+'</div></article>';
 }).join(''):'<div class="bc-coin-empty">Пока пусто. Купи первую награду на витрине — она появится здесь автоматически.</div>';
 document.querySelectorAll('[data-equip-frame]').forEach(button=>button.addEventListener('click',()=>setEquipment('equip',button.getAttribute('data-equip-frame'))));
 document.querySelectorAll('[data-unequip-frame]').forEach(button=>button.addEventListener('click',()=>setEquipment('unequip')));

 const ledger=Array.isArray(state.ledger)?state.ledger:[];
 $('bcCoinLedger').innerHTML=ledger.length?ledger.map(row=>{
  const positive=Number(row.amount)>0;
  const date=row.createdAt?new Date(row.createdAt).toLocaleString('ru-RU',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'';
  return '<div class="bc-coin-ledger-row"><span class="bc-coin-ledger-icon '+(positive?'plus':'minus')+'">'+(positive?'+':'−')+'</span><div><b>'+esc(row.description||row.source||'Операция BCoin')+'</b><small>'+esc(date)+'</small></div><strong class="'+(positive?'plus':'minus')+'">'+(positive?'+':'')+money(row.amount)+' BC</strong></div>';
 }).join(''):'<div class="bc-coin-empty">История операций появится после первого начисления.</div>';
 publishCoinSnapshot();
}
async function setEquipment(action,itemId=null){
 if(busy||!state)return;busy=true;render();
 try{
  const result=await window.BloodChaosEquipmentAPI.action(action,action==='equip'?itemId:null);
  if(result?.error)throw result.error;
  state.equippedFrame=result?.data?.equipped_frame||null;
  toast(action==='equip'?'Новая рамка установлена на профиль!':'Рамка снята с профиля.');
  render();
  window.dispatchEvent(new CustomEvent('bc:profile-equipment-updated',{detail:{frame:state.equippedFrame}}));
 }catch(error){toast(error?.message||'Не удалось изменить экипировку.',true)}
 finally{busy=false;if(state)render();if(casesState)paintCases(casesState)}
}
function isCoinPageActive(){const page=$('bcoins');return !!page&&!page.classList.contains('hidden')}
async function load(force=false,includeExtras=isCoinPageActive()){
 const api=window.BloodChaosCoinAPI;
 const uid=window.BloodChaosAuth?.userId;
 if(!window.BloodChaosAuth?.isAuthenticated||!uid||!api){renderLocked();return false}
 if(loadPromise){
  const pending=loadPromise;
  const result=await pending;
  if(!result)return false;
  if(force||(includeExtras&&extrasLoadedUserId!==uid)){
   if(loadPromise===pending){loadPromise=null;busy=false}
   return load(force,includeExtras);
  }
  return true;
 }
 const needsCore=force||loadedUserId!==uid||!state;
 if(!needsCore&&(!includeExtras||extrasLoadedUserId===uid))return true;
 if(busy)return false;
 const generation=++loadGeneration;
 busy=true;
 const task=(async()=>{
  try{
   let nextState=state;
   if(needsCore){
    const result=await actionWithTimeout(()=>api.action('load',{},null),'Загрузка BCoin');
    if(!window.BloodChaosAuth?.isAuthenticated||window.BloodChaosAuth.userId!==uid||generation!==loadGeneration)return false;
    if(result?.error)throw result.error;
    nextState=result?.data?.state||null;
    if(!nextState)throw new Error('Сервер не вернул баланс BCoin.');
    state=nextState;loadedUserId=uid;
    render();
   }
   if(includeExtras){
    const [caseResult,equipment]=await Promise.all([
     actionWithTimeout(()=>window.BloodChaosCoinCasesAPI?.action('load')||Promise.resolve({data:null,error:{message:'Кейсы пока недоступны.'}}),'Загрузка кейсов').catch(error=>({data:null,error})),
     actionWithTimeout(()=>window.BloodChaosEquipmentAPI?.action('load')||Promise.resolve({data:null,error:{message:'Экипировка пока недоступна.'}}),'Загрузка экипировки').catch(error=>({data:null,error}))
    ]);
    if(!window.BloodChaosAuth?.isAuthenticated||window.BloodChaosAuth.userId!==uid||generation!==loadGeneration)return false;
    casesState=caseResult?.error?null:(caseResult?.data||null);
    if(!equipment?.error&&state)state.equippedFrame=equipment?.data?.equipped_frame||null;
    extrasLoadedUserId=caseResult?.error||equipment?.error?null:uid;
    if(casesState)paintCases(casesState);
   }
   if(state)render();
   return true;
  }catch(error){
   if(window.BloodChaosAuth?.userId!==uid||generation!==loadGeneration)return false;
   toast(error?.message||'Не удалось загрузить BCoin.',true);
   if(state){render()}else{$('bcCoinDashboard')?.classList.add('hidden');$('bcCoinLogin')?.classList.add('hidden');$('bcCoinError')?.classList.remove('hidden');const message=$('bcCoinErrorText');if(message)message.textContent=error?.message||'Проверь интернет и повтори попытку.'}
   return false;
  }
 })();
 loadPromise=task;
 try{return await task}finally{if(loadPromise===task){loadPromise=null;busy=false;if(state)render();if(casesState)paintCases(casesState)}}
}
async function claimDaily(){
 if(busy||!state||state.dailyClaimed)return;
 busy=true;render();
 try{
  const request=pendingRequest('daily:'+new Date().toISOString().slice(0,10));
  const result=await actionWithTimeout(()=>window.BloodChaosCoinAPI.action('daily_claim',{},request.id),'Ежедневная награда');
  if(result?.error)throw result.error;
  request.clear();
  toast(result?.data?.claimed?'Начислено +5 BCoin!':'Ежедневный бонус уже получен.');
  busy=false;
  await load(true);
 }catch(error){toast(error?.message||'Не удалось получить бонус.',true)}
 finally{busy=false;if(state)render()}
}
function confirmPurchase(item){
 const overlay=document.createElement('div');overlay.className='bc-coin-modal';
 overlay.innerHTML='<div class="bc-coin-modal-card"><span class="bc-coin-modal-icon">✦</span><small>ПОДТВЕРЖДЕНИЕ ПОКУПКИ</small><h3>'+esc(item.title)+'</h3><p>Потратить <b>◈ '+money(item.price)+' BC</b> на эту награду?</p><div><button type="button" class="bc-coin-cancel">ОТМЕНА</button><button type="button" class="bc-coin-confirm">ПОДТВЕРДИТЬ</button></div></div>';
 document.body.appendChild(overlay);
 const close=()=>overlay.remove();
 overlay.addEventListener('click',e=>{if(e.target===overlay)close()});
 overlay.querySelector('.bc-coin-cancel').addEventListener('click',close);
 overlay.querySelector('.bc-coin-confirm').addEventListener('click',async()=>{
  if(busy)return;busy=true;overlay.querySelector('.bc-coin-confirm').disabled=true;overlay.querySelector('.bc-coin-confirm').textContent='ПОКУПАЕМ…';
  try{
   const request=pendingRequest('purchase:'+item.id);
   const result=await actionWithTimeout(()=>window.BloodChaosCoinAPI.action('purchase',{item_id:item.id},request.id),'Покупка в витрине');
   if(result?.error)throw result.error;
   request.clear();
   close();toast('Награда добавлена в твою коллекцию!');
   busy=false;
   await load(true);
  }catch(error){overlay.querySelector('.bc-coin-confirm').disabled=false;overlay.querySelector('.bc-coin-confirm').textContent='ПОВТОРИТЬ';toast(error?.message||'Покупка не выполнена.',true)}
  finally{busy=false;if(state)render()}
 });
}
$('bcCoinGoOnline')?.addEventListener('click',()=>document.querySelector('[data-tab="online"]')?.click());
$('bcCoinRetry')?.addEventListener('click',()=>load(true));
$('bcCoinDaily')?.addEventListener('click',claimDaily);
$('bcCoinCases')?.addEventListener('click',event=>{const button=event.target.closest('[data-case-open]');if(button)openCase(button.getAttribute('data-case-open'),button)});
$('bcCoinSearch')?.addEventListener('input',event=>{catalogQuery=event.target.value;render()});
$('bcCoinFilters')?.addEventListener('click',event=>{const button=event.target.closest('[data-coin-filter]');if(!button)return;catalogFilter=button.dataset.coinFilter||'all';render()});
$('bcCoinSort')?.addEventListener('change',event=>{catalogSort=event.target.value||'featured';render()});
$('bcCoinHeader')?.addEventListener('click',()=>document.querySelector('[data-tab="bcoins"]')?.click());
window.addEventListener('bc:auth-state',e=>{
 if(e.detail?.authenticated){loadedUserId=null;extrasLoadedUserId=null;load(false,false)}
 else{loadGeneration++;loadedUserId=null;extrasLoadedUserId=null;loadPromise=null;busy=false;state=null;casesState=null;renderLocked()}
});
window.addEventListener('bc:coins-updated',()=>{if(isCoinPageActive())load(true,true);else load(true,false)});
window.addEventListener('bc-view-changed',()=>{if(isCoinPageActive())load(false,true)});
if(window.BloodChaosAuth?.isAuthenticated)load(false,isCoinPageActive());else renderLocked();
})();