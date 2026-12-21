const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../../bloodchaos-ban');
const sql=fs.readFileSync(path.join(root,'supabase/migrations/20261221120000_bc_steel_arena_modular_system.sql'),'utf8');
const api=fs.readFileSync(path.join(root,'app/src/main/assets/www/online.js'),'utf8');
const runtime=fs.readFileSync(path.join(root,'app/src/main/assets/www/steel-arena.js'),'utf8');
const modules=fs.readFileSync(path.join(root,'app/src/main/assets/www/steel-arena-modules.js'),'utf8');
const hangar=fs.readFileSync(path.join(root,'app/src/main/assets/www/steel-arena-hangar.js'),'utf8');
const html=fs.readFileSync(path.join(root,'app/src/main/assets/www/steel-arena.html'),'utf8');
const css=fs.readFileSync(path.join(root,'app/src/main/assets/www/steel-arena.css'),'utf8');
test('modular system is isolated from permanent upgrades and preserves existing account state',()=>{
 assert.match(sql,/create table if not exists public\.bc_steel_module_inventory/);
 assert.match(sql,/create table if not exists public\.bc_steel_module_loadouts/);
 assert.match(sql,/create table if not exists public\.bc_steel_module_requests/);
 assert.match(sql,/bc_steel_module_action/);
 assert.match(sql,/bc_steel_import_legacy/);
 assert.match(sql,/unlocked_classes->>'assault'/);
 assert.match(sql,/unlocked_classes->>'destroyer'/);
 assert.match(sql,/unlocked_classes->>'artillery'/);
 assert.doesNotMatch(sql,/truncate|delete from public\.bc_coin_accounts|update public\.bc_steel_upgrades/i);
});
test('module purchase/equip is authenticated, idempotent, rate-limited and BCoin server-authoritative',()=>{
 for(const token of ['auth.uid()','bc_user_is_restricted','bc_coin_accounts','bc_coin_ledger','bc_steel_rate_limit','p_request_id','for update','lifetime_spent','steel-module:'])assert.ok(sql.includes(token),token);
 assert.match(sql,/grant execute on function public\.bc_steel_module_action\(text,text,text,text,uuid\) to authenticated/);
 assert.match(sql,/not exists\([\s\S]*bc_steel_module_inventory/);
});
test('all six unlocked tank classes and five module slots are validated server-side',()=>{
 for(const token of ['medium','scout','heavy','assault','destroyer','artillery','weapon','turret','engine','armor','tracks'])assert.ok(sql.includes(token),token);
 assert.match(sql,/v_module_slot<>p_slot/);
});
test('client exposes the RPC and all five module families with unique tiers',()=>{
 assert.match(api,/BloodChaosSteelModuleAPI/);
 for(const slot of ['weapon','turret','engine','armor','tracks'])assert.ok(modules.includes("slot:'"+slot+"'"),slot);
 assert.match(modules,/function getBonuses/);
 assert.match(modules,/localStorage\.setItem\(key,request\)/);
});
test('module bonuses are applied to the live vehicle without changing permanent upgrade state',()=>{
 assert.match(runtime,/BCSteelModules\?\.getBonuses\?\.\(\)/);
 assert.match(runtime,/moduleBonus\.hp/);
 assert.match(runtime,/moduleBonus\.aim/);
 assert.match(runtime,/u\.aimBonus/);
 assert.match(runtime,/moduleBonus\.damage/);
 assert.match(runtime,/moduleBonus\.reload/);
 assert.match(runtime,/moduleBonus\.speed/);
 assert.match(html,/steel-arena-modules\.js/);
 assert.match(hangar,/data-sa-tab="modules"/);
 assert.match(hangar,/data-sa-panel="modules"/);
 assert.match(css,/steel-module-slot/);
});
