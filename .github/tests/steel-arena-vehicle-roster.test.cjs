'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../../bloodchaos-ban/app/src/main/assets/www');
const game = fs.readFileSync(path.join(root, 'steel-arena.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'steel-arena.html'), 'utf8');
const hangar = fs.readFileSync(path.join(root, 'steel-arena-hangar.js'), 'utf8');
const migration = fs.readFileSync(path.resolve(__dirname, '../../bloodchaos-ban/supabase/migrations/20261221100000_bc_steel_arena_reforged_vehicle_roster.sql'), 'utf8');
const bcoinMigration = fs.readFileSync(path.resolve(__dirname, '../../bloodchaos-ban/supabase/migrations/20261220130000_bc_steel_arena_bcoin_only.sql'), 'utf8');

const vehicles = ['medium', 'scout', 'heavy', 'assault', 'destroyer', 'artillery'];

test('Six vehicle classes have combat stats and distinct garage prices', () => {
  for (const id of vehicles) {
    assert.match(game, new RegExp(id + ':\\{hp:\\d+,speed:[\\d.]+,turn:[\\d.]+,damage:\\d+,reload:\\d+,color:0x[0-9a-f]+\\}'));
    assert.match(game, new RegExp(id + ':\\d+'));
    assert.ok(html.includes('data-class="' + id + '"'), 'Missing garage selector for ' + id);
  }
});

test('New classes are persisted from server state and selected through the existing secure RPC', () => {
  for (const id of ['assault', 'destroyer', 'artillery']) {
    assert.ok(game.includes(id + ':false'));
    assert.ok(game.includes(id + ':!!s.unlocked?.' + id));
  }
  assert.match(game, /steelAction\(action,\{class:name\},makeSteelRequestId\(\)\)/);
  assert.match(game, /startGame/);
});

test('Hangar displays all six vehicles without replacing the existing 3D runtime', () => {
  for (const id of vehicles) assert.ok(hangar.includes(id + ':'));
  assert.ok(html.includes("await import('./steel-arena.js')"));
  assert.ok(html.includes("await import('./steel-arena-hangar.js')"));
  assert.ok(html.indexOf("await import('./steel-arena.js')") < html.indexOf("await import('./steel-arena-hangar.js')"));
  assert.ok(html.includes('vendor/three.module.min.js'));
});

test('Server migration expands both selected and historical run class constraints', () => {
  assert.match(migration, /bc_steel_accounts_selected_class_check/);
  assert.match(migration, /bc_steel_runs_tank_class_check/);
  for (const id of ['assault', 'destroyer', 'artillery']) assert.ok(migration.includes("'" + id + "'"));
});

test('Server purchase RPC validates and charges new vehicle classes with BCoin', () => {
  assert.match(migration, /v_class not in \(.*'assault'.*'destroyer'.*'artillery'/);
  assert.match(migration, /when ''assault'' then 1100 when ''destroyer'' then 1600 when ''artillery'' then 2200/);
  assert.ok(migration.includes("pg_get_functiondef('public.bc_steel_action"));
  assert.match(migration, /execute v_definition/);
  assert.match(bcoinMigration, /bc_coin_accounts/);
  assert.match(bcoinMigration, /bc_coin_ledger/);
});

test('Vehicle migration preserves existing unlock data and does not reset accounts', () => {
  assert.match(migration, /unlocked_classes =\s*unlocked_classes\s*\|\|\s*jsonb_build_object/);
  assert.doesNotMatch(migration, /truncate\s+|delete\s+from\s+public\.bc_steel_accounts|drop\s+table/i);
});
