'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'../..');
const www=path.join(root,'bloodchaos-ban/app/src/main/assets/www');
const source=fs.readFileSync(path.join(www,'hikari-autonomy.js'),'utf8');
const gradle=fs.readFileSync(path.join(root,'bloodchaos-ban/app/build.gradle'),'utf8');

function harness(){
 let now=Date.now(),activeTab='home',personalityState={lastGameEvent:null};
 const listeners=new Map(),timers=[],values=new Map(),calls={reactions:[],voices:[]};
 const window={BloodChaosAuth:{isAuthenticated:true,userId:'commander-1'},HikariPersonality:{get state(){return personalityState}},HikariVRM:{react:action=>calls.reactions.push(action)},HikariVoice:{speakDynamic:line=>{calls.voices.push(line);return Promise.resolve(true)}},addEventListener:(name,fn)=>{if(!listeners.has(name))listeners.set(name,[]);listeners.get(name).push(fn)}};
 const document={hidden:false,querySelector:()=>({dataset:{tab:activeTab}}),getElementById:id=>id==='pet'?{classList:{contains:()=>activeTab!=='pet'}}:null,addEventListener:()=>{}};
 class FakeDate extends Date{static now(){return now}}
 const sandbox={window,document,Date:FakeDate,localStorage:{getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,String(value))},setTimeout:fn=>{const t={fn,cancelled:false};timers.push(t);return t},clearTimeout:t=>{if(t)t.cancelled=true},console};
 vm.runInNewContext(source,sandbox,{filename:'hikari-autonomy.js'});
 const dispatch=name=>{for(const fn of listeners.get(name)||[])fn({detail:{}})};
 const flush=()=>{while(timers.length){const t=timers.shift();if(!t.cancelled)t.fn()}};
 return {calls,dispatch,flush,setTab:v=>{activeTab=v},setUser:v=>{window.BloodChaosAuth.userId=v},advance:ms=>{now+=ms},setEvent:e=>{personalityState={lastGameEvent:e};dispatch('bc:hikari-companion-update')},event:(type,line,id='event-1')=>({type,line,id,at:now}),values};
}

test('A pending game event triggers a visual reaction only, never an unsolicited line',()=>{
 const app=harness();app.setEvent(app.event('research_completed','Исследование завершено. Можно двигаться дальше.'));
 app.setTab('pet');app.dispatch('bc-view-changed');app.flush();
 assert.deepEqual(app.calls.reactions,['heart']);
 assert.deepEqual(app.calls.voices,[]);
});

test('Hikari reacts once to an important event while her page is open and deduplicates it',()=>{
 const app=harness();app.setTab('pet');app.dispatch('bc-view-changed');app.flush();
 app.setEvent(app.event('boss_victory','Босс побеждён. Сектор зачищен.','boss-77'));app.flush();
 assert.equal(app.calls.reactions.at(-1),'laugh');
 const count=app.calls.reactions.length;app.dispatch('bc:hikari-companion-update');app.flush();
 assert.equal(app.calls.reactions.length,count);
 assert.deepEqual(app.calls.voices,[]);
});

test('Game events received on another page wait until Hikari is opened',()=>{
 const app=harness();app.setEvent(app.event('contract_claimed','Контракт выполнен, награда подтверждена сервером.'));
 assert.deepEqual(app.calls.reactions,[]);
 app.setTab('pet');app.dispatch('bc-view-changed');app.flush();
 assert.equal(app.calls.reactions[0],'smile');
 assert.deepEqual(app.calls.voices,[]);
});

test('Presented event IDs are isolated per account',()=>{
 const app=harness();app.setTab('pet');app.setEvent(app.event('mission_claimed','Задание выполнено.','same-event'));app.flush();
 const first=app.calls.reactions.length;
 app.setUser('commander-2');app.setEvent(app.event('mission_claimed','Задание выполнено.','same-event'));app.flush();
 assert.equal(app.calls.reactions.length,first+1);
 assert.ok(app.values.has('bc_hikari_autonomy_v1:commander-1'));
 assert.ok(app.values.has('bc_hikari_autonomy_v1:commander-2'));
 assert.deepEqual(app.calls.voices,[]);
});

test('Stale game events are ignored',()=>{
 const app=harness(),oldEvent=app.event('boss_victory','Старое событие.');
 app.advance(13*60*60*1000);app.setEvent(oldEvent);app.setTab('pet');app.dispatch('bc-view-changed');app.flush();
 assert.deepEqual(app.calls.reactions,[]);
 assert.deepEqual(app.calls.voices,[]);
});

test('HIKARI 4.7 retains account-scoped event deduplication',()=>{
 assert.ok(gradle.includes('versionCode'));
 assert.ok(gradle.includes('versionName'));
 assert.ok(source.includes("window.addEventListener('bc:hikari-companion-update'"));
 assert.ok(source.includes('lastPresentedGameEvent'));
});
