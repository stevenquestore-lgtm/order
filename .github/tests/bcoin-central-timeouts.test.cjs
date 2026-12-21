'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'../../bloodchaos-ban/app/src/main/assets/www');
const central=fs.readFileSync(path.join(root,'bcoin-central.js'),'utf8');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');

test('every interactive BCOIN CENTRAL Supabase action has a hard 12-second deadline',()=>{
 assert.match(central,/async function centralAction\(api,\.\.\.args\)/);
 assert.match(central,/Promise\.race\(\[request,deadline,externalAbort\]\)/);
 assert.match(central,/setTimeout\(\(\)=>\{controller\.abort\(\);reject\(new Error\('Сервер не ответил за 12 секунд/);
 assert.match(central,/finally\{clearTimeout\(timer\);removeExternalAbort\(\);\}/);
 for(const mapping of ['BloodChaosUndergroundCodexAPI,0','BloodChaosUndergroundStoryAPI,2','BloodChaosUndergroundRoomsAPI,3','BloodChaosUndergroundAPI,3','BloodChaosUndergroundBossAPI,4','BloodChaosCommanderTrainingAPI,3','BloodChaosCommanderWeeklyExamAPI,2','BloodChaosCoinContractsAPI,2'])assert.ok(central.includes(mapping),'signal options must use the final API parameter: '+mapping);
 for(const api of ['BloodChaosUndergroundStoryAPI','BloodChaosUndergroundRoomsAPI','BloodChaosUndergroundAPI','BloodChaosUndergroundBossAPI','BloodChaosCommanderTrainingAPI','BloodChaosCommanderWeeklyExamAPI','BloodChaosCoinContractsAPI']){
  assert.ok(central.includes('centralAction(window.'+api+','),'missing deadline wrapper for '+api);
  assert.equal(central.includes('window.'+api+'.action('),false,'unbounded direct action remains for '+api);
 }
});

test('a Supabase request that ignores AbortSignal still rejects on the hard deadline',async()=>{
 const start=central.indexOf('async function centralAction(api,...args){');
 const end=central.indexOf('const money=n=>',start);
 const helper=central.slice(start,end).replace('12000','15')+';centralAction';
 const api={action(...args){this.args=args;return new Promise(()=>{});}};
 const window={BloodChaosUndergroundStoryAPI:{},BloodChaosUndergroundCodexAPI:{},BloodChaosUndergroundRoomsAPI:api,BloodChaosUndergroundAPI:{},BloodChaosUndergroundBossAPI:{},BloodChaosCommanderTrainingAPI:{},BloodChaosCommanderWeeklyExamAPI:{},BloodChaosCoinContractsAPI:{}};
 const call=vm.runInNewContext(helper,{window,AbortController,setTimeout,clearTimeout,Promise,Map,Object,Array,Error});
 await assert.rejects(call(api,'load'),/12 секунд/);
 assert.equal(api.args.length,4,'room API must receive its three domain arguments and options');
 assert.equal(api.args[0],'load');
 assert.equal(api.args[1],null);
 assert.equal(api.args[2],null);
 assert.equal(api.args[3].signal.aborted,true,'deadline must abort the Supabase request');
});

test('account cancellation is propagated into the timed request and settles immediately',async()=>{
 const start=central.indexOf('async function centralAction(api,...args){');
 const end=central.indexOf('const money=n=>',start);
 const helper=central.slice(start,end).replace('12000','150');
 const api={action(...args){this.args=args;return new Promise(()=>{});}};
 const window={BloodChaosUndergroundStoryAPI:{},BloodChaosUndergroundCodexAPI:{},BloodChaosUndergroundRoomsAPI:api,BloodChaosUndergroundAPI:{},BloodChaosUndergroundBossAPI:{},BloodChaosCommanderTrainingAPI:{},BloodChaosCommanderWeeklyExamAPI:{},BloodChaosCoinContractsAPI:{}};
 const call=vm.runInNewContext(helper+';centralAction',{window,AbortController,setTimeout,clearTimeout,Promise,Map,Object,Array,Error});
 const external=new AbortController();
 const pending=call(api,'claim','room01',null,{signal:external.signal});
 external.abort();
 await assert.rejects(pending,/Запрос отменён/);
 assert.equal(api.args[3].signal.aborted,true);
});

test('deferred UNDERGROUND and task panels cannot remain pending after a non-cooperative request',()=>{
 const start=central.indexOf('const runDeferredJob=async');
 const end=central.indexOf('const tracked=pending.finally',start);
 const runner=central.slice(start,end);
 assert.match(runner,/await centralAction\(api,\.\.\.args\)/);
 assert.doesNotMatch(runner,/setTimeout\(\(\)=>controller\.abort\(\)/);
 assert.match(central,/deferredPending\[group\]=null/);
 assert.match(central,/showDeferredFailure\(group,label,error\)/);
 assert.match(central,/data-bc-central-retry-deferred/);
 assert.match(central,/const tracked=pending\.finally/);
 assert.match(central,/document\.querySelectorAll\('\[data-bc-central-retry-deferred=/);
 assert.match(central,/Math\.min\(2,jobs\.length\)/);
});

test('essential wallet panels retain their independent timeout and failure isolation',()=>{
 assert.match(central,/const withTimeout=\(promise,label,controller\)/);
 assert.match(central,/const loadPanel=async/);
 assert.match(central,/failures\.push\(label/);
 assert.match(central,/Остальные разделы доступны/);
 assert.match(central,/if\(request===seq\)busy=false/);
});

test('BCOIN reward and progression actions still rely on server-confirmed idempotent results',()=>{
 assert.match(central,/reason!=='already_claimed'/);
 assert.match(central,/result\?\.data\?\.claimed/);
 assert.match(central,/type:'underground_operation_claimed'/);
 assert.match(central,/type:'secret_room_opened'/);
 assert.match(central,/type:'boss_victory'/);
});

test('wallet failure never hides the parent that contains the visible retry message',()=>{
 const walletFailure=central.slice(central.indexOf('if(!walletReady){'),central.indexOf('// The wallet is the critical path'));
 assert.match(html,/id="bcCentralDashboard"[\s\S]*?id="bcCentralError"/,'the retry/error host is nested inside the dashboard');
 assert.match(walletFailure,/dashboard\.classList\.remove\('hidden'\)/);
 assert.doesNotMatch(walletFailure,/dashboard\.classList\.add\('hidden'\)/);
 const loadStart=central.indexOf('async function load(force=false)');
 const catchStart=central.indexOf('}catch(error){',loadStart);
 const catchEnd=central.indexOf('}finally{if(request===seq)',catchStart);
 const catchBlock=central.slice(catchStart,catchEnd);
 assert.match(catchBlock,/bcCentralDashboard'\)\.classList\.remove\('hidden'\)/);
 assert.doesNotMatch(catchBlock,/classList\.toggle\('hidden',!walletReady\)/);
});
