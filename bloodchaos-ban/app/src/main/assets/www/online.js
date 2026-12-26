(()=>{'use strict';
const $=id=>document.getElementById(id);
const cfgKey='bc_supabase_config';
const railwayApiBase='https://bloodchaos-api-production.up.railway.app';
const railwaySessionKey='bc_railway_session_v1';
let railwaySession=null;
function storeRailwaySession(session){
 if(!session?.access_token||!session?.refresh_token)throw new Error('Сервер не вернул полноценную сессию.');
 railwaySession={...session,expires_at:Date.now()+Math.max(60,Number(session.expires_in)||900)*1000};
 localStorage.setItem(railwaySessionKey,JSON.stringify(railwaySession));
}
function readRailwaySession(){
 try{const value=JSON.parse(localStorage.getItem(railwaySessionKey)||'null');return value&&value.refresh_token?value:null}catch{return null}
}
async function railwayRequest(path,options={},retryAuth=true){
 const headers={'Content-Type':'application/json',...(options.headers||{})};
 if(railwaySession?.access_token)headers.Authorization='Bearer '+railwaySession.access_token;
 const response=await fetch(railwayApiBase+path,{...options,headers,cache:'no-store'});
 const payload=await response.json().catch(()=>({}));
 if(response.status===401&&retryAuth&&railwaySession?.refresh_token&&path!=='/api/auth/refresh'){
  const refreshed=await fetch(railwayApiBase+'/api/auth/refresh',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({refresh_token:railwaySession.refresh_token}),cache:'no-store'});
  const next=await refreshed.json().catch(()=>({}));
  if(refreshed.ok&&next.session){storeRailwaySession(next.session);return railwayRequest(path,options,false)}
  railwaySession=null;localStorage.removeItem(railwaySessionKey);
 }
 if(!response.ok)throw new Error(payload.error||('Ошибка сервера '+response.status));
 return payload;
}
async function restoreRailwaySession(){
 railwaySession=readRailwaySession();if(!railwaySession)return false;
 try{
  if(!railwaySession.expires_at||railwaySession.expires_at<Date.now()+60000){
   const refreshed=await railwayRequest('/api/auth/refresh',{method:'POST',body:JSON.stringify({refresh_token:railwaySession.refresh_token})},false);
   if(refreshed.session)storeRailwaySession(refreshed.session);
  }
  const me=await railwayRequest('/api/auth/me');
  const account=me.user||railwaySession.user||{};
  user={id:account.id,email:account.email,user_metadata:{username:me.profile?.username||account.username||railwaySession.user?.username||''}};
  profile={id:user.id,username:user.user_metadata.username||user.email?.split('@')[0]||'КОМАНДИР'};
  say('myNickname',profile.username);
  return true;
 }catch(error){
  console.warn('BLOODCHAOS Railway session restore:',error);
  if(!railwaySession?.refresh_token){localStorage.removeItem(railwaySessionKey);railwaySession=null}
  return false;
 }
}

let client=null,user=null,profile=null,globalChannel=null,presenceChannel=null,dmChannel=null,dmUser=null,notificationChannel=null,playersCache=[],activeRoom='general',adminRole=null,accountAccessCheckPromise=null,chatMuted=false;
let initPromise=null,networkProbePromise=null,networkProbeTimer=0;
let cloudNotificationsUserId=null,cloudNotificationsLoadedUserId=null,cloudNotificationsPromise=null,cloudNotificationsGeneration=0;
let onlineServicesUserId=null,onlineServicesReadyUserId=null,onlineServicesPromise=null,onlineServicesGeneration=0;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const say=(id,msg)=>{if($(id))$(id).textContent=msg};
const authRegistrationGuideText='Командир, укажи действующую почту, придумай игровой ник и пароль не короче восьми символов. Повтори пароль во втором поле, поставь галочку, что сохранил его, и нажми «ЗАРЕГИСТРИРОВАТЬСЯ». Аккаунт BLOODCHAOS создаётся сразу — ждать письма и подтверждать почту не нужно.';
const authConfirmationGuideText='Аккаунт BLOODCHAOS уже создан. Сохрани пароль в надёжном месте: он понадобится для входа после переустановки приложения.';
let authGuideLastAt=0;
function showAuthRegistrationGuide(stage='start',force=false){
 const now=Date.now();if(!force&&now-authGuideLastAt<12000)return false;authGuideLastAt=now;
 const message=stage==='confirmation'?authConfirmationGuideText:authRegistrationGuideText;
 try{window.HikariReplyUI?.show?.(message)}catch(error){console.warn('[BLOODCHAOS] Hikari auth guide text failed:',error)}
 try{const voice=window.HikariVoice;if(voice&&typeof voice.speakDynamic==='function')void voice.speakDynamic(message,null,'',null,{keepFeedPaused:true}).catch(error=>console.warn('[BLOODCHAOS] Hikari auth guide voice failed:',error))}catch(error){console.warn('[BLOODCHAOS] Hikari auth guide voice failed:',error)}
 return true;
}
window.BloodChaosAuthGuide=stage=>showAuthRegistrationGuide(stage||'start',true);

window.BloodChaosAuth={get isAuthenticated(){return !!user},get username(){return profile?.username||'КОМАНДИР'},get userId(){return user?.id||null}};
window.BloodChaosStoreContext={get client(){return client},get adminRole(){return adminRole}};
$('authUsername')?.addEventListener('focus',()=>showAuthRegistrationGuide('start'));
$('signUp')?.addEventListener('click',()=>showAuthRegistrationGuide('start'));

const withAbortSignal=(query,options)=>options?.signal&&query?.abortSignal?query.abortSignal(options.signal):query;
window.BloodChaosCasinoAPI={action:(action,payload,requestId)=>{if(!client||!user)return Promise.resolve({data:null,error:{message:'Войди в аккаунт для серверного казино.'}});return client.rpc('bc_casino_action',{p_action:action,p_payload:payload||{},p_request_id:requestId})},importLegacy:(state)=>{if(!client||!user)return Promise.resolve({data:null,error:{message:'Войди в аккаунт для переноса казино.'}});return client.rpc('bc_casino_import_legacy',{p_state:state})}};
window.BloodChaosPetAPI={action:(action,payload,requestId)=>{if(!client||!user)return Promise.resolve({data:null,error:{message:'Войди в аккаунт, чтобы сохранять внешний вид Хикари.'}});return client.rpc('bc_pet_action',{p_action:action,p_payload:payload||{},p_request_id:requestId})},importLegacy:(state)=>{if(!client||!user)return Promise.resolve({data:null,error:{message:'Войди в аккаунт для переноса внешнего вида Хикари.'}});return client.rpc('bc_pet_import_legacy',{p_state:state})}};
window.BloodChaosSteelAPI={action:async(action,payload,requestId)=>{if(!railwaySession||!user)return{data:null,error:{message:'Войди в Railway-аккаунт для сохранения ангара Steel Arena.'}};try{return{data:await railwayRequest('/api/steel/action',{method:'POST',body:JSON.stringify({action,payload:payload||{},requestId:requestId||null})}),error:null}}catch(error){return{data:null,error}}},importLegacy:async(state)=>({data:{imported:false,reason:'legacy_import_disabled'},error:null})};
window.BloodChaosSteelUpgradeAPI={action:(action,upgrade=null,requestId=null)=>{if(!railwaySession||!user)return Promise.resolve({data:null,error:{message:'Войди в Railway-аккаунт для улучшений Steel Arena.'}});return railwayRequest('/api/steel/extra',{method:'POST',body:JSON.stringify({service:'upgrades',action,upgrade,requestId:requestId||null})}).then(data=>({data,error:null})).catch(error=>({data:null,error}))}};
window.BloodChaosSteelModuleAPI={action:(action,tankClass=null,slot=null,module=null,requestId=null)=>{if(!railwaySession||!user)return Promise.resolve({data:null,error:{message:'Войди в Railway-аккаунт для модулей Steel Arena.'}});return railwayRequest('/api/steel/extra',{method:'POST',body:JSON.stringify({service:'modules',action,tankClass,slot,module:module,item:module,requestId:requestId||null})}).then(data=>({data,error:null})).catch(error=>({data:null,error}))}};
window.BloodChaosSteelEquipmentAPI={action:(action,tankClass=null,slot=null,equipment=null,requestId=null)=>{if(!railwaySession||!user)return Promise.resolve({data:null,error:{message:'Войди в Railway-аккаунт для оснащения Steel Arena.'}});return railwayRequest('/api/steel/extra',{method:'POST',body:JSON.stringify({service:'equipment',action,tankClass,slot,item:equipment,requestId:requestId||null})}).then(data=>({data,error:null})).catch(error=>({data:null,error}))}};
window.BloodChaosSteelWaveAPI={action:(runId,wave,kills,requestId)=>{if(!railwaySession||!user)return Promise.resolve({data:null,error:{message:'Войди в Railway-аккаунт для наград Steel Arena.'}});return railwayRequest('/api/steel/wave-reward',{method:'POST',body:JSON.stringify({runId,wave,kills,requestId:requestId||null})}).then(data=>({data,error:null})).catch(error=>({data:null,error}))}};
window.BloodChaosSteelProgressionAPI={action:(action='load',contractId=null,requestId=null)=>{if(!railwaySession||!user)return Promise.resolve({data:null,error:{message:'Войди в Railway-аккаунт для прогресса Steel Arena.'}});return railwayRequest('/api/steel/extra',{method:'POST',body:JSON.stringify({service:'progression',action,contractId,requestId:requestId||null})}).then(data=>({data,error:null})).catch(error=>({data:null,error}))}};
window.BloodChaosSteelCosmeticAPI={action:(action,slot=null,item=null,requestId=null)=>{if(!railwaySession||!user)return Promise.resolve({data:null,error:{message:'Войди в Railway-аккаунт для коллекции Steel Arena.'}});return railwayRequest('/api/steel/extra',{method:'POST',body:JSON.stringify({service:'cosmetics',action,slot,item,requestId:requestId||null})}).then(data=>({data,error:null})).catch(error=>({data:null,error}))}};
window.BloodChaosSeasonAPI={action:(action,payload={})=>{if(!client||!user)return Promise.resolve({data:null,error:{message:'Войди в аккаунт, чтобы сохранять сезонный прогресс.'}});return client.rpc('bc_season_action',{p_action:action,p_payload:payload||{}})}};
window.BloodChaosArcadeAPI={action:(action,payload={},requestId=null)=>{if(railwaySession&&user)return railwayRequest('/api/arcade/action',{method:'POST',body:JSON.stringify({action,payload:payload||{},requestId:requestId||null})}).then(data=>({data,error:null})).catch(error=>({data:null,error}));if(!client||!user)return Promise.resolve({data:null,error:{message:'Войди в аккаунт для серверного подтверждения аркады.'}});return client.rpc('bc_arcade_action',{p_action:action,p_payload:payload||{},p_request_id:requestId||null})}};
window.BloodChaosMarketAPI={
 available:()=>!!railwaySession&&!!user,
 action:(action,payload={})=>railwayRequest('/api/market/action',{method:'POST',body:JSON.stringify({action,...(payload||{})})}).then(data=>({data,error:null})).catch(error=>({data:null,error})),
 uploadImage:(payload={})=>railwayRequest('/api/market/image-upload',{method:'POST',body:JSON.stringify(payload||{})}).then(data=>({data,error:null})).catch(error=>({data:null,error})),
 deleteImages:(paths=[])=>railwayRequest('/api/market/image-delete',{method:'POST',body:JSON.stringify({paths:Array.isArray(paths)?paths:[]})}).then(data=>({data,error:null})).catch(error=>({data:null,error}))
};
window.BloodChaosDurakAPI={action:(action,payload={},requestId=null)=>{if(railwaySession&&user)return railwayRequest('/api/hikari/durak/action',{method:'POST',body:JSON.stringify({action,payload:payload||{},requestId:requestId||null})}).then(data=>({data,error:null})).catch(error=>({data:null,error}));if(!client||!user)return Promise.resolve({data:null,error:{message:'Войди в аккаунт, чтобы играть с Хикари и получать BCoin.'}});return client.rpc('bc_hikari_durak_action',{p_action:action,p_payload:payload||{},p_request_id:requestId||null})}};
window.BloodChaosCoinAPI={action:(action,payload={},requestId=null,options={})=>{if(railwaySession&&user)return railwayRequest('/api/coin/action',{method:'POST',body:JSON.stringify({action,payload:payload||{},requestId:requestId||null}),signal:options?.signal}).then(data=>({data,error:null})).catch(error=>({data:null,error}));if(!client||!user)return Promise.resolve({data:null,error:{message:'Войди в аккаунт, чтобы использовать BCoin.'}});return withAbortSignal(client.rpc('bc_coin_action',{p_action:action,p_payload:payload||{},p_request_id:requestId||null}),options)}};
window.BloodChaosCoinSeason2API={action:(action='load',options={})=>{if(!client||!user)return Promise.resolve({data:null,error:{message:'Войди в аккаунт, чтобы открыть Season 2.0.'}});return withAbortSignal(client.rpc('bc_coin_season_v2_action',{p_action:action}),options)}};
window.BloodChaosWinterWonderAPI={action:(action='load',requestId=null)=>{if(!client||!user)return Promise.resolve({data:null,error:{message:'Войди в аккаунт, чтобы получать праздничные награды.'}});return client.rpc('bc_winter_wonder_action',{p_action:action,p_request_id:requestId||null})}};
window.BloodChaosWinterGiftNetworkAPI={action:(action='sync',eventId=null,requestId=null,runId=null)=>{if(!client)return Promise.resolve({data:null,error:{message:'Сервер зимних подарков недоступен.'}});if(action!=='sync'&&!user)return Promise.resolve({data:null,error:{message:'Войди в аккаунт, чтобы получить подарок или сыграть в казино.'}});return client.rpc('bc_winter_gift_network_action',{p_action:action,p_event_id:eventId||null,p_request_id:requestId||null,p_run_id:runId||null})}};
window.BloodChaosNewYearContestAPI={action:(action='load')=>{if(!client||!user)return Promise.resolve({data:null,error:{message:'Войди или зарегистрируйся, чтобы участвовать в новогоднем конкурсе.'}});return client.rpc('bc_new_year_contest_action',{p_action:action})}};
window.BloodChaosWinterCollectionAPI={action:async(action='load')=>{if(!client||!user)return{data:null,error:{message:'Войди в аккаунт, чтобы открыть зимнюю коллекцию.'}};const result=await client.rpc('bc_winter_wonder_action',{p_action:'load',p_request_id:null});if(result.error)return result;const d=result.data||{},events=[];if(d.activeEvent)events.push({code:d.activeEvent.id,title:d.activeEvent.title,startsAt:d.activeEvent.startsAt,endsAt:d.activeEvent.endsAt,bonus:Number(d.activeEvent.bonus||0),active:true});if(d.nextEvent)events.push({code:d.nextEvent.id,title:d.nextEvent.title,startsAt:d.nextEvent.startsAt,endsAt:d.nextEvent.endsAt,bonus:Number(d.nextEvent.bonus||0),active:false});return{data:{boxes:(d.boxes||[]).map(x=>({code:x.id,name:x.title,createdAt:x.discoveredAt})),uniqueBoxes:Number(d.boxCount||0),events}}}};
window.BloodChaosWinterCompletionAPI={action:(action='load')=>{if(!client||!user)return Promise.resolve({data:null,error:{message:'Войди в аккаунт, чтобы открыть секретный финал.'}});return client.rpc('bc_winter_wonder_completion_action',{p_action:action})}};
window.BloodChaosCoinContractsAPI={action:(action='load',contractId=null,options={})=>{if(!client||!user)return Promise.resolve({data:null,error:{message:'Войди в аккаунт, чтобы открыть контракты.'}});return withAbortSignal(client.rpc('bc_coin_contracts_action',{p_action:action,p_contract_id:contractId}),options)}};
window.BloodChaosCommanderAPI={action:(action='load',options={})=>{if(!client||!user)return Promise.resolve({data:null,error:{message:'Войди в аккаунт, чтобы открыть ранг командира.'}});return withAbortSignal(client.rpc('bc_commander_progress_action',{p_action:action}),options)}};
window.BloodChaosCommandCenterAPI={action:(action='load',department=null,missionId=null,options={})=>{if(!client||!user)return Promise.resolve({data:null,error:{message:'Войди в аккаунт, чтобы открыть COMMAND CENTER.'}});return withAbortSignal(client.rpc('bc_command_center_action',{p_action:action,p_department:department,p_mission_id:missionId}),options)}};
window.BloodChaosDefenseAPI={action:(action='load',module=null,options={})=>{if(!client||!user)return Promise.resolve({data:null,error:{message:'Войди в аккаунт, чтобы открыть оборону штаба.'}});return withAbortSignal(client.rpc('bc_command_center_defense_action',{p_action:action,p_module:module}),options)}};
window.BloodChaosDepartmentOperationsAPI={action:(action='load',operationId=null,options={})=>{if(!client||!user)return Promise.resolve({data:null,error:{message:'Войди в аккаунт, чтобы открыть операции отделов.'}});return withAbortSignal(client.rpc('bc_command_center_operations_action',{p_action:action,p_operation_id:operationId}),options)}};
window.BloodChaosWeeklyContractsAPI={action:(action='load',contractId=null,options={})=>{if(!client||!user)return Promise.resolve({data:null,error:{message:'Войди в аккаунт, чтобы открыть недельные контракты.'}});return withAbortSignal(client.rpc('bc_command_center_weekly_action',{p_action:action,p_contract_id:contractId}),options)}};
window.BloodChaosMasteryAPI={action:(action='load',options={})=>{if(!client||!user)return Promise.resolve({data:null,error:{message:'Войди в аккаунт, чтобы открыть PROJECT BLOOD.'}});return withAbortSignal(client.rpc('bc_command_center_mastery_action',{p_action:action}),options)}};
window.BloodChaosProjectBloodCampaignAPI={action:(action='load',choice=null,combatAction=null,options={})=>{if(!client||!user)return Promise.resolve({data:null,error:{message:'Войди в аккаунт, чтобы открыть секретную операцию.'}});return withAbortSignal(client.rpc('bc_command_center_project_blood_campaign_action',{p_action:action,p_choice:choice,p_combat_action:combatAction}),options)}};
window.BloodChaosProjectBloodInvestigationAPI={action:(action='load',target=null,code=null)=>{if(!client||!user)return Promise.resolve({data:null,error:{message:'Войди в аккаунт, чтобы открыть визуальное расследование.'}});return client.rpc('bc_command_center_project_blood_investigation_action',{p_action:action,p_target:target,p_code:code})}};
window.BloodChaosProjectBloodBoardAPI={action:(action='load',nodes=[])=>{if(!client||!user)return Promise.resolve({data:null,error:{message:'Войди в аккаунт, чтобы открыть доску расследования.'}});return client.rpc('bc_command_center_project_blood_board_action',{p_action:action,p_nodes:Array.isArray(nodes)?nodes:[]})}};
window.BloodChaosArmoryAPI={action:(action='load',kitId=null,options={})=>{if(!client||!user)return Promise.resolve({data:null,error:{message:'Войди в аккаунт, чтобы открыть архив чертежей.'}});return withAbortSignal(client.rpc('bc_armory_action',{p_action:action,p_kit_id:kitId}),options)}};
window.BloodChaosCommanderTrainingAPI={action:(action='load',challengeId=null,answerId=null,options={})=>{if(!client||!user)return Promise.resolve({data:null,error:{message:'Войди в аккаунт, чтобы открыть COMMANDER TRAINING.'}});return withAbortSignal(client.rpc('bc_commander_training_action',{p_action:action,p_challenge_id:challengeId,p_answer_id:answerId}),options)}};
window.BloodChaosCommanderWeeklyExamAPI={action:(action='load',answerId=null,options={})=>{if(!client||!user)return Promise.resolve({data:null,error:{message:'Войди в аккаунт, чтобы открыть недельный экзамен.'}});return withAbortSignal(action==='retry'?client.rpc('bc_commander_weekly_exam_retry'):client.rpc('bc_commander_weekly_exam_action',{p_action:action,p_answer_id:answerId}),options)}};
window.BloodChaosUndergroundAPI={action:(action='load',difficulty=null,operationId=null,options={})=>{if(!client||!user)return Promise.resolve({data:null,error:{message:'Войди в аккаунт, чтобы открыть UNDERGROUND.'}});return withAbortSignal(client.rpc('bc_underground_action',{p_action:action,p_difficulty:difficulty,p_operation_id:operationId}),options)}};
window.BloodChaosUndergroundStoryAPI={action:(action='load',choiceId=null,options={})=>{if(!client||!user)return Promise.resolve({data:null,error:{message:'Войди в аккаунт, чтобы продолжить сюжет.'}});return withAbortSignal(client.rpc('bc_underground_story_action',{p_action:action,p_choice_id:choiceId}),options)}};
window.BloodChaosUndergroundCodexAPI={action:(options={})=>{if(!client||!user)return Promise.resolve({data:null,error:{message:'Войди в аккаунт, чтобы открыть секретное досье.'}});return withAbortSignal(client.rpc('bc_underground_secret_codex'),options)}};
window.BloodChaosUndergroundRoomsAPI={action:(action='load',roomId=null,itemId=null,options={})=>{if(!client||!user)return Promise.resolve({data:null,error:{message:'Войди в аккаунт, чтобы исследовать секретные комнаты.'}});return withAbortSignal(client.rpc('bc_underground_room_action',{p_action:action,p_room_id:roomId,p_item_id:itemId}),options)}};
window.BloodChaosUndergroundBossAPI={action:(action='load',bossId=null,battleId=null,playerAction=null,options={})=>{if(!client||!user)return Promise.resolve({data:null,error:{message:'Войди в аккаунт, чтобы сражаться с боссами.'}});return withAbortSignal(client.rpc('bc_underground_boss_action',{p_action:action,p_boss_id:bossId,p_battle_id:battleId,p_player_action:playerAction}),options)}};
window.BloodChaosCoinCasesAPI={action:(action='load',caseId=null,requestId=null)=>{if(!railwaySession||!user)return Promise.resolve({data:null,error:{message:'Войди в Railway-аккаунт, чтобы открывать кейсы.'}});return railwayRequest('/api/coin/cases',{method:'POST',body:JSON.stringify({action,caseId,requestId:requestId||null})}).then(data=>({data,error:null})).catch(error=>({data:null,error}))}};
window.BloodChaosEquipmentAPI={action:(action,itemId=null)=>{if(railwaySession&&user)return railwayRequest('/api/coin/equipment',{method:'POST',body:JSON.stringify({action,itemId:itemId||null})}).then(data=>({data,error:null})).catch(error=>({data:null,error}));if(!client||!user)return Promise.resolve({data:null,error:{message:'Войди в аккаунт, чтобы управлять экипировкой.'}});return client.rpc('bc_coin_equipment_action',{p_action:action,p_item_id:itemId||null})}};
let legacyMigrationReadyForBackup=false;
async function prepareLegacyBackupForImport(){
 if(!client||!user)return false;
 try{
  const {data,error}=await client.from('user_backups').select('payload').eq('user_id',user.id).maybeSingle();
  if(error)throw error;
  const payload=data?.payload&&typeof data.payload==='object'&&!Array.isArray(data.payload)?data.payload:{};
  const keys=['bc_tank_pet_v1','bc_casino_v1','bc_arcade','bc_daily','bc_challenges_v1'];
  const preserved={};
  let archive={};
  try{const parsed=JSON.parse(localStorage.getItem('bc_legacy_preserve_v1')||'{}');if(parsed&&typeof parsed==='object'&&!Array.isArray(parsed))archive=parsed}catch(e){}
  try{
   const remoteArchive=typeof payload.bc_legacy_preserve_v1==='string'?JSON.parse(payload.bc_legacy_preserve_v1):null;
   if(remoteArchive&&typeof remoteArchive==='object'&&!Array.isArray(remoteArchive)){
    for(const [key,value] of Object.entries(remoteArchive)){
     if((key==='remote'||key==='local')&&value&&typeof value==='object'&&!Array.isArray(value)){
      if(!archive[key]||typeof archive[key]!=='object'||Array.isArray(archive[key]))archive[key]={};
      for(const [nestedKey,nestedValue] of Object.entries(value))if(typeof archive[key][nestedKey]!=='string')archive[key][nestedKey]=nestedValue;
     }else if(archive[key]===undefined)archive[key]=value;
    }
   }
  }catch(e){}
  backupApplying=true;
  try{
   for(const key of keys){
    const remoteValue=payload[key];
    if(typeof remoteValue!=='string')continue;
    preserved[key]=remoteValue;
    if((key==='bc_tank_pet_v1'||key==='bc_casino_v1')&&!localStorage.getItem(key))localStorage.setItem(key,remoteValue);
   }
   if(!archive.remote||typeof archive.remote!=='object'||Array.isArray(archive.remote))archive.remote={};
   if(!archive.local||typeof archive.local!=='object'||Array.isArray(archive.local))archive.local={};
   for(const [key,value] of Object.entries(preserved)){
    archive.remote[key]=value;
    if(typeof archive[key]!=='string')archive[key]=value;
    const localValue=localStorage.getItem(key);
    if(typeof localValue==='string')archive.local[key]=localValue;
   }
   const hasArchive=Object.keys(preserved).length>0||Object.keys(archive.remote).length>0||Object.keys(archive.local).length>0;
   if(hasArchive){
    localStorage.setItem('bc_legacy_preserve_v1',JSON.stringify(archive));
    window.dispatchEvent(new CustomEvent('bc:legacy-archive-ready',{detail:{archive}}));
   }
  }finally{backupApplying=false}
  return true;
 }catch(error){
  say('authStatus','Старые облачные сохранения защищены: перенос не подтверждён, синхронизация временно остановлена.');
  return false;
 }
}
async function bloodAuthChanged(){
 const waits=[];
 const detail={authenticated:!!user,username:profile?.username||'КОМАНДИР',userId:user?.id||null,waitUntil(promise){if(promise&&typeof promise.then==='function')waits.push(Promise.resolve(promise))}};
 window.dispatchEvent(new CustomEvent('bc:auth-state',{detail}));
 if(!waits.length)return true;
 const results=await Promise.allSettled(waits);
 return results.every(result=>result.status==='fulfilled'&&result.value!==false);
}
function createBoundedSupabaseFetch(baseUrl){
 const nativeFetch=window.fetch.bind(window);
 const origin=new URL(baseUrl).origin;
 return async(input,init)=>{
  let requestUrl='';
  try{requestUrl=typeof input==='string'?input:input?.url||''}catch(e){}
  if(!requestUrl.startsWith(origin+'/'))return nativeFetch(input,init);
  const options=init||{};
  const externalSignal=options.signal||(typeof Request!=='undefined'&&input instanceof Request?input.signal:null);
  const controller=new AbortController();
  let onExternalAbort=null,timer=0,streamOwnsTimer=false,timedOut=false,streamController=null,reader=null;
  const cleanup=()=>{
   if(timer){window.clearTimeout(timer);timer=0}
   if(externalSignal&&onExternalAbort){externalSignal.removeEventListener('abort',onExternalAbort);onExternalAbort=null}
  };
  if(externalSignal){
   if(externalSignal.aborted)controller.abort();
   else{onExternalAbort=()=>controller.abort();externalSignal.addEventListener('abort',onExternalAbort,{once:true})}
  }
  const isRefreshToken=/\/auth\/v1\/token(?:\?|$)/.test(requestUrl);
  const isAuthRequest=/\/auth\/v1\/(?:signup|verify|recover|resend|otp|token|user)(?:\?|$)/.test(requestUrl);
  const isAuthProfile=/\/rest\/v1\/(?:rpc\/bc_my_active_sanction|profiles)(?:\?|$)/.test(requestUrl);
  const timeoutMs=isRefreshToken?12000:(isAuthRequest?12000:(isAuthProfile?8000:25000));
  const makeTimeoutError=()=>{const error=new Error(isRefreshToken
   ? 'Обновление сессии Supabase не ответило за 12 секунд. Сессия сохранена; проверь VPN и подключение.'
   : isAuthRequest?'Сервер авторизации не ответил за 12 секунд. Проверь интернет/VPN и повтори попытку.'
   : 'Сервер BLOODCHAOS не ответил за '+Math.round(timeoutMs/1000)+' секунд. Сессия не сброшена; проверь соединение и повтори попытку.');error.name='TimeoutError';return error};
  timer=window.setTimeout(()=>{
   if(streamOwnsTimer){
    timedOut=true;
    try{controller.abort()}catch(e){}
    try{if(streamController)streamController.error(makeTimeoutError())}catch(e){}
    try{if(reader)reader.cancel().catch(()=>{})}catch(e){}
    cleanup();
   }else controller.abort();
  },timeoutMs);
  const startedAt=Date.now();
  let requestPath='';try{requestPath=new URL(requestUrl).pathname}catch(e){}
  const category=requestPath.startsWith('/auth/v1/')?'auth':requestPath.startsWith('/rest/v1/profiles')?'profile':requestPath.startsWith('/functions/v1/')?'functions':requestPath.startsWith('/rest/v1/')?'rest':'other';
  const isDiagnosticsRequest=requestPath==='/rest/v1/bc_admin_diagnostics';
  try{
   const method=String(options.method||(typeof Request!=='undefined'&&input instanceof Request?input.method:'GET')).toUpperCase();
   const retryableMethod=method==='GET'||method==='HEAD';
   const retryDelays=[250,750];
   let response;
   for(let attempt=0;;attempt++){
    try{
     response=await nativeFetch(input,{...options,signal:controller.signal});
     if(!retryableMethod||![408,425,429,500,502,503,504].includes(response.status)||attempt>=retryDelays.length)break;
     try{await response.body?.cancel()}catch(e){}
    }catch(error){
     if(!retryableMethod||attempt>=retryDelays.length||controller.signal.aborted||(externalSignal&&externalSignal.aborted)||!(error instanceof TypeError))throw error;
    }
    await new Promise(resolve=>window.setTimeout(resolve,retryDelays[attempt]));
   }
   const durationMs=Date.now()-startedAt;
   if(!isDiagnosticsRequest&&(response.status>=400||durationMs>=1200||isAuthProfile||isRefreshToken))
    window.BloodChaosDiagnostics?.log('network.response',{category,method,status:response.status,duration_ms:durationMs});
   if(!response.body){cleanup();return response}
   reader=response.body.getReader();
   streamOwnsTimer=true;
   const body=new ReadableStream({
    start(target){
     streamController=target;
     const pump=()=>reader.read().then(({done,value})=>{
      if(timedOut)return;
      if(done){cleanup();target.close();return}
      target.enqueue(value);pump();
     }).catch(error=>{if(timedOut)return;cleanup();try{target.error(error)}catch(e){}});
     pump();
    },
    cancel(reason){
     cleanup();
     try{controller.abort()}catch(e){}
     return reader.cancel(reason);
    }
   });
   return new Response(body,{status:response.status,statusText:response.statusText,headers:response.headers});
  }catch(error){
   cleanup();
   const timedOut=controller.signal.aborted&&!(externalSignal&&externalSignal.aborted);
   const reportedError=timedOut?makeTimeoutError():error;
   if(!isDiagnosticsRequest)window.BloodChaosDiagnostics?.log('network.error',{
    category,method,
    error_name:['AbortError','TimeoutError','TypeError'].includes(reportedError?.name)?reportedError.name:'Error',
    timeout:!!timedOut
   });
   throw reportedError;
  }finally{
   if(!streamOwnsTimer)cleanup();
  }
 };
}
const CANONICAL_SUPABASE_URL='https://xqesmgtcxzafhsclwway.supabase.co';
const config=()=>{
 let saved=null;
 try{saved=JSON.parse(localStorage.getItem(cfgKey)||'null')}catch(e){}
 const bundled=window.BC_SUPABASE_CONFIG&&typeof window.BC_SUPABASE_CONFIG==='object'?window.BC_SUPABASE_CONFIG:null;
 const key=String(bundled?.key||saved?.key||'').trim();
 if(!key)return null;
 const resolved={url:CANONICAL_SUPABASE_URL,key};
 try{if(!saved||saved.url!==resolved.url||saved.key!==resolved.key)localStorage.setItem(cfgKey,JSON.stringify(resolved))}catch(e){}
 return resolved;
};
function showSetup(){ $('onlineSetup').classList.remove('online-hidden');$('onlineApp').classList.add('online-hidden');const c=config();if(c){$('sbUrl').value=c.url;$('sbKey').value=c.key}}
function showApp(){ $('onlineSetup').classList.add('online-hidden');$('onlineApp').classList.remove('online-hidden')}
function formatTime(s){return new Date(s).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'})}
function messageHtml(m){const mine=m.user_id===user?.id;return '<div class="chat-msg '+(mine?'mine':'')+'"><b>'+esc(m.username||'Командир')+'</b><p>'+esc(m.content)+'</p><small>'+formatTime(m.created_at)+'</small></div>'}
async function loadGlobal(){if(!client||!user)return;const uid=user.id;const room=activeRoom;const {data,error}=await client.from('chat_messages').select('id,user_id,username,content,created_at').eq('room_id',room).order('created_at',{ascending:false}).limit(60);if(!user||user.id!==uid||activeRoom!==room)return;if(error){say('chatConnection','Ошибка загрузки');return} $('globalMessages').innerHTML=(data||[]).reverse().map(messageHtml).join('');$('globalMessages').scrollTop=$('globalMessages').scrollHeight}
async function sendGlobal(){if(chatMuted)return say('chatConnection','Отправка сообщений ограничена для этого аккаунта.');const content=$('globalInput').value.trim();if(!content||!user)return; if(content.length>1000)return;const {error}=await client.from('chat_messages').insert({room_id:activeRoom,user_id:user.id,username:profile.username,content});if(error){say('chatConnection','Не отправлено: '+error.message);return}$('globalInput').value=''}
async function loadDm(){if(!dmUser||!user)return;const {data,error}=await client.from('direct_messages').select('id,sender_id,recipient_id,content,created_at').or('and(sender_id.eq.'+user.id+',recipient_id.eq.'+dmUser.id+'),and(sender_id.eq.'+dmUser.id+',recipient_id.eq.'+user.id+')').order('created_at',{ascending:true}).limit(100);if(error){say('dmStatus','Не удалось загрузить диалог: '+error.message);return}$('directMessages').innerHTML=(data||[]).map(m=>messageHtml({...m,user_id:m.sender_id,username:m.sender_id===user.id?profile.username:dmUser.username})).join('');$('directMessages').scrollTop=$('directMessages').scrollHeight}
async function openDm(){const nick=$('dmTarget').value.trim();if(!nick)return say('dmStatus','Введи ник игрока.');const {data,error}=await client.from('profiles').select('id,username').eq('username',nick).limit(2);if(error)return say('dmStatus','Ошибка поиска игрока.');if(!data?.length)return say('dmStatus','Игрок не найден.');if(data.length>1)return say('dmStatus','Найдено несколько совпадений — уточни ник.');if(data[0].id===user.id)return say('dmStatus','Нельзя написать самому себе.');dmUser=data[0];say('dmStatus','Диалог с '+dmUser.username);if(dmChannel)await client.removeChannel(dmChannel);dmChannel=client.channel('dm-'+[user.id,dmUser.id].sort().join('-')).on('postgres_changes',{event:'*',schema:'public',table:'direct_messages'},()=>loadDm()).subscribe();await loadDm()}
async function sendDm(){if(chatMuted)return say('dmStatus','Отправка сообщений ограничена для этого аккаунта.');const content=$('directInput').value.trim();if(!content||!dmUser)return say('dmStatus','Сначала открой диалог.');const {error}=await client.from('direct_messages').insert({sender_id:user.id,recipient_id:dmUser.id,content});if(error){say('dmStatus','Сообщение не отправлено: '+error.message);return}$('directInput').value='';await loadDm()}
async function loadPlayers(){const {data,error}=await client.from('profiles').select('id,username,created_at').order('username').limit(100);if(error)return;playersCache=data||[];$('playersList').innerHTML=playersCache.filter(p=>p.id!==user.id).map(p=>'<div class="online-user"><div><b>'+esc(p.username)+'</b></div><button data-dm="'+esc(p.username)+'">НАПИСАТЬ</button></div>').join('')||'<small>Пока нет других командиров.</small>';$('playersList').querySelectorAll('[data-dm]').forEach(b=>b.onclick=()=>{$('dmTarget').value=b.dataset.dm;switchOnlineTab('directChat');openDm()})}
async function loadRanking(){const {data,error}=await client.rpc('bc_commander_progress_action',{p_action:'load'});if(error)return;const leaders=Array.isArray(data?.leaderboard)?data.leaderboard:[];$('rankingList').innerHTML=leaders.map((p,i)=>'<div class="online-user"><b>#'+(i+1)+'</b><div><b>'+esc(p.username||'Командир')+'</b><small>'+Number(p.rating||0).toLocaleString('ru-RU')+' очков · ранг '+Number(p.rank||1)+'</small></div></div>').join('')||'<small>Рейтинг пока пуст.</small>';const rank=leaders.findIndex(p=>p.username===profile?.username);say('myRank',rank<0?'—':'#'+(rank+1));say('myOnlineRating',Number(data?.rating||0).toLocaleString('ru-RU'))}
function switchOnlineTab(id){document.querySelectorAll('.online-tab').forEach(b=>b.classList.toggle('active',b.dataset.onlineTab===id));document.querySelectorAll('.online-pane').forEach(p=>p.classList.toggle('online-hidden',p.id!==id))}
async function presence(){presenceChannel=client.channel('bc-presence',{config:{presence:{key:user.id}}});presenceChannel.on('presence',{event:'sync'},()=>{const state=presenceChannel.presenceState();const ids=new Set(Object.values(state).flat().map(x=>x.user_id));say('onlineCount',ids.size)}).subscribe(async status=>{if(status==='SUBSCRIBED')await presenceChannel.track({user_id:user.id,username:profile.username,online_at:new Date().toISOString()})})}
function isOnlinePageActive(){const page=$('online');return !!page&&!page.classList.contains('hidden')}
async function ensureOnlineServices(){
 if(!client||!user||!isOnlinePageActive())return false;
 const uid=user.id;
 if(onlineServicesUserId!==uid){onlineServicesGeneration++;onlineServicesUserId=uid;onlineServicesReadyUserId=null;onlineServicesPromise=null}
 if(onlineServicesReadyUserId===uid)return true;
 if(onlineServicesPromise)return onlineServicesPromise;
 const generation=onlineServicesGeneration;
 const isCurrent=()=>onlineServicesGeneration===generation&&!!user&&user.id===uid;
 const task=(async()=>{
  await loadGlobal();
  if(!isCurrent())return false;
  if(presenceChannel)await client.removeChannel(presenceChannel);
  presenceChannel=null;
  if(!isCurrent())return false;
  if(globalChannel)await client.removeChannel(globalChannel);
  globalChannel=client.channel('global-chat').on('postgres_changes',{event:'*',schema:'public',table:'chat_messages'},payload=>{
   if(payload.eventType==='DELETE'||payload.eventType==='UPDATE'){loadGlobal();return}
   if(payload.new?.room_id===activeRoom){$('globalMessages').insertAdjacentHTML('beforeend',messageHtml(payload.new));$('globalMessages').scrollTop=$('globalMessages').scrollHeight}
  }).subscribe(status=>say('chatConnection',status==='SUBSCRIBED'?'● В СЕТИ':'Переподключение…'));
  if(!isCurrent())return false;
  onlineServicesReadyUserId=uid;
  return true;
 })();
 onlineServicesPromise=task;
 try{return await task}
 finally{if(onlineServicesPromise===task)onlineServicesPromise=null}
}


// BLOODCHAOS ACCOUNT BACKUP · sync local progress/settings to the signed-in commander.
let backupTimer=0,backupBusy=false,backupDirty=false,backupHooksInstalled=false;
let backupRefreshQueued=false;
const backupBaseKey='bc_backup_base_v1',backupPendingPrefix='bc_backup_pending_local_v1:';
let backupInitialSnapshot=null,backupApplying=false;
function backupKeyExcluded(key){
 return !key||key===cfgKey||key===railwaySessionKey||key===backupBaseKey||key.startsWith(backupPendingPrefix)
  ||/^sb-/i.test(key)||key.startsWith('bc_supabase_');
}
function localBackupSnapshot(){
 const out={};let bytes=0;const encoder=typeof TextEncoder!=='undefined'?new TextEncoder():null;
 for(let i=0;i<localStorage.length;i++){
  const key=localStorage.key(i);if(backupKeyExcluded(key))continue;
  const value=localStorage.getItem(key);if(value===null)continue;
  bytes+=encoder?encoder.encode(key).length+encoder.encode(value).length:(key.length+value.length)*3;
  if(bytes>700000)throw Error('Локальные данные превышают лимит облачной копии.');
  out[key]=value;
 }
 return out;
}
function readBackupBase(){
 try{const raw=localStorage.getItem(backupBaseKey),parsed=raw?JSON.parse(raw):null;return parsed&&typeof parsed==='object'&&!Array.isArray(parsed)&&typeof parsed.userId==='string'&&parsed.payload&&typeof parsed.payload==='object'&&!Array.isArray(parsed.payload)?parsed:null}catch(e){return null}
}
async function syncRailwayBackup(){
 if(!railwaySession||!user)return true;
 if(!legacyMigrationReadyForBackup)return false;
 if(backupBusy){backupRefreshQueued=true;return false}
 backupBusy=true;const syncingUserId=user.id;let retryForChanges=false;
 try{
  const result=await railwayRequest('/api/state?namespace=app_backup');
  if(!user||user.id!==syncingUserId)return false;
  const remote=result.data&&typeof result.data==='object'&&!Array.isArray(result.data)?result.data:{};
  let current=localBackupSnapshot(),baseRecord=readBackupBase(),base=baseRecord?.payload||null;
  if(baseRecord&&baseRecord.userId!==syncingUserId){
   const oldChanges={},oldDeleted=[];
   for(const [key,value] of Object.entries(current))if(baseRecord.payload[key]!==value)oldChanges[key]=value;
   for(const key of Object.keys(baseRecord.payload))if(!Object.prototype.hasOwnProperty.call(current,key))oldDeleted.push(key);
   if(Object.keys(oldChanges).length||oldDeleted.length){backupApplying=true;try{localStorage.setItem(backupPendingPrefix+baseRecord.userId,JSON.stringify({changes:oldChanges,deleted:oldDeleted}))}finally{backupApplying=false}}
   backupApplying=true;
   try{
    for(const key of Object.keys(current))localStorage.removeItem(key);
    for(const [key,value] of Object.entries(remote))if(typeof value==='string'&&!backupKeyExcluded(key))localStorage.setItem(key,value);
   }finally{backupApplying=false}
   current=localBackupSnapshot();base=remote;baseRecord={userId:syncingUserId,payload:remote};
  }
  const pendingKey=backupPendingPrefix+syncingUserId;let pending=null;
  try{pending=JSON.parse(localStorage.getItem(pendingKey)||'null')}catch{}
  const initial=baseRecord?.userId===syncingUserId?(baseRecord.payload||{}):(backupInitialSnapshot||{});
  const merged={...remote};
  for(const [key,value] of Object.entries(current)){
   if(!Object.prototype.hasOwnProperty.call(initial,key)||initial[key]!==value)merged[key]=value;
   else if(!Object.prototype.hasOwnProperty.call(merged,key))merged[key]=value;
  }
  if(baseRecord?.userId===syncingUserId){
   for(const key of Object.keys(initial))if(!Object.prototype.hasOwnProperty.call(current,key))delete merged[key];
  }
  if(pending?.changes&&typeof pending.changes==='object')for(const [key,value] of Object.entries(pending.changes))if(!backupKeyExcluded(key))merged[key]=value;
  if(Array.isArray(pending?.deleted))for(const key of pending.deleted)delete merged[key];
  const before=localBackupSnapshot();
  await railwayRequest('/api/state?namespace=app_backup',{method:'PUT',body:JSON.stringify({data:merged})});
  if(!user||user.id!==syncingUserId)return false;
  const after=localBackupSnapshot(),changedDuring=new Set();
  for(const key of new Set([...Object.keys(before),...Object.keys(after)])){
   if(before[key]!==after[key]||Object.prototype.hasOwnProperty.call(before,key)!==Object.prototype.hasOwnProperty.call(after,key))changedDuring.add(key);
  }
  backupApplying=true;
  try{
   for(const key of new Set([...Object.keys(after),...Object.keys(merged)])){
    if(changedDuring.has(key)||backupKeyExcluded(key))continue;
    if(typeof merged[key]==='string')localStorage.setItem(key,merged[key]);else localStorage.removeItem(key);
   }
   localStorage.setItem(backupBaseKey,JSON.stringify({userId:syncingUserId,payload:merged}));
   localStorage.removeItem(pendingKey);
  }finally{backupApplying=false}
  backupInitialSnapshot=merged;backupDirty=changedDuring.size>0;retryForChanges=backupDirty;
  say('authStatus','Аккаунт подключён · сохранения синхронизированы с Railway ✓');
  return true;
 }catch(error){
  backupDirty=true;console.warn('BLOODCHAOS Railway cloud backup:',error);
  say('authStatus','Аккаунт подключён, но облачное сохранение временно недоступно. Повторим автоматически.');
  return false;
 }finally{
  backupBusy=false;
  if(backupRefreshQueued){backupRefreshQueued=false;if(backupDirty)scheduleLocalBackup();return}
  if(retryForChanges)scheduleLocalBackup();
 }
}
async function syncLocalBackup(){
 if(railwaySession)return syncRailwayBackup();
 if(!client||!user)return true;
 if(!legacyMigrationReadyForBackup)return false;
 if(backupBusy){backupRefreshQueued=true;return false}
 backupBusy=true;const syncingUserId=user.id;let retryForChanges=false,failed=false;
 try{
  const {data,error}=await client.from('user_backups').select('payload,updated_at,revision').eq('user_id',syncingUserId).maybeSingle();
  if(error)throw error;
  if(!user||user.id!==syncingUserId)return;
  const remote=data&&data.payload&&typeof data.payload==='object'?data.payload:{};
  let current=localBackupSnapshot();let baseRecord=readBackupBase(),base=baseRecord?.payload||null;const changes={},deleted=[];
  if(baseRecord&&baseRecord.userId!==syncingUserId){
   const oldChanges={},oldDeleted=[];
   for(const [key,value] of Object.entries(current))if(baseRecord.payload[key]!==value)oldChanges[key]=value;
   for(const key of Object.keys(baseRecord.payload))if(!Object.prototype.hasOwnProperty.call(current,key))oldDeleted.push(key);
   if(Object.keys(oldChanges).length||oldDeleted.length){backupApplying=true;try{localStorage.setItem(backupPendingPrefix+baseRecord.userId,JSON.stringify({changes:oldChanges,deleted:oldDeleted}))}finally{backupApplying=false}}
   backupApplying=true;
   try{
    for(const key of Object.keys(current))localStorage.removeItem(key);
    for(const [key,value] of Object.entries(remote))if(typeof value==='string'&&!backupKeyExcluded(key))localStorage.setItem(key,value);
    localStorage.setItem(backupBaseKey,JSON.stringify({userId:syncingUserId,payload:remote}));
   }finally{backupApplying=false}
   baseRecord={userId:syncingUserId,payload:remote};base=remote;current=localBackupSnapshot();backupInitialSnapshot=remote;
  }
  const pendingKey=backupPendingPrefix+syncingUserId;let pendingDelta=null;
  try{const raw=localStorage.getItem(pendingKey);pendingDelta=raw?JSON.parse(raw):null}catch(e){pendingDelta=null}
  if(pendingDelta&&baseRecord&&baseRecord.userId===syncingUserId){
   const localEdits={},initial=backupInitialSnapshot||{},pendingDeleted=Array.isArray(pendingDelta.deleted)?pendingDelta.deleted:[];
   for(const [key,value] of Object.entries(current))if(value!==initial[key])localEdits[key]=value;
   backupApplying=true;
   try{
    for(const [key,value] of Object.entries(baseRecord.payload))if(!pendingDeleted.includes(key)&&!Object.prototype.hasOwnProperty.call(localEdits,key))localStorage.setItem(key,value);
    if(pendingDelta.changes&&typeof pendingDelta.changes==='object')for(const [key,value] of Object.entries(pendingDelta.changes))if(!Object.prototype.hasOwnProperty.call(localEdits,key))localStorage.setItem(key,value);
    for(const key of pendingDeleted)if(!Object.prototype.hasOwnProperty.call(localEdits,key))localStorage.removeItem(key);
    for(const [key,value] of Object.entries(localEdits))localStorage.setItem(key,value);
   }finally{backupApplying=false}
   current=localBackupSnapshot();
  }
  if(base){
   for(const [key,value] of Object.entries(current))if(base[key]!==value)changes[key]=value;
   for(const key of Object.keys(base))if(!Object.prototype.hasOwnProperty.call(current,key))deleted.push(key);
  }else{
   const initial=backupInitialSnapshot||{};
   if(Object.keys(remote).length===0){
    Object.assign(changes,current);
   }else{
    // With no shared base, preserve local-only keys and edits made since startup.
    // Remote values win only where both devices already have the same key and
    // this device has not changed it during the current session.
    for(const [key,value] of Object.entries(current)){
     if(value!==initial[key]||!Object.prototype.hasOwnProperty.call(remote,key))changes[key]=value;
    }
    for(const key of Object.keys(initial)){
     if(!Object.prototype.hasOwnProperty.call(current,key)&&Object.prototype.hasOwnProperty.call(remote,key))deleted.push(key);
    }
   }
  }
  if(pendingDelta&&typeof pendingDelta==='object'){
   if(pendingDelta.changes&&typeof pendingDelta.changes==='object')for(const [key,value] of Object.entries(pendingDelta.changes))if(!Object.prototype.hasOwnProperty.call(changes,key)&&!deleted.includes(key))changes[key]=value;
   if(Array.isArray(pendingDelta.deleted))for(const key of pendingDelta.deleted)if(!Object.prototype.hasOwnProperty.call(changes,key)&&!deleted.includes(key))deleted.push(key);
  }
  const hasPendingDelta=!!(pendingDelta&&(
   (pendingDelta.changes&&typeof pendingDelta.changes==='object'&&Object.keys(pendingDelta.changes).length)||
   (Array.isArray(pendingDelta.deleted)&&pendingDelta.deleted.length)
  ));
  const remoteMatchesLocal=Object.keys(remote).length===Object.keys(current).length&&
   Object.entries(remote).every(([key,value])=>Object.prototype.hasOwnProperty.call(current,key)&&current[key]===value);
  if(!hasPendingDelta&&!Object.keys(changes).length&&!deleted.length&&remoteMatchesLocal){
   backupApplying=true;
   try{
    localStorage.setItem(backupBaseKey,JSON.stringify({userId:syncingUserId,payload:remote}));
    localStorage.removeItem(pendingKey);
   }finally{backupApplying=false}
   backupInitialSnapshot=remote;backupDirty=false;
   return true;
  }
  const merged=await client.rpc('bc_merge_user_backup',{p_changes:changes,p_deleted_keys:deleted});
  if(merged.error)throw merged.error;
  const serverPayload=merged.data?.payload;
  if(!serverPayload||typeof serverPayload!=='object'||Array.isArray(serverPayload))throw Error('Сервер вернул некорректную облачную копию.');
  if(!user||user.id!==syncingUserId)return;

  const after=localBackupSnapshot(),changedDuring=new Set();
  const keys=new Set([...Object.keys(current),...Object.keys(after)]);
  for(const key of keys){
   const had=Object.prototype.hasOwnProperty.call(current,key),has=Object.prototype.hasOwnProperty.call(after,key);
   if(had!==has||(had&&current[key]!==after[key]))changedDuring.add(key);
  }

  backupApplying=true;
  try{
   const applyKeys=new Set([...Object.keys(after),...Object.keys(serverPayload)]);
   for(const key of applyKeys){
    if(changedDuring.has(key)||backupKeyExcluded(key))continue;
    if(typeof serverPayload[key]==='string')localStorage.setItem(key,serverPayload[key]);
    else localStorage.removeItem(key);
   }
   localStorage.setItem(backupBaseKey,JSON.stringify({userId:syncingUserId,payload:serverPayload}));
   localStorage.removeItem(pendingKey);
  }finally{backupApplying=false}
  backupInitialSnapshot=serverPayload;
  backupDirty=changedDuring.size>0;
  retryForChanges=backupDirty;
  say('authStatus','Аккаунт подключён · облачные данные объединены без потери изменений ✓');
  return true;
 }catch(e){
  failed=true;backupDirty=true;clearTimeout(backupTimer);
  console.warn('BLOODCHAOS account backup:',e);
  say('authStatus','Аккаунт подключён, но облачное сохранение не удалось. Повтори позже.');
  return false;
 }finally{
  backupBusy=false;
  if(backupRefreshQueued){backupRefreshQueued=false;if(backupDirty)scheduleLocalBackup();return}
  if(retryForChanges&&!failed)scheduleLocalBackup();
 }
}
function scheduleLocalBackup(){
 if(!user||!client)return;
 backupDirty=true;clearTimeout(backupTimer);
 backupTimer=setTimeout(()=>{if(backupDirty)syncLocalBackup()},1400);
}
function installBackupHooks(){
 if(backupHooksInstalled)return;backupHooksInstalled=true;
 const originalSet=Storage.prototype.setItem,originalRemove=Storage.prototype.removeItem,originalClear=Storage.prototype.clear,originalGet=Storage.prototype.getItem;
 try{backupInitialSnapshot=localBackupSnapshot()}catch(error){backupInitialSnapshot={};console.warn('BLOODCHAOS backup snapshot:',error)}
 Storage.prototype.setItem=function(key,value){const result=originalSet.call(this,key,value);if(this===localStorage&&!backupApplying&&!backupKeyExcluded(key))scheduleLocalBackup();return result};
 Storage.prototype.removeItem=function(key){const result=originalRemove.call(this,key);if(this===localStorage&&!backupApplying&&!backupKeyExcluded(key))scheduleLocalBackup();return result};
 Storage.prototype.clear=function(){
  if(this!==localStorage)return originalClear.call(this);
  const preserved=[];
  for(let i=0;i<localStorage.length;i++){
   const key=localStorage.key(i);
   if(key===backupBaseKey||key.startsWith(backupPendingPrefix))preserved.push([key,originalGet.call(this,key)]);
  }
  const result=originalClear.call(this);
  for(const [key,value] of preserved)if(value!==null)originalSet.call(this,key,value);
  if(!backupApplying)scheduleLocalBackup();
  return result;
 };
 window.addEventListener('pagehide',()=>{if(backupDirty&&user&&client)syncLocalBackup()});
 window.addEventListener('online',()=>{if(backupDirty&&user&&client)scheduleLocalBackup()});
 window.addEventListener('focus',()=>{if(backupDirty&&user&&client)scheduleLocalBackup()});
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&backupDirty&&user&&client)syncLocalBackup()});
}
installBackupHooks();

