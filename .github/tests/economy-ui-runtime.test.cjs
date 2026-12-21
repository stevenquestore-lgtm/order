'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'../../bloodchaos-ban/app/src/main/assets/www');
const coin=fs.readFileSync(path.join(root,'bloodchaos-coins.js'),'utf8');
const steel=fs.readFileSync(path.join(root,'steel-arena.js'),'utf8');
const app=fs.readFileSync(path.join(root,'app.js'),'utf8');
const central=fs.readFileSync(path.join(root,'bcoin-central.js'),'utf8');
const repoRoot=path.resolve(__dirname,'../..');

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

test('Arcade and quiz sessions continue locally when a server RPC stalls',()=>{
 assert.match(app,/function withServerDeadline\(promise,label='Сервер',ms=7000\)/);
 assert.match(app,/withServerDeadline\(api\.action\('start'/);
 assert.match(app,/withServerDeadline\(api\.action\('finish'/);
 assert.match(app,/Запуск аркады не ответил за/);
 assert.match(app,/async function startQuiz\(\)[\s\S]*?await startArcadeServerSession\('quiz'\)/);
});

test('Casino actions have a hard deadline and reuse the same idempotency key after a lost response',()=>{
 assert.match(app,/withServerDeadline\(api\.action\(action,payload,requestId\),'Операция казино'\)/);
 assert.match(app,/const sameAction=savedPending\.action===action/);
 assert.match(app,/savedPending\.id/);
 assert.match(app,/withServerDeadline\(api\.action\(pending\.action,pending\.payload\|\|\{\},pending\.id\)/);
 assert.match(app,/withServerDeadline\(api\.action\('load'/);
});

test('Commander profile reward rail is rendered from the server-owned Season 2 rewards snapshot',()=>{
 assert.match(central,/const commanderRewards=\$\('bcCentralRewards'\)/);
 assert.match(central,/rewards\.forEach\(reward=>/);
 assert.match(central,/bc-central-reward/);
 assert.match(central,/role','listitem'/);
 assert.doesNotMatch(central,/bcCentralRewards[^\n]*addEventListener\(['"]click/);
});

test('Steel Arena purchase SQL uses the declared RPC request id in both garage purchase branches',()=>{
 const baseline=fs.readFileSync(path.join(repoRoot,'bloodchaos-ban/supabase/migrations/20261220130000_bc_steel_arena_bcoin_only.sql'),'utf8');
 const fix=fs.readFileSync(path.join(repoRoot,'bloodchaos-ban/supabase/migrations/20261221042824_fix_steel_arena_undefined_request_id_v1.sql'),'utf8');
 assert.doesNotMatch(baseline,/v_request_id::text/);
 assert.equal((baseline.match(/p_request_id::text/g)||[]).length,2);
 assert.match(fix,/replace\(v_definition, 'v_request_id::text', 'p_request_id::text'\)/);
});
