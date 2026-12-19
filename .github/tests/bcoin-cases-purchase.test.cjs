'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');

test('BCoin cases are connected to the authenticated Supabase RPC',()=>{
 const online=read('bloodchaos-ban/app/src/main/assets/www/online.js');
 const migration=read('bloodchaos-ban/supabase/migrations/20261217070000_bc_coin_cases_v1.sql');
 assert.match(online,/window\.BloodChaosCoinCasesAPI=\{action:\(action='load',caseId=null,requestId=null\)=>/);
 assert.match(online,/client\.rpc\('bc_coin_cases_action',\{p_action:action,p_case_id:caseId,p_request_id:requestId\}\)/);
 assert.match(migration,/create or replace function public\.bc_coin_cases_action\(/);
 assert.match(migration,/unique\(user_id,request_id\)/);
 assert.match(migration,/for update/);
 assert.match(migration,/bc_coin_ledger/);
 assert.match(migration,/grant execute on function public\.bc_coin_cases_action\(text,text,uuid\) to authenticated/);
 assert.match(migration,/revoke all on function public\.bc_coin_cases_action\(text,text,uuid\) from public, anon/);
});

test('case purchase keeps one request ID through retries and refreshes the wallet after server confirmation',()=>{
 const coins=read('bloodchaos-ban/app/src/main/assets/www/bloodchaos-coins.js');
 assert.match(coins,/async function openCase\(id,button\)/);
 assert.match(coins,/pendingRequest\('case:'\+id\)/);
 assert.match(coins,/BloodChaosCoinCasesAPI\.action\('open',id,request\.id\)/);
 assert.match(coins,/if\(!result\?\.data\?\.opened\)throw new Error/);
 assert.match(coins,/request\.clear\(\)/);
 assert.match(coins,/await load\(true\)/);
 assert.match(coins,/finally\{caseBusy=false/);
 assert.match(coins,/data-case-open/);
 assert.match(coins,/finally\{if\(loadPromise===task\)\{loadPromise=null;busy=false;if\(state\)render\(\);if\(casesState\)paintCases\(casesState\)\}\}/,'case buttons must be repainted after the initial wallet loading lock is released');
});

test('case server configuration matches the three visible prices and available rewards',()=>{
 const migration=read('bloodchaos-ban/supabase/migrations/20261217070000_bc_coin_cases_v1.sql');
 const coins=read('bloodchaos-ban/app/src/main/assets/www/bloodchaos-coins.js');
 for(const id of ['supply','elite','mythic'])assert.ok(migration.includes("'"+id+"'"),'missing server case '+id);
 for(const cost of ['90','180','350'])assert.ok(migration.includes("'cost',"+cost),'missing server case cost '+cost);
 for(const reward of ['winter_frost_emblem','winter_snow_globe','commander_gold_frame','anime_gold'])assert.ok(migration.includes(reward),'missing server reward '+reward);
 assert.match(coins,/Number\(state\.balance\)<Number\(item\.cost\)/);
});

test('BCoin dashboard payload excludes transaction rows while the server ledger remains authoritative',()=>{
 const migration=read('bloodchaos-ban/supabase/migrations/20261219010000_bc_coin_remove_client_ledger_payload.sql');
 assert.match(migration,/create or replace function public\.bc_coin_action/);
 assert.doesNotMatch(migration,/v_ledger|jsonb_agg\(jsonb_build_object\('amount',l\.amount/);
 assert.doesNotMatch(migration,/,'ledger',/);
 assert.match(migration,/insert into public\.bc_coin_ledger/,'server-side audit entries must remain intact');
 assert.match(migration,/grant execute|security definer/,'the existing authenticated RPC security model must be preserved');
});

test('BCoin history is not fetched, rendered, or offered as a Hikari wallet destination',()=>{
 const central=read('bloodchaos-ban/app/src/main/assets/www/bcoin-central.js');
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 const guide=read('bloodchaos-ban/app/src/main/assets/www/hikari-guide.js');
 const snapshot=central.slice(central.indexOf('window.BloodChaosCentralSnapshot='),central.indexOf('window.BloodChaosCentralDailySnapshot='));
 assert.doesNotMatch(snapshot,/recentLedger|state\.ledger|bcCentralLedger/);
 assert.doesNotMatch(html,/bcCentralLedgerPanel|id="bcCentralLedger"/);
 assert.doesNotMatch(guide,/bcCentralLedgerPanel|bcCentralLedger|историю операций|операции bcoin/);
});
