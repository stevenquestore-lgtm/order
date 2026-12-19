'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..','..');
const source=fs.readFileSync(path.join(root,'bloodchaos-ban/app/src/main/assets/www/hikari-memory.js'),'utf8');
function harness(){
 const store=new Map(),listeners={};
 const localStorage={getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
 const window={BloodChaosAuth:{isAuthenticated:true,userId:'account-A'},addEventListener:(n,fn)=>(listeners[n]=fn),confirm:()=>true};
 const document={readyState:'complete',getElementById:()=>null,addEventListener(){}};
 vm.runInNewContext(source,{window,document,localStorage,Date,Math,JSON,String,Array,Object,RegExp});
 return {api:window.HikariMemory,store,window,listeners};
}
test('HIKARI memory is account-scoped and does not mix guest or other accounts',()=>{
 const h=harness();
 assert.equal(h.api.add('Предпочитаю короткие пошаговые инструкции','preference').ok,true);
 assert.ok(h.store.has('bc_hikari_memory_v1:account-A'));
 h.window.BloodChaosAuth.userId='account-B';h.listeners['bc:auth-identity']();
 assert.equal(h.api.count,0);
 h.api.add('Люблю Steel Arena','preference');
 h.window.BloodChaosAuth.userId='account-A';h.listeners['bc:auth-state']();
 assert.equal(h.api.count,1);
 assert.match(h.api.summary(),/короткие пошаговые инструкции/);
});
test('explicit remember, recall, forget and clear commands work without calling BLOOD AI',()=>{
 const h=harness();
 assert.match(h.api.handleRequest('Хикари, запомни, что мне нравятся подробные инструкции.').answer,/Запомнила/);
 assert.match(h.api.handleRequest('Что ты помнишь обо мне?').answer,/подробные инструкции/);
 assert.match(h.api.handleRequest('Забудь подробные инструкции').answer,/удалила/);
 assert.equal(h.api.count,0);
 h.api.add('Хочу изучить Steel Arena','goal');
 assert.match(h.api.handleRequest('Очисти всю память').answer,/очистила/);
 assert.equal(h.api.count,0);
});
test('sensitive credentials are rejected and memory text is bounded and deduplicated',()=>{
 const h=harness();
 const rejected=h.api.handleRequest('Запомни, что мой пароль — secret123');
 assert.match(rejected.answer,/не сохраняю пароли/);
 assert.equal(h.api.count,0);
 h.api.add('A'.repeat(300));
 h.api.add('a'.repeat(240));
 assert.equal(h.api.count,1);
 assert.equal(h.api.items[0].text.length,240);
});
test('memory context is available to the shared HIKARI dialogue and never changes game state',()=>{
 const h=harness();
 h.api.add('Проект BLOODCHAOS — мой главный проект','project');
 assert.match(h.api.context(),/Проект BLOODCHAOS/);
 assert.equal(/BloodChaosPetAPI|BloodChaosCoinAPI|\.rpc\s*\(|xp\s*=|bcoin\s*=/.test(source),false);
});

test('Hikari keeps voice and chat while retired memory and learning panels stay unloaded',()=>{
 const html=fs.readFileSync(path.join(root,'bloodchaos-ban/app/src/main/assets/www/index.html'),'utf8');
 const ai=fs.readFileSync(path.join(root,'bloodchaos-ban/app/src/main/assets/www/hikari-ai.js'),'utf8');
 const workflow=fs.readFileSync(path.join(root,'.github/workflows/bloodchaos-validation.yml'),'utf8');
 assert.ok(html.includes('hikari-guide.js"></script><script src="hikari-ai.js"'));
 assert.doesNotMatch(html,/hikari-memory\.js|hikari-learning\.js|hikariMemoryPanel|hikariMemoryClear|hikariLearningPanel/);
 assert.doesNotMatch(ai,/HikariMemory/,'the dialogue must not load the retired memory panel runtime');
 assert.match(ai,/window\.HikariVoice/);
 assert.match(html,/id="hikariChatForm"/);
 assert.match(html,/id="hikariListenButton"/);
 assert.match(workflow,/hikari-memory-runtime\.test\.cjs/);
 assert.match(html,/hikari-personality\.js/,'the lightweight game-event personality reactions remain available');
});
