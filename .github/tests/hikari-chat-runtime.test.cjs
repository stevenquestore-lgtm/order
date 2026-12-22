'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..','..');
const base=path.join(root,'bloodchaos-ban/app/src/main/assets/www');
const html=fs.readFileSync(path.join(base,'index.html'),'utf8');
const js=fs.readFileSync(path.join(base,'hikari-ai.js'),'utf8');
const online=fs.readFileSync(path.join(base,'online.js'),'utf8');
const css=fs.readFileSync(path.join(base,'style.css'),'utf8');

test('HIKARI has a text composer beside the existing voice control',()=>{
 assert.match(html,/<form class="hikari-chat-compose" id="hikariChatForm"/);
 assert.match(html,/<textarea id="hikariChatInput"[^>]*maxlength="2000"/);
 assert.match(html,/id="hikariChatSend"/);
 assert.match(html,/id="hikariListenButton"/);
 assert.match(html,/id="hikariChatLog" role="log"/);
});

test('typed and spoken messages use the same HIKARI dialogue and saved history',()=>{
 assert.match(js,/chatForm\.addEventListener\('submit'/);
 assert.match(js,/askHikari\(message\)/);
 assert.match(js,/onNativeResult:handleNative/);
 assert.match(js,/requestHistory\.push\(\{role:'user',content:question\}\)/);
 assert.match(js,/BloodChaosOnline\.askBloodAI\(requestHistory\.slice\(-12\)/);
 assert.match(js,/localStorage\.setItem\(historyKey\(account\)/);
});

test('chat safely renders text, supports Enter and Shift+Enter, and retains failed messages',()=>{
 assert.match(js,/body\.textContent=item\.content/);
 assert.doesNotMatch(js,/chatLog\.innerHTML\s*=/);
 assert.match(js,/event\.key==='Enter'&&!event\.shiftKey&&!event\.isComposing/);
 assert.match(js,/chatInput\.value=question/);
 assert.match(js,/chatInput\.disabled=busy/);
});

test('chat and controls have responsive polished states',()=>{
 assert.match(css,/\.hikari-chat-box/);
 assert.match(css,/\.hikari-chat-compose>button:disabled/);
 assert.match(css,/@media\(max-width:520px\)\{\.hikari-chat-box/);
 assert.doesNotMatch(css,/\.hikari-guide-actions/,'removed guide action buttons must not retain styling');
 assert.match(css,/\.hikari-central-guide-card/,'the compact in-central Hikari reply card must remain styled');
});


test('HIKARI sends Edge Function requests through the native fetch path with a real abortable deadline',()=>{
 assert.ok(online.includes('window.fetch(endpoint'));
 assert.ok(online.includes("const headers={'apikey':cfg.key,'Content-Type':'application/json'}"));
 assert.ok(online.includes('headers,'));
 assert.ok(online.includes('signal:controller.signal'));
 assert.ok(online.includes('controller.abort()'));
 assert.ok(online.includes('for(let attempt=1;attempt<=3;attempt++)'));
 assert.ok(!online.includes("client.functions.invoke('blood-ai'"));
 assert.ok(!online.includes('Promise.race([request,timeout])'));
});
