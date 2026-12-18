'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..','..');
const source=fs.readFileSync(path.join(root,'bloodchaos-ban/app/src/main/assets/www/hikari-learning.js'),'utf8');
function harness(snapshotApi=null){
 const store=new Map(),listeners={};let current='home';
 const localStorage={getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
 const sections=[{id:'home',label:'Главная'},{id:'command-center',label:'COMMAND CENTER'},{id:'training',label:'Командирская тренировка'},{id:'steel',label:'Steel Arena'}];
 const window={BloodChaosAuth:{isAuthenticated:true,userId:'account-A'},HikariGuide:{sections,getCurrentSection:()=>current},BloodChaosHikariLearningSnapshotAPI:snapshotApi,addEventListener:(n,fn)=>{(listeners[n]??=[]).push(fn)},confirm:()=>true};
 const document={readyState:'complete',getElementById:()=>null,addEventListener(){}};
 vm.runInNewContext(source,{window,document,localStorage,Date,Math,JSON,String,Array,Object,Set,RegExp,Promise,setTimeout,clearTimeout,AbortController});
 return {api:window.HikariLearning,store,window,listeners,setCurrent:v=>current=v};
}
test('tracks visited game sections without recording server completion',async()=>{
 const h=harness();
 assert.equal(h.api.progress().visitedCount,1);
 h.setCurrent('command-center');h.listeners['bc-view-changed'].forEach(fn=>fn());
 assert.equal(h.api.progress().visitedCount,2);
 assert.equal(h.api.progress().completedCount,0);
 assert.match(await h.api.getContext(),/локальные данные/);
});
test('only explicit user confirmation marks a section as learned',async()=>{
 const h=harness();h.setCurrent('training');
 const result=await h.api.handleRequest('Отметь этот урок как изученный');
 assert.equal(result.handled,true);
 assert.match(result.answer,/по твоему подтверждению/);
 assert.equal(h.api.progress().completedCount,1);
 assert.equal(h.api.progress().completed[0].label,'Командирская тренировка');
 assert.match(h.api.summary(),/не серверная отметка/);
});
test('learning profile is isolated per account and guest',()=>{
 const h=harness();h.setCurrent('steel');h.api.markComplete();
 h.window.BloodChaosAuth.userId='account-B';h.listeners['bc:auth-identity'].forEach(fn=>fn());
 assert.equal(h.api.progress().completedCount,0);
 h.window.BloodChaosAuth.userId='account-A';h.listeners['bc:auth-state'].forEach(fn=>fn());
 assert.equal(h.api.progress().completedCount,1);
});
test('recommendations use visited and explicitly learned sections',()=>{
 const h=harness();h.setCurrent('command-center');h.api.track();
 assert.match(h.api.recommendation(),/COMMAND CENTER/);
 h.api.markComplete();
 assert.match(h.api.recommendation(),/незнакомый раздел/);
});
test('HIKARI reads real account progress from the server snapshot and keeps it separate from local learning',async()=>{
 const snapshot={load:async()=>({data:{
  commandCenter:{departmentLevels:{research:2,security:3},totalUpgrades:8,activeResearch:'hikari_core',unlockedTechnologies:['a','b']},
  research:{completedCount:3},departmentOperations:{claimed:['a','b'],commendationPoints:5},
  weeklyContracts:{claimed:['weekly-a']},commanderTraining:{solved:['one','two'],bonusClaimed:true},
  weeklyExam:{completed:true,bestScore:4},projectBloodCampaign:{currentPhase:3,secretEndingUnlocked:true,secretClueCount:4,archivedSceneCount:6},
  underground:{profile:{difficulty:'hard'},story:{currentStage:2},bosses:{battles:5,wins:2,latestState:'won'},rooms:[{roomId:'a'}],achievementCount:1,endingCount:2},
  steelArena:{completedRuns:6,wins:4,bestValidatedWave:8,bestValidatedKills:19},arcade:{runner:4},defense:{turretLevel:2,shieldLevel:1,sensorLevel:3,lastAlertSuccess:true}
 }})};
 const h=harness(snapshot);
 const context=await h.api.getContext();
 assert.match(context,/ПОДТВЕРЖДЁННЫЙ ИГРОВОЙ ПРОГРЕСС ИЗ СЕРВЕРА/);
 assert.match(context,/Завершённые исследования: 3/);
 assert.match(context,/UNDERGROUND · битвы с боссами: 5, побед: 2/);
 assert.match(context,/STEEL ARENA · завершённые забеги: 6, победы: 4/);
 assert.match(context,/PROJECT BLOOD · найдено секретных улик: 4/);
 assert.match(context,/UNDERGROUND · выбранная сложность: hard/);
 assert.match(context,/STEEL ARENA · лучшее подтверждённое число уничтожений: 19/);
 assert.match(context,/Оборона базы · последняя тревога отражена успешно: да/);
 assert.doesNotMatch(context,/баланс BCoin:\s*\d|XP:\s*\d|покупки:\s*\d/i);
 const command=await h.api.handleRequest('Покажи мой игровой прогресс');
 assert.equal(command.handled,true);
 assert.match(command.answer,/АКТУАЛЬНЫЙ ИГРОВОЙ ПРОГРЕСС ИЗ СЕРВЕРА/);
});
test('does not call game economy, pet, reward, or save APIs',()=>{
 assert.doesNotMatch(source,/BloodChaosCoinAPI|BloodChaosPetAPI|claimReward|deleteSave|clearGameSave/i);
});

test('learning profile is loaded after the guide and before the shared AI dialogue',()=>{
 const html=fs.readFileSync(path.join(root,'bloodchaos-ban/app/src/main/assets/www/index.html'),'utf8');
 const ai=fs.readFileSync(path.join(root,'bloodchaos-ban/app/src/main/assets/www/hikari-ai.js'),'utf8');
 const workflow=fs.readFileSync(path.join(root,'.github/workflows/bloodchaos-validation.yml'),'utf8');
 assert.match(html,/hikari-guide\.js"><\/script><script src="hikari-memory\.js"><\/script><script src="hikari-learning\.js"><\/script><script src="hikari-ai\.js/);
 assert.match(html,/id="hikariLearningList"/);
 assert.match(html,/id="hikariLearningMark"/);
 assert.match(html,/id="hikariLearningSync"/);
 assert.match(source,/hikariLearningSync/);
 assert.match(ai,/window\.HikariLearning\?\.handleRequest\?\.\(question\)/);
 assert.match(ai,/window\.HikariLearning\?\.getContext\?\.\(\)/);
 assert.match(workflow,/hikari-learning-runtime\.test\.cjs/);
});
