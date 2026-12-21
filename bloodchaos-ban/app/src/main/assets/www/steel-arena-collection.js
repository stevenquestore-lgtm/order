(()=>{'use strict';
const catalog=[
 {slot:'emblem',title:'БОЕВЫЕ ЭМБЛЕМЫ',items:[
  {id:'emblem_wolf',name:'СТАЛЬНОЙ ВОЛК',cost:450,icon:'狼',desc:'Эмблема разведывательного корпуса'},
  {id:'emblem_skull',name:'ЧЕРЕП',cost:550,icon:'☠',desc:'Знак ударного подразделения'},
  {id:'emblem_frost',name:'ЛЕДЯНАЯ ЗВЕЗДА',cost:600,icon:'✦',desc:'Зимний знак арктической операции'}
 ]},
 {slot:'trophy',title:'ТРОФЕИ БАШНИ',items:[
  {id:'trophy_pennant',name:'КОМАНДИРСКИЙ ФЛАГ',cost:700,icon:'⚑',desc:'Флаг на антенне танка'},
  {id:'trophy_snowglobe',name:'СНЕЖНЫЙ ШАР',cost:800,icon:'❄',desc:'Новогодний трофей на башне'},
  {id:'trophy_crystal',name:'КРИСТАЛЛЬНЫЙ ЗНАК',cost:900,icon:'◆',desc:'Редкий кристалл с холодным свечением'}
 ]},
 {slot:'trim',title:'ДЕКОР КОРПУСА',items:[
  {id:'trim_gold',name:'ЗОЛОТАЯ ОТДЕЛКА',cost:650,icon:'◆',desc:'Металлические золотые акценты'},
  {id:'trim_winter_lights',name:'ЗИМНЯЯ ГИРЛЯНДА',cost:850,icon:'✧',desc:'Цветные огни вдоль корпуса'},
  {id:'trim_crimson',name:'АЛЫЕ ПАНЕЛИ',cost:600,icon:'▰',desc:'Контрастные красные бронепанели'}
 ]}
];
let state={balance:0,owned:[],equipped:{}},busy=false,loaded=false;
const API=()=>window.parent?.BloodChaosSteelCosmeticAPI;
const uid=()=>window.parent?.BloodChaosAuth?.userId||'unknown';
const id=()=>window.crypto?.randomUUID?.()||'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=Math.random()*16|0;return(c==='x'?r:(r&3|8)).toString(16)});
const root=()=>document.getElementById('steelCosmeticGrid');
const status=message=>{const n=document.getElementById('steelCosmeticStatus');if(n)n.textContent=message};
function getEquipped(){return {...state.equipped}}
function render(){
 const wrap=root();if(!wrap)return;wrap.replaceChildren();
 const balance=document.getElementById('garageCredits');if(balance)balance.textContent=String(state.balance);
 if(!window.parent?.BloodChaosAuth?.userId){wrap.textContent='ВОЙДИ В АККАУНТ, ЧТОБЫ СОХРАНЯТЬ ПРЕДМЕТЫ КОЛЛЕКЦИИ';return}
 for(const group of catalog){
  const section=document.createElement('section');section.className='steel-cosmetic-group';
  const heading=document.createElement('div');heading.className='steel-cosmetic-heading';heading.innerHTML='<b>'+group.title+'</b><small>'+group.slot.toUpperCase()+'</small>';section.append(heading);
  const grid=document.createElement('div');grid.className='steel-cosmetic-items';
  for(const item of group.items){
   const owned=state.owned.includes(item.id),active=state.equipped[group.slot]===item.id;
   const card=document.createElement('article');card.className='steel-cosmetic-card'+(active?' active':'')+(owned?' owned':'');
   const icon=document.createElement('div');icon.className='steel-cosmetic-icon '+group.slot;icon.textContent=item.icon;
   const info=document.createElement('div');info.className='steel-cosmetic-info';
   const name=document.createElement('b');name.textContent=item.name;
   const desc=document.createElement('small');desc.textContent=item.desc;
   info.append(name,desc);
   const button=document.createElement('button');button.type='button';button.disabled=busy||(active)||(owned?false:state.balance<item.cost);
   button.textContent=active?'УСТАНОВЛЕНО':owned?'УСТАНОВИТЬ':item.cost+' ◆';
   button.addEventListener('click',()=>act(owned?'equip':'purchase',group.slot,item));
   card.append(icon,info,button);grid.append(card);
  }
  section.append(grid);wrap.append(section);
 }
}
async function load(){
 if(busy)return;const api=API();state={balance:0,owned:[],equipped:{}};loaded=false;
 if(!window.parent?.BloodChaosAuth?.userId){status('ВОЙДИ В АККАУНТ, ЧТОБЫ СОХРАНЯТЬ ПРЕДМЕТЫ КОЛЛЕКЦИИ');render();return}
 if(!api?.action){status('СЕРВЕР КОЛЛЕКЦИИ НЕДОСТУПЕН');render();return}
 busy=true;status('СИНХРОНИЗАЦИЯ КОЛЛЕКЦИИ…');render();
 try{
  const result=await api.action('load',null,null,null);
  if(result?.error)throw new Error(result.error.message||'Не удалось загрузить коллекцию.');
  const source=result?.data?.state||{};state={balance:Math.max(0,Number(source.balance)||0),owned:Array.isArray(source.owned)?source.owned:[],equipped:source.equipped&&typeof source.equipped==='object'?source.equipped:{}};
  loaded=true;status('КОЛЛЕКЦИЯ СИНХРОНИЗИРОВАНА · '+state.owned.length+' ПРЕДМЕТОВ');
  window.dispatchEvent(new CustomEvent('bc-steel-cosmetics-updated'));
 }catch(error){state={balance:0,owned:[],equipped:{}};status(error?.message||'ОШИБКА СИНХРОНИЗАЦИИ');}
 finally{busy=false;render()}
}
async function act(action,slot,item){
 if(busy)return;const api=API();if(!api?.action){status('СЕРВЕР КОЛЛЕКЦИИ НЕДОСТУПЕН');return}
 busy=true;render();status(action==='purchase'?'ПОКУПКА ПРЕДМЕТА…':'УСТАНОВКА ПРЕДМЕТА…');
 const key='bc_steel_cosmetic_pending:'+uid()+':'+action+':'+item.id;
 let request=null;try{request=localStorage.getItem(key)}catch(e){}
 if(!request){request=id();try{localStorage.setItem(key,request)}catch(e){}}
 try{
  const result=await api.action(action,slot,item.id,request);
  if(result?.error)throw new Error(result.error.message||'Операция не подтверждена сервером.');
  try{localStorage.removeItem(key)}catch(e){}
  const source=result?.data?.state||{};
  state={balance:Math.max(0,Number(source.balance??state.balance)||0),owned:Array.isArray(source.owned)?source.owned:state.owned,equipped:source.equipped&&typeof source.equipped==='object'?source.equipped:state.equipped};
  status(action==='purchase'?'ПРЕДМЕТ ДОБАВЛЕН В КОЛЛЕКЦИЮ':'ПРЕДМЕТ УСТАНОВЛЕН');
  render();window.dispatchEvent(new CustomEvent('bc-steel-cosmetics-updated'));
  try{window.parent.postMessage({type:'bc-steel-wallet-updated'},'*')}catch(e){}
 }catch(error){status(error?.message||'ОПЕРАЦИЯ НЕ ВЫПОЛНЕНА');}
 finally{busy=false;render()}
}
window.BCSteelCollection={load,openPanel:load,getEquipped,hasLoaded:()=>loaded};
document.addEventListener('click',event=>{if(event.target.closest('[data-sa-tab="appearance"]'))load()});
window.addEventListener('bc-steel-wallet-updated',()=>{if(root()&&loaded)load()});
})();