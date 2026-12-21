'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const www = path.join(root, 'bloodchaos-ban/app/src/main/assets/www');
const html = fs.readFileSync(path.join(www, 'steel-arena.html'), 'utf8');
const js = fs.readFileSync(path.join(www, 'steel-arena.js'), 'utf8');
const css = fs.readFileSync(path.join(www, 'steel-arena.css'), 'utf8');
const bcoinMigration = fs.readFileSync(path.join(root, 'bloodchaos-ban/supabase/migrations/20261220130000_bc_steel_arena_bcoin_only.sql'), 'utf8');

test('Steel Arena exposes independent movement and turret aim sticks', () => {
  assert.match(html, /id="moveStick"/);
  assert.match(html, /id="aimStick"/);
  assert.match(html, /ДВИЖЕНИЕ/);
  assert.match(html, /ПРИЦЕЛ \/ БАШНЯ/);
  assert.match(js, /bindStick\('moveStick'/);
  assert.match(js, /bindStick\('aimStick'/);
  assert.match(js, /aimInputX\*dt\*2\.35/);
  assert.match(js, /u\.turret\.rotation\.y=u\.aimAngle/);
});

test('Steel Arena desktop pointer aim and mobile dual-stick styling remain available', () => {
  assert.match(js, /player\.userData\.aimAngle=THREE\.MathUtils\.clamp/);
  assert.match(css, /STEEL ARENA 2\.0 — dual-stick mobile controls/);
  assert.match(css, /@media\(orientation:landscape\) and \(max-height:520px\)/);
  assert.match(css, /env\(safe-area-inset-bottom\)/);
});

test('Steel Arena rewards remain server-authoritative and BCoin-only', () => {
  assert.match(js, /Number\(data\.reward_bc\)/);
  assert.match(bcoinMigration, /steel-run:/);
  assert.match(bcoinMigration, /bc_coin_ledger/);
  assert.match(bcoinMigration, /reward_bc/);
  assert.match(bcoinMigration, /p_request_id/);
  assert.doesNotMatch(js, /garageSave\.balance\s*\+=/);
});