// Do not change auth identity while a cloud-backup request is still in flight.
async function waitForBackupIdle(){
 while(backupBusy)await new Promise(resolve=>setTimeout(resolve,50));
}

function setChatMuted(value,reason=''){
 chatMuted=!!value;
 ['sendGlobal','sendDirect','globalInput','directInput'].forEach(id=>{const el=$(id);if(el)el.disabled=chatMuted});
 if(chatMuted)say('chatConnection','ОГРАНИЧЕНИЕ ЧАТА · '+esc(reason||'Отправка сообщений временно недоступна.'));
}
async function closeOnlineSession(message){
 window.BloodChaosDiagnostics?.configure(null,null,null);
 say('authStatus',message);
 if(duelRoom){try{await duelLeave()}catch(e){console.warn('Duel leave after access denial:',e)}}
 for(const ch of [globalChannel,presenceChannel,dmChannel,notificationChannel]){
  if(ch){try{await client.removeChannel(ch)}catch(e){console.warn('Channel cleanup:',e)}}
 }
 globalChannel=null;presenceChannel=null;dmChannel=null;notificationChannel=null;dmUser=null;
 try{await client.auth.signOut()}catch(e){console.warn('Sign-out after access denial:',e)}
 user=null;profile=null;adminRole=null;profileSyncEpoch++;profileSyncActiveUserId=null;profileSyncByUser.clear();onlineServicesGeneration++;onlineServicesUserId=null;onlineServicesReadyUserId=null;onlineServicesPromise=null;postLoginUserId=null;postLoginPromise=null;postLoginReadyUserId=null;globalChannel=null;presenceChannel=null;dmChannel=null;notificationChannel=null;dmUser=null;resetCloudNotificationState();setChatMuted(false);
 bloodAuthChanged();
 $('bcAdminEntry')?.classList.add('online-hidden');$('bcAdminPanel')?.classList.add('online-hidden');
 $('authPanel').classList.remove('online-hidden');$('profilePanel').classList.add('online-hidden');
 $('globalMessages').innerHTML='';$('directMessages').innerHTML='';
 showApp();
}
async function checkAccountAccess(){
 if(accountAccessCheckPromise)return accountAccessCheckPromise;
 accountAccessCheckPromise=(async()=>{
  let response;
  try{
   response=await client.rpc('bc_my_active_sanction');
  }catch(error){
   console.error('BLOODCHAOS sanction verification threw:',error);
   say('authStatus','ПРОВЕРКА ОГРАНИЧЕНИЙ ВРЕМЕННО НЕДОСТУПНА. ВХОД НЕ БЛОКИРУЮ; ПОВТОРНАЯ ПРОВЕРКА БУДЕТ ВЫПОЛНЕНА ПОСЛЕ ПОДКЛЮЧЕНИЯ.');
   if(!profile){$('authPanel').classList.remove('online-hidden');$('profilePanel').classList.add('online-hidden');showApp()}
   return true;
  }
  const data=response?.data,error=response?.error;
  if(error||!Array.isArray(data)){
   console.error('BLOODCHAOS sanction verification failed:',error||'Invalid sanction response');
   say('authStatus','ПРОВЕРКА ОГРАНИЧЕНИЙ ВРЕМЕННО НЕДОСТУПНА. ВХОД НЕ БЛОКИРУЮ; ПОВТОРНАЯ ПРОВЕРКА БУДЕТ ВЫПОЛНЕНА ПОСЛЕ ПОДКЛЮЧЕНИЯ.');
   if(!profile){$('authPanel').classList.remove('online-hidden');$('profilePanel').classList.add('online-hidden');showApp()}
   return true;
  }
  const lock=data.find(x=>x?.kind==='account_lock');
  const mute=data.find(x=>x?.kind==='chat_mute');
  setChatMuted(!!mute,mute?.reason||'');
  if(!lock)return true;
  const until=lock.expires_at?' до '+new Date(lock.expires_at).toLocaleString('ru-RU'):' без срока';
  await closeOnlineSession('ДОСТУП ОГРАНИЧЕН'+until+'. Причина: '+(lock.reason||'Нарушение правил'));
  return false;
 })().finally(()=>{accountAccessCheckPromise=null});
 return accountAccessCheckPromise;
}
function renderCloudNotifications(items){
 const list=$('bcCloudNotifications');if(!list)return;
 const unread=(items||[]).filter(n=>!n.read_at).length;
 say('bcCloudUnread',unread+' НЕ ПРОЧИТАНО');
 const badge=$('bcNotificationBadge');if(badge){badge.textContent=unread>99?'99+':String(unread);badge.classList.toggle('hidden',unread===0)}
 list.innerHTML=(items||[]).length?(items||[]).map(n=>'<article class="notification-item '+(n.kind==='reward'?'reward':'')+' '+(!n.read_at?'cloud-unread':'')+'"><span class="notification-icon">'+(n.kind==='reward'?'✦':n.kind==='warning'?'⚠':n.kind==='update'?'↻':'◈')+'</span><div><b>'+esc(n.title)+'</b><p>'+esc(n.body||'')+'</p><small>'+esc(new Date(n.created_at).toLocaleString('ru-RU'))+(n.read_at?' · ПРОЧИТАНО':' · НОВОЕ')+'</small></div>'+(!n.read_at?'<button type="button" class="notification-read-one" data-notification-read="'+esc(n.id)+'">✓</button>':'')+'</article>').join(''):'<div class="notifications-empty">Облачных уведомлений пока нет.</div>';
 list.querySelectorAll('[data-notification-read]').forEach(b=>b.onclick=async()=>{if(!user)return;b.disabled=true;const uid=user.id;const {error}=await client.from('bc_notifications').update({read_at:new Date().toISOString()}).eq('id',b.dataset.notificationRead).eq('user_id',uid);if(!user||user.id!==uid)return;if(error){say('bcCloudUnread','Не удалось отметить: '+error.message);b.disabled=false;return}await loadCloudNotifications(true)});
}
function isSystemPageActive(){const page=$('system');return !!page&&!page.classList.contains('hidden')}
function resetCloudNotificationState(){cloudNotificationsGeneration++;cloudNotificationsUserId=null;cloudNotificationsLoadedUserId=null;cloudNotificationsPromise=null}
async function loadCloudNotificationCount(){
 if(!client||!user)return false;
 const uid=user.id;
 if(cloudNotificationsUserId!==uid){resetCloudNotificationState();cloudNotificationsUserId=uid}
 const generation=cloudNotificationsGeneration;
 const {count,error}=await client.from('bc_notifications').select('id',{count:'exact',head:true}).eq('user_id',uid).is('read_at',null);
 if(!user||user.id!==uid||generation!==cloudNotificationsGeneration)return false;
 if(error){console.warn('BLOODCHAOS notification count failed:',error);return false}
 const unread=count||0;
 say('bcCloudUnread',unread+' НЕ ПРОЧИТАНО');
 const badge=$('bcNotificationBadge');if(badge){badge.textContent=unread>99?'99+':String(unread);badge.classList.toggle('hidden',unread===0)}
 return true;
}
async function loadCloudNotifications(force=false){
 if(!client||!user)return false;
 const uid=user.id;
 if(cloudNotificationsUserId!==uid){resetCloudNotificationState();cloudNotificationsUserId=uid}
 if(!force&&cloudNotificationsLoadedUserId===uid)return true;
 if(cloudNotificationsPromise)return cloudNotificationsPromise;
 const generation=cloudNotificationsGeneration;
 const task=(async()=>{
  const {data,error}=await client.from('bc_notifications').select('id,title,body,kind,read_at,created_at').eq('user_id',uid).order('created_at',{ascending:false}).limit(60);
  if(!user||user.id!==uid||generation!==cloudNotificationsGeneration)return false;
  if(error){say('bcCloudUnread','ОШИБКА ЗАГРУЗКИ');$('bcCloudNotifications').innerHTML='<div class="notifications-empty">Не удалось загрузить уведомления. '+esc(error.message)+'</div>';return false}
  renderCloudNotifications(data||[]);
  cloudNotificationsLoadedUserId=uid;
  return true;
 })();
 cloudNotificationsPromise=task;
 try{return await task}finally{if(cloudNotificationsPromise===task)cloudNotificationsPromise=null}
}
async function markAllCloudNotificationsRead(){
 if(!client||!user)return;
 const uid=user.id;
 const {error}=await client.from('bc_notifications').update({read_at:new Date().toISOString()}).eq('user_id',uid).is('read_at',null);
 if(!user||user.id!==uid)return;
 if(error){say('bcCloudUnread','Ошибка: '+error.message);return}
 await loadCloudNotifications(true);
}
let postLoginUserId=null,postLoginPromise=null,postLoginReadyUserId=null;
const profileSyncByUser=new Map();let profileSyncActiveUserId=null,profileSyncEpoch=0;
async function syncProfile(){
 const uid=user?.id||null;if(!uid)return false;
 if(profileSyncActiveUserId!==uid){profileSyncActiveUserId=uid;profileSyncEpoch++;profileSyncByUser.clear()}
 const epoch=profileSyncEpoch,existing=profileSyncByUser.get(uid);if(existing)return existing;
 const task=syncProfileForUser(uid,epoch);profileSyncByUser.set(uid,task);
 try{return await task}finally{if(profileSyncByUser.get(uid)===task)profileSyncByUser.delete(uid)}
}
async function syncProfileForUser(requestedUserId,epoch){
 if(profileSyncEpoch!==epoch||!user||user.id!==requestedUserId)return false;
 const account=user;
 if(railwaySession){
  const fallbackName=String(account.user_metadata?.username||account.email?.split('@')[0]||'КОМАНДИР').trim().slice(0,20)||'КОМАНДИР';
  profile={id:requestedUserId,username:fallbackName};
  say('myNickname',fallbackName);
  window.dispatchEvent(new CustomEvent('bc:auth-identity',{detail:{authenticated:true,username:fallbackName,userId:requestedUserId}}));
  $('authPanel').classList.add('online-hidden');$('profilePanel').classList.remove('online-hidden');showApp();
  legacyMigrationReadyForBackup=true;
  const postLoginUid=requestedUserId;
  if(postLoginUserId!==postLoginUid){postLoginUserId=postLoginUid;postLoginPromise=null;postLoginReadyUserId=null}
  void bloodAuthChanged().catch(error=>console.warn('BLOODCHAOS feature initialization:',error));
  if(postLoginReadyUserId!==postLoginUid){
   postLoginPromise=syncLocalBackup().catch(error=>{console.warn('Railway cloud save restore:',error);return false});
   void postLoginPromise.finally(()=>{if(user?.id===postLoginUid){postLoginReadyUserId=postLoginUid;postLoginPromise=null}});
  }
  return true;
 }
 const fallbackName=String(account.user_metadata?.username||account.user_metadata?.full_name||account.email?.split('@')[0]||'КОМАНДИР').trim().slice(0,20)||'КОМАНДИР';
 // Render the authenticated account immediately. A delayed profile/sanction lookup must
 // never leave the sign-in screen looking frozen; no profile or save row is written here.
 profile={id:requestedUserId,username:fallbackName};
 const profileRequest=Promise.resolve(client.from('profiles').select('id,username').eq('id',requestedUserId).maybeSingle());
 void profileRequest.then(result=>{
  if(profileSyncEpoch===epoch&&user?.id===requestedUserId&&result?.data?.username){
   profile=result.data;say('myNickname',profile.username);
  }
 }).catch(error=>console.warn('BLOODCHAOS late profile lookup:',error));
 const [accessResult,profileResult]=await Promise.allSettled([
  checkAccountAccess(),
  Promise.race([
   profileRequest,
   new Promise(resolve=>window.setTimeout(()=>resolve({data:null,error:{message:'PROFILE_LOOKUP_TIMEOUT'}}),4000))
  ])
 ]);
 if(accessResult.status==='rejected')console.warn('BLOODCHAOS account access check deferred:',accessResult.reason);
 if(accessResult.status==='fulfilled'&&accessResult.value===false)return false;
 if(profileSyncEpoch!==epoch||!user||user.id!==requestedUserId)return false;
 if(profileResult.status==='fulfilled'&&!profileResult.value?.error&&profileResult.value?.data?.username){
  profile=profileResult.value.data;
 }else{
  const reason=profileResult.status==='rejected'?profileResult.reason:profileResult.value?.error;
  console.warn('BLOODCHAOS profile lookup deferred; keeping authenticated session visible:',reason||'Profile row not found');
  say('authStatus','ВХОД ВЫПОЛНЕН. ПРОФИЛЬ СИНХРОНИЗИРУЕТСЯ В ФОНОВОМ РЕЖИМЕ; СОХРАНЕНИЯ НЕ ИЗМЕНЕНЫ.');
 }
 window.dispatchEvent(new CustomEvent('bc:auth-identity',{detail:{authenticated:true,username:profile?.username||fallbackName,userId:requestedUserId}}));
 say('myNickname',profile.username||fallbackName);
 void window.BloodChaosOnline?.syncCommanderRating?.();
 $('authPanel').classList.add('online-hidden');
 $('profilePanel').classList.remove('online-hidden');
 showApp();
 const postLoginUid=requestedUserId;
 if(postLoginUserId!==postLoginUid){postLoginUserId=postLoginUid;postLoginPromise=null;postLoginReadyUserId=null}
 if(postLoginReadyUserId===postLoginUid||postLoginPromise)return true;
 postLoginPromise=(async()=>{
  legacyMigrationReadyForBackup=false;
  const legacyBackupReady=await prepareLegacyBackupForImport();
  if(!user||user.id!==postLoginUid)return false;
  legacyMigrationReadyForBackup=!!legacyBackupReady;
  const legacyImportsPromise=bloodAuthChanged();
  void legacyImportsPromise.then(ready=>{if(!ready&&user?.id===postLoginUid)say('authStatus','Профиль открыт. Перенос старых данных казино ожидает связи; старый архив сохранён отдельно.')}).catch(error=>console.warn('BLOODCHAOS legacy feature import is waiting for network:',error));
  if(!legacyBackupReady)say('authStatus','Профиль открыт. Перенос старых сохранений не подтверждён; старые данные не изменены.');
  void bcAdminCheck().catch(error=>console.warn('BLOODCHAOS admin role check is waiting for network:',error));
  if(!user||user.id!==postLoginUid)return false;
  if(legacyMigrationReadyForBackup)await syncLocalBackup();
  if(!user||user.id!==postLoginUid)return false;
  else say('authStatus','Перенос старых сохранений ещё не подтверждён. Облачная синхронизация поставлена на паузу для защиты прогресса.');
  const notificationUid=user.id;
  void loadCloudNotificationCount().catch(error=>console.warn('BLOODCHAOS notification count failed:',error));
  if(!user||user.id!==notificationUid)return;
  if(notificationChannel)await client.removeChannel(notificationChannel);
  if(!user||user.id!==notificationUid)return false;
  notificationChannel=client.channel('bc-notifications-'+notificationUid).on('postgres_changes',{event:'*',schema:'public',table:'bc_notifications'},payload=>{
   if(!user||user.id!==notificationUid)return;
   const notificationRow=payload.new||payload.old;
   if(notificationRow?.user_id&&notificationRow.user_id!==notificationUid)return;
   if(isSystemPageActive())loadCloudNotifications(true);else loadCloudNotificationCount();
   if(payload.eventType==='INSERT')checkAccountAccess();
  }).subscribe();
  if(!user||user.id!==postLoginUid)return false;
  await duelTryResume();
 })();
 void postLoginPromise.then(()=>{if(postLoginUserId===postLoginUid)postLoginReadyUserId=postLoginUid;},error=>{
  console.error('BLOODCHAOS post-login initialization failed:',error);
  say('authStatus','Командир вошёл. Некоторые онлайн-службы временно недоступны: '+(error?.message||'ошибка подключения'));
 }).finally(()=>{if(postLoginUserId===postLoginUid)postLoginPromise=null});
 return true;
}
async function ensureSupabaseLibrary(){
 if(window.supabase?.createClient)return window.supabase;
 throw new Error('Встроенная библиотека Supabase не загрузилась из ресурсов приложения. Обнови BLOODCHAOS.');
}
function getNativeNetworkStatus(){
 try{
  const native=window.BloodChaos;
  if(native&&typeof native.networkStatus==='function'){
   const status=JSON.parse(native.networkStatus()||'{}');
   if(status&&typeof status==='object'&&(typeof status.internet==='boolean'||typeof status.online==='boolean'))return status;
  }
 }catch(error){}
 return null;
}
function nativeNetworkAvailable(){
 const nativeStatus=getNativeNetworkStatus();
 if(nativeStatus)return nativeStatus.internet===true||nativeStatus.online===true;
 return typeof navigator==='undefined'||navigator.onLine!==false;
}
function emitNetworkDiagnostics(){
 window.dispatchEvent(new CustomEvent('bc:network-diagnostics',{detail:window.BCNetworkDiagnostics}));
}
function recordNetworkProbe(result){
 const android=window.BCNetworkDiagnostics?.android||{};
 window.BloodChaosDiagnostics?.log('network.probe',{
  state:result.state,
  http_status:result.httpStatus,
  error_class:result.errorClass||'none',
  validated:typeof android.validated==='boolean'?android.validated:undefined,
  vpn:typeof android.vpn==='boolean'?android.vpn:undefined,
  transport:android.transport
 });
}
// Railway is the primary app backend; legacy Supabase probes are optional only for old sessions.
async function probeRailwayReachability(reason='startup'){
 const started=Date.now(),controller=new AbortController();let timer=0;
 try{
  timer=window.setTimeout(()=>controller.abort(),7000);
  const response=await window.fetch(railwayApiBase+'/health',{method:'GET',mode:'cors',credentials:'omit',cache:'no-store',signal:controller.signal});
  const payload=await response.json().catch(()=>({}));
  let databaseReady=false,databaseStatus=null;
  if(response.ok&&payload.ok&&payload.databaseConfigured===true){
   const dbResponse=await window.fetch(railwayApiBase+'/health/db',{method:'GET',mode:'cors',credentials:'omit',cache:'no-store',signal:controller.signal});
   const dbPayload=await dbResponse.json().catch(()=>({}));
   databaseStatus=dbResponse.status;databaseReady=dbResponse.ok&&dbPayload.ok===true&&dbPayload.authSchemaReady===true;
  }
  const ok=response.ok&&payload.ok===true&&payload.authConfigured===true&&databaseReady;
  const result={state:ok?'reachable':'service_error',reachable:ok,httpStatus:response.status,databaseStatus,checkedAt:Date.now(),durationMs:Date.now()-started,reason,databaseConfigured:payload.databaseConfigured===true,databaseReady,authConfigured:payload.authConfigured===true};
  window.BCNetworkDiagnostics={...(window.BCNetworkDiagnostics||{}),railway:result};
  emitNetworkDiagnostics();
  return result;
 }catch(error){
  const timedOut=error?.name==='AbortError';
  const result={state:timedOut?'timeout':'connection_error',reachable:false,httpStatus:null,checkedAt:Date.now(),durationMs:Date.now()-started,reason,errorClass:timedOut?'timeout':'dns_tls_or_connection'};
  window.BCNetworkDiagnostics={...(window.BCNetworkDiagnostics||{}),railway:result};
  emitNetworkDiagnostics();
  return result;
 }finally{if(timer)window.clearTimeout(timer)}
}
window.BloodChaosProbeRailway=probeRailwayReachability;
async function probeSupabaseReachability(reason='startup'){
 if(networkProbePromise)return networkProbePromise;
 const c=config();
 if(!c){
  const result={state:'not_configured',reachable:null,httpStatus:null,checkedAt:Date.now(),reason,errorClass:null};
  window.BCNetworkDiagnostics={...(window.BCNetworkDiagnostics||{}),supabase:result};
  emitNetworkDiagnostics();
  recordNetworkProbe(result);
  return result;
 }
 const controller=new AbortController();
 let timer=0;
 networkProbePromise=(async()=>{
  try{
   timer=window.setTimeout(()=>controller.abort(),6500);
   const endpoint=c.url.replace(/\/$/,'')+'/auth/v1/health';
   const response=await window.fetch(endpoint,{method:'GET',mode:'cors',credentials:'omit',cache:'no-store',signal:controller.signal});
   const result={state:response.status>=500?'service_error':'reachable',reachable:true,httpStatus:response.status,checkedAt:Date.now(),reason,errorClass:null};
   window.BCNetworkDiagnostics={...(window.BCNetworkDiagnostics||{}),supabase:result};
   emitNetworkDiagnostics();
   recordNetworkProbe(result);
   return result;
  }catch(error){
   const timedOut=error?.name==='AbortError';
   const result={state:timedOut?'timeout':'connection_error',reachable:false,httpStatus:null,checkedAt:Date.now(),reason,errorClass:timedOut?'timeout':'dns_tls_cors_or_connection'};
   window.BCNetworkDiagnostics={...(window.BCNetworkDiagnostics||{}),supabase:result};
   emitNetworkDiagnostics();
   recordNetworkProbe(result);
   return result;
  }finally{
   if(timer)window.clearTimeout(timer);
   networkProbePromise=null;
  }
 })();
 return networkProbePromise;
}
window.BloodChaosProbeNetwork=probeSupabaseReachability;
function scheduleSupabaseProbe(reason='network'){
 if(networkProbeTimer)window.clearTimeout(networkProbeTimer);
 networkProbeTimer=window.setTimeout(()=>{networkProbeTimer=0;void probeSupabaseReachability(reason)},450);
}
function init(){
 if(initPromise)return initPromise;
 const c=config();
 const run=(async()=>{
  showApp();$('authPanel').classList.remove('online-hidden');$('profilePanel').classList.add('online-hidden');
  let supabaseReady=false;
  if(c){
   try{
    await ensureSupabaseLibrary();
    client=window.supabase.createClient(c.url,c.key,{global:{fetch:createBoundedSupabaseFetch(c.url)}});
    window.dispatchEvent(new Event('bc:supabase-ready'));
    supabaseReady=true;
   }catch(error){
    console.warn('BLOODCHAOS legacy Supabase is unavailable; continuing with Railway:',error);
    client=null;
   }
  }
  try{
   const railwayRestored=await restoreRailwaySession();
   if(railwayRestored){
    window.BloodChaosDiagnostics?.configure(null,user.id,null);
    await syncProfile();
   }else if(client){
    const {data}=await client.auth.getSession();
    if(data.session){user=data.session.user;window.BloodChaosDiagnostics?.configure(client,user.id,null);void bloodAuthChanged();await syncProfile()}
    else{bloodAuthChanged();$('authPanel').classList.remove('online-hidden');$('profilePanel').classList.add('online-hidden')}
   }else{
    bloodAuthChanged();
    say('authStatus','ВХОД И РЕГИСТРАЦИЯ РАБОТАЮТ ЧЕРЕЗ RAILWAY. Часть старых онлайн-функций ещё ожидает переноса.');
   }
   void probeRailwayReachability('startup');
   if(pendingAuthCallbackUrl&&client){const callbackUrl=pendingAuthCallbackUrl;pendingAuthCallbackUrl=null;void handleAuthCallbackUrl(callbackUrl)}
   return true;
  }catch(error){
   console.error('BLOODCHAOS account initialization failed:',error);
   say('authStatus','Сервер Railway временно недоступен. Локальные данные сохранены; подключение повторится автоматически.');
   $('authPanel').classList.remove('online-hidden');$('profilePanel').classList.add('online-hidden');
   scheduleAuthRecovery(1500,'startup_failure');
   return false;
  }
 })();
 initPromise=run.finally(()=>{initPromise=null});
 return initPromise;
}
let authRecoveryInProgress=false,authRecoveryTimer=0,authRecoveryAttempts=0;
function scheduleAuthRecovery(delay=0,reason='network'){
 if(authRecoveryTimer)window.clearTimeout(authRecoveryTimer);
 authRecoveryTimer=window.setTimeout(()=>{authRecoveryTimer=0;void recoverAuthSession(reason)},Math.max(0,delay));
}
async function recoverAuthSession(reason='network'){
 if(authRecoveryInProgress)return;
 if(railwaySession){
  authRecoveryInProgress=true;
  try{
   const restored=await restoreRailwaySession();
   if(restored){await syncProfile();authRecoveryAttempts=0}
   else{authRecoveryAttempts++;scheduleAuthRecovery(Math.min(30000,1000*Math.pow(2,Math.min(authRecoveryAttempts,5))),'railway_retry')}
  }catch(error){
   console.warn('BLOODCHAOS Railway session recovery:',error);
   authRecoveryAttempts++;scheduleAuthRecovery(Math.min(30000,1000*Math.pow(2,Math.min(authRecoveryAttempts-1,5))),'railway_retry');
  }finally{authRecoveryInProgress=false}
  return;
 }
 if(!client){
  if(window.supabase?.createClient){try{await init()}catch(error){console.warn('BLOODCHAOS delayed startup failed:',error)}}
  if(!client){authRecoveryAttempts++;scheduleAuthRecovery(Math.min(30000,1000*Math.pow(2,Math.min(authRecoveryAttempts,5))),'client_wait')}
  // init() already restored the persisted session and synchronized its profile.
  // Do not immediately run a second getSession/profile-sync pass in the same recovery.
  return;
 }
 const activeClient=client;
 authRecoveryInProgress=true;
 try{
  const {data,error}=await activeClient.auth.getSession();
  if(error)throw error;
  if(client!==activeClient)return;
  if(data.session?.user){
   const nextUser=data.session.user;
   const identityChanged=user?.id!==nextUser.id;
   user=nextUser;
   window.BloodChaosDiagnostics?.configure(client,user.id,null);
   if(identityChanged)void bloodAuthChanged();
   const ready=await syncProfile();
   if(ready)authRecoveryAttempts=0;
   else if(user?.id===nextUser.id){
    authRecoveryAttempts++;
    scheduleAuthRecovery(Math.min(30000,1000*Math.pow(2,Math.min(authRecoveryAttempts-1,5))),'profile_retry');
   }
  }else{
   authRecoveryAttempts=0;
   if(!user)say('authStatus','СЕТЬ ВОССТАНОВЛЕНА. Войди в аккаунт — соединение с сервером будет проверено при входе.');
  }
 }catch(error){
  console.warn('BLOODCHAOS auth/network recovery is waiting for network ('+reason+'):',error);
  authRecoveryAttempts++;
  scheduleAuthRecovery(Math.min(30000,1000*Math.pow(2,Math.min(authRecoveryAttempts-1,5))),'retry');
 }finally{authRecoveryInProgress=false}
}
async function refreshWholeNetwork(){
 const button=$('refreshNetworkButton'),status=$('networkRefreshStatus');
 if(button?.disabled)return false;if(button)button.disabled=true;
 if(status)status.textContent='ПЕРЕЗАПУСК СВЯЗИ И ПРОВЕРКА СЕРВЕРА…';
 try{
  if(!nativeNetworkAvailable()){if(status)status.textContent='ANDROID НЕ ВИДИТ ДОСТУПНУЮ СЕТЬ · ПРОВЕРЬ WI-FI И МОБИЛЬНЫЙ ИНТЕРНЕТ';return false}
  if(networkProbeTimer){window.clearTimeout(networkProbeTimer);networkProbeTimer=0}
  if(client?.realtime){try{client.realtime.disconnect();await new Promise(resolve=>window.setTimeout(resolve,180));client.realtime.connect()}catch(error){console.warn('BLOODCHAOS legacy realtime reconnect:',error)}}
  if(!client&&!railwaySession)await init();else await recoverAuthSession('manual_refresh');
  const [railway,supabase]=await Promise.all([probeRailwayReachability('manual_refresh'),client&&!railwaySession?probeSupabaseReachability('manual_refresh'):Promise.resolve({reachable:null,state:'legacy_not_probed'})]);
  if(railway.reachable)window.dispatchEvent(new Event('online'));
  window.dispatchEvent(new CustomEvent('bc:network-refresh',{detail:{reachable:railway.reachable,railway,supabase}}));
  if(status)status.textContent=railway.reachable
   ?(supabase.reachable?'RAILWAY ДОСТУПЕН · СЕТЬ РАБОТАЕТ · SUPABASE ДОСТУПЕН':'RAILWAY ДОСТУПЕН · ОСНОВНОЙ СЕРВЕР РАБОТАЕТ · СТАРЫЕ ФУНКЦИИ SUPABASE ОЖИДАЮТ ПЕРЕНОСА')
   :'RAILWAY НЕ ОТВЕЧАЕТ · '+(railway.state==='timeout'?'ПРЕВЫШЕНО ВРЕМЯ ОЖИДАНИЯ':'ПРОВЕРЬ ДОСТУП К СЕРВЕРУ И DNS');
  return !!railway.reachable;
 }catch(error){console.warn('BLOODCHAOS manual network refresh failed:',error);if(status)status.textContent='НЕ УДАЛОСЬ ОБНОВИТЬ СВЯЗЬ · ПОВТОРИ ПОЗЖЕ';return false}
 finally{if(button)button.disabled=false}
}
window.BloodChaosRefreshNetwork=refreshWholeNetwork;
document.getElementById('refreshNetworkButton')?.addEventListener('click',()=>void refreshWholeNetwork());
window.addEventListener('bc:native-network',event=>{
 const state=event.detail||{};
 window.BCNetworkState=state;
 window.BCNetworkDiagnostics={...(window.BCNetworkDiagnostics||{}),android:{...state,receivedAt:Date.now()}};
 emitNetworkDiagnostics();
 if(state.online){
  scheduleAuthRecovery(state.validated?250:900,'android_network_'+(state.reason||'available'));
  window.setTimeout(()=>void probeRailwayReachability('android_network_'+(state.reason||'available')),500);
  if(client&&!railwaySession)scheduleSupabaseProbe('android_network_'+(state.reason||'available'));
 }else if(state.internet===false){
  say('authStatus','СЕТЬ НЕДОСТУПНА. Аккаунт и сохранения не затронуты; BLOODCHAOS повторит подключение автоматически.');
 }
});
window.addEventListener('online',()=>{scheduleAuthRecovery(350,'browser_online');void probeRailwayReachability('browser_online');if(client&&!railwaySession)scheduleSupabaseProbe('browser_online')});
window.addEventListener('pageshow',()=>{if(!document.hidden){scheduleAuthRecovery(500,'page_show');void probeRailwayReachability('page_show');if(client&&!railwaySession)scheduleSupabaseProbe('page_show')}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden){scheduleAuthRecovery(500,'app_foreground');void probeRailwayReachability('app_foreground');if(client&&!railwaySession)scheduleSupabaseProbe('app_foreground')}});
$('saveSupabase').onclick=()=>{const url=$('sbUrl').value.trim().replace(/\/$/,'');const key=$('sbKey').value.trim();if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url)||!key){say('setupStatus','Проверь URL и публичный ключ Supabase.');return}localStorage.setItem(cfgKey,JSON.stringify({url,key}));say('setupStatus','Параметры сохранены. Подключаемся…');init()};
$('signIn')?.addEventListener('click',()=>{$('authSignupExtra')?.classList.add('online-hidden')});
$('signUp')?.addEventListener('click',()=>{$('authSignupExtra')?.classList.remove('online-hidden')});
let signUpBusy=false;
$('signUp').onclick=async()=>{
 if(signUpBusy)return;
 const email=$('authEmail').value.trim().toLowerCase(),password=$('authPassword').value,passwordConfirm=$('authPasswordConfirm')?.value||'',username=$('authUsername').value.trim(),saved=!!$('authPasswordSaved')?.checked,button=$('signUp');
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||password.length<8||password.length>128||username.length<3||username.length>20){say('authStatus','Проверь почту, игровой ник (3–20 символов) и пароль (от 8 символов).');return}
 if(password!==passwordConfirm){say('authStatus','Пароли не совпадают. Введи одинаковый пароль два раза.');return}
 if(!saved){say('authStatus','Поставь галочку «Я сохранил пароль», чтобы продолжить регистрацию.');return}
 signUpBusy=true;if(button)button.disabled=true;say('authStatus','СОЗДАЁМ АККАУНТ BLOODCHAOS…');
 try{
  const result=await railwayRequest('/api/auth/signup',{method:'POST',body:JSON.stringify({email,username,password,passwordConfirm})},false);
  if(!result.session)throw new Error('Сервер не вернул сессию аккаунта.');
  storeRailwaySession(result.session);
  user={id:result.session.user.id,email,user_metadata:{username}};
  profile={id:user.id,username};
  window.BloodChaosDiagnostics?.configure(null,user.id,null);
  await syncProfile();
  say('authStatus','АККАУНТ СОЗДАН! Добро пожаловать в BLOODCHAOS. Пароль сохранён только в защищённом виде на сервере.');
 }catch(error){
  console.error('BLOODCHAOS Railway signup:',error);
  say('authStatus',error?.message||'Не удалось создать аккаунт. Проверь интернет и повтори попытку.');
 }finally{signUpBusy=false;if(button)button.disabled=false}
};
let signInBusy=false;
$('signIn').onclick=async()=>{
 if(signInBusy)return;
 const email=$('authEmail').value.trim().toLowerCase(),password=$('authPassword').value,button=$('signIn');
 if(!email||!password){say('authStatus','ВВЕДИ ПОЧТУ И ПАРОЛЬ.');return}
 signInBusy=true;if(button)button.disabled=true;say('authStatus','ПРОВЕРЯЮ ПОЧТУ И ПАРОЛЬ…');
 try{
  const result=await railwayRequest('/api/auth/login',{method:'POST',body:JSON.stringify({email,password})},false);
  if(!result.session)throw new Error('Сервер не вернул сессию. Повтори вход.');
  storeRailwaySession(result.session);
  const account=result.session.user||{};
  user={id:account.id,email:account.email||email,user_metadata:{username:account.username||''}};
  profile={id:user.id,username:account.username||email.split('@')[0]};
  window.BloodChaosDiagnostics?.configure(null,user.id,null);
  await syncProfile();
  say('authStatus','ВХОД ВЫПОЛНЕН. Аккаунт и облачные сохранения подключены.');
 }catch(error){
  console.error('BLOODCHAOS Railway sign-in:',error);
  say('authStatus',error?.message||'Не удалось войти. Проверь соединение и пароль.');
 }finally{signInBusy=false;if(button)button.disabled=false}
};
let pendingAuthCallbackUrl=null,authCallbackBusy=false;
async function handleAuthCallbackUrl(rawUrl){
 if(!rawUrl)return;
 if(!client){pendingAuthCallbackUrl=rawUrl;return}
 if(authCallbackBusy)return;
 authCallbackBusy=true;
 try{
  const url=new URL(String(rawUrl));
  const query=url.searchParams,hash=new URLSearchParams(url.hash.replace(/^#/,''));
  const callbackError=query.get('error_description')||hash.get('error_description');
  if(callbackError){say('authStatus','Ссылка авторизации не сработала: '+callbackError);return}
  const accessToken=hash.get('access_token'),refreshToken=hash.get('refresh_token');
  const tokenHash=query.get('token_hash')||query.get('token')||hash.get('token_hash')||hash.get('token');
  const type=query.get('type')||hash.get('type')||'email';
  let data=null,error=null;
  if(accessToken&&refreshToken){
   const result=await client.auth.setSession({access_token:accessToken,refresh_token:refreshToken});data=result.data;error=result.error;
  }else if(tokenHash&&['signup','email','recovery','invite','magiclink'].includes(type)){
   const result=await client.auth.verifyOtp({token_hash:tokenHash,type});data=result.data;error=result.error;
  }else{
   say('authStatus','В ссылке нет действительного кода подтверждения. Запроси новое письмо и открой ссылку ещё раз.');return;
  }
  if(error)throw error;
  user=data?.user||data?.session?.user||user;
  if(user){window.BloodChaosDiagnostics?.configure(client,user.id,null);void bloodAuthChanged();}
  if(data?.session&&user){
   try{await syncProfile()}catch(syncError){console.warn('Auth callback profile sync:',syncError)}
  }
  if(type==='recovery'){
   $('authRecoveryPanel')?.classList.remove('online-hidden');
   $('authRecoveryStatus').textContent='Почта подтверждена. Придумай новый пароль от 8 символов.';
   say('authStatus','ПОДТВЕРЖДЕНИЕ ПРОЙДЕНО. Укажи новый пароль ниже.');
  }else{
   say('authStatus','ПОЧТА ПОДТВЕРЖДЕНА. Аккаунт готов — можешь войти в BLOODCHAOS.');
  }
 }catch(error){
  console.error('BLOODCHAOS email callback failed:',error);
  say('authStatus','Не удалось подтвердить ссылку: '+(error?.message||'ссылка устарела или уже использована')+'. Запроси новое письмо.');
 }finally{authCallbackBusy=false}
}
window.BloodChaosHandleAuthCallback=rawUrl=>{void handleAuthCallbackUrl(rawUrl)};
$('forgotPassword').onclick=()=>{
 say('authStatus','Восстановление пароля через почту добавим отдельным безопасным шагом. Пока сохрани текущий пароль в надёжном месте.');
};
$('authSaveNewPassword').onclick=async()=>{
 const password=$('authNewPassword').value,confirm=$('authNewPasswordConfirm').value,button=$('authSaveNewPassword');
 if(!client||!user){say('authRecoveryStatus','Сначала подтверди ссылку из письма.');return}
 if(password.length<8){say('authRecoveryStatus','Новый пароль должен содержать не менее 8 символов.');return}
 if(password!==confirm){say('authRecoveryStatus','Пароли не совпадают. Проверь оба поля.');return}
 if(button)button.disabled=true;
 say('authRecoveryStatus','СОХРАНЯЕМ НОВЫЙ ПАРОЛЬ…');
 try{
  const {error}=await client.auth.updateUser({password});
  if(error)throw error;
  $('authNewPassword').value='';$('authNewPasswordConfirm').value='';
  $('authRecoveryPanel').classList.add('online-hidden');
  say('authStatus','ПАРОЛЬ УСПЕШНО ОБНОВЛЁН. Теперь можно пользоваться аккаунтом.');
 }catch(error){
  console.error('BLOODCHAOS password update failed:',error);
  say('authRecoveryStatus','Не удалось изменить пароль: '+(error?.message||'ошибка сервера')+'. Повтори попытку.');
 }finally{if(button)button.disabled=false}
};
$('signOut').onclick=async()=>{
 const button=$('signOut');if(button)button.disabled=true;
 // Best-effort save: a slow network must never keep the account signed in.
 try{
  const save=async()=>{if(backupBusy)await waitForBackupIdle();if(backupDirty){clearTimeout(backupTimer);await syncLocalBackup()}};
  await Promise.race([save(),new Promise(resolve=>window.setTimeout(resolve,1800))]);
 }catch(error){console.warn('BLOODCHAOS backup before logout did not finish; local data is retained:',error)}
 try{if(duelRoom)await Promise.race([duelLeave(),new Promise(resolve=>window.setTimeout(resolve,1200))])}catch(error){console.warn('Duel cleanup during logout:',error)}
 const channels=[globalChannel,presenceChannel,dmChannel,notificationChannel].filter(Boolean);
 if(client&&channels.length)void Promise.allSettled(channels.map(channel=>client.removeChannel(channel)));
 globalChannel=null;presenceChannel=null;dmChannel=null;notificationChannel=null;dmUser=null;
 try{if(railwaySession?.refresh_token)await fetch(railwayApiBase+'/api/auth/logout',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({refresh_token:railwaySession.refresh_token})})}catch(error){console.warn('Railway logout request failed:',error)}
 try{if(client)await client.auth.signOut({scope:'local'})}catch(error){console.warn('Local Supabase sign-out reported an error:',error)}
 railwaySession=null;localStorage.removeItem(railwaySessionKey);
 user=null;profile=null;adminRole=null;
 profileSyncEpoch++;profileSyncActiveUserId=null;profileSyncByUser.clear();
 onlineServicesGeneration++;onlineServicesUserId=null;onlineServicesReadyUserId=null;onlineServicesPromise=null;
 postLoginUserId=null;postLoginPromise=null;postLoginReadyUserId=null;resetCloudNotificationState();
 window.BloodChaosDiagnostics?.configure(null,null,null);
 setChatMuted(false);activeRoom='general';
 try{sessionStorage.removeItem('bc_private_open')}catch(error){}
 $('bcAdminEntry')?.classList.add('online-hidden');$('bcAdminPanel')?.classList.add('online-hidden');
 $('authPanel').classList.remove('online-hidden');$('profilePanel').classList.add('online-hidden');
 $('globalMessages').innerHTML='';$('directMessages').innerHTML='';
 say('onlineCount','—');say('authStatus','ВЫ ВЫШЛИ ИЗ АККАУНТА. Чтобы войти снова, введи email и пароль.');
 void bloodAuthChanged();showApp();
 if(button)button.disabled=false;
};
$('sendGlobal').onclick=sendGlobal;$('globalInput').addEventListener('keydown',e=>{if(e.key==='Enter')sendGlobal()});$('openDm').onclick=openDm;$('sendDirect').onclick=sendDm;$('directInput').addEventListener('keydown',e=>{if(e.key==='Enter')sendDm()});
document.querySelectorAll('.online-tab').forEach(b=>b.onclick=()=>switchOnlineTab(b.dataset.onlineTab));
document.querySelectorAll('.room-btn').forEach(b=>b.onclick=async()=>{activeRoom=b.dataset.room;document.querySelectorAll('.room-btn').forEach(x=>x.classList.toggle('active',x===b));say('roomTitle','💬 '+b.textContent+' · КОМНАТА');await loadGlobal()});
async function moderate(kind){const nick=prompt(kind==='report'?'Ник игрока, на которого жалоба:':'Ник игрока для блокировки:');if(!nick)return;const {data:matches,error:lookupError}=await client.from('profiles').select('id,username').ilike('username',nick.trim()).limit(2);if(lookupError)return alert('Не удалось найти игрока: '+lookupError.message);if(!matches?.length)return alert('Игрок с таким ником не найден.');if(matches.length>1)return alert('Найдено несколько совпадений. Укажи точный ник.');const target=matches[0];if(target.id===user.id)return alert('Нельзя применить действие к самому себе.');if(kind==='block'){const {error}=await client.from('user_blocks').insert({blocker_id:user.id,blocked_id:target.id});alert(error?'Не удалось заблокировать: '+error.message:'Игрок заблокирован. Его личные сообщения больше не будут показываться.')}else{const reason=prompt('Причина жалобы:')||'Нарушение правил';const {error}=await client.from('user_reports').insert({reporter_id:user.id,reported_id:target.id,reason:reason.slice(0,500)});alert(error?'Жалоба не отправлена: '+error.message:'Жалоба отправлена модераторам.')}}
$('reportUser').onclick=()=>moderate('report');$('blockUser').onclick=()=>moderate('block');
window.BloodChaosOnline={async askBloodAI(messages,context,persona='blood-ai'){
 const cfg=config();
 if(!cfg)throw Error('Сервис Хикари ещё подключается. Проверь интернет и повтори запрос.');
 const endpoint=cfg.url.replace(/\/$/,'')+'/functions/v1/blood-ai';
 const headers={'apikey':cfg.key,'Content-Type':'application/json'};
 try{
  const sessionResult=client?.auth?.getSession?await client.auth.getSession():null;
  const accessToken=sessionResult?.data?.session?.access_token;
  if(accessToken)headers.Authorization='Bearer '+accessToken;
 }catch(_){}
 const wait=ms=>new Promise(resolve=>window.setTimeout(resolve,ms));
 let lastError=null;
 for(let attempt=1;attempt<=2;attempt++){
  const startedAt=Date.now(),controller=new AbortController();
  const timer=window.setTimeout(()=>controller.abort(),14000);
  try{
   const response=await window.fetch(endpoint,{
    method:'POST',
    headers,
    body:JSON.stringify({messages,context,persona}),
    cache:'no-store',
    credentials:'omit',
    signal:controller.signal
   });
   const payload=await response.json().catch(()=>({}));
   if(!response.ok){
    const detail=String(payload?.error||'');
    const error=new Error(detail||('BLOOD AI HTTP '+response.status));
    error.status=response.status;
    error.retryable=response.status===408||response.status===429||response.status>=500;
    const retryAfter=Number(response.headers.get('Retry-After')||0);
    if(error.retryable&&attempt<2)await wait(retryAfter>0?Math.min(2500,retryAfter*1000):450);
    throw error;
   }
   if(typeof payload?.reply!=='string'||!payload.reply.trim()){
    const error=new Error(payload?.error||'Сервер BLOOD AI не вернул текстовый ответ.');
    error.retryable=false;
    throw error;
   }
   window.BloodChaosDiagnostics?.log('hikari.ai.response',{attempt,status:response.status,duration_ms:Date.now()-startedAt});
   return payload.reply.trim();
  }catch(error){
   lastError=error;
   window.BloodChaosDiagnostics?.log('hikari.ai.failure',{
    attempt,status:Number(error?.status)||0,duration_ms:Date.now()-startedAt,
    error_name:['AbortError','TimeoutError','TypeError'].includes(error?.name)?error.name:'Error'
   });
   if(attempt>=2||error?.retryable===false)break;
   if(error?.status!==429)await wait(450);
  }finally{window.clearTimeout(timer)}
 }
 throw lastError||new Error('Не удалось связаться с сервером BLOOD AI. Проверь интернет и повтори запрос.');
 },async syncCommanderRating(){if(!client||!user)return;try{const {data,error}=await client.rpc('bc_commander_progress_action',{p_action:'load'});if(!error&&data)say('myOnlineRating',Number(data.rating||0).toLocaleString('ru-RU'))}catch(e){}}};
window.addEventListener('bc-view-changed',()=>{if(isOnlinePageActive())ensureOnlineServices().catch(error=>{console.warn('BLOODCHAOS Online startup failed:',error);say('chatConnection','Не удалось подключиться · повтори вход в ONLINE')});if(isSystemPageActive())loadCloudNotifications().catch(error=>console.warn('BLOODCHAOS notification load failed:',error))});
window.addEventListener('online',()=>{if(client&&user){if(isOnlinePageActive()){if(onlineServicesReadyUserId===user.id)loadGlobal();else ensureOnlineServices().catch(error=>console.warn('BLOODCHAOS Online reconnect failed:',error))}if(isSystemPageActive())loadCloudNotifications(true);else loadCloudNotificationCount()}});
window.addEventListener('focus',()=>{if(client&&user)checkAccountAccess()});
$('bcNotificationBell')?.addEventListener('click',()=>{document.querySelector('[data-tab="system"]')?.click();setTimeout(()=>$('bcCloudInbox')?.scrollIntoView({behavior:'smooth',block:'start'}),80)});
$('bcCloudReadAll')?.addEventListener('click',markAllCloudNotificationsRead);

/* BLOODCHAOS REALTIME TANK DUEL */
let duelRoom=null,duelChannel=null,duelTimer=null,duelFrame=0,duelLastSend=0,duelKeys={},duelBullets=[],duelMe=null,duelEnemy=null,duelStarted=false,duelOver=false,duelHost=false,duelOpponentId=null,duelReadyTimer=null,duelQueueActive=false,duelSeq=0,duelRequestInFlight=false,duelLastErrorAt=0,duelLastAuthorityAt=0,duelConnected=false,duelServerStatus=null;
const duelCanvas=$('onlineDuelCanvas'),duelCtx=duelCanvas?.getContext('2d');
const duelSay=(s)=>say('duelStatus',s);
function duelCode(){return Math.random().toString(36).slice(2,8).toUpperCase()}
function duelRememberRoom(){if(duelRoom?.id)localStorage.setItem('bc_active_duel_room',duelRoom.id)}
function duelShowRoom(show){$('duelLobby').classList.toggle('hidden',show);$('duelRoom').classList.toggle('hidden',!show)}
function duelHud(){say('duelMyHp',Math.max(0,Math.ceil(duelMe?.hp||0)));say('onlineDuelEnemyHp',Math.max(0,Math.ceil(duelEnemy?.hp||0)));say('duelScore',(duelMe?.score||0)+' : '+(duelEnemy?.score||0))}
function duelDraw(){
 if(!duelCtx)return;const c=duelCtx;c.clearRect(0,0,720,420);c.fillStyle='#182a27';c.fillRect(0,0,720,420);
 c.strokeStyle='#31443b';c.lineWidth=1;for(let x=0;x<720;x+=36){c.beginPath();c.moveTo(x,0);c.lineTo(x,420);c.stroke()}for(let y=0;y<420;y+=36){c.beginPath();c.moveTo(0,y);c.lineTo(720,y);c.stroke()}
 c.fillStyle='#46544a';[[245,90,70,50],[400,270,85,55],[315,185,48,42],[90,300,55,45],[570,85,60,40]].forEach(a=>c.fillRect(...a));
 const tank=(p,color)=>{if(!p)return;c.save();c.translate(p.x,p.y);c.rotate(p.a||0);c.fillStyle='#080d10';c.fillRect(-20,-15,40,30);c.fillStyle=color;c.fillRect(-16,-12,32,24);c.fillStyle='#c1c8b7';c.fillRect(-5,-6,12,12);c.fillStyle='#d5c6a0';c.fillRect(0,-3,27,6);c.restore()};
 tank(duelMe,duelHost?'#c3a15d':'#65a8a0');tank(duelEnemy,duelHost?'#65a8a0':'#c3a15d');
 for(const b of duelBullets){c.fillStyle=b.mine?'#ffe0a0':'#f28a64';c.beginPath();c.arc(b.x,b.y,4,0,Math.PI*2);c.fill()}
 c.fillStyle='#dbe4dc';c.font='11px sans-serif';c.fillText(duelStarted?'LIVE DUEL':'WAITING FOR OPPONENT',14,20);
}
function duelBroadcast(event,payload){if(duelChannel&&duelConnected)duelChannel.send({type:'broadcast',event,payload}).catch(()=>{duelConnected=false;duelSay('Связь с комнатой потеряна. Нажми «ПЕРЕПОДКЛЮЧИТЬСЯ».')})}
function duelStart(){
 if(duelStarted||!duelRoom||(duelServerStatus==='finished'||duelServerStatus==='cancelled'))return;const resumeServerState=duelServerStatus==='playing';duelStarted=true;duelOver=false;duelBullets=[];duelKeys={};duelOpponentId=null;if(!resumeServerState){duelSeq=0;duelLastAuthorityAt=0;}duelRequestInFlight=false;
 if(duelReadyTimer){clearInterval(duelReadyTimer);duelReadyTimer=null}
 duelQueueActive=false;$('duelMatchmake').disabled=false;$('duelMatchmake').textContent='⚡ НАЙТИ СЛУЧАЙНОГО СОПЕРНИКА';
 duelMe={x:duelHost?115:605,y:210,a:duelHost?0:Math.PI,hp:100,score:0};
 duelEnemy={x:duelHost?605:115,y:210,a:duelHost?Math.PI:0,hp:100,score:0};
 say('duelRoomStatus','БОЙ ИДЁТ');say('duelNetState','● SERVER AUTHORITATIVE');duelHud();duelSay('Серверная проверка активна. Уничтожь танк противника!');
 if(duelTimer)clearInterval(duelTimer);duelTimer=setInterval(duelTick,100);duelFrame=requestAnimationFrame(duelDraw);
}
function duelApplyAuthority(result){
 const state=result?.state;if(!state?.host||!state?.guest)return;
 const stamp=Date.parse(result.updated_at||'');
 if(Number.isFinite(stamp)&&stamp<duelLastAuthorityAt)return;
 if(Number.isFinite(stamp))duelLastAuthorityAt=stamp;
 if(result.status)duelServerStatus=result.status;
 const side=duelHost?'host':'guest',enemy=duelHost?'guest':'host';
 const me=state[side],op=state[enemy];
 const values=[me.x,me.y,me.a,me.hp,me.score,op.x,op.y,op.a,op.hp,op.score].map(Number);
 if(!values.every(Number.isFinite))return;
 duelMe={x:values[0],y:values[1],a:values[2],hp:values[3],score:values[4]};
 duelEnemy={x:values[5],y:values[6],a:values[7],hp:values[8],score:values[9]};
 duelBullets=(Array.isArray(state.bullets)?state.bullets:[]).filter(b=>[b.x,b.y].every(v=>Number.isFinite(Number(v)))).map(b=>({x:Number(b.x),y:Number(b.y),mine:b.owner===side}));
 if(Number.isSafeInteger(Number(result.next_seq))&&Number(result.next_seq)>0)duelSeq=Math.max(duelSeq,Number(result.next_seq)-1);
 duelHud();duelDraw();
 if((result.status==='finished'||result.status==='cancelled')&&!duelOver)duelFinish(result.winner_id===user.id,true,result.winner_id);
}
function duelCallWithTimeout(promise){
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(new Error('Время ожидания ответа сервера истекло')),5000);
  Promise.resolve(promise).then(value=>{clearTimeout(timer);resolve(value)}).catch(error=>{clearTimeout(timer);reject(error)});
 });
}
function duelRpcWithTimeout(args){return duelCallWithTimeout(client.rpc('bc_duel_submit_input',args));}
function duelTick(){
 if(!duelStarted||duelOver||!duelMe||!duelRoom||duelRequestInFlight)return;
 let mx=(duelKeys.right?1:0)-(duelKeys.left?1:0),my=(duelKeys.down?1:0)-(duelKeys.up?1:0);
 const aim=(mx||my)?Math.atan2(my,mx):(Number.isFinite(duelMe.a)?duelMe.a:(duelHost?0:Math.PI));
 duelRequestInFlight=true;
 const seq=++duelSeq;
 duelRpcWithTimeout({p_room_id:duelRoom.id,p_seq:seq,p_move_x:mx,p_move_y:my,p_aim:aim,p_fire:!!duelKeys.fire})
 .then(({data,error})=>{
   if(error||!data){
     if(duelSeq===seq)duelSeq--;
     const now=Date.now();if(now-duelLastErrorAt>2200){duelLastErrorAt=now;duelSay('Серверная синхронизация: '+(error?.message||'пустой ответ'))}
     return;
   }
   duelApplyAuthority(data);
 })
 .catch(error=>{
   if(duelSeq===seq)duelSeq--;
   const now=Date.now();if(now-duelLastErrorAt>2200){duelLastErrorAt=now;duelSay('Нет ответа сервера: '+(error?.message||'ошибка сети'))}
 })
 .finally(()=>{duelRequestInFlight=false});
 duelDraw();
}
function duelFinish(win,authoritative=false,winnerId=null){
 if(duelOver)return;duelOver=true;duelStarted=false;if(duelTimer)clearInterval(duelTimer);duelTimer=null;if(duelReadyTimer)clearInterval(duelReadyTimer);duelReadyTimer=null;
 if(authoritative&&duelServerStatus==='cancelled'){
   say('duelRoomStatus','БОЙ ОТМЕНЁН');duelSay('Один из игроков покинул комнату. Бой отменён, награда не начислялась.');
 }else if(authoritative){
   const draw=!winnerId;
   say('duelRoomStatus',draw?'НИЧЬЯ':win?'ПОБЕДА':'ПОРАЖЕНИЕ');
   duelSay(draw?'Сервер завершил бой вничью. Награда начислена автоматически.':win?'Сервер подтвердил победу. Награда начислена автоматически.':'Сервер подтвердил поражение. Награда начислена автоматически.');
 }else{
   say('duelRoomStatus','РЕЗУЛЬТАТ НЕ ПОДТВЕРЖДЁН');
   duelSay('Бой не засчитан: нет подтверждения от сервера.');
 }
 duelHud();duelDraw();
}
async function duelOpenChannel(){
 duelChannel=client.channel('bc-duel-'+duelRoom.id,{config:{broadcast:{self:false}}});
 duelChannel.on('broadcast',{event:'ready'},async()=>{
   if(!duelHost||!duelRoom)return;
   const {data:roomState,error}=await client.from('duel_rooms').select('status,host_id,guest_id').eq('id',duelRoom.id).maybeSingle();
   if(!error&&roomState?.status==='playing'&&roomState.guest_id){Object.assign(duelRoom,roomState);duelBroadcast('start',{host:user.id});duelStart()}
 });
 duelChannel.on('broadcast',{event:'start'},()=>{if(!duelStarted)duelStart()});
 duelChannel.on('postgres_changes',{event:'*',schema:'public',table:'duel_authority',filter:'room_id=eq.'+duelRoom.id},payload=>{
   if(payload.new?.room_id===duelRoom?.id)duelApplyAuthority({state:payload.new.state,status:payload.new.status,winner_id:payload.new.winner_id,updated_at:payload.new.updated_at});
 });
 let settled=false;
 const subscribed=await new Promise(resolve=>duelChannel.subscribe(status=>{
   if(status==='SUBSCRIBED'){duelConnected=true;if(!settled){settled=true;resolve(status)}}
   else if(status==='CHANNEL_ERROR'||status==='TIMED_OUT'||status==='CLOSED'){
     duelConnected=false;duelSay('Связь с комнатой потеряна. Нажми «ПЕРЕПОДКЛЮЧИТЬСЯ».');
     if(!settled){settled=true;resolve(status)}
   }
 }));
 if(subscribed!=='SUBSCRIBED'){duelSay('Не удалось подключить канал боя. Проверь интернет и попробуй снова.');return false}
 const {data:roomState}=await client.from('duel_rooms').select('status,host_id,guest_id').eq('id',duelRoom.id).maybeSingle();
 if(roomState)Object.assign(duelRoom,roomState);
 const {data:initialState}=await client.from('duel_authority').select('state,status,winner_id,updated_at,host_seq,guest_seq').eq('room_id',duelRoom.id).maybeSingle();
 if(initialState)duelApplyAuthority({state:initialState.state,status:initialState.status,winner_id:initialState.winner_id,updated_at:initialState.updated_at,next_seq:Number(duelHost?initialState.host_seq:initialState.guest_seq)+1});
 return true;
}

