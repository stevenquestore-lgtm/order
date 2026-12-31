'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');

const app=read('bloodchaos-ban/app/src/main/assets/www/app.js');
const coins=read('bloodchaos-ban/app/src/main/assets/www/bloodchaos-coins.js');
const arcade=read('bloodchaos-ban/app/src/main/assets/www/arcade-games.js');
const steel=read('bloodchaos-ban/app/src/main/assets/www/steel-arena.js');
const server=read('bloodchaos-ban/railway-backend/server.js');
const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');

test('active arcade sessions award BCoin only after server confirmation',()=>{
 const finish=app.slice(app.indexOf('async function finishArcadeServerSession'),app.indexOf('const arcadeGameIdForKey'));
 assert.match(finish,/api\.action\('finish'/);
 assert.match(finish,/response\.data\.reward_bc/);
 assert.match(finish,/bc:coins-updated/);
 assert.doesNotMatch(finish,/xp\s*\+?=/i);
 const route=server.slice(server.indexOf('u.pathname==="/api/arcade/action"'),server.indexOf('u.pathname==="/api/state"'));
 assert.match(route,/balance=balance\+\$2/);
 assert.match(route,/lifetime_earned=lifetime_earned\+\$2/);
 assert.match(route,/bc_coin_ledger/);
 assert.match(route,/arcade-session:/);
 assert.match(route,/rawReward=\{range:5,quiz:7,blastar:10,brick_blast:5,snappy_frog:5,invade:5,survival_wars:5,open_target:5\}/);
 assert.doesNotMatch(route,/sled_rush|ICE RUSH/);
});

test('legacy arcade XP is read-only compatibility data, not an active reward currency',()=>{
 const award=app.slice(app.indexOf('function award('),app.indexOf('paintStats();paintChallenges();'));
 assert.match(award,/arcadeData\.played\+\+/);
 assert.doesNotMatch(award,/arcadeData\.xp\s*[+*/-]?=/);
 assert.match(app,/for\(const field of \['xp','best','played'\]\)/);
 assert.match(app,/mergeLegacyArcadeStats/);
});

test('BCoin storefront reads and mutates the server-owned wallet',()=>{
 assert.match(coins,/BloodChaosCoinAPI/);
 assert.match(coins,/bc:coins-updated/);
 assert.doesNotMatch(coins,/localStorage\.setItem\([^,]*(?:balance|wallet)/i);
 assert.match(server,/async function loadCoinState/);
 assert.match(server,/select balance,lifetime_earned,lifetime_spent/);
 assert.match(server,/bc_coin_ledger/);
});

test('Steel Arena reward bridge remains server-authoritative and idempotent',()=>{
 assert.match(steel,/BloodChaosSteelWaveAPI/);
 assert.match(steel,/requestId/);
 assert.match(server,/u\.pathname==="\/api\/steel\/wave-reward"/);
 assert.match(server,/bc_steel_wave_rewards/);
 assert.match(server,/bc_coin_ledger/);
});

test('main navigation does not expose retired XP or BCOIN Central destinations',()=>{
 const nav=html.slice(html.indexOf('<nav'),html.indexOf('</nav>')+6);
 assert.doesNotMatch(nav,/data-tab=["']bcoin-central["']|ОПЫТ/i);
 assert.match(nav,/data-tab="bcoins"/);
});
