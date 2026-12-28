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
 let activeId='home',clicks=[];
 const tabs=new Map(),elements=new Map();
 const element=id=>{
  if(!elements.has(id))elements.set(id,{
   id,hidden:false,disabled:false,open:false,dataset:{},textContent:'',innerText:'',
   getAttribute(){return null},closest(){return null},querySelectorAll(){return []},
   querySelector(){return null},scrollIntoView(){},click(){clicks.push(id)}
  });
  return elements.get(id);
 };
 const document={
  activeElement:null,
  querySelector(selector){
   if(selector==='.tab.active[data-tab]')return {dataset:{tab:activeId}};
   const match=selector.match(/^\.tab\[data-tab="([^"]+)"\]$/);
   if(match){
    const id=match[1];
    if(!tabs.has(id))tabs.set(id,{dataset:{tab:id},hidden:false,disabled:false,getAttribute(){return null},closest(){return null},click(){activeId=id;clicks.push('tab:'+id)}});
    return tabs.get(id);
   }
   if(selector==='.bc-ny-collection-button')return element('winter-collection-button');
   return null;
  },
  querySelectorAll(){return []},
  getElementById(id){return element(id)}
 };
 const window={innerHeight:900,addEventListener(){},BloodChaosCentralDailySnapshot:()=>null};
 vm.runInNewContext(guide,{window,document,getComputedStyle:()=>({display:'block',visibility:'visible'})});
 return {api:window.HikariGuide,getActive:()=>activeId,getElement:element,getClicks:()=>clicks};
}

test('HIKARI guide lists only active BLOODCHAOS destinations',()=>{
 const state=createGuide();
 const ids=state.api.sections.map(x=>x.id);
 for(const id of ['home','games','products','profile','bcoins','online','system','music','tikblood','pet'])assert.ok(ids.includes(id),'missing active guide section '+id);
 for(const id of ['bcoin-central','command-center','underground','training','weekly-exam','project-blood','missions','cluster-ban','ai'])assert.equal(ids.includes(id),false,'retired destination must not be presented: '+id);
 assert.match(state.api.getContext(),/Главный экран BLOODCHAOS/);
 assert.match(guide,/getContext:buildContext/);
 assert.match(guide,/getLiveSnapshot:liveSnapshot/);
 assert.match(guide,/steelContext/);
});

test('HIKARI refuses to navigate to retired Central, Commander and Underground destinations',()=>{
 const state=createGuide();
 for(const request of ['Хикари, открой BCOIN CENTRAL','Хикари, открой COMMAND CENTER','Хикари, открой UNDERGROUND']){
  const result=state.api.handleRequest(request);
  assert.equal(result.handled,true);
  assert.match(result.answer,/больше не используется в текущей навигации/);
  assert.notEqual(state.getActive(),'bcoin-central');
 }
 assert.doesNotMatch(state.api.getContext(),/BCOIN CENTRAL|COMMAND CENTER|UNDERGROUND/);
});

test('HIKARI opens current BCoin storefront and explains server-owned balance',()=>{
 const state=createGuide();
 const opened=state.api.handleRequest('Хикари, открой витрину');
 assert.equal(opened.handled,true);
 assert.equal(state.getActive(),'bcoins');
 assert.match(opened.answer,/Витрина BCoin/);
 assert.match(state.api.getContext(),/серверн|сервером|единая активная валюта/);
});

test('HIKARI understands the active assistant screen and voice/chat controls',()=>{
 const state=createGuide();
 const opened=state.api.handleRequest('Хикари, открой Хикари');
 assert.equal(opened.handled,true);
 assert.equal(state.getActive(),'pet');
 const explain=state.api.handleRequest('Хикари, объясни текущий раздел простыми словами');
 assert.match(explain.answer,/Хикари/);
 assert.match(explain.answer,/голосом и текстом|голосом или сообщением/);
 assert.match(state.api.getContext(),/единый голосовой и текстовый помощник/i);
});

