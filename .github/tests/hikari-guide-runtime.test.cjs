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

function createGuide(dailySnapshot=null){
 let activeId='home',clicks=[];
 const tabs=new Map(),elements=new Map();
 const element=id=>{
  if(!elements.has(id))elements.set(id,{
   id,hidden:false,disabled:false,open:false,dataset:{},textContent:'',innerText:'',
   getAttribute(){return null},closest(){return null},querySelectorAll(){return []},
   querySelector(){return null},scrollIntoView(){},click(){clicks.push(id);if(id==='bcoin-central'||id==='games'||id==='missions'||id==='bcoins'||id==='online'||id==='profile'||id==='system'||id==='music'||id==='tikblood')activeId=id}
  });
  return elements.get(id);
 };
 const document={
  querySelector(selector){
   if(selector==='.tab.active[data-tab]')return {dataset:{tab:activeId}};
   let match=selector.match(/^\.tab\[data-tab="([^"]+)"\]$/);
   if(match){
    const id=match[1];
    if(!tabs.has(id))tabs.set(id,{dataset:{tab:id},hidden:false,disabled:false,getAttribute(){return null},closest(){return null},click(){activeId=id;clicks.push('tab:'+id)}});
    return tabs.get(id);
   }
   match=selector.match(/^\[data-u2-tab="([^"]+)"\]$/);
   if(match)return element('u2:'+match[1]);
   if(selector==='.bc-ny-collection-button')return element('winter-collection-button');
   return null;
  },
  querySelectorAll(){return []},
  getElementById(id){return element(id)}
 };
 const window={BloodChaosCentralDailySnapshot:()=>dailySnapshot};
 vm.runInNewContext(guide,{window,document,getComputedStyle:()=>({display:'block',visibility:'visible'})});
 return {api:window.HikariGuide,getActive:()=>activeId,getElement:element,getClicks:()=>clicks};
}

test('HIKARI 2.0 covers the app sections and the actual progression systems',()=>{
 for(const id of ['home','games','missions','bcoin-central','command-center','underground','training','weekly-exam','project-blood','investigation','investigation-board','bcoins','online','system','music','tikblood','pet','cluster-ban'])assert.ok(guide.includes("id:'"+id+"'"),'missing guide section '+id);
 for(const phrase of ['пять фаз','три уникальных фрагмента сигнала','пяти отделов','шесть секретных улик','четыре правильных ответа','двух попыток'])assert.ok(guide.toLowerCase().includes(phrase),'missing mechanic: '+phrase);
 assert.match(guide,/getContext:buildContext/);
 assert.match(guide,/getLiveSnapshot:liveSnapshot/);
 assert.match(guide,/steelContext/);
});

