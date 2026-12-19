const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '../../bloodchaos-ban');
const assets = path.join(root, 'app/src/main/assets/www');
const central = fs.readFileSync(path.join(assets, 'bcoin-central.js'), 'utf8');
const html = fs.readFileSync(path.join(assets, 'index.html'), 'utf8');
const online = fs.readFileSync(path.join(assets, 'online.js'), 'utf8');
const migration = fs.readFileSync(path.join(root, 'supabase/migrations/20261218220000_retire_legacy_coin_season_xp_trigger.sql'), 'utf8');

test('retired season XP trigger is detached without deleting historical progress or cosmetics', () => {
  assert.match(migration, /drop trigger if exists bc_coin_season_progress on public\.bc_coin_ledger/i);
  assert.doesNotMatch(migration, /\b(delete\s+from|truncate|drop\s+table)\b/i);
  assert.match(migration, /historical season records and already-earned cosmetics remain untouched/i);
});

test('BCOIN CENTRAL reads the real BCoin wallet and never loads the retired XP season RPC', () => {
  assert.match(central, /BloodChaosCoinAPI/);
  assert.match(central, /\['load',\{\},null\]/);
  assert.doesNotMatch(central, /BloodChaosCoinSeasonAPI/);
  assert.doesNotMatch(online, /BloodChaosCoinSeasonAPI|bc_coin_season_action/);
  assert.doesNotMatch(central, /state\.xp|dailyXp|xpRequired|bcCentralXp/);
  for (const id of ['bcCentralBalance','bcCentralEarned','bcCentralSpent','bcCentralDaily','bcCentralInventoryCount']) {
    assert.match(html, new RegExp('id="'+id+'"'));
  }
  assert.doesNotMatch(html, /bcCentralSeasonTrack|bcCentralXp|ОПЫТ СЕЗОНА|За каждые заработанные 1 BC начисляется 2 XP/);
});

test('BCOIN CENTRAL no longer renders or transfers transaction history',()=>{
 const ledgerMigration=fs.readFileSync(path.join(root,'supabase/migrations/20261219010000_bc_coin_remove_client_ledger_payload.sql'),'utf8');
 assert.doesNotMatch(central,/state\.ledger|ledger\.slice|bcCentralLedger/);
 assert.doesNotMatch(html,/bcCentralLedgerPanel|id="bcCentralLedger"|СЕРВЕРНЫЙ ЖУРНАЛ/);
 assert.match(ledgerMigration,/insert into public\.bc_coin_ledger/,'the authoritative server ledger remains intact');
 assert.doesNotMatch(ledgerMigration,/jsonb_build_object\('ledger'/,'ledger rows must not be sent to the client');
});

test('BCOIN CENTRAL navigation contains no dead season-reward destination',()=>{
 const navigation=fs.readFileSync(path.join(assets,'bcoin-central-navigation.js'),'utf8');
 assert.doesNotMatch(navigation,/bcCentralRewardsFold|СЕЗОННЫЕ НАГРАДЫ|награды за сезонный опыт/i);
 assert.doesNotMatch(navigation,/bcCentralLedgerPanel|ОПЕРАЦИИ/);
});
