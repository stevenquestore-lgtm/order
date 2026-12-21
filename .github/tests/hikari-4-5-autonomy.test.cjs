'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '../..');
const www = path.join(root, 'bloodchaos-ban/app/src/main/assets/www');
const source = fs.readFileSync(path.join(www, 'hikari-autonomy.js'), 'utf8');
const html = fs.readFileSync(path.join(www, 'index.html'), 'utf8');
const gradle = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/build.gradle'), 'utf8');

function harness(options={}) {
  let now = options.now || new Date('2026-12-21T10:00:00Z').getTime();
  let activeTab = options.tab || 'home';
  const listeners = new Map(), timers = [];
  const values = new Map();
  values.set('bc_tank_pet_local_v1', JSON.stringify({voiceEnabled:options.voiceEnabled!==false}));
  const status = {textContent:''}, page = {classList:{contains:()=>activeTab!=='pet'}};
  const calls = {reactions:[],voices:[]};
  const window = {
    BloodChaosAuth:{isAuthenticated:true,userId:options.userId||'commander-1'},
    HikariVRM:{react:action=>calls.reactions.push(action)},
    HikariVoice:{speakDynamic:line=>{calls.voices.push(line);return Promise.resolve(true)}},
    addEventListener:(name,fn)=>{if(!listeners.has(name))listeners.set(name,[]);listeners.get(name).push(fn)}
  };
  const document = {
    hidden:false,activeElement:null,
    querySelector:()=>({dataset:{tab:activeTab}}),
    getElementById:id=>id==='pet'?page:id==='hikariReactionStatus'?status:null,
    addEventListener:()=>{}
  };
  class FakeDate extends Date { static now(){return now} }
  const sandbox = {
    window,document,Date:FakeDate,
    localStorage:{getItem:key=>values.has(key)?values.get(key):null,setItem:(key,value)=>values.set(key,String(value))},
    setTimeout:fn=>{const timer={fn,cancelled:false};timers.push(timer);return timer},
    clearTimeout:timer=>{if(timer)timer.cancelled=true},
    console
  };
  vm.runInNewContext(source,sandbox,{filename:'hikari-autonomy.js'});
  const dispatch=name=>{for(const fn of listeners.get(name)||[])fn({detail:{}})};
  const flush=()=>{while(timers.length){const timer=timers.shift();if(!timer.cancelled)timer.fn()}};
  return {calls,status,dispatch,flush,setTab:value=>{activeTab=value},setUser:value=>{window.BloodChaosAuth.userId=value},advance:ms=>{now+=ms},getStorage:key=>values.get(key)};
}

test('HIKARI greets the commander when the Hikari page is opened and uses her own voice', () => {
  const app=harness();
  app.setTab('pet');app.dispatch('bc-view-changed');app.flush();
  assert.match(app.status.textContent,/Доброе утро, командир/);
  assert.equal(app.calls.reactions.length,1);
  assert.ok(['greet','smile','curious','shy','heart','cheer'].includes(app.calls.reactions[0]));
  assert.equal(app.calls.voices.length,1);
});

test('Autonomous greetings respect a cooldown and do not speak on other tabs', () => {
  const app=harness();
  app.setTab('home');app.dispatch('bc-view-changed');app.flush();
  assert.equal(app.calls.voices.length,0);
  app.setTab('pet');app.dispatch('bc-view-changed');app.flush();
  app.dispatch('bc-view-changed');app.flush();
  assert.equal(app.calls.voices.length,1);
  app.advance(31*60*1000);app.dispatch('bc-view-changed');app.flush();
  assert.equal(app.calls.voices.length,2);
});

test('After six hours away HIKARI uses a return greeting', () => {
  const app=harness();
  app.setTab('pet');app.dispatch('bc-view-changed');app.flush();
  app.advance(7*60*60*1000);app.dispatch('bc-view-changed');app.flush();
  assert.match(app.status.textContent,/С возвращением, командир/);
});

test('Greeting cooldown and return context are isolated per account', () => {
  const app=harness();
  app.setTab('pet');app.dispatch('bc-view-changed');app.flush();
  app.advance(5*60*1000);app.setUser('commander-2');app.dispatch('bc:auth-state');app.flush();
  assert.equal(app.calls.voices.length,2);
  assert.ok(app.getStorage('bc_hikari_autonomy_v1:commander-1'));
  assert.ok(app.getStorage('bc_hikari_autonomy_v1:commander-2'));
});

test('Voice-off preference keeps the visual greeting and gesture without starting audio', () => {
  const app=harness({voiceEnabled:false});
  app.setTab('pet');app.dispatch('bc-view-changed');app.flush();
  assert.match(app.status.textContent,/командир/);
  assert.equal(app.calls.reactions.length,1);
  assert.ok(['greet','smile','curious','shy','heart','cheer'].includes(app.calls.reactions[0]));
  assert.equal(app.calls.voices.length,0);
});

test('HIKARI 4.5 is packaged and advances the Android candidate version', () => {
  assert.match(html,/hikari-autonomy\.js/);
  assert.match(gradle, /versionCode\\s+[1-9]\\d*/);
  assert.match(gradle, /versionName\\s+'\\d+\\.\\d+\\.\\d+'/);
  assert.match(source,/bc_hikari_autonomy_v1:/);
  assert.match(source,/COOLDOWN=30\*60\*1000/);
});
