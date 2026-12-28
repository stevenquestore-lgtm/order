'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const server=read('bloodchaos-ban/railway-backend/server.js');
const schema=read('bloodchaos-ban/railway-backend/schema.sql');
const online=read('bloodchaos-ban/app/src/main/assets/www/online.js');
const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
const client=read('bloodchaos-ban/app/src/main/assets/www/winter-tree-riddles.js');
const css=read('bloodchaos-ban/app/src/main/assets/www/style.css');

test('home tree exposes ten daily riddles and the correct maximum daily reward',()=>{
 assert.match(html,/id="treeRiddleOpen"/);
 assert.match(html,/id="treeRiddlePanel"/);
 assert.match(html,/id="treeRiddleOptions"/);
 assert.match(html,/10 загадок · до 500 BC в день/);
 assert.match(html,/id="treeRiddleRetry"/);
 assert.match(css,/\.tree-riddles-card/);
 assert.match(css,/@media\(max-width:520px\).*tree-riddle-options/s);
});

test('Railway keeps the riddle bank and correct answers server-side',()=>{
 assert.match(server,/const WINTER_TREE_RIDDLES = \[/);
 const bank=server.slice(server.indexOf('const WINTER_TREE_RIDDLES = ['),server.indexOf('];',server.indexOf('const WINTER_TREE_RIDDLES = ['))+2);
 assert.equal((bank.match(/^ \{id:/gm)||[]).length,10);
 assert.match(server,/u\.pathname==="\/api\/winter\/tree-riddles"/);
 assert.match(server,/question\.answer===answerId/);
 assert.match(server,/reward=correct\?50:0/);
 assert.match(server,/current:current\?\{id:current\.id,prompt:current\.prompt,options:current\.options\}/);
 assert.doesNotMatch(bank,/answerId|correctAnswer/);
});

test('daily answers are account-scoped, one per question and request-idempotent',()=>{
 assert.match(schema,/create table if not exists bc_winter_tree_riddle_answers/);
 assert.match(schema,/primary key\(user_id,riddle_date,question_id\)/);
 assert.match(schema,/create table if not exists bc_winter_tree_riddle_requests/);
 assert.match(server,/bc_winter_tree_riddle_requests/);
 assert.match(server,/bc_winter_tree_riddle_answers/);
 assert.match(server,/for update/);
 assert.match(server,/winter-tree-riddle:/);
 assert.match(server,/bc_coin_ledger/);
 assert.match(server,/already_answered:true/);
});

test('correct answers award exactly 50 server-owned BCoin; wrong answers advance without reward',()=>{
 const route=server.slice(server.indexOf('u.pathname==="/api/winter/tree-riddles"'),server.indexOf('u.pathname==="/api/casino/action"'));
 assert.match(route,/correct=question\.answer===answerId,reward=correct\?50:0/);
 assert.match(route,/balance=balance\+\$2/);
 assert.match(route,/lifetime_earned=lifetime_earned\+\$2/);
 assert.match(route,/reward_bc:reward/);
 assert.match(route,/current:current\?\{id:current\.id,prompt:current\.prompt,options:current\.options\}/);
 assert.match(route,/progress:\{total:WINTER_TREE_RIDDLES\.length/);
});

test('client reuses the same request ID when retrying a pending answer',()=>{
 assert.match(online,/BloodChaosTreeRiddleAPI/);
 assert.match(online,/railwayRequest\('\/api\/winter\/tree-riddles'/);
 assert.match(client,/requestId:uuid\(\)/);
 assert.match(client,/if\(!pending\)pending=/);
 assert.match(client,/retry\?\.addEventListener\('click',sendPending\)/);
 assert.match(client,/api\(\)\?\.action\('answer',p\.questionId,p\.answerId,p\.requestId\)/);
 assert.match(client,/bc:coins-updated/);
});