async function duelTryResume(){
 // Tank Duel is retired from the player-facing app. Keep old room data untouched, but never resume matchmaking.
 return;
 const roomId=localStorage.getItem('bc_active_duel_room');
 if(!roomId||!client||!user)return;
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(roomId)){localStorage.removeItem('bc_active_duel_room');return}
 try{
   const {data,error}=await client.from('duel_rooms').select('*').eq('id',roomId).maybeSingle();
   if(error){duelSay('Не удалось восстановить прошлую комнату: '+error.message);return}
   if(!data){localStorage.removeItem('bc_active_duel_room');return}
   duelRoom=data;duelHost=data.host_id===user.id;duelShowRoom(true);
   $('duelRoomCode').textContent=data.code;
   $('duelRoomStatus').textContent=data.status==='waiting'?'ОЖИДАНИЕ ИГРОКА':data.status==='playing'?'ВОССТАНАВЛИВАЕМ БОЙ':'БОЙ ЗАВЕРШЁН';
   const ok=await duelOpenChannel();if(!ok)return;
   if(data.status==='finished'||data.status==='cancelled'){
     if(!duelServerStatus)duelServerStatus=data.status;
     if(!duelOver)duelFinish(data.winner_id===user.id,true,data.winner_id);
     return;
   }
   if(duelServerStatus==='finished'||duelServerStatus==='cancelled')return;
   if(data.status==='playing'){
     if(duelHost){duelBroadcast('start',{host:user.id});if(!duelStarted)duelStart()}
     else if(!duelStarted){duelBroadcast('ready',{user_id:user.id});if(duelReadyTimer)clearInterval(duelReadyTimer);duelReadyTimer=setInterval(()=>{if(!duelStarted&&!duelOver&&duelChannel&&duelConnected)duelBroadcast('ready',{user_id:user.id})},900)}
   }else duelSay('Вернулись в твою комнату. Ожидаем соперника.');
 }catch(error){duelSay('Не удалось восстановить бой: '+(error?.message||'ошибка сети'))}
}
async function duelFindMatch(){
 if(!client||!user)return duelSay('Сначала подключи сервер и войди в аккаунт.');
 if(duelRoom)return duelSay('Сначала выйди из текущей комнаты.');
 const button=$('duelMatchmake');button.disabled=true;button.textContent='ПОИСК СОПЕРНИКА…';duelQueueActive=true;duelSay('Ищем свободного командира. Не закрывай это окно…');
 const {data,error}=await client.rpc('bc_find_match');
 if(error){duelQueueActive=false;button.disabled=false;button.textContent='⚡ НАЙТИ СЛУЧАЙНОГО СОПЕРНИКА';return duelSay('Автоподбор недоступен: '+error.message+' · Обнови SQL-настройку сервера.')}
 duelRoom=Array.isArray(data)?data[0]:data;if(!duelRoom){duelQueueActive=false;button.disabled=false;button.textContent='⚡ НАЙТИ СЛУЧАЙНОГО СОПЕРНИКА';return duelSay('Сервер не вернул комнату. Попробуй ещё раз.')}
 duelRememberRoom();duelHost=duelRoom.host_id===user.id;$('duelRoomCode').textContent=duelRoom.code;$('duelRoomStatus').textContent=duelHost?'ПОИСК ИГРОКА':'СОПЕРНИК НАЙДЕН';duelShowRoom(true);await duelOpenChannel();
 if(duelHost){duelSay('Ты в очереди. Как только найдётся соперник, бой начнётся автоматически.');}
 else{duelSay('Соперник найден! Подключаемся к бою…');duelBroadcast('ready',{user_id:user.id});if(duelReadyTimer)clearInterval(duelReadyTimer);duelReadyTimer=setInterval(()=>{if(!duelStarted&&!duelOver&&duelChannel&&duelConnected)duelBroadcast('ready',{user_id:user.id})},900)}
}
async function duelCreateRoom(){
 if(!client||!user)return duelSay('Сначала подключи сервер и войди в аккаунт.');
 duelHost=true;duelSay('Создаём комнату…');
 const {data,error}=await client.rpc('bc_create_duel_room');
 if(error)return duelSay('Не удалось создать комнату: '+error.message);
 duelRoom=Array.isArray(data)?data[0]:data;if(!duelRoom)return duelSay('Сервер не вернул созданную комнату.');
 duelRememberRoom();$('duelRoomCode').textContent=duelRoom.code;$('duelRoomStatus').textContent='ОЖИДАНИЕ ИГРОКА';duelShowRoom(true);await duelOpenChannel();duelSay('Комната создана. Отправь другу код '+duelRoom.code+'. Ждём подключения…');
}
async function duelJoinRoom(){
 if(!client||!user)return duelSay('Сначала подключи сервер и войди в аккаунт.');
 const code=$('duelCodeInput').value.trim().toUpperCase();if(!/^[A-Z0-9]{6}$/.test(code))return duelSay('Введи шестизначный код комнаты.');
 duelHost=false;duelSay('Ищем комнату…');
 const {data,error}=await client.rpc('bc_join_duel',{p_code:code});
 if(error)return duelSay('Не удалось войти: '+error.message+' · Проверь SQL-настройку и код.');
 duelRoom=Array.isArray(data)?data[0]:data;if(!duelRoom)return duelSay('Комната не найдена или уже занята.');if(duelRoom.status==='cancelled')return duelSay('Срок действия комнаты истёк. Попроси создать новую.');
 duelRememberRoom();$('duelRoomCode').textContent=duelRoom.code;$('duelRoomStatus').textContent='СОЕДИНЯЕМ ИГРОКОВ';duelShowRoom(true);await duelOpenChannel();duelBroadcast('ready',{user_id:user.id});if(duelReadyTimer)clearInterval(duelReadyTimer);duelReadyTimer=setInterval(()=>{if(!duelStarted&&!duelOver&&duelChannel&&duelConnected)duelBroadcast('ready',{user_id:user.id})},900);duelSay('Подключено. Синхронизируем бой…');
}
async function duelReconnect(){
 if(!duelRoom||!client||!user)return duelSay('Нет активной комнаты для переподключения.');
 duelSay('Восстанавливаем соединение с боем…');
 if(duelChannel){try{await client.removeChannel(duelChannel)}catch(e){}duelChannel=null;duelConnected=false}
 const ok=await duelOpenChannel();if(!ok)return;
 if(duelServerStatus==='finished'||duelServerStatus==='cancelled'){duelSay('Этот бой уже завершён или отменён. Покинь комнату, чтобы начать новый.');return}
 if(duelHost){if(duelRoom.status==='playing'&&duelRoom.guest_id){duelBroadcast('start',{host:user.id});if(!duelStarted)duelStart()}else duelSay('Комната подключена. Ожидаем второго игрока.')}
 else if(!duelStarted){duelBroadcast('ready',{user_id:user.id});if(duelReadyTimer)clearInterval(duelReadyTimer);duelReadyTimer=setInterval(()=>{if(!duelStarted&&!duelOver&&duelChannel&&duelConnected)duelBroadcast('ready',{user_id:user.id})},900)}
 duelSay('Соединение восстановлено. Состояние боя синхронизировано с сервером.');
}
async function duelLeave(){
 let leaveWarning='';
 if(duelRoom&&client){
   try{const {error}=await duelCallWithTimeout(client.rpc('bc_leave_duel',{p_room_id:duelRoom.id}));if(error)leaveWarning=' Сервер не подтвердил отмену комнаты: '+error.message}
   catch(error){leaveWarning=' Не удалось связаться с сервером для отмены комнаты: '+(error?.message||'ошибка сети')}
 }
 if(duelTimer)clearInterval(duelTimer);duelTimer=null;if(duelReadyTimer)clearInterval(duelReadyTimer);duelReadyTimer=null;duelStarted=false;duelOver=true;duelQueueActive=false;$('duelMatchmake').disabled=false;$('duelMatchmake').textContent='⚡ НАЙТИ СЛУЧАЙНОГО СОПЕРНИКА';
 if(duelChannel){await client.removeChannel(duelChannel);duelChannel=null}duelConnected=false;
 if(!leaveWarning)localStorage.removeItem('bc_active_duel_room');
 duelRoom=null;duelMe=null;duelEnemy=null;duelOpponentId=null;duelBullets=[];duelLastAuthorityAt=0;duelSeq=0;duelServerStatus=null;duelShowRoom(false);say('duelNetState','НЕ В БОЮ');duelSay('Ты вышел из комнаты.'+leaveWarning);
}
$('duelMatchmake').onclick=duelFindMatch;$('duelCreate').onclick=duelCreateRoom;$('duelJoin').onclick=duelJoinRoom;$('duelReconnect').onclick=duelReconnect;$('duelLeave').onclick=duelLeave;
$('duelCodeInput').addEventListener('keydown',e=>{if(e.key==='Enter')duelJoinRoom()});
function duelKey(k,on){duelKeys[k]=on}
window.addEventListener('keydown',e=>{const map={ArrowUp:'up',w:'up',ArrowDown:'down',s:'down',ArrowLeft:'left',a:'left',ArrowRight:'right',d:'right',' ':'fire'};const k=map[e.key];if(k&&duelRoom){e.preventDefault();duelKey(k,true)}});
window.addEventListener('keyup',e=>{const map={ArrowUp:'up',w:'up',ArrowDown:'down',s:'down',ArrowLeft:'left',a:'left',ArrowRight:'right',d:'right',' ':'fire'};if(map[e.key])duelKey(map[e.key],false)});
window.addEventListener('blur',()=>{duelKeys={}});
document.addEventListener('visibilitychange',()=>{if(document.hidden)duelKeys={}});
document.querySelectorAll('[data-duel-key]').forEach(b=>{const k=b.dataset.duelKey;['pointerdown'].forEach(ev=>b.addEventListener(ev,e=>{e.preventDefault();duelKey(k,true)}));['pointerup','pointerleave','pointercancel'].forEach(ev=>b.addEventListener(ev,()=>duelKey(k,false)))});


