const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../../bloodchaos-ban');
const sql=fs.readFileSync(path.join(root,'supabase/migrations/20261221140000_bc_steel_arena_tactical_equipment.sql'),'utf8');
const api=fs.readFileSync(path.join(root,'app/src/main/assets/www/online.js'),'utf8');
const runtime=fs.readFileSync(path.join(root,'app/src/main/assets/www/steel-arena.js'),'utf8');
const equipment=fs.readFileSync(path.join(root,'app/src/main/assets/www/steel-arena-equipment.js'),'utf8');
const hangar=fs.readFileSync(path.join(root,'app/src/main/assets/www/steel-arena-hangar.js'),'utf8');
const html=fs.readFileSync(path.join(root,'app/src/main/assets/www/steel-arena.html'),'utf8');
const css=fs.readFileSync(path.join(root,'app/src/main/assets/www/steel-arena.css'),'utf8');
const fullRuntime=fs.readFileSync(path.join(__dirname,'bcoin-full-economy-runtime.sql'),'utf8');

test('tactical equipment is isolated from permanent upgrades and modular inventory',()=>{
 assert.match(sql,/create table if not exists public\.bc_steel_equipment_inventory/);
 assert.match(sql,/create table if not exists public\.bc_steel_equipment_loadouts/);
 assert.match(sql,/create table if not exists public\.bc_steel_equipment_requests/);
 assert.match(sql,/bc_steel_equipment_action/);
 assert.match(sql,/primary key\(user_id,tank_class,slot\)/);
 assert.doesNotMatch(sql,/truncate|delete from public\.bc_coin_accounts|update public\.bc_steel_upgrades|delete from public\.bc_steel_module/i);
});

test('equipment RPC authenticates, validates tank/slot ownership, rate-limits and uses server BCoin ledger',()=>{
 for(const token of ['auth.uid()','bc_user_is_restricted','bc_coin_accounts','bc_coin_ledger','bc_steel_rate_limit','p_request_id','for update','lifetime_spent','steel-equipment:'])assert.ok(sql.includes(token),token);
 assert.match(sql,/grant execute on function public\.bc_steel_equipment_action\(text,text,text,text,uuid\) to authenticated/);
 assert.match(sql,/not exists\(select 1 from public\.bc_steel_equipment_inventory/);
 assert.match(sql,/constraint bc_steel_equipment_slot_item_check/);
});

test('all nine accessories map to exactly three dedicated loadout slots',()=>{
 for(const item of ['targeting_optics','rangefinder','fire_control','turbocharger','adaptive_suspension','steering_gyro','composite_screen','field_repair','fire_suppression'])assert.ok(sql.includes(item),item);
 for(const slot of ['targeting','mobility','survival'])assert.ok(sql.includes(slot),slot);
 assert.match(sql,/v_equipment_slot<>p_slot/);
});

test('equipment client uses Railway API, retry-safe request IDs and server-synced inventory',()=>{
 assert.match(api,/BloodChaosSteelEquipmentAPI/);
 assert.match(api,/railwayRequest\('\/api\/steel\/extra'/);
 assert.match(api,/service:'equipment'/);
 assert.doesNotMatch(api,/bc_steel_equipment_action/);
 assert.match(equipment,/localStorage\.setItem\(key,request\)/);
 assert.match(equipment,/function getBonuses\(\)/);
 assert.match(equipment,/steel_equipment_pending/);
});

test('equipment bonuses affect live tank combat stats and incoming damage',()=>{
 assert.match(runtime,/BCSteelEquipment\?\.getBonuses\?\.\(\)/);
 for(const bonus of ['equipmentBonus.hp','equipmentBonus.damage','equipmentBonus.reload','equipmentBonus.speed','equipmentBonus.aim','equipmentBonus.critChance','equipmentBonus.damageReduction'])assert.ok(runtime.includes(bonus),bonus);
 assert.match(runtime,/amount\*armor\.multiplier\*\(1-Math\.max\(0,Math\.min\(\.2,u\.damageReduction\|\|0\)\)\)/);
});

test('hangar exposes equipment for each selected vehicle and loads its saved configuration',()=>{
 assert.match(hangar,/data-sa-tab="equipment"/);
 assert.match(hangar,/data-sa-panel="equipment"/);
 assert.match(hangar,/BCSteelEquipment\?\.openPanel/);
 assert.match(hangar,/BCSteelEquipment\?\.load/);
 assert.match(html,/steel-arena-equipment\.js/);
 assert.match(css,/steel-equipment-grid/);
 assert.match(css,/steel-equipment-item/);
});

test('full PostgreSQL runtime applies migration and verifies BCoin, ownership, idempotency and slot validation',()=>{
 assert.match(fullRuntime,/20261221140000_bc_steel_arena_tactical_equipment\.sql/);
 assert.match(fullRuntime,/steel_equipment_runtime/);
 assert.match(fullRuntime,/Steel Arena equipment purchase retry was not idempotent/);
 assert.match(fullRuntime,/Steel Arena equipment BCoin\/ledger\/idempotency invariant failed/);
 assert.match(fullRuntime,/Equipment was accepted in an incompatible slot/);
});
