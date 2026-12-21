'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'../../bloodchaos-ban/app/src/main/assets/www');
const central=fs.readFileSync(path.join(root,'bcoin-central.js'),'utf8');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');

function getWithTimeout(source=central){
 const start=source.indexOf('const withTimeout=');
 const end=source.indexOf('const loadPanel=',start);
 assert.ok(start>=0&&end>start,'wallet loader must define its bounded request helper');
 const helper=source.slice(start,end);
 return vm.runInNewContext(helper+'\nwithTimeout',{Promise,setTimeout,clearTimeout,Error});
}

test('BCOIN CENTRAL cancels a non-cooperative RPC immediately when its section closes',async()=>{
 const withTimeout=getWithTimeout();
 const controller=new AbortController();
 const never=new Promise(()=>{});
 const pending=withTimeout(never,'BCoin',controller);
 controller.abort();
 await assert.rejects(pending,/Запрос отменён: раздел закрыт или аккаунт изменился/);
 assert.equal(controller.signal.aborted,true);
});

test('BCOIN CENTRAL still enforces a hard deadline when an RPC ignores AbortSignal',async()=>{
 const helperSource=central.replace('},12000);\n   Promise.resolve(promise)', '},15);\n   Promise.resolve(promise)');
 const withTimeout=getWithTimeout(helperSource);
 const controller=new AbortController();
 await assert.rejects(withTimeout(new Promise(()=>{}),'BCoin',controller),/BCoin · превышено время ожидания/);
 assert.equal(controller.signal.aborted,true);
});

test('successful wallet requests clean up abort listeners and preserve their result',async()=>{
 const withTimeout=getWithTimeout();
 const controller=new AbortController();
 const result=await withTimeout(Promise.resolve({data:{balance:123}}),'BCoin',controller);
 assert.deepEqual(JSON.parse(JSON.stringify(result)),{data:{balance:123}});
 controller.abort();
});

test('leaving Central invalidates the old request before a later visit can repaint it',()=>{
 const cancel=central.slice(central.indexOf('function cancelPanelRequests()'),central.indexOf('async function centralAction'));
 assert.match(cancel,/seq\+\+/);
 assert.match(cancel,/controller\.abort\(\)/);
 assert.match(cancel,/activePanelControllers\.clear\(\)/);
 assert.match(cancel,/busy=false/);
 assert.match(central,/request!==seq/);\n assert.match(central,/activeUserId!==requestUserId/);
 assert.ok(central.includes(\"window.addEventListener('bc-view-changed',()=>{if(root.classList.contains('hidden')){cancelPanelRequests()\"));
});

test('BCOIN CENTRAL stays lazy-loaded and never blocks the home screen during app startup',()=>{
 const loaderStart=html.indexOf('const groups=');
 const loaderEnd=html.indexOf('</script>',loaderStart);
 const loader=html.slice(loaderStart,loaderEnd);
 assert.ok(loaderStart>=0&&loaderEnd>loaderStart);
 assert.match(loader,/window\.addEventListener\('bc-view-changed',ensureActiveSection\)/);
 assert.match(loader,/window\.setTimeout\(ensureActiveSection,120\)/);
 const afterNavigationHook=loader.slice(loader.indexOf("window.addEventListener('bc-view-changed',ensureActiveSection);"));\n assert.doesNotMatch(afterNavigationHook,/activeLoad=loadGroup/);
 assert.match(loader,/Тайм-аут загрузки модуля/);
 assert.match(loader,/pending\.has\(src\)/);
});

test('Central reliability patch does not change wallet fields, BCoin operations or database schema',()=>{
 for(const field of ['state.balance','state.earned','state.spent','state.dailyEarned','state.inventory'])assert.ok(central.includes(field),field);
 assert.match(central,/window\.BloodChaosCoinAPI/);
 assert.match(central,/window\.BloodChaosCoinContractsAPI/);
 assert.match(central,/reason!=='already_claimed'/);
 assert.match(central,/result\?\.data\?\.claimed/);
 assert.doesNotMatch(central,/supabase\.from\(|create table|drop table|delete from/i);
});
