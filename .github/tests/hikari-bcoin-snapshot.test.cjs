'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const root=path.join(__dirname,'..','..');
const www=path.join(root,'bloodchaos-ban/app/src/main/assets/www');
const central=fs.readFileSync(path.join(www,'bcoin-central.js'),'utf8');
const learning=fs.readFileSync(path.join(www,'hikari-learning.js'),'utf8');
const ai=fs.readFileSync(path.join(www,'hikari-ai.js'),'utf8');

function learningHarness(snapshot){
 const store=new Map(),listeners=new Map();
 const window={
  BloodChaosAuth:{isAuthenticated:true,userId:'account-A'},
  HikariGuide:{sections:[],getCurrentSection:()=>''},
  BloodChaosCentralSnapshot:()=>snapshot,
  addEventListener:(name,fn)=>{if(!listeners.has(name))listeners.set(name,[]);listeners.get(name).push(fn)}
 };
 const document={readyState:'complete',getElementById:()=>null,addEventListener(){}};
 const localStorage={getItem:key=>store.get(key)||null,setItem:(key,value)=>store.set(key,String(value)),removeItem:key=>store.delete(key)};
 vm.runInNewContext(learning,{window,document,localStorage,Date,Math,JSON,String,Array,Object,Set,Number,Intl,RegExp,Promise,Error,setTimeout,clearTimeout});
 return {window,listeners,api:window.HikariLearning};
}

test('BCOIN CENTRAL publishes only a fresh read-only snapshot for the active account',()=>{
 const start=central.indexOf('window.BloodChaosCentralSnapshot=()=>{');
 const end=central.indexOf('function escapeText',start);
 assert.ok(start>=0&&end>start,'wallet snapshot accessor must exist');
 const accessor=central.slice(start,end);
 assert.match(central,/stateUserId!==uid/,'wallet state must match the authenticated account');
 assert.match(accessor,/Date\.now\(\)-stateLoadedAt>90000/,'wallet snapshot must expire instead of exposing stale balances');
 assert.match(central,/lastLoadedAt=0;lastLoadedUserId='';stateLoadedAt=0;contractsLoadedAt=0;trainingLoadedAt=0;\s*const request=\+\+seq/,'any dashboard refresh must invalidate the previous wallet and daily task snapshots until fresh data returns');
 assert.match(accessor,/recentLedger/);
 assert.doesNotMatch(accessor,/BloodChaosCoinAPI|\.action\s*\(|\.rpc\s*\(/,'the snapshot must never trigger a request or mutation');
 assert.match(central,/window\.addEventListener\('bc:auth-identity'/,'account identity changes must invalidate the old wallet');
 assert.match(central,/bc:coins-updated',[\s\S]*stateLoadedAt=0/,'coin changes must invalidate the old wallet snapshot even while the panel is hidden');
 assert.match(central,/request!==seq\|\|String\(window\.BloodChaosAuth\?\.userId\|\|''\)!==requestUserId/,'late wallet responses must be discarded after an account switch');
});

test('HIKARI receives balance, earned/spent totals, daily earnings, inventory and recent ledger',async()=>{
 const h=learningHarness({
  balance:12345,earned:25000,spent:12655,dailyEarned:420,inventoryCount:7,
  recentLedger:[{amount:120,description:'Награда за контракт',createdAt:'2026-12-19'}],generatedAt:Date.now()
 });
 const context=await h.api.getContext();
 assert.match(context,/Текущий баланс: .*BC/);
 assert.match(context,/Всего заработано: .*BC/);
 assert.match(context,/Всего потрачено: .*BC/);
 assert.match(context,/Заработано сегодня: .*BC/);
 assert.match(context,/Предметов в инвентаре: 7/);
 assert.match(context,/Награда за контракт/);
 assert.match(context,/только чтение/);
 assert.match(ai,/свежий снимок BCOIN CENTRAL/,'HIKARI instructions must recognize the separate wallet snapshot');
});

test('HIKARI never invents BCoin values when the central wallet is not loaded or fresh',async()=>{
 const h=learningHarness(null);
 const context=await h.api.getContext();
 assert.match(context,/свежий снимок кошелька сейчас недоступен/);
 assert.doesNotMatch(context,/Текущий баланс:/);
});

test('wallet context is never returned after HIKARI learning account changes mid-request',async()=>{
 let resolveSnapshot;
 const store=new Map(),listeners=new Map();
 const window={
  BloodChaosAuth:{isAuthenticated:true,userId:'account-A'},
  HikariGuide:{sections:[],getCurrentSection:()=>''},
  BloodChaosCentralSnapshot:()=>({balance:999,earned:999,spent:0,dailyEarned:0,inventoryCount:0,recentLedger:[]}),
  BloodChaosHikariLearningSnapshotAPI:{load:()=>new Promise(resolve=>{resolveSnapshot=resolve})},
  addEventListener:(name,fn)=>{if(!listeners.has(name))listeners.set(name,[]);listeners.get(name).push(fn)}
 };
 const document={readyState:'complete',getElementById:()=>null,addEventListener(){}};
 const localStorage={getItem:key=>store.get(key)||null,setItem:(key,value)=>store.set(key,String(value)),removeItem:key=>store.delete(key)};
 vm.runInNewContext(learning,{window,document,localStorage,Date,Math,JSON,String,Array,Object,Set,Number,Intl,RegExp,Promise,Error,setTimeout,clearTimeout});
 const pending=window.HikariLearning.getContext();
 await new Promise(resolve=>setImmediate(resolve));
 window.BloodChaosAuth.userId='account-B';
 for(const fn of listeners.get('bc:auth-state')||[])fn({detail:{authenticated:true,userId:'account-B'}});
 resolveSnapshot({data:{commandCenter:{totalUpgrades:1}}});
 assert.equal(await pending,'');
});
