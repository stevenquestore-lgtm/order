'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../../bloodchaos-ban');
const sql=fs.readFileSync(path.join(root,'supabase/migrations/20261221180000_bc_steel_arena_collection_cosmetics.sql'),'utf8');
const api=fs.readFileSync(path.join(root,'app/src/main/assets/www/online.js'),'utf8');
const client=fs.readFileSync(path.join(root,'app/src/main/assets/www/steel-arena-collection.js'),'utf8');
const runtime=fs.readFileSync(path.join(root,'app/src/main/assets/www/steel-arena.js'),'utf8');
const hangar=fs.readFileSync(path.join(root,'app/src/main/assets/www/steel-arena-hangar.js'),'utf8');
const html=fs.readFileSync(path.join(root,'app/src/main/assets/www/steel-arena.html'),'utf8');
const css=fs.readFileSync(path.join(root,'app/src/main/assets/www/steel-arena.css'),'utf8');
const postgres=fs.readFileSync(path.join(__dirname,'bcoin-full-economy-runtime.sql'),'utf8');

test('cosmetic inventory, loadout and idempotency are isolated from existing Steel Arena progression',()=>{
 assert.match(sql,/create table if not exists public\.bc_steel_cosmetic_inventory/);
 assert.match(sql,/create table if not exists public\.bc_steel_cosmetic_loadouts/);
 assert.match(sql,/create table if not exists public\.bc_steel_cosmetic_requests/);
 assert.match(sql,/primary key\(user_id,slot\)/);
 assert.match(sql,/enable row level security/);
 assert.doesNotMatch(sql,/truncate|delete from public\.bc_coin_accounts|update public\.bc_steel_accounts|delete from public\.bc_steel_runs/i);
});

test('cosmetic RPC authenticates, validates slot/item pairs and uses retry-safe BCoin ledger transactions',()=>{
 for(const token of ['auth.uid()','bc_user_is_restricted','bc_coin_accounts','bc_coin_ledger','bc_steel_rate_limit','p_request_id','for update','lifetime_spent','steel-cosmetic:'])assert.ok(sql.includes(token),token);
 assert.match(sql,/grant execute on function public\.bc_steel_cosmetic_action\(text,text,text,uuid\) to authenticated/);
 assert.match(sql,/p_slot is distinct from v_slot/);
 assert.match(sql,/Сначала приобрети этот предмет коллекции/);
});

test('nine collection items map to three server-validated cosmetic slots',()=>{
 for(const item of ['emblem_wolf','emblem_skull','emblem_frost','trophy_pennant','trophy_snowglobe','trophy_crystal','trim_gold','trim_winter_lights','trim_crimson'])assert.ok(sql.includes(item),item);
 for(const slot of ['emblem','trophy','trim'])assert.ok(sql.includes(slot),slot);
});

test('client uses the authenticated Railway cosmetics route, retry-safe requests and server-synced collection state',()=>{
 assert.match(api,/BloodChaosSteelCosmeticAPI/);
 assert.match(api,/service:'cosmetics'/);
 assert.match(api,/\/api\/steel\/extra/);
 assert.match(client,/localStorage\.setItem\(key,request\)/);
 assert.match(client,/localStorage\.removeItem\(key\)/);
 assert.match(client,/BCSteelCollection/);
 assert.match(client,/getEquipped/);
 assert.match(client,/purchase/);
 assert.match(client,/equip/);
});

test('equipped cosmetics are rendered on the tank and refresh the garage preview',()=>{
 for(const item of ['emblem_wolf','emblem_skull','emblem_frost','trophy_pennant','trophy_snowglobe','trophy_crystal','trim_gold','trim_winter_lights','trim_crimson'])assert.ok(runtime.includes(item),item);
 assert.match(runtime,/addCollectionCosmetics\(group,hull,turret\)/);
 assert.match(runtime,/bc-steel-cosmetics-updated/);
 assert.match(hangar,/data-sa-tab="appearance"/);
 assert.match(hangar,/steelCosmeticGrid/);
 assert.match(html,/steel-arena-collection\.js/);
 assert.match(css,/steel-cosmetic-items/);
 assert.match(css,/@media\(max-width:720px\)/);
});

test('isolated PostgreSQL runtime applies Stage 8 and checks BCoin, ledger, ownership, idempotency and slot validation',()=>{
 assert.match(postgres,/20261221180000_bc_steel_arena_collection_cosmetics\.sql/);
 assert.match(postgres,/steel_cosmetic_runtime/);
 assert.match(postgres,/Steel Arena cosmetic purchase retry was not idempotent/);
 assert.match(postgres,/Steel Arena cosmetic BCoin ledger invariant failed/);
 assert.match(postgres,/Cosmetic item was accepted in an incompatible slot/);
 assert.match(postgres,/Unowned cosmetic was equipped/);
});
