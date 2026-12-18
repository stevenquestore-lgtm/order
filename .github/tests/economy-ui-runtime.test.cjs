'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'../../bloodchaos-ban/app/src/main/assets/www');
const coin=fs.readFileSync(path.join(root,'bloodchaos-coins.js'),'utf8');
const steel=fs.readFileSync(path.join(root,'steel-arena.js'),'utf8');

test('BCoin reward and purchase actions refresh after releasing the action lock',()=>{
 assert.match(coin,/async function claimDaily\(\)[\s\S]*?busy=false;\s*await load\(true\);/);
 assert.match(coin,/function confirmPurchase\(item\)[\s\S]*?busy=false;\s*await load\(true\);/);
});
test('BCoin requests reuse account-scoped idempotency keys after a lost response',()=>{
 assert.match(coin,/function pendingRequest\(actionKey\)/);
 assert.match(coin,/bc_coin_pending_v1:/);
 assert.match(coin,/pendingRequest\('daily:'/);
 assert.match(coin,/pendingRequest\('purchase:'\+item\.id\)/);
 assert.match(coin,/pendingRequest\('case:'\+id\)/);
 assert.match(coin,/request\.clear\(\)/);
});
test('BCoin network actions have bounded waits and optional panels fail independently',()=>{
 assert.match(coin,/const ACTION_TIMEOUT_MS=15000/);
 assert.match(coin,/actionWithTimeout\(\(\)=>api\.action\('load'/);
 assert.match(coin,/Загрузка кейсов/);
 assert.match(coin,/Загрузка экипировки/);
});
test('Steel Arena requests cannot leave the UI waiting forever',()=>{
 assert.match(steel,/Promise\.race\(/);
 assert.match(steel,/15000\)/);
 assert.match(steel,/сервере; проверь состояние ангара/);
 assert.match(steel,/bc_steel_pending_v1:/);
 assert.match(steel,/effectiveRequestId/);
});
