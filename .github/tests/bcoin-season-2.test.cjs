const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '../../bloodchaos-ban');
const assets = path.join(root, 'app/src/main/assets/www');
const central = fs.readFileSync(path.join(assets, 'bcoin-central.js'), 'utf8');
const html = fs.readFileSync(path.join(assets, 'index.html'), 'utf8');
const online = fs.readFileSync(path.join(assets, 'online.js'), 'utf8');
const navigation = fs.readFileSync(path.join(assets, 'bcoin-central-navigation.js'), 'utf8');
const retirement = fs.readFileSync(path.join(root, 'supabase/migrations/20261218220000_retire_legacy_coin_season_xp_trigger.sql'), 'utf8');
const season2 = fs.readFileSync(path.join(root, 'supabase/migrations/20261220139000_bc_season_2_activity_progress.sql'), 'utf8');
const legacyRpcRetirement = fs.readFileSync(path.join(root, 'supabase/migrations/20261220140000_bc_retire_legacy_season_xp_rpc_contracts.sql'), 'utf8');
const seasonActivityIndependent = fs.readFileSync(path.join(root, 'supabase/migrations/20261220141000_bc_season_2_verified_activity_independent_of_coin_cap.sql'), 'utf8');
const ledgerMigration = fs.readFileSync(path.join(root, 'supabase/migrations/20261219010000_bc_coin_preserve_client_ledger_payload.sql'), 'utf8');
const coinClient = fs.readFileSync(path.join(assets, 'bloodchaos-coins.js'), 'utf8');

