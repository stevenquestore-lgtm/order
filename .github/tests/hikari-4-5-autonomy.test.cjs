'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'../..');
const www=path.join(root,'bloodchaos-ban/app/src/main/assets/www');
const source=fs.readFileSync(path.join(www,'hikari-autonomy.js'),'utf8');
const html=fs.readFileSync(path.join(www,'index.html'),'utf8');
const gradle=fs.readFileSync(path.join(root,'bloodchaos-ban/app/build.gradle'),'utf8');

function harness(){
 let activeTab='home';
 const listeners=new Map(),timers=[],calls={reactions:[],voices:[]};
 const window={BloodChaosAuth:{isAuthenticated:true,userId:'commander-1'},HikariVRM:{react:action=>calls.reactions.push(action)},HikariVoice:{speakDynamic:line=>{calls.voices.push(line);return Promise.resolve(true)}},addEventListener:(name,fn)=>{if(!listeners.has(name))listeners.set(name,[]);listeners.get(name).push(fn)}};
 const document={hidden:false,querySelector:()=>({dataset:{tab:activeTab}}),getElementById:id=>id==='pet'?{classList:{contains:()=>activeTab!=='pet'}}:null,addEventListener:()=>{}};
 const values=new Map();
 const sandbox={window,document,Date,localStorage:{getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,String(value))},setTimeout:fn=>{const t={fn,cancelled:false};timers.push(t);return t},clearTimeout:t=>{if(t)t.cancelled=true},console};
 vm.runInNewContext(source,sandbox,{filename:'hikari-autonomy.js'});
 const dispatch=name=>{for(const fn of listeners.get(name)||[])fn({detail:{}})};
 const flush=()=>{while(timers.length){const t=timers.shift();if(!t.cancelled)t.fn()}};
 return {calls,dispatch,flush,setTab:v=>{activeTab=v}};
}

test('Opening Hikari never plays an automatic greeting or voice line',()=>{
 const app=harness();app.setTab('pet');app.dispatch('bc-view-changed');app.flush();
 assert.deepEqual(app.calls.reactions,[]);
 assert.deepEqual(app.calls.voices,[]);
});

test('Hikari quick actions are present and wired to separate random and knowledge prompts',()=>{
 const pet=html.slice(html.indexOf('<section id="pet"'),html.indexOf('<section id="music"'));
 const ai=fs.readFileSync(path.join(www,'hikari-ai.js'),'utf8');
 assert.ok(pet.includes('id="hikariRandomAction">✦ РАНДОМ'));
 assert.ok(pet.includes('id="hikariKnowledgeAction">✧ ПОЗНАНИЕ'));
 assert.ok(pet.includes('id="hikariMoodAction">♡ НАСТРОЕНИЕ'));
 assert.ok(pet.includes('class="hikari-quick-actions"'));
 assert.ok(pet.indexOf('class="hikari-quick-actions"')>pet.indexOf('class="pet-showcase"'),'quick actions must sit outside the clipped character stage');
 assert.ok(ai.includes('randomPrompts'));
 assert.ok(ai.includes("randomAction?.addEventListener('click'"));
 assert.ok(ai.includes("knowledgeAction?.addEventListener('click'"));
 assert.ok(ai.includes("moodAction?.addEventListener('click'"));
});

test('Hikari autonomy retains event-only reactions without greeting or voice APIs',()=>{
 assert.ok(source.includes("const STORAGE='bc_hikari_autonomy_v1:'"));
 assert.ok(source.includes('lastPresentedGameEvent'));
 assert.ok(source.includes('function pendingGameEvent'));
 assert.ok(!source.includes('function greeting'));
 assert.ok(!source.includes('COOLDOWN'));
 assert.ok(!source.includes('RETURN_GAP'));
 assert.ok(!source.includes('speakDynamic'));
 assert.ok(!source.includes('HikariVoice'));
 assert.ok(html.includes('hikari-autonomy.js'));
 assert.ok(gradle.includes('versionCode'));
 assert.ok(gradle.includes('versionName'));
});
