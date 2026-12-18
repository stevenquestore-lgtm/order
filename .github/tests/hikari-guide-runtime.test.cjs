'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..','..');
const read=relative=>fs.readFileSync(path.join(root,relative),'utf8');
const guide=read('bloodchaos-ban/app/src/main/assets/www/hikari-guide.js');
const ai=read('bloodchaos-ban/app/src/main/assets/www/hikari-ai.js');
const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
const css=read('bloodchaos-ban/app/src/main/assets/www/style.css');

function createGuide(){
 let activeId='home';
 const tabs=new Map();
 const document={
  querySelector(selector){
   if(selector==='.tab.active[data-tab]')return {dataset:{tab:activeId}};
   const match=selector.match(/^\.tab\[data-tab="([^"]+)"\]$/);
   if(match){
    const id=match[1];
    if(!tabs.has(id))tabs.set(id,{dataset:{tab:id},click(){activeId=id}});
    return tabs.get(id);
   }
   return null;
  },
  getElementById(){return {querySelectorAll(){return []}}}
 };
 const window={};
 vm.runInNewContext(guide,{window,document,getComputedStyle:()=>({display:'block',visibility:'visible'})});
 return {api:window.HikariGuide,getActive:()=>activeId};
}

test('HIKARI 2.0 exposes contextual guide for the main BLOODCHAOS sections',()=>{
 for(const id of ['home','games','bcoin-central','bcoins','online','system','music','tikblood','pet','cluster-ban'])assert.ok(guide.includes("id:'"+id+"'"),'missing guide section '+id);
 assert.match(guide,/getContext:buildContext/);
 assert.match(guide,/getCurrentSection/);
});

test('spoken navigation opens a section without invoking purchases or reward actions',()=>{
 const state=createGuide();
 const result=state.api.handleRequest('Хикари, открой BCOIN CENTRAL');
 assert.equal(result.handled,true);
 assert.equal(state.getActive(),'bcoin-central');
 assert.match(result.answer,/BCOIN CENTRAL/);
 assert.doesNotMatch(guide,/BloodChaosCoinAPI|BloodChaosMasteryAPI|\.rpc\s*\(|\.invoke\s*\(/);
});

test('teacher mode explains the active section and provides ordered steps',()=>{
 const state=createGuide();
 state.api.handleRequest('Хикари, открой витрина');
 const explanation=state.api.handleRequest('Хикари, объясни текущий раздел простыми словами');
 const steps=state.api.handleRequest('Хикари, проведи меня по шагам');
 assert.equal(explanation.handled,true);
 assert.match(explanation.answer,/Витрина/);
 assert.equal(steps.handled,true);
 assert.match(steps.answer,/1\./);
 assert.match(steps.answer,/баланс BCoin/);
});

test('voice assistant sends current section context to BLOOD AI and keeps HeyGen voice path',()=>{
 assert.match(ai,/window\.HikariGuide\?\.getContext\?\.\(\)/);
 assert.match(ai,/window\.HikariGuide\?\.handleRequest\?\.\(question\)/);
 assert.match(ai,/hikariGuideExplain/);
 assert.match(ai,/hikariGuideSteps/);
 assert.match(html,/hikari-guide\.js"><\/script><script src="hikari-ai\.js"/);
 assert.match(html,/id="hikariGuideExplain"/);
 assert.match(html,/id="hikariGuideSteps"/);
 assert.match(ai,/window\..HikariVoice/);
 assert.match(css,/\.hikari-guide-actions/);
});

test('unrecognized or transactional requests are not executed by the local guide',()=>{
 const state=createGuide();
 assert.equal(state.api.handleRequest('Потрать 100 BCoin на покупку'),null);
 assert.equal(state.api.handleRequest('Получи мне награду'),null);
 assert.equal(state.getActive(),'home');
});
