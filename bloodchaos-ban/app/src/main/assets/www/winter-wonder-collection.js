(()=>{'use strict';
if(window.__BC_WINTER_COLLECTION_UI__)return;window.__BC_WINTER_COLLECTION_UI__=true;

/* BLOODCHAOS MOBILE UI FIX · collection controls and centered Hikari reply */
(()=>{
 const cssText = `
 @media(max-width:700px){
  .bc-ny-album-button{
   position:relative!important;right:auto!important;bottom:auto!important;
   max-width:calc(100vw - 24px);
   white-space:nowrap;
   font-size:clamp(10px,2.7vw,12px);
   padding:9px 12px;
  }
  .bc-ny-collection-button{
   position:relative!important;right:auto!important;bottom:auto!important;
   max-width:calc(100vw - 24px);
   white-space:nowrap;
   font-size:clamp(10px,2.7vw,12px);
   padding:9px 12px;
  }
 }
 #bcWinterTools{
  display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:10px;
  width:calc(100% - 24px);max-width:760px;margin:12px auto 18px;padding:10px;
  border:1px solid #6d849455;border-radius:16px;
  background:linear-gradient(120deg,#101d2aee,#171326ee);box-shadow:0 8px 24px #0005;
 }
 #bcWinterTools .bc-ny-album-button,#bcWinterTools .bc-ny-collection-button{
  position:relative!important;inset:auto!important;z-index:1!important;flex:0 1 auto;
  max-width:100%;margin:0;white-space:normal;text-align:center;
 }
 #petStageCard .hikari-reply-shell{
  display:flex;align-items:center;justify-content:center;gap:10px;
  width:100%;max-width:720px;margin:12px auto 10px;padding:0;box-sizing:border-box;
 }
 #petStageCard .hikari-reply-shell .pet-speech.hikari-ai-reply{
  position:relative!important;
  inset:auto!important;
  left:auto!important;
  right:auto!important;
  bottom:auto!important;
  transform:none!important;
  flex:0 1 620px;
  width:100%!important;
  min-width:0!important;
  max-width:620px!important;
  margin:0 auto;
  box-sizing:border-box;
  text-align:center!important;
  white-space:pre-wrap;
  overflow-wrap:anywhere;
  word-break:normal;
  line-height:1.48;
 }
 #petStageCard .hikari-stop-speaking{align-self:center;flex:0 0 56px}
 @media(max-width:520px){
  #petStageCard .hikari-reply-shell{gap:7px;margin:10px auto 8px;padding:0 1px}
  #petStageCard .hikari-reply-shell .pet-speech.hikari-ai-reply{
   font-size:14px;
   padding:10px 11px;
   max-height:32vh;
  }
 }
 `;
 const style=document.createElement('style');
 style.id='bc-mobile-ui-fix-20261217';
 style.textContent=cssText;
 document.head.appendChild(style);
})();

const boxes=[
 ['aurora','🌌','Коробка «Северное сияние»'],
 ['frost','💎','Коробка «Ледяной кристалл»'],
 ['santa','🎅','Коробка «Мешок Санты»'],
 ['snow_maiden','👑','Коробка «Снежная королева»'],
 ['golden','✨','Коробка «Золотой час»'],
 ['midnight','🌙','Коробка «Полночь»'],
 ['candy','🍬','Коробка «Мятный сюрприз»'],
 ['reindeer','🦌','Коробка «Олений след»'],
 ['star','⭐','Коробка «Рождественская звезда»'],
 ['heart','❤️','Коробка «Сердце зимы»']
];
const root=document.createElement('div');root.id='bcWinterCollectionUI';document.body.appendChild(root);
const button=document.createElement('button');button.type='button';button.className='bc-ny-collection-button';button.textContent='📦 КОЛЛЕКЦИЯ 0/10';(document.getElementById('bcWinterTools')||root).appendChild(button);
let panel=null,refreshTimer=null,sceneOpen=false;
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
function timeLabel(value){const d=new Date(value);return d.toLocaleString('ru-RU',{timeZone:'UTC',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})+' UTC'}
function showSecretScene(state){
 if(sceneOpen||!state?.completed||state.sceneSeen)return;
 sceneOpen=true;
 const modal=el('div','bc-ny-modal bc-ny-secret-modal');
 const card=el('section','bc-ny-card bc-ny-secret-card');
 const lines=[
  {name:'ДЕД МОРОЗ',icon:'🎅',text:'Командир… десять коробок собраны. Ты прошёл весь зимний путь и не оставил ни одной тайны нераскрытой.'},
  {name:'СНЕГУРОЧКА',icon:'❄️👸',text:'Каждая находка хранила частичку нашего праздника. Теперь северное сияние зажжётся над BLOODCHAOS благодаря тебе.'},
  {name:'ТАЙНЫЙ КУРЬЕР',icon:'🧥🌙',text:'Я нёс последнюю коробку через метель. Внутри — знак доверия трёх хранителей. Награда уже у тебя: +500 BCoin. Сохрани это зимнее чудо.'}
 ];
 let index=0;
 function draw(){
  card.replaceChildren();
  card.append(el('small','','WINTER WONDER · СЕКРЕТНЫЙ ФИНАЛ'));
  card.append(el('div','bc-ny-secret-emblem',lines[index].icon));
  card.append(el('b','bc-ny-secret-speaker',lines[index].name));
  card.append(el('p','bc-ny-secret-line',lines[index].text));
  const progress=el('div','bc-ny-secret-progress');
  lines.forEach((line,i)=>progress.append(el('i',i<=index?'is-active':'')));
  card.append(progress);
  const next=el('button','bc-ny-secret-next',index===lines.length-1?'ЗАВЕРШИТЬ И ЗАБРАТЬ ПАМЯТЬ':'ДАЛЬШЕ');
  next.addEventListener('click',async()=>{
   if(index<lines.length-1){index++;draw();return}
   next.disabled=true;next.textContent='СОХРАНЯЕМ…';
   try{
    const result=await window.BloodChaosWinterCompletionAPI.action('scene_seen');
    if(result?.error)throw result.error;
    modal.remove();sceneOpen=false;
    if(panel)load();
   }catch(error){next.disabled=false;next.textContent='ПОВТОРИТЬ';console.warn('[WINTER WONDER] Scene acknowledgement failed',error)}
  });
  card.append(next);
 }
 draw();modal.append(card);root.append(modal);
}
function render(data){
 const owned=new Map((Array.isArray(data.boxes)?data.boxes:[]).map(x=>[x.code,x]));
 const count=Number(data.uniqueBoxes||owned.size);button.textContent='📦 КОЛЛЕКЦИЯ '+count+'/10';
 panel.replaceChildren();
 const card=el('section','bc-ny-card bc-ny-collection-card');
 card.append(el('small','', 'WINTER WONDER 2.2 · СЕРВЕРНОЕ ВРЕМЯ'));
 card.append(el('h3','','КОЛЛЕКЦИЯ 10 КОРОБОК'));
 const progress=el('div','bc-ny-collection-progress');progress.append(el('b','',count+' / 10 СОБРАНО'));
 const bar=el('i');const fill=el('span');fill.style.width=(Math.max(0,Math.min(10,count))*10)+'%';bar.append(fill);progress.append(bar);card.append(progress);
 const grid=el('div','bc-ny-box-grid');
 boxes.forEach(([code,icon,name])=>{const got=owned.has(code),tile=el('div','bc-ny-box-tile'+(got?' is-owned':''));tile.append(el('span','',got?icon:'🔒'));tile.append(el('b','',name));tile.append(el('small','',got?'НАЙДЕНА':'ЕЩЁ НЕ НАЙДЕНА'));grid.append(tile)});
 card.append(grid);
 if(data.completion?.completed){
  const complete=el('div','bc-ny-completion-banner');
  complete.append(el('b','','❄️ ПОЛНАЯ КОЛЛЕКЦИЯ ОТКРЫТА'));
  complete.append(el('span','','+500 BCoin · награда начислена сервером один раз'));
  complete.append(el('small','',data.completion.sceneSeen?'СЕКРЕТНАЯ СЦЕНА ПРОСМОТРЕНА':'СЕКРЕТНАЯ СЦЕНА ЖДЁТ ТЕБЯ'));
  card.append(complete);
 }
 card.append(el('h4','bc-ny-schedule-title','РАСПИСАНИЕ ПРАЗДНИЧНЫХ СОБЫТИЙ'));
 card.append(el('p','bc-ny-schedule-note','Время подтверждается сервером и показано в UTC.'));
 const events=Array.isArray(data.events)?data.events:[];
 const eventList=el('div','bc-ny-event-list');
 events.slice(0,8).forEach(event=>{const item=el('div','bc-ny-event-item'+(event.active?' is-active':''));const left=el('div');left.append(el('b','',event.title||event.code));left.append(el('small','',timeLabel(event.startsAt)+' — '+timeLabel(event.endsAt)+' · +'+Number(event.bonus||0)+' BCoin'));item.append(left,itemStatus(event));eventList.append(item)});
 if(!events.length)eventList.append(el('p','','Расписание пока недоступно.'));
 card.append(eventList);
 const footer=el('div','bc-ny-collection-footer');
 const reload=el('button','bc-ny-collection-refresh','ОБНОВИТЬ');reload.addEventListener('click',load);
 const close=el('button','bc-ny-collection-close','ЗАКРЫТЬ');close.addEventListener('click',()=>{panel.remove();panel=null;if(refreshTimer)clearInterval(refreshTimer);refreshTimer=null});
 footer.append(reload,close);card.append(footer);panel.append(card);
}
function renderGuestPreview(){
 if(refreshTimer){clearInterval(refreshTimer);refreshTimer=null}
 if(!panel){panel=el('div','bc-ny-modal');root.append(panel)}
 button.textContent='📦 КОЛЛЕКЦИЯ · ГОСТЬ';
 panel.replaceChildren();
 const card=el('section','bc-ny-card bc-ny-collection-card');
 card.append(el('small','','WINTER WONDER 2.2 · ГОСТЕВОЙ РЕЖИМ'));
 card.append(el('h3','','ЗИМНЯЯ КОЛЛЕКЦИЯ'));
 card.append(el('p','','Все праздничные активности, персонажи, подарки и музыка доступны без аккаунта.'));
 card.append(el('b','','10 КОРОБОК · ЛИЧНЫЙ ПРОГРЕСС СОХРАНЯЕТСЯ В АККАУНТЕ'));
 const grid=el('div','bc-ny-box-grid');
 boxes.forEach(([code,icon,name])=>{const tile=el('div','bc-ny-box-tile is-locked');tile.append(el('span','',icon));tile.append(el('b','',name));tile.append(el('small','','ПРОГРЕСС ПОСЛЕ ВХОДА'));grid.append(tile)});
 card.append(grid);
 card.append(el('p','','Зарегистрируйся или войди, чтобы привязать найденные коробки, историю подарков и награды к своему командиру.'));
 const register=el('button','bc-ny-collection-refresh','ЗАРЕГИСТРИРОВАТЬСЯ');
 register.addEventListener('click',()=>{panel?.remove();panel=null;window.BCOpenWinterAuthGate?.('collection')});
 const login=el('button','bc-ny-collection-refresh','УЖЕ ЕСТЬ АККАУНТ · ВОЙТИ');
 login.addEventListener('click',()=>{panel?.remove();panel=null;window.BCOpenWinterAuthGate?.('collection')});
 const close=el('button','bc-ny-collection-close','ЗАКРЫТЬ');
 close.addEventListener('click',()=>{panel?.remove();panel=null});
 card.append(register,login,close);panel.append(card);
}
function itemStatus(event){return el('strong','bc-ny-event-state',event.active?'ИДЁТ СЕЙЧАС':'ПО РАСПИСАНИЮ')}
async function completionState(){
 if(!window.BloodChaosAuth?.isAuthenticated||!window.BloodChaosAuth?.userId)return null;
 if(!window.BloodChaosWinterCompletionAPI)return null;
 const result=await window.BloodChaosWinterCompletionAPI.action('load');
 if(result?.error)throw result.error;
 return result?.data||null;
}
window.BloodChaosWinterCompletionRefresh=async()=>{
 try{const state=await completionState();if(state?.completed&&!state.sceneSeen)showSecretScene(state);return state}
 catch(error){console.warn('[WINTER WONDER] Completion state unavailable',error);return null}
};
async function load(){
 if(!window.BloodChaosAuth?.isAuthenticated||!window.BloodChaosAuth?.userId){renderGuestPreview();return}
 if(!window.BloodChaosWinterCollectionAPI){button.textContent='СЕРВЕР НЕДОСТУПЕН';return}
 button.disabled=true;
 try{
  const result=await window.BloodChaosWinterCollectionAPI.action('load');if(result?.error)throw result.error;if(!result?.data)throw new Error('empty');
  const data=result.data;data.completion=await completionState();
  if(!panel){panel=el('div','bc-ny-modal');root.append(panel)}
  render(data);
  if(data.completion?.completed&&!data.completion.sceneSeen)showSecretScene(data.completion);
  if(!refreshTimer)refreshTimer=setInterval(async()=>{if(panel)await load()},60_000)
 }catch(error){
  if(!window.BloodChaosAuth?.isAuthenticated||!window.BloodChaosAuth?.userId||/jwt|auth session|not authenticated|unauthori[sz]ed|invalid token/i.test(String(error?.message||error))){renderGuestPreview();return}
  if(!panel){panel=el('div','bc-ny-modal');root.append(panel)}
  panel.replaceChildren();const card=el('div','bc-ny-card bc-ny-collection-card');card.append(el('h3','','КОЛЛЕКЦИЯ ВРЕМЕННО НЕДОСТУПНА'),el('p','','Не удалось связаться с сервером. Твои награды и прогресс не изменены. Проверь соединение и попробуй ещё раз.'));
  const retry=el('button','bc-ny-collection-refresh','ПОВТОРИТЬ');retry.addEventListener('click',load);card.append(retry);
  const close=el('button','bc-ny-collection-close','ЗАКРЫТЬ');close.addEventListener('click',()=>{panel.remove();panel=null});card.append(close);panel.append(card)
 }finally{button.disabled=false}
}
button.addEventListener('click',load);
})();