test('legacy XP season is retired while Season 2.0 uses verified activity points', () => {
  assert.match(retirement, /drop trigger if exists bc_coin_season_progress on public\.bc_coin_ledger/i);
  assert.doesNotMatch(retirement, /\b(delete\s+from|truncate|drop\s+table)\b/i);
  assert.match(retirement, /historical season records and already-earned cosmetics remain untouched/i);
  assert.match(season2, /create table if not exists public\.bc_coin_season_v2_accounts/);
  assert.match(season2, /create table if not exists public\.bc_coin_season_v2_activity/);
  assert.match(season2, /activity_points integer not null default 0/);
  assert.match(season2, /when 'mini_game' then 10/);
  assert.match(season2, /when 'tank_duel' then 20/);
  assert.match(season2, /when 'steel_arena' then 15/);
  assert.match(season2, /when 'contract_reward' then 10/);
  assert.match(season2, /when 'underground_reward' then 25/);
  assert.match(season2, /when 'underground_boss' then 25/);
  assert.match(season2, /when 'underground_room' then 15/);
  assert.match(season2, /when 'winter_wonder' then 25/);
  assert.match(season2, /when 'hikari_snowball' then 5/);
  assert.match(season2, /when 'daily_login' then 5/);
  assert.match(season2, /create trigger bc_coin_season_progress after insert on public\.bc_coin_ledger/);
  assert.match(season2, /v_level_source_key:='season_2_2027:level:'/);
  assert.match(season2, /'season_pass',v_level_source_key/);
  assert.match(season2, /insert into public\.bc_coin_inventory/);
  assert.match(season2, /when 5 then 'winter_frost_emblem'/);
  assert.match(season2, /when 10 then 'commander_gold_frame'/);
  assert.match(season2, /when 15 then 'winter_snow_globe'/);
  assert.match(season2, /BCoin wallet -> Season 2\.0 account/);
  assert.match(season2, /v_level_source_key/);
  assert.match(season2, /not exists\(select 1 from public\.bc_coin_ledger/);
  assert.doesNotMatch(season2, /v_xp|daily_xp|xpRequired|dailyXp/);
  assert.doesNotMatch(season2, /public\.bc_coin_season_accounts\b/);
});

test('verified game activity advances Season 2.0 even when the BCoin daily cap is exhausted',()=>{
  assert.match(seasonActivityIndependent,/create or replace function public\.bc_coin_season_award_verified_activity/);
  assert.match(seasonActivityIndependent,/perform public\.bc_coin_season_award_verified_activity\(p_user,p_source,p_source_key\)/);
  assert.ok(seasonActivityIndependent.indexOf('perform public.bc_coin_season_award_verified_activity(p_user,p_source,p_source_key)') < seasonActivityIndependent.indexOf('v_award:=least(p_reward'));
  assert.match(seasonActivityIndependent,/Activity is independent of the BCoin daily payout cap/);
  assert.match(seasonActivityIndependent,/create or replace function public\.bc_coin_season_award_from_ledger/);
});

test('legacy Blood Pass and old coin season RPCs remain read-only without returning XP',()=>{
  assert.match(legacyRpcRetirement,/create or replace function public\.bc_season_action/);
  assert.match(legacyRpcRetirement,/create or replace function public\.bc_coin_season_action/);
  assert.match(legacyRpcRetirement,/'archived',true/);
  assert.match(legacyRpcRetirement,/'unlocked',coalesce/);
  assert.match(legacyRpcRetirement,/'unlockedLevels',to_jsonb/);
  assert.doesNotMatch(legacyRpcRetirement,/'xp'|'dailyXp'|'xpRequired'|'xpIntoLevel'/i);
  assert.doesNotMatch(legacyRpcRetirement,/update public\.bc_season_accounts|insert into public\.bc_season_accounts|update public\.bc_coin_season_accounts|insert into public\.bc_coin_season_accounts/i);
});

test('BCOIN CENTRAL loads Season 2.0 activity progress without exposing XP', () => {
  assert.match(central, /BloodChaosCoinSeason2API/);
  assert.match(central, /paintSeason2/);
  assert.match(central, /activityPoints/);
  assert.match(central, /reward\.itemTitle/);
  assert.doesNotMatch(central, /state\.xp|dailyXp|xpRequired|bcCentralXp/);
  assert.match(online, /BloodChaosCoinSeason2API/);
  assert.match(online, /bc_coin_season_v2_action/);
  assert.doesNotMatch(online, /BloodChaosCoinSeasonAPI|bc_coin_season_action\(/);
  for (const id of ['bcCentralBalance','bcCentralEarned','bcCentralSpent','bcCentralDaily','bcCentralInventoryCount','bcCentralSeason2','bcSeason2Level','bcSeason2Points','bcSeason2Daily','bcSeason2Rewards']) {
    assert.match(html, new RegExp('id="'+id+'"'));
  }
  assert.doesNotMatch(html, /bcCentralXp|ОПЫТ СЕЗОНА|За каждые заработанные 1 BC начисляется 2 XP/);
  assert.match(html, /ОЧКИ АКТИВНОСТИ/);
  assert.match(html, /НАГРАДЫ СЕЗОНА/);
});

test('BCoin ledger response remains compatible with the installed client',()=>{
 assert.match(ledgerMigration,/intentionally no-op/i);
 assert.match(ledgerMigration,/state\.ledger/);
 assert.doesNotMatch(ledgerMigration,/create or replace function public\.bc_coin_action|drop function|drop column/i);
 assert.match(coinClient,/state\.ledger/,'the installed client still consumes the server ledger payload');
 assert.doesNotMatch(central,/state\.ledger|ledger\.slice|bcCentralLedger/,'the compact Central overview does not render a large transaction list');
 assert.doesNotMatch(html,/bcCentralLedgerPanel|id="bcCentralLedger"|СЕРВЕРНЫЙ ЖУРНАЛ/);
});

test('BCOIN CENTRAL navigation includes the new season destination and no dead legacy destinations',()=>{
 assert.match(navigation,/data-bc-central-jump="bcCentralSeason2"/);
 assert.doesNotMatch(navigation,/bcCentralRewardsFold|СЕЗОННЫЕ НАГРАДЫ|награды за сезонный опыт/i);
 assert.doesNotMatch(navigation,/bcCentralLedgerPanel|ОПЕРАЦИИ/);
});
