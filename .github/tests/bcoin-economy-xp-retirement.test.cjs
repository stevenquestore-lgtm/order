const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '../../bloodchaos-ban');
const www = path.join(root, 'app/src/main/assets/www');
const app = fs.readFileSync(path.join(www, 'app.js'), 'utf8');
const html = fs.readFileSync(path.join(www, 'index.html'), 'utf8');
const central = fs.readFileSync(path.join(www, 'bcoin-central.js'), 'utf8');
const online = fs.readFileSync(path.join(www, 'online.js'), 'utf8');
const steel = fs.readFileSync(path.join(www, 'steel-arena.js'), 'utf8');
const steelHtml = fs.readFileSync(path.join(www, 'steel-arena.html'), 'utf8');
const steelMigration = fs.readFileSync(path.join(root, 'supabase/migrations/20261220130000_bc_steel_arena_bcoin_only.sql'), 'utf8');
const bloodPassMigration = fs.readFileSync(path.join(root, 'supabase/migrations/20261220133000_bc_retire_blood_pass_xp.sql'), 'utf8');
const adminMigration = fs.readFileSync(path.join(root, 'supabase/migrations/20261220134000_bc_retire_xp_admin_and_reward_apis.sql'), 'utf8');
const companionMigration = fs.readFileSync(path.join(root, 'supabase/migrations/20261220135000_bc_retire_companion_xp.sql'), 'utf8');
const companionOS = fs.readFileSync(path.join(www, 'pet-companion-os.js'), 'utf8');
const casinoMigration = fs.readFileSync(path.join(root, 'supabase/migrations/20261220136000_bc_casino_unified_bcoin.sql'), 'utf8');
const snowballMigration = fs.readFileSync(path.join(root, 'supabase/migrations/20261220137000_bc_hikari_snowball_bcoin_reward.sql'), 'utf8');
const archiveMigration = fs.readFileSync(path.join(root, 'supabase/migrations/20261220138000_bc_mark_legacy_xp_archive.sql'), 'utf8');
const snowball = fs.readFileSync(path.join(www, 'hikari-snowball.js'), 'utf8');
const hikariLearning = fs.readFileSync(path.join(www, 'hikari-learning.js'), 'utf8');
const bloodAi = fs.readFileSync(path.join(www, 'blood-ai.js'), 'utf8');
const privateClient = fs.readFileSync(path.join(www, 'private.js'), 'utf8');
const privateCss = fs.readFileSync(path.join(www, 'private.css'), 'utf8');
const tikBlood = fs.readFileSync(path.join(www, 'tik-blood.js'), 'utf8');
const arcadeMigration = fs.readFileSync(path.join(root, 'supabase/migrations/20261220123000_bc_arcade_duel_rewards_bcoin_only.sql'), 'utf8');
const commanderMigration = fs.readFileSync(path.join(root, 'supabase/migrations/20261220120000_bc_commander_rating_replaces_xp.sql'), 'utf8');

test('Arcade completion is server-confirmed and returns BCoin, not XP', () => {
  assert.match(arcadeMigration, /create or replace function public\.bc_arcade_action/i);
  assert.match(arcadeMigration, /'reward_bc'/);
  assert.match(arcadeMigration, /arcade-session:/);
  assert.doesNotMatch(arcadeMigration, /verified_xp|daily_xp|reward_xp|verifiedXp|dailyXp/i);
  assert.match(app, /response\.data\.reward_bc/);
  assert.doesNotMatch(app, /bc:xp-awarded/);
  assert.doesNotMatch(app.match(/function award\(points\)[^\n]*/)?.[0] || '', /arcadeData\.xp|XP/);
});

