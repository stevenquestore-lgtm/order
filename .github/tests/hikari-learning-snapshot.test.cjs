'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const migration = fs.readFileSync(path.join(__dirname, '..', '..', 'bloodchaos-ban', 'supabase', 'migrations', '20261218210000_hikari_learning_readonly_snapshot_v1.sql'), 'utf8');

test('HIKARI snapshot is authenticated and scoped to auth.uid()', () => {
  assert.match(migration, /v_user uuid := auth\.uid\(\)/i);
  assert.match(migration, /if v_user is null then[\s\S]*?errcode\s*=\s*'42501'/i);
  assert.match(migration, /where\s+\w+\.user_id\s*=\s*v_user/i);
});

test('HIKARI snapshot is read-only and does not expose economy or legacy XP', () => {
  assert.doesNotMatch(migration, /^\s*(insert\s+into|update\s+\w|delete\s+from|truncate|perform\s+public\.)/im);
  assert.doesNotMatch(migration, /bc_coin_accounts|bc_coin_ledger|bcoin_balance|reward_claim|xp_ledger|reward_xp|xp_awarded/i);
  assert.match(migration, /security\s+definer/i);
  assert.match(migration, /set\s+search_path\s*=\s*''/i);
  assert.match(migration, /revoke all on function public\.bc_hikari_learning_snapshot\(\) from public/i);
  assert.match(migration, /revoke all on function public\.bc_hikari_learning_snapshot\(\) from anon/i);
  assert.match(migration, /grant execute on function public\.bc_hikari_learning_snapshot\(\) to authenticated/i);
});

test('HIKARI snapshot includes authoritative learning domains without mutating them', () => {
  for (const key of ['commandCenter', 'research', 'departmentOperations', 'weeklyContracts', 'commanderTraining', 'weeklyExam', 'projectBloodCampaign', 'projectBloodInvestigation', 'projectBloodBoard', 'underground', 'steelArena', 'arcade', 'defense']) {
    assert.ok(migration.includes("'" + key + "'"), 'missing snapshot section: ' + key);
  }
});
