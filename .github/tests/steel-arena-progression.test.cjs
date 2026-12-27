const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../../bloodchaos-ban');
const sql=fs.readFileSync(path.join(root,'supabase/migrations/20261221160000_bc_steel_arena_progression_contracts.sql'),'utf8');
const api=fs.readFileSync(path.join(root,'app/src/main/assets/www/online.js'),'utf8');
const client=fs.readFileSync(path.join(root,'app/src/main/assets/www/steel-arena-progression.js'),'utf8');
const hangar=fs.readFileSync(path.join(root,'app/src/main/assets/www/steel-arena-hangar.js'),'utf8');
const html=fs.readFileSync(path.join(root,'app/src/main/assets/www/steel-arena.html'),'utf8');
const css=fs.readFileSync(path.join(root,'app/src/main/assets/www/steel-arena.css'),'utf8');
const runtime=fs.readFileSync(path.join(__dirname,'bcoin-full-economy-runtime.sql'),'utf8');

test('Steel Arena progression only counts completed server-rewarded runs',()=>{
 assert.match(sql,/join public\.bc_steel_runs r on r\.id=w\.run_id and r\.user_id=w\.user_id/);
 assert.match(sql,/r\.status='finished'/);
 assert.match(sql,/r\.finished_at >= current_date/);
 assert.match(sql,/bc_steel_rate_limit/);
});
test('daily contracts have server-defined requirements and BCoin rewards',()=>{
 for(const id of ['first_deployment','steel_hunter','wavebreaker','boss_breaker','veteran'])assert.ok(sql.includes(id),id);
 for(const reward of ['25','40','50','60','75'])assert.ok(sql.includes(reward),reward);
 assert.match(sql,/bc_coin_ledger/);
 assert.match(sql,/lifetime_earned=lifetime_earned\+v_reward/);
});
test('claim RPC authenticates, locks wallet, is idempotent and prevents duplicate daily claims',()=>{
 for(const token of ['auth.uid()','bc_user_is_restricted','for update','p_request_id','bc_steel_contract_requests','bc_steel_contract_claims','primary key(user_id,contract_date,contract_id)'])assert.ok(sql.includes(token),token);
 assert.match(sql,/grant execute on function public\.bc_steel_progression_action\(text,text,uuid\) to authenticated/);
 assert.doesNotMatch(sql,/truncate|delete from public\.bc_coin_accounts|update public\.bc_steel_accounts|update public\.bc_steel_upgrades/i);
});
test('client uses the authenticated Railway progression API and retry-safe request IDs',()=>{
 assert.match(api,/BloodChaosSteelProgressionAPI/);
 assert.match(api,/railwayRequest\('\/api\/steel\/extra'/);
 assert.match(api,/service:'progression'/);
 assert.doesNotMatch(api,/bc_steel_progression_action/);
 assert.match(client,/bc_steel_contract_pending:/);
 assert.match(client,/localStorage\.setItem\(key,req\)/);
 assert.match(client,/service\.action\('claim'/);
});
test('hangar exposes daily contracts and rank without XP currency',()=>{
 assert.match(hangar,/data-sa-tab="progression"/);
 assert.match(hangar,/data-sa-panel="progression"/);
 assert.match(hangar,/BCSteelProgression/);
 assert.match(html,/steel-arena-progression\.js/);
 assert.match(css,/steel-progression-grid/);
 assert.match(css,/steel-contract-card/);
 assert.doesNotMatch(client,/\bXP\b|experience/i);
});
test('full PostgreSQL runtime applies Stage 5 migration and exercises contract reward/idempotency',()=>{
 assert.match(runtime,/20261221160000_bc_steel_arena_progression_contracts\.sql/);
 assert.match(runtime,/steel_progression_runtime/);
 assert.match(runtime,/Steel Arena contract claim retry was not idempotent/);
 assert.match(runtime,/Steel Arena contract BCoin ledger invariant failed/);
 assert.match(runtime,/Steel Arena contract cannot be claimed before completion/);
});