test('Duel rewards use the existing idempotent BCoin game-reward ledger', () => {
  assert.match(arcadeMigration, /insert into public\.duel_rewards\(room_id,user_id,xp_awarded\)[\s\S]*?select p_room_id,e\.user_id,0/);
  assert.match(arcadeMigration, /bc_coin_award_verified_game\(new\.user_id,'tank_duel'/);
  assert.match(arcadeMigration, /duel-room:/);
});

test('Commander ranks and Online leaderboard use server combat rating', () => {
  assert.match(commanderMigration, /'rating', v_rating/);
  assert.match(commanderMigration, /'nextRating', v_next/);
  assert.match(commanderMigration, /revoke all on function public\.bc_commander_progress_action\(text\) from public, anon/i);
  assert.match(commanderMigration, /grant execute on function public\.bc_commander_progress_action\(text\) to authenticated/i);
  assert.match(commanderMigration, /legacy_rating_offset/);
  const commanderRatingRpc = commanderMigration.slice(commanderMigration.indexOf('create or replace function public.bc_commander_progress_action'));
  assert.doesNotMatch(commanderRatingRpc, /profiles\.xp|reward_xp|xp_awarded|v_xp/i);
  assert.match(central, /function commanderRank\(rating\)/);
  assert.match(central, /Number\(data\.rating\)/);
  assert.match(online, /bc_commander_progress_action/);
  assert.doesNotMatch(online, /select\('id,username,xp|myOnlineXp|bc_admin_adjust_xp|data-xp-action/);
});

test('Commander and Arcade UI no longer presents XP as a currency or progression value', () => {
  assert.match(html, /id="homeCommanderRating"/);
  assert.match(html, /id="playerRating"/);
  assert.match(html, /id="commanderRatingLabel"/);
  assert.match(html, /id="profileRating"/);
  assert.doesNotMatch(html, /ОЧКИ ОПЫТА|ВСЕГО XP|НАГРАДА BLOOD PASS XP|XP И РОЛИ|\+25 XP|\+12 XP/);
  assert.match(app, /BCoin начисляется за подтверждённые сервером игры/);
});

test('Steel Arena uses BCoin for its wallet, garage purchases and verified rewards', () => {
  assert.match(steelMigration, /legacy_credits/);
  assert.match(steelMigration, /steel-credits-conversion:/);
  assert.match(steelMigration, /balance=balance-v_cost/);
  assert.match(steelMigration, /'steel_garage'/);
  assert.match(steelMigration, /'reward_bc',v_coin_reward/);
  const actionStart = steelMigration.indexOf('CREATE OR REPLACE FUNCTION public.bc_steel_action');
  const importStart = steelMigration.indexOf('CREATE OR REPLACE FUNCTION public.bc_steel_import_legacy', actionStart);
  const steelAction = steelMigration.slice(actionStart, importStart);
  assert.ok(actionStart >= 0 && importStart > actionStart);
  assert.doesNotMatch(steelAction, /v_xp_raw|v_credits_raw|v_profile_xp|v_account\.credits|profiles\.xp/i);
  assert.match(steelMigration, /legacy_credits=legacy_credits\+v_credits/);
  assert.match(steelMigration, /xp_awarded=0,credits_awarded=0/);
  assert.match(steel, /Number\(s\.balance\)/);
  assert.match(steel, /data\.reward_bc/);
  assert.doesNotMatch(steel, /awardXp|awardCredits|xp_awarded|credits_awarded|resultXp|resultCredits/);
  assert.match(steelHtml, /BCoin/);
  assert.doesNotMatch(steelHtml, /КРЕДИТОВ|ОПЫТА|resultXp|resultCredits/);
});

test('Legacy Blood Pass XP listeners are detached while the old collection remains readable', () => {
  assert.match(bloodPassMigration, /drop trigger if exists bc_commander_training_pass_xp/i);
  assert.match(bloodPassMigration, /drop trigger if exists bc_underground_campaign_pass_xp/i);
  assert.match(bloodPassMigration, /drop trigger if exists bc_season_casino_request_progress/i);
  assert.match(bloodPassMigration, /bc_season_add_activity[\s\S]*?return;/);
  assert.match(bloodPassMigration, /'unlocked',coalesce\(to_jsonb\(v_account\.unlocked\)/);
  assert.doesNotMatch(bloodPassMigration, /drop table|truncate|delete from public\.bc_season/i);
  assert.doesNotMatch(app, /XP ЗА ДЕЙСТВИЕ|seasonPassNext.*XP|state\.xp/);
});

test('Winter tree decorations and styles are free and do not depend on gameplay currency', () => {
  assert.match(app, /const unlocked=item=>\{const owned=Array\.isArray\(saved\.unlocked\)\?saved\.unlocked:\[\];[\s\S]*?return true\}/);
  assert.match(app, /ВСЕ УКРАШЕНИЯ ДОСТУПНЫ БЕСПЛАТНО/);
  assert.match(app, /const open=true,active=/);
  assert.doesNotMatch(app, /item\.xp|stats\.xp|starXpSeen/);
});

test('Blood Pass client is a read-only collection archive without XP state', () => {
  const passStart = app.indexOf('const defaults=()=>({lastVisit:');
  const passEnd = app.indexOf('})();', passStart);
  const passClient = app.slice(passStart, passEnd);
  assert.ok(passStart >= 0 && passEnd > passStart);
  assert.match(passClient, /unlocked:Array\.isArray\(data\.unlocked\)/);
  assert.match(passClient, /ПОЛУЧЕННЫЕ НАГРАДЫ СОХРАНЕНЫ/);
  assert.doesNotMatch(passClient, /\bxp\b|XP/);
});

test('Dormant BCoin season track no longer exposes XP but retains claimed reward levels', () => {
  const start = bloodPassMigration.indexOf('CREATE OR REPLACE FUNCTION public.bc_coin_season_action');
  const end = bloodPassMigration.indexOf('CREATE OR REPLACE FUNCTION public.bc_coin_season_award_from_ledger', start);
  const fn = bloodPassMigration.slice(start, end);
  assert.ok(start >= 0 && end > start);
  assert.match(fn, /'unlockedLevels'/);
  assert.match(fn, /'retired',true/);
  assert.doesNotMatch(fn, /'xp'|'dailyXp'|daily_xp|xpRequired/);
});

test('XP award and admin endpoints are retired and admin listing no longer reads XP', () => {
  assert.match(adminMigration, /create or replace function public\.bc_add_xp/i);
  assert.match(adminMigration, /create or replace function public\.bc_admin_adjust_xp/i);
  assert.match(adminMigration, /raise exception 'XP progression has been retired/i);
  assert.match(adminMigration, /revoke execute on function public\.bc_admin_adjust_xp/i);
  assert.match(adminMigration, /revoke execute on function public\.bc_admin_list_players\(\)/i);
  assert.match(adminMigration, /create or replace function public\.bc_admin_list_players_v2/i);
  assert.doesNotMatch(adminMigration, /p\.xp|select[^;]*xp::bigint/i);
  assert.match(online, /bc_admin_list_players_v2/);
});

test('Legacy companion XP is frozen in server and offline fallback paths', () => {
  assert.match(companionMigration, /Legacy companion XP is frozen/);
  assert.doesNotMatch(companionMigration, /v_xp:=v_xp\+v_xp_gain|v_xp:=v_xp\+25/);
  assert.doesNotMatch(app, /pet\.xp=Math|pet\.xp\+=25/);
  assert.doesNotMatch(app, /\+.*XP!/);
  assert.doesNotMatch(companionOS, /ОПЫТ|XP|bc:xp-awarded/);
});

test('BLOOD Casino uses the unified BCoin wallet and archives old token balances', () => {
  assert.match(casinoMigration, /legacy_balance bigint not null default 0/);
  assert.match(casinoMigration, /casino-legacy-conversion:/);
  assert.match(casinoMigration, /alter column balance set default 0/);
  assert.match(casinoMigration, /bc_coin_ledger/);
  assert.match(casinoMigration, /'casino','casino:'\|\|p_request_id::text/);
  assert.match(casinoMigration, /v_balance:=v_coin_account\.balance/);
  assert.match(casinoMigration, /v_prizes integer\[\] := array\[1,2,0,5,2,10,3,1,7,0,3,20\]/);
  const actionStart = casinoMigration.indexOf('create or replace function public.bc_casino_action');
  const importerStart = casinoMigration.indexOf('create or replace function public.bc_casino_import_legacy', actionStart);
  const casinoAction = casinoMigration.slice(actionStart, importerStart);
  assert.ok(actionStart >= 0 && importerStart > actionStart);
  assert.doesNotMatch(casinoAction, /v_account\.balance|balance=greatest\(balance,100\)/i);
  assert.match(casinoMigration, /legacy_balance=legacy_balance\+v_balance/);
  assert.doesNotMatch(html, /ЖЕТОНОВ|жетонов|жетоны|жетон/);
  assert.match(html, /id="casinoBalance">0/);
  assert.match(html, /ПРИЗ ДО \+20 BC/);
  const casinoStart = app.indexOf('/* BLOOD CASINO UPDATE 5');
  const casinoEnd = app.indexOf('/* DEMO VISITOR COUNTER', casinoStart);
  const casinoClient = app.slice(casinoStart, casinoEnd);
  assert.doesNotMatch(casinoClient, /жетон|ЖЕТОН/);
  assert.match(casinoClient, /balance:0/);
  assert.doesNotMatch(casinoClient, /Math\.max\(100/);
});

test('Hikari Winter Arcade claims one idempotent BCoin reward without pet XP stats', () => {
  assert.match(snowballMigration, /bc_snowball_reward_action/);
  assert.match(snowballMigration, /snowball-daily:/);
  assert.match(snowballMigration, /'rewardBC',v_reward/);
  assert.match(snowballMigration, /bc_coin_ledger/);
  assert.match(app, /client\.rpc\('bc_snowball_reward_action'\)/);
  assert.doesNotMatch(app, /BloodChaosSnowballReward=async\(\)=>\{const data=await petAction\('play'\)/);
  assert.match(snowball, /x\.rewardBC/);
  assert.doesNotMatch(snowball, /xpGain|XP|bondGain|happinessGain/);
});

test('Hikari guidance uses Commander rating and does not teach retired XP mechanics', () => {
  assert.match(hikariLearning, /profile\.rating/);
  assert.match(hikariLearning, /remainingRating/);
  assert.match(hikariLearning, /requiredRating/);
  assert.doesNotMatch(hikariLearning, /profile\.xp|remainingXp|requiredXp|XP/);
  assert.match(bloodAi, /XP выведен из игры/);
  assert.match(bloodAi, /BCoin — единственная игровая валюта/);
  assert.doesNotMatch(bloodAi, /XP начисляется|25 XP|управлять XP|набирать XP/);
});

test('Retired XP and secondary-currency columns are explicitly marked archive-only', () => {
  for (const column of ['profiles.xp','bc_arcade_accounts.daily_xp','bc_coin_season_accounts.xp','bc_season_accounts.xp','bc_pet_accounts.xp']) {
    assert.ok(archiveMigration.includes('public.' + column), 'missing archive comment: ' + column);
  }
  assert.match(archiveMigration, /legacy_balance/);
  assert.match(archiveMigration, /legacy_credits/);
  assert.match(archiveMigration, /not a spendable currency|not spendable/i);
  assert.doesNotMatch(archiveMigration, /drop column|drop table|truncate/i);
});

test('Private room prototype is integrated without unsafe HTML injection', () => {
  assert.match(html, /href="private\.css"/);
  assert.match(html, /src="private\.js"/);
  assert.match(html, /id="privateOverlay"/);
  assert.match(html, /id="privatePasswordForm"/);
  assert.match(privateClient, /homeDashboard/);
  assert.match(privateClient, /petHomeOpen/);
  assert.match(privateClient, /drive\.google\.com/);
  assert.match(privateClient, /\/preview/);
  assert.match(privateClient, /client-side passcode is only a prototype/);
  assert.doesNotMatch(privateClient, /innerHTML|document\.write|eval\(|fetch\(/);
  assert.match(privateCss, /private-home-card/);
  assert.match(privateCss, /private-overlay/);
});

test('Tik Blood defaults to soundtrack on and starts it automatically when entering the page', () => {
  assert.match(tikBlood, /bc_tikblood_sound_enabled_v2/);
  assert.match(tikBlood, /saved === null \? true : saved === "1"/);
  const activate = tikBlood.slice(tikBlood.indexOf('function activateFeed()'), tikBlood.indexOf('window.BCTikBloodResume'));
  assert.match(activate, /soundEnabled && isPageActive\(\)/);
  assert.match(activate, /loadSoundtrackLibrary\(\)\.then\(\)/);
  assert.match(activate, /startSoundtrack\(!currentSoundtrack\)/);
  assert.match(activate, /if \(soundEnabled && isPageActive\(\) && videos\.length\)/);
  assert.match(tikBlood, /soundEnabled && soundtrack\.paused && soundtrackFiles\.length/);
  assert.doesNotMatch(tikBlood, /soundEnabled = false;\s*try \{ localStorage\.setItem\(SOUND_KEY, "0"\); \} catch \(_\) \{\}\s*syncSoundUI\(\);\s*loadSoundtrackLibrary/);
});

const hikariRetirementMigration = fs.readFileSync(path.join(root, 'supabase/migrations/20261220142000_bc_retire_pet_progression_keep_hikari_appearance.sql'), 'utf8');

test('Old pet gameplay is retired while Hikari chat, snowball and cosmetics remain', () => {
  assert.match(hikariRetirementMigration, /v_action not in \('load','cosmetic_update'\)/);
  assert.match(hikariRetirementMigration, /Система питомца выведена из игры/);
  assert.match(hikariRetirementMigration, /'skin',v_skin/);
  assert.match(hikariRetirementMigration, /'accessory',v_accessory/);
  assert.match(hikariRetirementMigration, /grant execute on function public\.bc_pet_action\(text,jsonb,uuid\) to authenticated/i);
  assert.match(html, /id="hikariChatForm"/);
  assert.match(html, /id="hikariListenButton"/);
  assert.match(html, /id="hikariSnowballDrawer"/);
  assert.match(html, /АКСЕССУАРЫ ДЛЯ ХИКАРИ/);
  assert.match(html, /КОЛЛЕКЦИЯ НАРЯДОВ/);
  assert.doesNotMatch(html, /id="petFeedButton"|id="petPlayButton"|id="petPatrolButton"|id="petTrainingButton"/);
});


test('Hikari client sync retains only appearance and discards queued retired pet gameplay', () => {
  assert.doesNotMatch(html, /ХИКАРИ НА СВЯЗИ/);
  assert.match(app, /const petServerKeys=\['skin','accessory'\]/);
  assert.match(app, /if\(action!=='cosmetic_update'\)/);
  assert.match(app, /queued\.filter\(entry=>entry\.userId!==uid\|\|entry\.action==='cosmetic_update'\)/);
  assert.match(app, /if\(pending\.action==='cosmetic_update'\)/);
  assert.doesNotMatch(app, /BloodChaosPetState=\{level:pet\.level,xp:pet\.xp/);
  assert.match(online, /bc_pet_import_legacy/);
});
