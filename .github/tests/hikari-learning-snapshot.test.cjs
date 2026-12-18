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
  assert.doesNotMatch(migration, /bc_coin_accounts|bc_coin_ledger|bcoin_balance|xp_ledger|reward_xp|xp_awarded/i);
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

test('HIKARI client loads the authenticated snapshot and awaits it before sending AI context', () => {
  const root = path.join(__dirname, '..', '..', 'bloodchaos-ban', 'app', 'src', 'main', 'assets', 'www');
  const online = fs.readFileSync(path.join(root, 'online.js'), 'utf8');
  const learning = fs.readFileSync(path.join(root, 'hikari-learning.js'), 'utf8');
  const ai = fs.readFileSync(path.join(root, 'hikari-ai.js'), 'utf8');
  assert.match(online, /BloodChaosHikariLearningSnapshotAPI/);
  assert.match(online, /client\.rpc\('bc_hikari_learning_snapshot'\)/);
  assert.match(learning, /async function loadServerSnapshot/);
  assert.match(learning, /authId\(\)/);
  assert.match(learning, /refreshServerSnapshot/);
  assert.match(ai, /await window\.HikariLearning\?\.getContext\?\.\(\)/);
  assert.match(ai, /await window\.HikariLearning\?\.handleRequest\?\.\(question\)/);
});
