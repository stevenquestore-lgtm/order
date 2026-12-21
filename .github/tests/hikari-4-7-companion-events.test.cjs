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

function harness(options={}){
 let now=options.now||new Date('2026-12-21T10:00:00Z').getTime(),activeTab=options.tab||'home';
 const listeners=new Map(),timers=[],values=new Map();
 values.set('bc_tank_pet_local_v1',JSON.stringify({voiceEnabled:options.voiceEnabled!==false}));
 const status={textContent:''},page={classList:{contains:()=>activeTab!=='pet'}},calls={reactions:[],voices:[]};
 let personalityState={lastGameEvent:null};
 const window={
  BloodChaosAuth:{isAuthenticated:true,userId:options.userId||'commander-1'},
  HikariPersonality:{get state(){return personalityState}},
  HikariVRM:{react:action=>calls.reactions.push(action)},
  HikariVoice:{speakDynamic:line=>{calls.voices.push(line);return Promise.resolve(true)}},
  addEventListener:(name,fn)=>{if(!listeners.has(name))listeners.set(name,[]);listeners.get(name).push(fn)}
 };
 const document={hidden:false,activeElement:null,querySelector:()=>({dataset:{tab:activeTab}}),getElementById:id=>id==='pet'?page:id==='hikariReactionStatus'?status:null,addEventListener:()=>{}};
 class FakeDate extends Date{static now(){return now}}
 const sandbox={window,document,Date:FakeDate,localStorage:{getItem:key=>values.has(key)?values.get(key):null,setItem:(key,value)=>values.set(key,String(value))},setTimeout:fn=>{const timer={fn,cancelled:false};timers.push(timer);return timer},clearTimeout:timer=>{if(timer)timer.cancelled=true},console};
 vm.runInNewContext(source,sandbox,{filename:'hikari-autonomy.js'});
 const dispatch=name=>{for(const fn of listeners.get(name)||[])fn({detail:{}})};
 const flush=()=>{while(timers.length){const timer=timers.shift();if(!timer.cancelled)timer.fn()}};
 return {calls,status,dispatch,flush,setTab:value=>{activeTab=value},setUser:value=>{window.BloodChaosAuth.userId=value},advance:ms=>{now+=ms},setEvent:event=>{personalityState={lastGameEvent:event};dispatch('bc:hikari-companion-update')},event:(type,line,id='event-1')=>({type,line,id,at:now}),getStorage:key=>values.get(key)};
}

test('A pending game event takes priority over a generic greeting when HIKARI opens',()=>{
 const app=harness();
 app.setEvent(app.event('research_completed','Исследование завершено. Можно двигаться дальше.'));
 app.setTab('pet');app.dispatch('bc-view-changed');app.flush();
 assert.equal(app.status.textContent,'Исследование завершено. Можно двигаться дальше.');
 assert.deepEqual(app.calls.reactions,['heart']);
 assert.equal(app.calls.voices[0],app.status.textContent);
});

test('HIKARI reacts immediately to an important event while her page is open and deduplicates it',()=>{
 const app=harness();app.setTab('pet');app.dispatch('bc-view-changed');app.flush();
 app.setEvent(app.event('boss_victory','Босс побеждён. Сектор зачищен.','boss-77'));app.flush();
 assert.equal(app.status.textContent,'Босс побеждён. Сектор зачищен.');
 assert.equal(app.calls.reactions.at(-1),'laugh');
 const count=app.calls.voices.length;
 app.dispatch('bc:hikari-companion-update');app.flush();
 assert.equal(app.calls.voices.length,count);
});

test('Game events received on another page wait until HIKARI is opened',()=>{
 const app=harness();app.setEvent(app.event('contract_claimed','Контракт выполнен, награда подтверждена сервером.'));
 assert.equal(app.calls.voices.length,0);
 app.setTab('pet');app.dispatch('bc-view-changed');app.flush();
 assert.match(app.status.textContent,/Контракт выполнен/);
 assert.equal(app.calls.reactions[0],'smile');
});

test('Presented event IDs are isolated per account',()=>{
 const app=harness();app.setTab('pet');app.setEvent(app.event('mission_claimed','Задание выполнено.','same-event'));app.flush();
 const first=app.calls.voices.length;
 app.setUser('commander-2');app.setEvent(app.event('mission_claimed','Задание выполнено.','same-event'));app.flush();
 assert.equal(app.calls.voices.length,first+1);
 assert.ok(app.getStorage('bc_hikari_autonomy_v1:commander-1'));
 assert.ok(app.getStorage('bc_hikari_autonomy_v1:commander-2'));
});

test('Stale game events are ignored and voice-off preference is respected',()=>{
 const stale=harness(),oldEvent=stale.event('boss_victory','Старое событие.');stale.advance(13*60*60*1000);stale.setEvent(oldEvent);
 stale.setTab('pet');stale.dispatch('bc-view-changed');stale.flush();
 assert.notEqual(stale.status.textContent,'Старое событие.');
 const silent=harness({voiceEnabled:false});silent.setTab('pet');silent.setEvent(silent.event('winter_gift_claimed','Подарок подтверждён сервером.'));silent.flush();
 assert.equal(silent.status.textContent,'Подарок подтверждён сервером.');
 assert.equal(silent.calls.voices.length,0);
});

test('HIKARI 4.7 advances the Android candidate version',()=>{
 assert.match(gradle, /versionCode\\s+[1-9]\\d*/);
 assert.match(gradle, /versionName\\s+'\\d+\\.\\d+\\.\\d+'/);
 assert.match(source,/bc:hikari-companion-update/);
 assert.match(source,/lastPresentedGameEvent/);
});