test('HIKARI guides winter gift recovery without encouraging duplicate rewards',()=>{
 const state=createGuide();
 const gifts=state.api.handleRequest('Хикари, открой подарки');
 assert.equal(gifts.handled,true);
 assert.ok(state.getClicks().includes('winter-collection-button'));
 const failure=state.api.handleRequest('Подарки не получаются, происходит сбой');
 assert.match(failure.answer,/ПОВТОРИТЬ ПРОВЕРКУ/);
 assert.match(failure.answer,/двойной выдачи/);
 assert.match(guide,/WINTER WONDER · ТЕКУЩИЙ СТАТУС/);
});

test('teacher mode explains the current screen and gives ordered actionable steps',()=>{
 const state=createGuide();
 state.api.handleRequest('Хикари, открой витрину');
 const explanation=state.api.handleRequest('Хикари, объясни текущий раздел простыми словами');
 const steps=state.api.handleRequest('Хикари, проведи меня по шагам');
 assert.equal(explanation.handled,true);
 assert.match(explanation.answer,/Витрина BCoin/);
 assert.match(steps.answer,/1\./);
 assert.match(steps.answer,/баланс BCoin/);
 assert.match(state.api.getContext(),/ОБЪЯСНЕНИЕ И АЛГОРИТМ РАЗДЕЛА/);
});

test('HIKARI teaches real Steel Arena, shooting-range and quiz mechanics',()=>{
 const state=createGuide();
 const controls=state.api.handleRequest('Как управлять танком?');
 assert.match(controls.answer,/W \/ S/);
 assert.match(controls.answer,/виртуальный стик/);
 const modes=state.api.handleRequest('Чем отличаются режимы Steel Arena?');
 assert.match(modes.answer,/Захват сектора/);
 assert.match(modes.answer,/90 секунд/);
 const range=state.api.handleRequest('Как пройти тир?');
 assert.match(range.answer,/30 секунд/);
 assert.match(range.answer,/два попадания/);
 const quiz=state.api.handleRequest('Как пройти викторину?');
 assert.match(quiz.answer,/пяти боевых сценариев/);
});

test('explicit spoken launch commands only start the requested game mode',()=>{
 const state=createGuide();
 const result=state.api.handleRequest('Хикари, запусти викторину');
 assert.equal(result.handled,true);
 assert.equal(state.getActive(),'games');
 assert.ok(state.getClicks().includes('quizStart'));
});

test('voice stop command stops playback without triggering another spoken reply',()=>{
 const state=createGuide();
 const result=state.api.handleRequest('Хикари, стоп');
 assert.equal(result.stop,true);
 assert.match(result.answer,/Озвучка остановлена/);
 assert.match(ai,/if\(localGuide\.stop\)/);
});

test('voice assistant sends live section context to BLOOD AI and keeps the existing HeyGen voice path',()=>{
 assert.match(ai,/window\.HikariGuide\?\.getContext\?\.\(\)/);
 assert.match(ai,/window\.HikariGuide\?\.handleRequest\?\.\(question\)/);
 assert.doesNotMatch(ai,/hikariGuideExplain|hikariGuideSteps|guideNextButton|quickPrompts|hikariFun/,'retired legacy quick-action handlers must not load');
 assert.match(ai,/hikariRandomAction/);
 assert.match(ai,/hikariKnowledgeAction/);
 assert.ok(html.includes('hikari-guide.js"></script><script src="hikari-ai.js"'),'contextual guide engine loads directly before Hikari AI');
 for(const id of ['hikariGuideExplain','hikariGuideSteps','hikariGuideNext','hikariGuideError','hikariRandom','hikariKnowledge','hikariFun'])assert.equal(html.includes('id="'+id+'"'),false,'removed Hikari action must stay absent: '+id);
 assert.match(ai,/window\.HikariVoice/);
 assert.doesNotMatch(css,/\.hikari-guide-actions|\.hikari-dialogue-actions/);
});

test('transactional requests are not executed by the local guide',()=>{
 const state=createGuide();
 assert.equal(state.api.handleRequest('Потрать 100 BCoin на покупку'),null);
 assert.equal(state.api.handleRequest('Получи мне награду'),null);
 assert.equal(state.api.handleRequest('Удалить сохранения'),null);
 assert.equal(state.getActive(),'home');
});
