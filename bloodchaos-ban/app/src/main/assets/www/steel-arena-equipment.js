(()=>{'use strict';
const catalog=[
 {slot:'targeting',title:'СИСТЕМА НАВЕДЕНИЯ',items:[
  {id:'targeting_optics',name:'ОПТИЧЕСКИЙ КОМПЛЕКС',cost:650,desc:'+5% скорость стабилизации орудия'},
  {id:'rangefinder',name:'ЛАЗЕРНЫЙ ДАЛЬНОМЕР',cost:900,desc:'+4% шанс критического попадания'},
  {id:'fire_control',name:'СИСТЕМА УПРАВЛЕНИЯ ОГНЁМ',cost:1200,desc:'+6% скорость перезарядки'}
 ]},
 {slot:'mobility',title:'МОБИЛЬНОСТЬ',items:[
  {id:'turbocharger',name:'ТУРБОКОМПРЕССОР',cost:700,desc:'+6% скорость движения'},
  {id:'adaptive_suspension',name:'АКТИВНАЯ ПОДВЕСКА',cost:950,desc:'+3% скорость · +2% стабилизация'},
  {id:'steering_gyro',name:'ГИРОСКОП ПОВОРОТА',cost:1100,desc:'+8% скорость стабилизации орудия'}
 ]},
 {slot:'survival',title:'ЖИВУЧЕСТЬ',items:[
  {id:'composite_screen',name:'КОМПОЗИТНЫЙ ЭКРАН',cost:750,desc:'+18 HP · −6% входящего урона'},
  {id:'field_repair',name:'ПОЛЕВОЙ РЕМКОМПЛЕКТ',cost:1000,desc:'+28 HP к запасу прочности'},
  {id:'fire_suppression',name:'СИСТЕМА ПОЖАРОТУШЕНИЯ',cost:850,desc:'−10% входящего урона'}
 ]}
];
let selected='medium',owned=[],loadout={},balance=0,loading=false;
const id=()=>window.crypto?.randomUUID?.()||'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=Math.random()*16|0;return(c==='x'?r:(r&3|8)).toString(16)});
const user=()=>window.parent?.BloodChaosAuth?.userId||'unknown';
const api=()=>window.parent?.BloodChaosSteelEquipmentAPI;
const status=message=>{const n=document.getElementById('steelEquipmentStatus');if(n)n.textContent=message};
function vehicle(){return document.querySelector('[data-class].selected')?.dataset.class||'medium'}
function rpc(action,slot=null,equipment=null){
 const service=api();if(!service?.action)return Promise.resolve({error:{message:'Сервер оснащения недоступен.'}});
 const key='bc_steel_equipment_pending:'+user()+':'+action+':'+selected+':'+(slot||'')+':'+(equipment||'');
 let request=null;try{request=localStorage.getItem(key)}catch(e){}
 if(!request){request=id();try{localStorage.setItem(key,request)}catch(e){}}
 return Promise.resolve(service.action(action,selected,slot,equipment,request)).then(result=>{
  if(!result?.error){try{localStorage.removeItem(key)}catch(e){}}
  return result;
 }).catch(error=>({error:{message:error?.message||'Ошибка связи с арсеналом.'}}));
}
function getBonuses(){
 const all=Object.values(loadout);
 const result={hp:0,damage:0,reload:0,speed:0,aim:0,critChance:0,damageReduction:0};
 for(const item of all){
  if(item==='targeting_optics')result.aim+=.05;
  else if(item==='rangefinder')result.critChance+=.04;
  else if(item==='fire_control')result.reload+=.06;
  else if(item==='turbocharger')result.speed+=.06;
  else if(item==='adaptive_suspension'){result.speed+=.03;result.aim+=.02}
  else if(item==='steering_gyro')result.aim+=.08;
  else if(item==='composite_screen'){result.hp+=18;result.damageReduction+=.06}
  else if(item==='field_repair')result.hp+=28;
  else if(item==='fire_suppression')result.damageReduction+=.10;
 }
 result.damageReduction=Math.min(.2,result.damageReduction);
 return result;
}
function render(){
 const wrap=document.getElementById('steelEquipmentGrid');if(!wrap)return;
 wrap.replaceChildren();
 for(const group of catalog){
  const card=document.createElement('article');card.className='steel-equipment-slot';
  const heading=document.createElement('div');heading.className='steel-equipment-heading';
  const title=document.createElement('b');title.textContent=group.title;
  const slot=document.createElement('small');slot.textContent=group.slot.toUpperCase();
  heading.append(title,slot);card.append(heading);
  const equipped=loadout[group.slot]||null;
  for(const item of group.items){
   const isOwned=owned.includes(item.id),active=equipped===item.id,row=document.createElement('div');
   row.className='steel-equipment-item'+(active?' active':'')+(isOwned?'':' locked');
   const info=document.createElement('div'),name=document.createElement('b'),detail=document.createElement('small');
   name.textContent=item.name;detail.textContent=item.desc;info.append(name,detail);
   const button=document.createElement('button');button.type='button';
   button.disabled=loading||active||(!isOwned&&balance<item.cost);
   button.textContent=active?'УСТАНОВЛЕНО':isOwned?'НАДЕТЬ':item.cost.toLocaleString('ru-RU')+' ◆';
   button.addEventListener('click',()=>act(isOwned?'equip':'purchase',group.slot,item.id));
   row.append(info,button);card.append(row);
  }
  wrap.append(card);
 }
}
async function load(){
 selected=vehicle();if(loading)return;loading=true;status('СИНХРОНИЗАЦИЯ СНАРЯЖЕНИЯ…');
 try{
  const service=api();if(!service?.action)throw new Error('ВОЙДИ В АККАУНТ ДЛЯ СОХРАНЕНИЯ СНАРЯЖЕНИЯ');
  const result=await service.action('load',selected,null,null,null);
  if(result?.error)throw new Error(result.error.message||'НЕ УДАЛОСЬ ЗАГРУЗИТЬ СНАРЯЖЕНИЕ');
  const state=result?.data?.state||{};owned=Array.isArray(state.owned)?state.owned:[];loadout=state.loadout&&typeof state.loadout==='object'?state.loadout:{};balance=Math.max(0,Number(state.balance)||0);
  const old=document.getElementById('garageCredits');if(old)old.textContent=String(balance);
  status('БОЕВОЙ КОМПЛЕКТ СОХРАНЁН · '+selected.toUpperCase());
  window.dispatchEvent(new CustomEvent('bc-steel-equipment-updated'));
 }catch(error){owned=[];loadout={};balance=0;status(error?.message||'ОШИБКА ЗАГРУЗКИ СНАРЯЖЕНИЯ');}
 finally{loading=false;render()}
}
async function act(action,slot,equipment){
 if(loading)return;loading=true;render();status(action==='purchase'?'ПОКУПКА ОБОРУДОВАНИЯ…':'СБОРКА БОЕВОГО КОМПЛЕКТА…');
 const result=await rpc(action,slot,equipment);
 if(result?.error){status(result.error.message||'ОПЕРАЦИЯ НЕ ПОДТВЕРЖДЕНА');loading=false;render();return}
 if(Number.isFinite(Number(result?.data?.state?.balance)))balance=Number(result.data.state.balance);
 if(action==='equip')loadout[slot]=equipment;
 if(action==='purchase')owned=[...new Set([...owned,equipment])];
 status(action==='purchase'?'ОБОРУДОВАНИЕ ПРИОБРЕТЕНО · УСТАНОВИ ЕГО':'БОЕВОЙ КОМПЛЕКТ ОБНОВЛЁН');
 loading=false;render();window.dispatchEvent(new CustomEvent('bc-steel-equipment-updated'));
 try{window.parent.postMessage({type:'bc-steel-wallet-updated'},'*')}catch(e){}
}
function openPanel(){if(document.getElementById('steelEquipmentGrid'))load()}
document.addEventListener('click',event=>{
 if(event.target.closest('[data-sa-tab="equipment"]'))openPanel();
 const selectedButton=event.target.closest('[data-class]');if(selectedButton)setTimeout(()=>load(),120);
});
window.BCSteelEquipment={getBonuses,load,openPanel};
})();