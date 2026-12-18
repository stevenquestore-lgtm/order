'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const root=path.join(__dirname,'..','..');
const source=fs.readFileSync(path.join(root,'bloodchaos-ban/app/src/main/assets/www/hikari-ai.js'),'utf8');

function harness(){
 const storage=new Map(),listeners=new Map(),nodes=new Map();
 const makeNode=()=>({
  hidden:false,disabled:false,textContent:'',value:'',style:{},scrollTop:0,scrollHeight:0,
  classList:{toggle(){},add(){},remove(){}},
  setAttribute(){},addEventListener(){},append(){},appendChild(){},replaceChildren(){},
  insertAdjacentElement(){},remove(){},closest(){return null}
 });
 const ids=['hikariListenButton','hikariVoiceStatus','petSpeech','hikariReplyShell','hikariStopSpeaking','hikariGuideExplain','hikariGuideSteps','hikariGuideNext','hikariGuideError','hikariChatForm','hikariChatInput','hikariChatLog','hikariChatSend'];
 for(const id of ids)nodes.set(id,makeNode());
 const document={
  readyState:'complete',
  getElementById:id=>nodes.get(id)||null,
  createElement:()=>makeNode(),
  addEventListener(){},
 };
 const localStorage={
  getItem:key=>storage.has(key)?storage.get(key):null,
  setItem:(key,value)=>storage.set(key,String(value)),
  removeItem:key=>storage.delete(key)
 };
 let resolveRequest;
 const pending=[];
 const window={
  BloodChaosAuth:{isAuthenticated:true,userId:'account-A'},
  addEventListener:(name,fn)=>{if(!listeners.has(name))listeners.set(name,[]);listeners.get(name).push(fn)},
  dispatchEvent:event=>{for(const fn of listeners.get(event.type)||[])fn(event)},
  HikariLearning:{handleRequest:()=>null,getContext:()=>''},
  HikariMemory:{handleRequest:()=>null,context:()=>''},
  HikariGuide:{handleRequest:()=>null,getContext:()=>''},
  HikariCoach:{getContext:()=>''},
  BloodChaosOnline:{askBloodAI:()=>new Promise(resolve=>{resolveRequest=resolve;pending.push(()=>resolveRequest)})}
 };
 const context={window,document,localStorage,console,Date,Math,JSON,String,Array,Object,RegExp,Promise,Set,Map,Error};
 vm.runInNewContext(source,context);
 return {window,storage,listeners,nodes,resolve:value=>resolveRequest(value),pending};
}

test('an in-flight HIKARI answer cannot cross into another account history',async()=>{
 const h=harness();
 const first=h.window.HikariAI.ask('Вопрос аккаунта A');
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(typeof h.resolve,'function');
 h.window.BloodChaosAuth.userId='account-B';
 for(const fn of h.listeners.get('bc:auth-state')||[])fn({detail:{authenticated:true,userId:'account-B'}});
 h.resolve('Ответ аккаунту A');
 await first;
 const accountA=JSON.parse(h.storage.get('bc_hikari_ai_dialogue_account-A'));
 assert.deepEqual(accountA.map(item=>item.role),['user']);
 assert.equal(h.storage.has('bc_hikari_ai_dialogue_account-B'),false);
});

test('the newly selected account can continue its own independent dialogue',async()=>{
 const h=harness();
 h.window.BloodChaosAuth.userId='account-B';
 for(const fn of h.listeners.get('bc:auth-state')||[])fn({detail:{authenticated:true,userId:'account-B'}});
 const second=h.window.HikariAI.ask('Вопрос аккаунта B');
 await new Promise(resolve=>setImmediate(resolve));
 h.resolve('Ответ аккаунту B');
 await second;
 const accountB=JSON.parse(h.storage.get('bc_hikari_ai_dialogue_account-B'));
 assert.deepEqual(accountB.map(item=>item.role),['user','assistant']);
 assert.equal(accountB[0].content,'Вопрос аккаунта B');
 assert.equal(accountB[1].content,'Ответ аккаунту B');
 assert.equal(h.storage.has('bc_hikari_ai_dialogue_account-A'),false);
});

test('account identity is captured and stale callbacks are guarded in HIKARI source',()=>{
 assert.match(source,/const requestAccount=historyAccount,requestGeneration=sessionGeneration,requestHistory=history/);
 assert.match(source,/if\(!isCurrent\(\)\)return/);
 assert.match(source,/save\(requestAccount,requestHistory\)/);
 assert.match(source,/const switchAccount=\(\)=>\{const next=accountId\(\);if\(next===historyAccount\)return;sessionGeneration\+\+/);
});
