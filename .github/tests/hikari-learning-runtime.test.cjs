'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..','..');
const source=fs.readFileSync(path.join(root,'bloodchaos-ban/app/src/main/assets/www/hikari-learning.js'),'utf8');
function harness(){
 const store=new Map(),listeners={};let current='home';
 const localStorage={getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
 const sections=[{id:'home',label:'Главная'},{id:'command-center',label:'COMMAND CENTER'},{id:'training',label:'Командирская тренировка'},{id:'steel',label:'Steel Arena'}];
 const window={BloodChaosAuth:{isAuthenticated:true,userId:'account-A'},HikariGuide:{sections,getCurrentSection:()=>current},BloodChaosCentralSnapshot:()=>({balance:1250,earned:2400,spent:1150,dailyEarned:200,inventoryCount:7,ledger:[{description:'Контракт',amount:200}]}),addEventListener:(n,fn)=>{(listeners[n]??=[]).push(fn)},confirm:()=>true};
 const document={readyState:'complete',getElementById:()=>null,addEventListener(){}};
 vm.runInNewContext(source,{window,document,localStorage,Date,Math,JSON,String,Array,Object,Set,RegExp});
 return {api:window.HikariLearning,store,window,listeners,setCurrent:v=>current=v};
}
test('tracks visited game sections without recording server completion',()=>{
 const h=harness();
 assert.equal(h.api.progress().visitedCount,1);
 h.setCurrent('command-center');h.listeners['bc-view-changed'].forEach(fn=>fn());
 assert.equal(h.api.progress().visitedCount,2);
 assert.equal(h.api.progress().completedCount,0);
 assert.match(h.api.getContext(),/не серверная игровая статистика/);
});
test('only explicit user confirmation marks a section as learned',()=>{
 const h=harness();h.setCurrent('training');
 const result=h.api.handleRequest('Отметь этот урок как изученный');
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
test('HIKARI reads the already-loaded BCoin Central snapshot without performing wallet actions',()=>{
 const h=harness();
 assert.match(h.api.getContext(),/АКТУАЛЬНЫЙ СНИМОК BCOIN CENTRAL/);
 assert.match(h.api.getContext(),/1250 BC/);
 const result=h.api.handleRequest('Сколько у меня BC?');
 assert.equal(result.handled,true);
 assert.match(result.answer,/1\s?250 BCoin/);
 assert.match(result.answer,/7 предметов/);
});
test('HIKARI reports wallet as not loaded instead of guessing when no snapshot exists',()=>{
 const h=harness();h.window.BloodChaosCentralSnapshot=()=>null;
 const result=h.api.handleRequest('Покажи баланс');
 assert.equal(result.handled,true);
 assert.match(result.answer,/не загрузился/);
});
test('Blood Central exposes a read-only wallet snapshot and never triggers a new RPC for HIKARI',()=>{
 const central=fs.readFileSync(path.join(root,'bloodchaos-ban/app/src/main/assets/www/bcoin-central.js'),'utf8');
 assert.match(central,/window\.BloodChaosCentralSnapshot=\(\)=>/);
 assert.match(central,/if\(!authenticated\|\|!window\.BloodChaosAuth\?\.isAuthenticated\|\|!state\)return null/);
 assert.match(central,/inventoryCount:Array\.isArray\(state\.inventory\)\?state\.inventory\.length:0/);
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
 assert.match(ai,/window\.HikariLearning\?\.handleRequest\?\.\(question\)/);
 assert.match(ai,/window\.HikariLearning\?\.getContext\?\.\(\)/);
 assert.match(workflow,/hikari-learning-runtime\.test\.cjs/);
});