test('spoken navigation opens top-level and nested BLOODCHAOS sections',()=>{
 const state=createGuide();
 let result=state.api.handleRequest('Хикари, открой BCOIN CENTRAL');
 assert.equal(result.handled,true);
 assert.equal(state.getActive(),'bcoin-central');
 result=state.api.handleRequest('Хикари, открой тренировку');
 assert.equal(result.handled,true);
 assert.ok(state.getElement('bcCentralTasksFold').open);
 assert.ok(state.getElement('bcCommanderTraining'));
 result=state.api.handleRequest('Хикари, открой боссы');
 assert.equal(result.handled,true);
 assert.ok(state.getClicks().includes('u2:bosses'));
 assert.doesNotMatch(guide,/BloodChaosCoinAPI|BloodChaosMasteryAPI|\.rpc\s*\(|\.invoke\s*\(/);
});

test('HIKARI recommends the next BCoin quest from fresh confirmed daily progress',()=>{
 const state=createGuide({dailyEarned:5,dailyContracts:[{id:'daily_two_modes',title:'Ежедневный контракт',description:'Заверши тир и викторину',progress:2,target:2,claimed:false,available:true,reward:10}],training:null});
 state.api.handleRequest('Хикари, открой BCOIN CENTRAL');
 const next=state.api.handleRequest('Хикари, что мне делать дальше?');
 assert.equal(next.handled,true);
 assert.match(next.answer,/Ежедневный контракт/);
 assert.match(next.answer,/ЗАБРАТЬ/);
 assert.match(next.answer,/подтверждения сервера/);
});

test('HIKARI understands the live BCoin wallet and safely guides Winter Wonder gift recovery',()=>{
 const state=createGuide();
 const wallet=state.api.handleRequest('Хикари, открой баланс');
 assert.equal(wallet.handled,true);
 assert.equal(state.getActive(),'bcoin-central');
 assert.match(wallet.answer,/Баланс, начисления, расходы и инвентарь/);
 assert.match(state.api.getContext(),/серверный кошелёк|серверный источник истины/i);
 const gifts=state.api.handleRequest('Хикари, открой подарки');
 assert.equal(gifts.handled,true);
 assert.ok(state.getClicks().includes('winter-collection-button'));
 const failure=state.api.handleRequest('Подарки не получаются, происходит сбой');
 assert.match(failure.answer,/ПОВТОРИТЬ ПРОВЕРКУ/);
 assert.match(failure.answer,/двойной выдачи/);
 assert.match(guide,/bcCentralWalletStatus/);
 assert.match(guide,/WINTER WONDER · ТЕКУЩИЙ СТАТУС/);
});

test('HIKARI understands daily and weekly contracts and opens the correct task panel',()=>{
 const state=createGuide();
 const opened=state.api.handleRequest('Хикари, открой контракты');
 assert.equal(opened.handled,true);
 assert.equal(state.getActive(),'bcoin-central');
 assert.ok(state.getElement('bcCentralTasksFold').open);
 assert.ok(state.getElement('bcCentralContracts'));
 const how=state.api.handleRequest('Как забрать контракт?');
 assert.match(how.answer,/серверного подтверждения/);
 assert.match(how.answer,/баланс BCoin/);
 const failure=state.api.handleRequest('Контракт не получается, произошёл сбой');
 assert.match(failure.answer,/ПОВТОРИТЬ ПРОВЕРКУ/);
 assert.match(failure.answer,/один раз/);
 for(const detail of ['10 BC','25 BC','30 BC','already_claimed','bcCentralWalletStatus'])assert.ok(guide.includes(detail),'missing contract knowledge: '+detail);
});

test('HIKARI understands five daily department operations and guides safe reward recovery',()=>{
 const state=createGuide();
 const opened=state.api.handleRequest('Хикари, открой операции отделов');
 assert.equal(opened.handled,true);
 assert.equal(state.getActive(),'bcoin-central');
 assert.ok(state.getElement('bcCentralCommandFold').open);
 assert.match(guide,/operations:\(\)=>openTopAndFold\('bcoin-central','bcCentralCommandFold'\)&&openFold\('bcCcFoldOperations'\)/);
 assert.match(opened.answer,/Пять ежедневных поручений/);
 const how=state.api.handleRequest('Как получить операцию отдела?');
 assert.match(how.answer,/прогресса 1\/1/);
 assert.match(how.answer,/ресурсы базы/);
 const failure=state.api.handleRequest('Операция отдела не получается, происходит сбой');
 assert.match(failure.answer,/ПОВТОРИТЬ ПРОВЕРКУ/);
 assert.match(failure.answer,/не начисляется/);
 for(const detail of ['intel','laboratory','arsenal','logistics','security','+100 сплава','BCoin','claimed_operations'])assert.ok(guide.includes(detail),'missing department operation knowledge: '+detail);
});

test('teacher mode explains the current screen and gives ordered actionable steps',()=>{
 const state=createGuide();
 state.api.handleRequest('Хикари, открой витрину');
 const explanation=state.api.handleRequest('Хикари, объясни текущий раздел простыми словами');
 const steps=state.api.handleRequest('Хикари, проведи меня по шагам');
 assert.equal(explanation.handled,true);
 assert.match(explanation.answer,/Витрина/);
 assert.match(steps.answer,/1\./);
 assert.match(steps.answer,/баланс BCoin/);
 assert.match(state.api.handleRequest('Что делать дальше?').answer,/Текущий статус/);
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
 assert.ok(html.includes('hikari-guide.js"></script><script src="hikari-ai.js"'),'contextual guide engine loads directly before Hikari AI without memory/learning panels');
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
