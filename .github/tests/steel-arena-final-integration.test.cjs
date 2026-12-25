'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../../bloodchaos-ban');
const web=path.join(root,'app/src/main/assets/www');
const read=name=>fs.readFileSync(path.join(web,name),'utf8');
const arena=read('steel-arena.js');
const html=read('steel-arena.html');
const hangar=read('steel-arena-hangar.js');
const modules=read('steel-arena-modules.js');
const equipment=read('steel-arena-equipment.js');
const progression=read('steel-arena-progression.js');
const collection=read('steel-arena-collection.js');
const online=read('online.js');
const css=read('steel-arena.css');
const migrations=path.join(root,'supabase/migrations');
const roster=fs.readFileSync(path.join(migrations,'20261221100000_bc_steel_arena_reforged_vehicle_roster.sql'),'utf8');
const moduleSql=fs.readFileSync(path.join(migrations,'20261221120000_bc_steel_arena_modular_system.sql'),'utf8');
const progressionSql=fs.readFileSync(path.join(migrations,'20261221160000_bc_steel_arena_progression_contracts.sql'),'utf8');
const cosmeticSql=fs.readFileSync(path.join(migrations,'20261221180000_bc_steel_arena_collection_cosmetics.sql'),'utf8');

test('all Reforged runtime modules load once and in dependency order',()=>{
 const scripts=[...html.matchAll(/await import\('\.\/([^']+\.js)'\)/g)].map(x=>x[1]);
 for(const name of ['steel-arena.js','steel-arena-modules.js','steel-arena-equipment.js','steel-arena-progression.js','steel-arena-collection.js','steel-arena-hangar.js'])assert.equal(scripts.filter(x=>x===name).length,1,name+' must load once');
 assert.ok(scripts.indexOf('steel-arena.js')<scripts.indexOf('steel-arena-modules.js'));
 assert.ok(scripts.indexOf('steel-arena-modules.js')<scripts.indexOf('steel-arena-hangar.js'));
 assert.ok(scripts.indexOf('steel-arena-collection.js')<scripts.indexOf('steel-arena-hangar.js'));
 assert.match(html,/vendor\/three\.module\.min\.js/);
 assert.doesNotMatch(html,/cdn\.jsdelivr\.net\/npm\/three/);
 assert.match(html,/id="gameViewport"/);
 assert.match(html,/id="startGame"/);
 assert.match(html,/id="resultScreen"/);
});

test('hangar exposes every system and all six vehicles without duplicate collection mounts',()=>{
 for(const tab of ['garage','upgrades','modules','equipment','progression','appearance','mission'])assert.ok(hangar.includes('data-sa-tab="'+tab+'"'),tab);
 for(const panel of ['steelModulesGrid','steelEquipmentGrid','steelProgressionGrid','steelCosmeticGrid','saMissionSlot'])assert.ok(hangar.includes('id="'+panel+'"'),panel);
 for(const cls of ['medium','scout','heavy','assault','destroyer','artillery'])assert.ok(hangar.includes(cls+':{name:'),cls);
 assert.equal((hangar.match(/id="steelCosmeticGrid"/g)||[]).length,1);
 assert.match(hangar,/window\.BCSteelModules\?\.load/);
 assert.match(hangar,/window\.BCSteelEquipment\?\.load/);
});

test('server-backed module and equipment bonuses are applied to live player combat stats',()=>{
 for(const source of [modules,equipment])assert.match(source,/function getBonuses\(\)/);
 for(const field of ['hp','damage','reload','speed','aim','critChance','damageReduction'])assert.ok(arena.includes('equipmentBonus.'+field)||arena.includes('moduleBonus.'+field),field);
 assert.match(arena,/player\.userData\.maxHp=/);
 assert.match(arena,/player\.userData\.damageBonus=/);
 assert.match(arena,/player\.userData\.reloadBonus=/);
 assert.match(arena,/player\.userData\.damageReduction=/);
 assert.match(arena,/bc-steel-modules-updated/);
 assert.match(equipment,/bc-steel-equipment-updated/);
});

test('wallet changes and server rewards refresh dependent hangar systems',()=>{
 for(const api of ['BloodChaosSteelAPI','BloodChaosSteelModuleAPI','BloodChaosSteelEquipmentAPI','BloodChaosSteelProgressionAPI','BloodChaosSteelCosmeticAPI','BloodChaosSteelWaveAPI'])assert.ok(online.includes('window.'+api),api);
 for(const event of ['bc-steel-wallet-updated','bc-steel-cosmetics-updated','bc-steel-modules-updated','bc-steel-equipment-updated'])assert.ok(arena.includes(event)||collection.includes(event)||modules.includes(event)||equipment.includes(event),event);
 assert.match(collection,/window\.parent\.postMessage\(\{type:'bc-steel-wallet-updated'/);
 assert.match(progression,/window\.parent\.postMessage\(\{type:'bc-steel-wallet-updated'/);
});

test('network failures release module/equipment busy locks and clear account-specific stale state',()=>{
 for(const source of [modules,equipment]){
  assert.match(source,/catch\(error\)\{owned=\[\];loadout=\{\};balance=0;/);
  assert.match(source,/finally\{loading=false;render\(\)\}/);
 }
 assert.match(collection,/state=\{balance:0,owned:\[\],equipped:\{\}\};loaded=false/);
 assert.match(collection,/finally\{busy=false;render\(\)\}/);
 assert.match(collection,/if\(!window\.parent\?\.BloodChaosAuth\?\.userId\)/);
});

test('combat results are server-confirmed and retries preserve the same run request id',()=>{
 assert.match(arena,/STEEL_PENDING_KEY/);
 assert.match(arena,/finishPromise/);
 assert.match(arena,/retryPendingSteelFinish/);
 assert.match(arena,/steelAction\('finish'/);
 assert.match(arena,/activeRunUserId/);
 assert.match(arena,/BloodChaosSteelWaveAPI/);
 assert.match(arena,/bc_steel_pending_run_v1/);
 assert.match(arena,/bc-steel-reward-confirmed/);
});

test('winter maps retain the three original arenas and include seasonal assets',()=>{
 for(const map of ['depot:','canyon:','arctic:'])assert.ok(arena.includes(map),map);
 assert.match(arena,/addSeasonalLandmarks\(arenaGroup,selectedMap\)/);
 assert.match(arena,/addHolidayDecorations\(arenaGroup\)/);
 assert.match(arena,/selectedWeather='snow'/);
 assert.match(arena,/new THREE\.PlaneGeometry\(168,128\)/);
 assert.match(arena,/function blocked\(x,z/);
 assert.match(css,/@media/);
});

test('Stage 8 collection schema remains isolated, authenticated and BCoin-only',()=>{
 for(const table of ['bc_steel_cosmetic_inventory','bc_steel_cosmetic_loadouts','bc_steel_cosmetic_requests'])assert.ok(cosmeticSql.includes(table),table);
 assert.match(cosmeticSql,/enable row level security/i);
 assert.match(cosmeticSql,/revoke all on function public\.bc_steel_cosmetic_action/);
 assert.match(cosmeticSql,/grant execute on function public\.bc_steel_cosmetic_action\(text,text,text,uuid\) to authenticated/);
 assert.match(cosmeticSql,/auth\.uid\(\)/);
 assert.match(cosmeticSql,/bc_coin_ledger/);
 for(const sql of [roster,moduleSql,progressionSql,cosmeticSql])assert.doesNotMatch(sql,/truncate\s|delete\s+from\s+public\.bc_steel_(accounts|runs|module_inventory|equipment_inventory)/i);
});

test('responsive mobile controls and reduced-cost graphics remain enabled',()=>{
 assert.match(arena,/const lowPower=matchMedia\('\(max-width: 760px\)'\)/);
 assert.match(arena,/renderer\.setPixelRatio\(Math\.min\(devicePixelRatio\|\|1,lowPower\?1:1\.35\)\)/);
 assert.match(arena,/frameLimit=state==='menu'\?33/);
 assert.match(arena,/cancelAnimationFrame\(raf\)/);
 assert.match(arena,/renderer\.shadowMap\.enabled=!lowPower/);
 assert.match(arena,/function bindStick/);
 assert.match(arena,/pointercancel/);
 assert.match(css,/@media\(max-width:/);
});
