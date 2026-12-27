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
const upgradeMigration = fs.readFileSync(path.join(root, 'bloodchaos-ban/supabase/migrations/20261221041406_20261221100000_bc_steel_arena_permanent_upgrades_v1.sql'), 'utf8');
const online = fs.readFileSync(path.join(www, 'online.js'), 'utf8');
const schema = fs.readFileSync(path.join(root, 'bloodchaos-ban/supabase/schema.sql'), 'utf8');
const duelSchema = fs.readFileSync(path.join(root, 'bloodchaos-ban/supabase/duel-rooms.sql'), 'utf8');

test('Steel Arena uses one compact movement stick and keeps the cannon fixed forward', () => {
  assert.match(html, /id="moveStick"/);
  assert.doesNotMatch(html, /id="aimStick"/);
  assert.match(html, /ДВИЖЕНИЕ \/ ПОВОРОТ/);
  assert.match(js, /bindStick\('moveStick'/);
  assert.doesNotMatch(js, /bindStick\('aimStick'/);
  assert.match(js, /u\.turret\.rotation\.y=0/);
  assert.match(js, /u\.aimAngle=0/);
  assert.match(js, /waveSpawned<waveTarget/);
  assert.match(js, /waveSpawned\+\+/);
});

test('Steel Arena desktop pointer cannot rotate the turret; click-to-fire remains available', () => {
  assert.doesNotMatch(js, /requestPointerLock|aimInputX|player\.userData\.aimAngle=THREE\.MathUtils\.clamp/);
  assert.match(js, /e\.pointerType==='mouse'&&e\.button===0\)\{fireHeld=true/);
  assert.match(css, /STEEL ARENA 2\.1 — one compact movement stick, fixed-forward cannon/);
  assert.match(css, /\.mobile-controls \.stick\{width:72px;height:72px/);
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

test('Steel Arena permanent upgrades are server-owned and paid only through BCoin ledger', () => {
  assert.match(html, /id="workshopOpen"/);
  assert.match(html, /id="workshopPanel"/);
  assert.match(html, /id="waveRewardNotice"/);
  assert.match(js, /purchasePermanentUpgrade/);
  assert.match(js, /showUpgradeScreen\(\)/);
  assert.match(js, /waveBreak-=dt/);
  assert.match(js, /waveBreak<=0&&enemies\.length===0/);
  assert.match(js, /wave%5===0/);
  assert.match(js, /eliteUpgradePool/);
  assert.match(js, /damagePlayer\(sh\.damage,sh\.dir\)/);
  assert.match(js, /u\.shieldPoints/);
  assert.match(js, /permanentUpgrades\.armor/);
  assert.match(js, /permanentUpgrades\.cannon/);
  assert.match(online, /BloodChaosSteelUpgradeAPI/);
  assert.match(online, /railwayRequest\('\/api\/steel\/extra'/);
  assert.match(online, /service:'upgrades'/);
  assert.doesNotMatch(online, /bc_steel_upgrade_action/);
  assert.match(online, /BloodChaosSteelWaveAPI/);
  assert.match(online, /railwayRequest\('\/api\/steel\/wave-reward'/);
  assert.doesNotMatch(online, /bc_steel_wave_reward_action/);
  assert.match(online, /JSON\.stringify\(\{runId,wave,kills,requestId:requestId\|\|null\}\)/);
  assert.match(js, /claimWaveReward\(\)/);
  assert.match(js, /retryPendingWaveRewards/);
  assert.match(js, /pending\.kills/);
  assert.match(js, /api\.action\(activeRunId,wave,pending\.kills,pending\.requestId\)/);
  assert.match(upgradeMigration, /security definer/i);
  assert.match(upgradeMigration, /enable row level security/i);
  assert.match(upgradeMigration, /steel-upgrade:/);
  assert.match(upgradeMigration, /lifetime_spent=lifetime_spent\+v_cost/);
  assert.match(upgradeMigration, /bc_steel_upgrade_requests/);
  assert.match(upgradeMigration, /bc_steel_wave_reward_action/);
  assert.match(upgradeMigration, /grant execute on function public\.bc_steel_wave_reward_action\(uuid,integer,integer,uuid\) to authenticated/);
  assert.match(upgradeMigration, /steel-wave:/);
  assert.match(upgradeMigration, /v_max_wave/);
  assert.match(upgradeMigration, /v_required_kills:=4\+p_wave\*2/);
  assert.match(upgradeMigration, /v_valid_kills:=least\(v_claimed_kills,greatest\(0,floor\(v_elapsed\*0\.35\)::integer\),500\)/);
  assert.match(upgradeMigration, /rewarded between 0 and 250/);
  assert.match(schema, /bc_steel_upgrade_action/);
  assert.match(duelSchema, /bc_steel_upgrade_action/);
});
