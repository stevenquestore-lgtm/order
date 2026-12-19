/* HIKARI · lightweight account-scoped game-event context */
(()=>{
 'use strict';
 if(window.HikariPersonalityOS)return;
 window.HikariPersonalityOS=true;
 const now=()=>Date.now();
 let uid='guest',state=null;
 const fresh=()=>({lastGameEvent:null,lastGameReactionAt:0});
 const key=()=> 'bc_hikari_personality_v1:'+uid;
 const load=()=>{
  try{
   const saved=JSON.parse(localStorage.getItem(key())||'null');
   return saved&&typeof saved==='object'?{...fresh(),lastGameEvent:saved.lastGameEvent&&typeof saved.lastGameEvent==='object'?saved.lastGameEvent:null,lastGameReactionAt:Math.max(0,Number(saved.lastGameReactionAt)||0)}:fresh();
  }catch(error){return fresh()}
 };
 const save=()=>{try{localStorage.setItem(key(),JSON.stringify(state||fresh()))}catch(error){}};
 const gameReactions={
  base_upgrade:{line:'Твоя база стала сильнее.'},
  mission_claimed:{line:'Задание выполнено и подтверждено.'},
  research_started:{line:'Новое исследование запущено.'},
  research_completed:{line:'Исследование завершено. Можно двигаться дальше.'},
  department_operation_claimed:{line:'Поручение отдела закрыто.'},
  campaign_progress:{line:'В PROJECT BLOOD открылась следующая часть истории.'},
  secret_room_opened:{line:'Секретная комната открыта.'},
  underground_operation_claimed:{line:'Операция UNDERGROUND завершена.'},
  boss_victory:{line:'Босс побеждён. Сектор зачищен.'},
  contract_claimed:{line:'Контракт выполнен, награда подтверждена сервером.'},
  training_completed:{line:'Командирское испытание пройдено.'},
  underground_story_choice:{line:'Твой сюжетный выбор в UNDERGROUND сохранён.'},
  winter_gift_claimed:{line:'Новогодний подарок подтверждён сервером.'}
 };
 function change(){
  const auth=window.BloodChaosAuth,next=auth?.isAuthenticated&&auth.userId?String(auth.userId):'guest';
  if(next===uid&&state)return;
  uid=next;state=load();
 }
 function gameEvent(detail){
  if(!state||!detail)return;
  const type=String(detail.type||''),config=gameReactions[type];
  if(!config)return;
  const label=String(detail.label||'').replace(/[<>]/g,' ').replace(/\s+/g,' ').trim().slice(0,80);
  const eventId=String(detail.eventId||'');
  if(eventId&&state.lastGameEvent?.id===eventId)return;
  state.lastGameEvent={type,label,at:now(),line:config.line,id:eventId};
  state.lastGameReactionAt=now();
  save();
  window.dispatchEvent(new Event('bc:hikari-companion-update'));
 }
 window.addEventListener('bc:auth-state',change);
 window.addEventListener('bc:auth-identity',change);
 window.addEventListener('focus',change);
 window.addEventListener('bc:game-event',event=>gameEvent(event.detail||{}));
 window.addEventListener('bc:command-center-updated',event=>{
  if(event.detail?.source==='campaign')gameEvent({type:'campaign_progress',label:'PROJECT BLOOD'});
 });
 change();
 window.HikariPersonality=Object.freeze({
  gameEvent,
  refresh:change,
  get state(){return state?JSON.parse(JSON.stringify(state)):null}
 });
})();