async function bcAdminCheck(){
 const entry=$('bcAdminEntry'),panel=$('bcAdminPanel');
 window.BloodChaosDiagnostics?.configure(null,null,null);
 if(!client||!user){adminRole=null;entry?.classList.add('online-hidden');panel?.classList.add('online-hidden');return}
 const uid=user.id;
 const {data,error}=await client.rpc('bc_current_admin_role');
 if(!user||user.id!==uid)return;
 adminRole=!error&&['owner','admin','moderator'].includes(data)?data:null;
 window.BloodChaosDiagnostics?.configure(client,uid,adminRole);
 entry?.classList.toggle('online-hidden',!adminRole);
 if(adminRole){say('bcAdminRoleLabel',adminRole.toUpperCase());say('bcAdminRole',adminRole.toUpperCase())}
}
function bcAdminStatus(message){say('bcAdminStatus',message)}
const bcAdminCanManage=()=>['owner','admin'].includes(adminRole);
async function bcAdminLoad(){
 if(!adminRole)return;
 bcAdminStatus('Загружаем данные…');
 const base=[client.rpc('bc_admin_list_players_v2'),client.rpc('bc_admin_list_reports')];
 const privileged=bcAdminCanManage()?[client.rpc('bc_admin_list_chat'),client.rpc('bc_admin_list_direct_messages'),client.rpc('bc_admin_list_sanctions'),client.rpc('bc_admin_list_audit')]:[];
 const results=await Promise.all([...base,...privileged]);
 for(const result of results){if(result.error){bcAdminStatus('Ошибка загрузки: '+result.error.message);return}}
 const ps=results[0].data||[],rs=results[1].data||[],cs=results[2]?.data||[],ds=results[3]?.data||[],ss=results[4]?.data||[],audit=results[5]?.data||[];
 say('bcAdminPlayerCount',ps.length);say('bcAdminReportCount',rs.filter(r=>r.status==='new'||r.status==='reviewed').length);
 $('bcAdminOwnerTools')?.classList.toggle('online-hidden',!bcAdminCanManage());
 $('bcAdminNoticeForm')?.classList.toggle('online-hidden',!bcAdminCanManage());
 $('bcAdminPlayers').innerHTML=ps.map(p=>'<div class="bc-admin-row bc-admin-player"><div><b>'+esc(p.username)+'</b><small>'+esc(p.user_id)+' · '+esc(p.role||'player')+'</small>'+(adminRole==='owner'?'<div class="bc-admin-xp"><select data-role-value="'+esc(p.user_id)+'"><option value="player" '+(p.role==='player'?'selected':'')+'>ИГРОК</option><option value="moderator" '+(p.role==='moderator'?'selected':'')+'>МОДЕРАТОР</option><option value="admin" '+(p.role==='admin'?'selected':'')+'>АДМИН</option></select><button data-role-save="'+esc(p.user_id)+'">РОЛЬ</button></div>':'')+'</div><span>'+esc(p.created_at?new Date(p.created_at).toLocaleDateString('ru-RU'):'—')+'</span></div>').join('')||'<small>Игроков пока нет.</small>';
 $('bcAdminPlayers').querySelectorAll('[data-role-save]').forEach(b=>b.onclick=async()=>{const uid=b.dataset.roleSave,role=$('bcAdminPlayers').querySelector('[data-role-value="'+uid+'"]')?.value;b.disabled=true;const {error}=await client.rpc('bc_admin_set_role',{p_user_id:uid,p_role:role});b.disabled=false;if(error){bcAdminStatus('Не удалось изменить роль: '+error.message);return}bcAdminStatus('Роль обновлена.');await bcAdminLoad()});
 $('bcAdminChat').innerHTML=cs.map(m=>'<div class="bc-admin-row"><div><b>'+esc(m.username)+' · '+esc(m.room_id)+'</b><small>'+esc(m.content)+' · '+esc(new Date(m.created_at).toLocaleString('ru-RU'))+'</small></div><button class="online-link" data-chat-delete="'+Number(m.id)+'">УДАЛИТЬ</button></div>').join('')||'<small>Сообщений нет.</small>';
 $('bcAdminChat').querySelectorAll('[data-chat-delete]').forEach(b=>b.onclick=async()=>{if(!confirm('Удалить это сообщение?'))return;b.disabled=true;const {error}=await client.rpc('bc_admin_delete_chat_message',{p_message_id:Number(b.dataset.chatDelete)});if(error){bcAdminStatus('Ошибка удаления: '+error.message);b.disabled=false;return}await bcAdminLoad()});
 $('bcAdminDM').innerHTML=ds.map(m=>'<div class="bc-admin-row"><div><b>'+esc(m.sender_username)+' → '+esc(m.recipient_username)+'</b><small>'+esc(m.content)+' · '+esc(new Date(m.created_at).toLocaleString('ru-RU'))+'</small></div><button class="online-link" data-dm-delete="'+Number(m.id)+'">УДАЛИТЬ</button></div>').join('')||'<small>Личных сообщений нет.</small>';
 $('bcAdminDM').querySelectorAll('[data-dm-delete]').forEach(b=>b.onclick=async()=>{if(!confirm('Удалить это личное сообщение?'))return;b.disabled=true;const {error}=await client.rpc('bc_admin_delete_direct_message',{p_message_id:Number(b.dataset.dmDelete)});if(error){bcAdminStatus('Ошибка удаления: '+error.message);b.disabled=false;return}await bcAdminLoad()});
 $('bcAdminReports').innerHTML=rs.map(r=>'<div class="bc-admin-row"><div><b>'+esc(r.reporter_username||'Игрок')+' → '+esc(r.reported_username||'Игрок')+'</b><small>'+esc(r.reason)+' · '+esc(r.created_at?new Date(r.created_at).toLocaleString('ru-RU'):'')+' · '+esc(r.status||'new')+'</small></div>'+(r.status!=='closed'?'<button class="online-link" data-report-resolve="'+Number(r.id)+'">ЗАКРЫТЬ</button>':'<span>ЗАКРЫТА</span>')+'</div>').join('')||'<small>Жалоб нет.</small>';
 $('bcAdminReports').querySelectorAll('[data-report-resolve]').forEach(b=>b.onclick=async()=>{b.disabled=true;const {error}=await client.rpc('bc_admin_resolve_report',{p_report_id:Number(b.dataset.reportResolve)});if(error){bcAdminStatus('Не удалось закрыть жалобу: '+error.message);b.disabled=false;return}await bcAdminLoad()});
 $('bcAdminSanctions').innerHTML=ss.map(s=>'<div class="bc-admin-row"><div><b>'+esc(s.username)+' · '+(s.kind==='account_lock'?'БЛОК ВХОДА':'МУТ ЧАТА')+'</b><small>'+esc(s.reason)+' · '+(s.revoked_at?'СНЯТО':s.expires_at?'до '+esc(new Date(s.expires_at).toLocaleString('ru-RU')):'БЕЗ СРОКА')+'</small></div>'+(s.revoked_at?'':'<button class="online-link" data-sanction-revoke="'+esc(s.id)+'">СНЯТЬ</button>')+'</div>').join('')||'<small>Ограничений нет.</small>';
 $('bcAdminSanctions').querySelectorAll('[data-sanction-revoke]').forEach(b=>b.onclick=async()=>{if(!confirm('Снять это ограничение?'))return;b.disabled=true;const {error}=await client.rpc('bc_admin_revoke_sanction',{p_sanction_id:b.dataset.sanctionRevoke});if(error){bcAdminStatus('Не удалось снять ограничение: '+error.message);b.disabled=false;return}await bcAdminLoad()});
 $('bcAdminAudit').innerHTML=audit.map(a=>'<div class="bc-admin-row"><div><b>'+esc(a.actor_username)+' · '+esc(a.action)+'</b><small>'+esc(a.target_id||'—')+' · '+esc(new Date(a.created_at).toLocaleString('ru-RU'))+' · '+esc(JSON.stringify(a.details||{}))+'</small></div></div>').join('')||'<small>Журнал пока пуст.</small>';
 bcAdminStatus('Данные обновлены. '+(adminRole==='moderator'?'Доступ модератора: игроки и жалобы.':'Доступ владельца/администратора: рассылка, роли, ограничения и журнал действий.'));
}
$('bcAdminSendNotice')?.addEventListener('click',async()=>{
 const title=$('bcAdminNoticeTitle').value.trim(),body=$('bcAdminNoticeBody').value.trim(),target=$('bcAdminNoticeTarget').value.trim(),kind=$('bcAdminNoticeKind').value;
 if(!title)return bcAdminStatus('Введи заголовок уведомления.');
 let uid=null;
 if(target){const {data,error}=await client.from('profiles').select('id,username').eq('username',target).limit(2);if(error||!data?.length)return bcAdminStatus('Игрок не найден. Проверь точный ник.');if(data.length>1)return bcAdminStatus('Найдено несколько игроков — уточни ник.');uid=data[0].id}
 const b=$('bcAdminSendNotice');b.disabled=true;
 const {data,error}=await client.rpc('bc_admin_send_notification',{p_user_id:uid,p_title:title,p_body:body,p_kind:kind});
 b.disabled=false;if(error){bcAdminStatus('Рассылка не отправлена: '+error.message);return}
 $('bcAdminNoticeTitle').value='';$('bcAdminNoticeBody').value='';$('bcAdminNoticeTarget').value='';
 bcAdminStatus('Уведомление отправлено: '+data+' получателей.');await bcAdminLoad();
});
$('bcAdminCreateSanction')?.addEventListener('click',async()=>{
 const target=$('bcAdminSanctionTarget').value.trim(),kind=$('bcAdminSanctionKind').value,reason=$('bcAdminSanctionReason').value.trim(),hours=Number($('bcAdminSanctionHours').value);
 if(!target||!reason)return bcAdminStatus('Укажи ник игрока и причину.');
 const {data:matches,error:findError}=await client.from('profiles').select('id,username').eq('username',target).limit(2);
 if(findError||!matches?.length)return bcAdminStatus('Игрок не найден. Проверь точный ник.');
 if(matches.length>1)return bcAdminStatus('Найдено несколько игроков — уточни ник.');
 const b=$('bcAdminCreateSanction');b.disabled=true;
 const {error}=await client.rpc('bc_admin_set_sanction',{p_user_id:matches[0].id,p_kind:kind,p_reason:reason,p_hours:hours});
 b.disabled=false;if(error){bcAdminStatus('Не удалось применить ограничение: '+error.message);return}
 $('bcAdminSanctionReason').value='';bcAdminStatus('Ограничение применено к '+matches[0].username+'.');await bcAdminLoad();
});
$('bcAdminClearChat').onclick=async()=>{if(!confirm('ТОЧНО удалить ВСЕ сообщения общего чата во всех комнатах? Это действие нельзя отменить.'))return;const {data,error}=await client.rpc('bc_admin_clear_chat');if(error){bcAdminStatus('Ошибка очистки чата: '+error.message);return}bcAdminStatus('Удалено сообщений: '+data);await bcAdminLoad()};
$('bcAdminClearDM').onclick=async()=>{if(!confirm('ТОЧНО удалить ВСЕ личные сообщения всех игроков? Это действие нельзя отменить.'))return;const {data,error}=await client.rpc('bc_admin_clear_direct_messages');if(error){bcAdminStatus('Ошибка очистки личных сообщений: '+error.message);return}bcAdminStatus('Удалено личных сообщений: '+data);await bcAdminLoad()};
$('bcAdminOpen').onclick=async()=>{$('bcAdminPanel').classList.remove('online-hidden');await bcAdminLoad()};
$('bcAdminClose').onclick=()=>$('bcAdminPanel').classList.add('online-hidden');
$('bcAdminRefresh').onclick=bcAdminLoad;
init();
})();