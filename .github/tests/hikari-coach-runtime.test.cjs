'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..','..');
const coachSource=fs.readFileSync(path.join(root,'bloodchaos-ban/app/src/main/assets/www/hikari-coach.js'),'utf8');
const guideSource=fs.readFileSync(path.join(root,'bloodchaos-ban/app/src/main/assets/www/hikari-guide.js'),'utf8');
const aiSource=fs.readFileSync(path.join(root,'bloodchaos-ban/app/src/main/assets/www/hikari-ai.js'),'utf8');
const html=fs.readFileSync(path.join(root,'bloodchaos-ban/app/src/main/assets/www/index.html'),'utf8');

function harness(){
 const listeners={};
 let observerCallback=null;
 const body={};
 class Observer{constructor(fn){observerCallback=fn}observe(){}}
 const document={body,addEventListener(type,fn){listeners[type]=fn}};
 const window={HikariGuide:{getCurrentSection:()=> 'bcoin-central'}};
 const context={window,document,MutationObserver:Observer,getComputedStyle:()=>({display:'block',visibility:'visible'}),Date,console};
 vm.runInNewContext(coachSource,context);
 const element=(props={})=>({
  nodeType:1,hidden:false,disabled:false,id:'',className:'',textContent:'',innerText:'',
  getAttribute(name){return props[name]??null},
  getBoundingClientRect(){return {width:100,height:30}},
  closest(selector){return String(selector).includes('#hikari-dialogue')||String(selector).includes('[data-hikari-private]')?null:this},matches(){return false},querySelectorAll(){return []},
  ...props
 });
 return {api:window.HikariCoach,listeners,mutate(target){observerCallback([{target}])},element};
}

test('session coach captures safe button labels and visible error messages',()=>{
 const h=harness();
 const button=h.element({textContent:'ОТКРЫТЬ КОНТРАКТЫ',id:'openContracts'});
 h.listeners.click({target:{closest:()=>button}});
 const error=h.element({id:'bcCentralError',className:'error',textContent:'Ошибка: сервер не ответил. Повтори позже.'});
 h.mutate(error);
 const report=h.api.getDiagnostics();
 assert.match(report,/ОТКРЫТЬ КОНТРАКТЫ/);
 assert.match(report,/сервер не ответил/);
 assert.match(h.api.explainLastError(),/bcCentralError|сервер не ответил/);
});

test('session coach does not record text fields, passwords, email addresses or form values',()=>{
 const h=harness();
 const password=h.element({type:'password',matches(selector){return selector.includes('input[type="password"]')}});
 h.listeners.change({target:password});
 const email=h.element({type:'email',matches(selector){return selector.includes('input[type="email"]')}});
 h.listeners.change({target:email});
 const button=h.element({textContent:'Войти'});
 h.listeners.click({target:{closest:()=>button}});
 const report=h.api.getDiagnostics();
 assert.match(report,/Войти/);
 assert.doesNotMatch(report,/password|email|@/i);
 assert.equal(/localStorage|BloodChaos.*API/.test(coachSource),false);
 assert.equal(coachSource.includes('.rpc('),false);
});

test('Steel Arena session coach observes in-game controls and objective outcomes',()=>{
 assert.match(coachSource,/attachSteelFrame/);
 assert.match(coachSource,/objectiveValue/);
 assert.match(coachSource,/waveTimerValue/);
 assert.match(coachSource,/doc\.addEventListener\('click'/);
});

test('HIKARI explains errors and reviews recent actions using session context',()=>{
 assert.match(guideSource,/разбери ошибку\|разбор ошибки\|почему ошибка/);
 assert.match(guideSource,/разбери последнюю попытку/);
 assert.match(guideSource,/window\.HikariCoach\?\.getDiagnostics/);
 assert.match(aiSource,/window\.HikariCoach\?\.getContext\?\.\(\)/);
 assert.match(aiSource,/wantsCoachAnalysis/,'error analysis remains available through the normal Hikari chat');
 assert.match(aiSource,/HikariCoach\?\.explainLastError/,'the coach still provides a local fallback without a separate button');
 assert.doesNotMatch(aiSource,/hikariGuideError/,'the removed error shortcut must not leave a dead handler');
 assert.doesNotMatch(html,/id="hikariGuideError"/,'the redundant error button stays out of the Hikari UI');
 assert.match(html,/src="hikari-coach\.js"><\/script><script src="hikari-guide\.js"/);
});
