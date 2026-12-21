(()=>{'use strict';
const catalog=[
 {slot:'weapon',title:'ОРУДИЕ',parts:[['weapon_mk1','ШТАТНОЕ ОРУДИЕ',0,'Базовая баллистика'],['weapon_mk2','УСИЛЕННЫЙ СТВОЛ',450,'+6% урона'],['weapon_mk3','ТЯЖЁЛЫЙ КАЛИБР',1200,'+12% урона'],['weapon_mk4','ОСАДНЫЙ КОМПЛЕКС',2600,'+18% урона']]},
 {slot:'turret',title:'БАШНЯ',parts:[['turret_mk1','ШТАТНАЯ БАШНЯ',0,'Базовая стабилизация'],['turret_mk2','ГИРОСТАБИЛИЗАТОР',400,'+4% скорость стабилизации орудия'],['turret_mk3','КОМАНДИРСКИЙ ПРИВОД',1000,'+8% скорость стабилизации орудия'],['turret_mk4','СИСТЕМА «ПРИЗРАК»',2200,'+12% скорость стабилизации орудия']]},
 {slot:'engine',title:'ДВИГАТЕЛЬ',parts:[['engine_mk1','ШТАТНЫЙ ДВИГАТЕЛЬ',0,'Базовая тяга'],['engine_mk2','ТУРБОНАДДУВ',450,'+4% скорость'],['engine_mk3','ГИБРИДНЫЙ ПРИВОД',1200,'+8% скорость'],['engine_mk4','РЕАКТИВНЫЙ БЛОК',2600,'+12% скорость']]},
 {slot:'armor',title:'БРОНЯ',parts:[['armor_mk1','ШТАТНАЯ БРОНЯ',0,'Базовая защита'],['armor_mk2','КОМПОЗИТНЫЕ ПЛИТЫ',400,'+12 прочности'],['armor_mk3','РЕАКТИВНАЯ БРОНЯ',1000,'+24 прочности'],['armor_mk4','ТИТАНОВЫЙ КАРКАС',2200,'+36 прочности']]},
 {slot:'tracks',title:'ГУСЕНИЦЫ',parts:[['tracks_mk1','ШТАТНЫЕ ГУСЕНИЦЫ',0,'Базовая проходимость'],['tracks_mk2','УСИЛЕННЫЕ ТРАКИ',350,'+3% скорость'],['tracks_mk3','КОМПОЗИТНЫЕ ТРАКИ',900,'+6% скорость'],['tracks_mk4','АКТИВНАЯ ПОДВЕСКА',1900,'+9% скорость']]}
];
let selected='medium',owned=[],loadout={},balance=0,loading=false;
const id=()=>window.crypto?.randomUUID?.()||'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=Math.random()*16|0;return(c==='x'?r:(r&3|8)).toString(16)});
const user=()=>window.parent?.BloodChaosAuth?.userId||'unknown';
const api=()=>window.parent?.BloodChaosSteelModuleAPI;
const status=message=>{const n=document.getElementById('steelModulesStatus');if(n)n.textContent=message};
function vehicle(){return document.querySelector('[data-class].selected')?.dataset.class||'medium'}
function rpc(action,slot=null,module=null){
 const service=api();if(!service?.action)return Promise.resolve({error:{message:'Сервер модулей недоступен.'}});
 const key='bc_steel_module_pending:'+user()+':'+action+':'+selected+':'+(slot||'')+':'+(module||'');
 let request=null;try{request=localStorage.getItem(key)}catch(e){}
 if(!request){request=id();try{localStorage.setItem(key,request)}catch(e){}}
 return Promise.resolve(service.action(action,selected,slot,module,request)).then(result=>{
  if(!result?.error){try{localStorage.removeItem(key)}catch(e){}}
  return result;
 }).catch(error=>({error:{message:error?.message||'Ошибка связи с модульным цехом.'}}));
}
function getBonuses(){
 const level=slot=>Number((loadout[slot]||'').slice(-1))||1;
 const weapon=level('weapon'),turret=level('turret'),engine=level('engine'),armor=level('armor'),tracks=level('tracks');
 return {hp:armor===1?0:(armor-1)*12,damage:(weapon-1)*.06,reload:0,speed:(engine-1)*.04+(tracks-1)*.03,aim:(turret-1)*.04};
}
function render(){
 const wrap=document.getElementById('steelModulesGrid');if(!wrap)return;
 wrap.replaceChildren();
 for(const group of catalog){
  const card=document.createElement('article');card.className='steel-module-slot';
  const heading=document.createElement('div');heading.className='steel-module-heading';heading.innerHTML='<b>'+group.title+'</b><small>'+group.slot.toUpperCase()+'</small>';card.append(heading);
  const equipped=loadout[group.slot]||group.parts[0][0];
  for(const [module,title,cost,desc] of group.parts){
   const isOwned=cost===0||owned.includes(module),active=equipped===module,row=document.createElement('div');row.className='steel-module-part'+(active?' active':'')+(isOwned?'':' locked');
   const info=document.createElement('div'),name=document.createElement('b'),detail=document.createElement('small');name.textContent=title;detail.textContent=desc;info.append(name,detail);
   const button=document.createElement('button');button.type='button';button.disabled=loading||(active)||(isOwned?false:balance<cost);button.textContent=active?'УСТАНОВЛЕН':isOwned?'УСТАНОВИТЬ':cost+' ◆';
   button.addEventListener('click',()=>act(isOwned?'equip':'purchase',group.slot,module));
   row.append(info,button);card.append(row);
  }
  wrap.append(card);
 }
}
async function load(){
 selected=vehicle();if(loading)return;loading=true;status('ЗАГРУЗКА КОНФИГУРАЦИИ…');
 try{
  const service=api();if(!service?.action)throw new Error('ВОЙДИ В АККАУНТ ДЛЯ СОХРАНЕНИЯ МОДУЛЕЙ');
  const result=await service.action('load',selected,null,null,null);
  if(result?.error)throw new Error(result.error.message||'НЕ УДАЛОСЬ ЗАГРУЗИТЬ МОДУЛИ');
  const state=result?.data?.state||{};owned=Array.isArray(state.owned)?state.owned:[];loadout=state.loadout&&typeof state.loadout==='object'?state.loadout:{};balance=Math.max(0,Number(state.balance)||0);
  const old=document.getElementById('garageCredits');if(old)old.textContent=String(balance);
  status('КОНФИГУРАЦИЯ СИНХРОНИЗИРОВАНА · '+selected.toUpperCase());
  window.dispatchEvent(new CustomEvent('bc-steel-modules-updated'));
 }catch(error){owned=[];loadout={};balance=0;status(error?.message||'ОШИБКА ЗАГРУЗКИ МОДУЛЕЙ');}
 finally{loading=false;render()}
}
async function act(action,slot,module){
 if(loading)return;loading=true;render();status(action==='purchase'?'ПОКУПКА МОДУЛЯ…':'УСТАНОВКА МОДУЛЯ…');
 const result=await rpc(action,slot,module);
 if(result?.error){status(result.error.message||'ОПЕРАЦИЯ НЕ ПОДТВЕРЖДЕНА');loading=false;render();return}
 if(Number.isFinite(Number(result?.data?.state?.balance)))balance=Number(result.data.state.balance);
 if(action==='equip')loadout[slot]=module;
 if(action==='purchase'){owned=[...new Set([...owned,module])];}
 status(action==='purchase'?'МОДУЛЬ ПРИОБРЕТЁН · УСТАНОВИ ЕГО':'МОДУЛЬ УСТАНОВЛЕН');
 loading=false;render();window.dispatchEvent(new CustomEvent('bc-steel-modules-updated'));try{window.parent.postMessage({type:'bc-steel-wallet-updated'},'*')}catch(e){}
}
function openPanel(){if(document.getElementById('steelModulesGrid'))load()}
document.addEventListener('click',event=>{if(event.target.closest('[data-sa-tab="modules"]'))openPanel();const selectedButton=event.target.closest('[data-class]');if(selectedButton)setTimeout(()=>load(),120)});
window.BCSteelModules={getBonuses,load,openPanel};
})();
