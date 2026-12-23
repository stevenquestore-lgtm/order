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
 return {calls,dispatch,flush,setTab:v=>{activeTab=v},values};
}

test('Opening Hikari never plays an automatic greeting or voice line',()=>{
 const app=harness();app.setTab('pet');app.dispatch('bc-view-changed');app.flush();
 assert.deepEqual(app.calls.reactions,[]);
 assert.deepEqual(app.calls.voices,[]);
});

test('Hikari quick actions are present and wired to separate random and knowledge prompts',()=>{
 const pet=html.slice(html.indexOf('<section id="pet"'),html.indexOf('<section id="music"'));
 const ai=fs.readFileSync(path.join(www,'hikari-ai.js'),'utf8');
 assert.match(pet,/id="hikariRandomAction">✦ РАНДОМ/);
 assert.match(pet,/id="hikariKnowledgeAction">✧ ПОЗНАНИЕ/);
 assert.match(ai,/randomPrompts/);
 assert.match(ai,/randomAction\\?\\.addEventListener/);
 assert.match(ai,/knowledgeAction\\?\\.addEventListener/);
});

test('Hikari autonomy retains event-only reactions without greeting or voice APIs',()=>{
 assert.match(source,/bc_hikari_autonomy_v1:/);
 assert.match(source,/lastPresentedGameEvent/);
 assert.match(source,/function pendingGameEvent/);
 assert.doesNotMatch(source,/function greeting|COOLDOWN|RETURN_GAP|speakDynamic|HikariVoice/);
 assert.match(html,/hikari-autonomy\\.js/);
 assert.match(gradle,/versionCode\\s+[1-9]\\d*/);
 assert.match(gradle,/versionName\\s+'\\d+\\.\\d+\\.\\d+'/);
});
