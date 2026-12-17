(()=>{'use strict';
if(window.__BC_WINTER_COLLECTION_UI__)return;window.__BC_WINTER_COLLECTION_UI__=true;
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
const button=document.createElement('button');button.type='button';button.className='bc-ny-collection-button';button.textContent='📦 КОЛЛЕКЦИЯ 0/10';root.appendChild(button);
let panel=null,refreshTimer=null;
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
function timeLabel(value){const d=new Date(value);return d.toLocaleString('ru-RU',{timeZone:'UTC',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})+' UTC'}
function render(data){
 const owned=new Map((Array.isArray(data.boxes)?data.boxes:[]).map(x=>[x.code,x]));
 const count=Number(data.uniqueBoxes||owned.size);button.textContent='📦 КОЛЛЕКЦИЯ '+count+'/10';
 panel.replaceChildren();
 const card=el('section','bc-ny-card bc-ny-collection-card');
 card.append(el('small','', 'WINTER WONDER 2.1 · СЕРВЕРНОЕ ВРЕМЯ'));
 card.append(el('h3','','КОЛЛЕКЦИЯ 10 КОРОБОК'));
 const progress=el('div','bc-ny-collection-progress');progress.append(el('b','',count+' / 10 СОБРАНО'));
 const bar=el('i');const fill=el('span');fill.style.width=(Math.max(0,Math.min(10,count))*10)+'%';bar.append(fill);progress.append(bar);card.append(progress);
 const grid=el('div','bc-ny-box-grid');
 boxes.forEach(([code,icon,name])=>{const got=owned.has(code),tile=el('div','bc-ny-box-tile'+(got?' is-owned':''));tile.append(el('span','',got?icon:'🔒'));tile.append(el('b','',name));tile.append(el('small','',got?'НАЙДЕНА':'ЕЩЁ НЕ НАЙДЕНА'));grid.append(tile)});
 card.append(grid);
 card.append(el('h4','bc-ny-schedule-title','РАСПИСАНИЕ ПРАЗДНИЧНЫХ СОБЫТИЙ'));
 card.append(el('p','bc-ny-schedule-note','Время подтверждается сервером и показано в UTC.'));
 const events=Array.isArray(data.events)?data.events:[];
 const eventList=el('div','bc-ny-event-list');
 events.slice(0,8).forEach(event=>{const item=el('div','bc-ny-event-item'+(event.active?' is-active':''));const left=el('div');left.append(el('b','',event.title||event.code));left.append(el('small','',timeLabel(event.startsAt)+' — '+timeLabel(event.endsAt)));item.append(left,itemStatus(event));eventList.append(item)});
 if(!events.length)eventList.append(el('p','','Расписание пока недоступно.'));
 card.append(eventList);
 const footer=el('div','bc-ny-collection-footer');footer.append(el('small','', 'СЕРВЕР: '+timeLabel(data.serverTime||Date.now())));
 const reload=el('button','bc-ny-collection-refresh','ОБНОВИТЬ');reload.addEventListener('click',load);
 const close=el('button','bc-ny-collection-close','ЗАКРЫТЬ');close.addEventListener('click',()=>{panel.remove();panel=null;if(refreshTimer)clearInterval(refreshTimer);refreshTimer=null});
 footer.append(reload,close);card.append(footer);panel.append(card);
}
function itemStatus(event){return el('strong','bc-ny-event-state',event.active?'ИДЁТ СЕЙЧАС':'ПО РАСПИСАНИЮ')}
async function load(){
 if(!window.BloodChaosWinterCollectionAPI){button.textContent='СЕРВЕР НЕДОСТУПЕН';return}
 button.disabled=true;
 try{const result=await window.BloodChaosWinterCollectionAPI.action('load');if(result?.error)throw result.error;if(!result?.data)throw new Error('empty');if(!panel){panel=el('div','bc-ny-modal');root.append(panel)}render(result.data);if(!refreshTimer)refreshTimer=setInterval(async()=>{if(panel)await load()},60_000)}
 catch(error){if(!panel){panel=el('div','bc-ny-modal');root.append(panel)}panel.replaceChildren();const card=el('div','bc-ny-card bc-ny-collection-card');card.append(el('h3','','КОЛЛЕКЦИЯ ВРЕМЕННО НЕДОСТУПНА'),el('p','','Войди в аккаунт и проверь подключение к серверу.' ));const close=el('button','bc-ny-collection-close','ЗАКРЫТЬ');close.addEventListener('click',()=>{panel.remove();panel=null});card.append(close);panel.append(card)}
 finally{button.disabled=false}
}
button.addEventListener('click',load);
})();