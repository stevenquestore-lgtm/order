/* HIKARI 4.7 · autonomous presence and game-event awareness */
(()=>{
 'use strict';
 if(window.HikariAutonomy)return;
 const STORAGE='bc_hikari_autonomy_v1:';
 const COOLDOWN=30*60*1000;
 const RETURN_GAP=6*60*60*1000;
 const GAME_EVENT_TTL=12*60*60*1000;
 const eventGestures={base_upgrade:'cheer',mission_claimed:'smile',research_started:'curious',research_completed:'heart',department_operation_claimed:'smile',campaign_progress:'curious',secret_room_opened:'curious',underground_operation_claimed:'bow',boss_victory:'laugh',contract_claimed:'smile',training_completed:'cheer',underground_story_choice:'curious',winter_gift_claimed:'heart'};
 let timer=0;
 const accountId=()=>{
  const auth=window.BloodChaosAuth;
  return auth?.isAuthenticated&&auth.userId?String(auth.userId):'guest';
 };
 const read=uid=>{
  try{
   const value=JSON.parse(localStorage.getItem(STORAGE+uid)||'null');
   return {
    lastGreetingAt:Math.max(0,Number(value?.lastGreetingAt)||0),
    lastVisitAt:Math.max(0,Number(value?.lastVisitAt)||0),
    lastPresentedGameEvent:String(value?.lastPresentedGameEvent||''),
    lastVisualAt:Math.max(0,Number(value?.lastVisualAt)||0)
   };
  }catch(error){return {lastGreetingAt:0,lastVisitAt:0,lastPresentedGameEvent:'',lastVisualAt:0}}
 };
 const write=(uid,state)=>{try{localStorage.setItem(STORAGE+uid,JSON.stringify(state))}catch(error){}};
 const isHikariVisible=()=>{
  const tab=document.querySelector('.tab.active[data-tab]');
  const page=document.getElementById('pet');
  return !document.hidden&&tab?.dataset.tab==='pet'&&!!page&&!page.classList.contains('hidden');
 };
 const voiceEnabled=()=>{
  try{return JSON.parse(localStorage.getItem('bc_tank_pet_local_v1')||'{}').voiceEnabled!==false}catch(error){return true}
 };
 function pendingGameEvent(state,now){
  let event=null;
  try{event=window.HikariPersonality?.state?.lastGameEvent||null}catch(error){}
  if(!event||typeof event!=='object')return null;
  const type=String(event.type||''),at=Number(event.at)||0;
  if(!type||!at||now-at>GAME_EVENT_TTL||at>now+5*60*1000)return null;
  const key=String(event.id||type+':'+at);
  if(state.lastPresentedGameEvent===key)return null;
  const line=String(event.line||'').replace(/[<>]/g,' ').replace(/\s+/g,' ').trim().slice(0,200);
  return line?{key,type,line}:null;
 }
 function run(){
  timer=0;
  if(!isHikariVisible()||!window.HikariVRM)return false;
  const uid=accountId(),now=Date.now(),state=read(uid),event=pendingGameEvent(state,now);
  if(!event)return false;
  state.lastPresentedGameEvent=event.key;
  state.lastVisualAt=now;
  write(uid,state);
  try{window.HikariVRM?.react?.(eventGestures[event.type]||'smile')}catch(error){}
  return true;
 }
 function schedule(){
  if(timer)clearTimeout(timer);
  timer=setTimeout(run,280);
 }
 window.addEventListener('bc-view-changed',()=>{if(isHikariVisible())schedule()});
 window.addEventListener('hikari-vrm-ready',()=>{if(isHikariVisible())schedule()});
 window.addEventListener('bc:auth-state',()=>{if(isHikariVisible())schedule()});
 window.addEventListener('bc:auth-identity',()=>{if(isHikariVisible())schedule()});
 window.addEventListener('bc:hikari-companion-update',()=>{if(isHikariVisible())schedule()});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&isHikariVisible())schedule()});
 window.HikariAutonomy=Object.freeze({version:'4.7.0',run,getState:()=>read(accountId())});
})();
