'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const app = read('bloodchaos-ban/app/src/main/assets/www/new-year-events.js');
const migration = read('bloodchaos-ban/supabase/migrations/20261218020000_bc_winter_wonder_events_collection_v2.sql');
const cooldownMigration = read('bloodchaos-ban/supabase/migrations/20261218030000_bc_winter_wonder_server_cooldown_v3.sql');
const css = read('bloodchaos-ban/app/src/main/assets/www/style.css');

test('gift reward is claimed from the authenticated server and retries reuse a stable request id', () => {
  const open = app.slice(app.indexOf('async function openGift'), app.indexOf('let visitorActive'));
  assert.match(open, /requestGiftClaim\(requestId\)/);
  assert.match(open, /requestGiftClaim\(requestId\)[\s\S]*?const confirmed=retry\?\.data/);
  assert.match(app, /function requestGiftClaim\(requestId\)/);
  assert.match(app, /Сервер долго не отвечает/);
  assert.match(open, /button\.onclick=async\(\)=>[\s\S]*?button\.onclick=\(\)=>modal\.remove\(\)/);
  assert.match(open, /serverReward\?\.claimed/);
  assert.match(app, /window\.crypto\|\|null/);
  assert.match(app, /getRandomValues/);
  assert.match(app, /Math\.random\(\)\*256/);
  assert.doesNotMatch(open, /pickReward\s*\(/);
});

test('pending gift claim survives reload, is isolated by account and clears only after server confirmation', () => {
  assert.match(app, /function getPendingGiftRequestId\(userId\)/);
  assert.match(app, /bc_winter_wonder_pending_claim:/);
  assert.match(app, /localStorage\.getItem\(key\)/);
  assert.match(app, /localStorage\.setItem\(key,id\)/);
  assert.match(app, /function clearPendingGiftRequestId\(userId,id\)/);
  assert.match(app, /clearPendingGiftRequestId\(claimUserId,requestId\)/);
  assert.match(app, /claimUserId=String\(auth\.userId\)/);
  assert.ok(app.includes("String(window.BloodChaosAuth?.userId||'')!==claimUserId"));
});

test('gift RPC has a bounded wait so the same idempotent request can be retried after a network stall', () => {
  assert.match(app, /setTimeout\(\(\)=>\{if\(!settled\)\{settled=true;reject\(new Error\('Сервер долго не отвечает/);
  assert.match(app, /clearTimeout\(timer\)/);
  assert.match(app, /getPendingGiftRequestId\(claimUserId\)/);
  assert.match(app, /requestGiftClaim\(requestId\)/);
});

test('unauthenticated gift pickup explains account requirement and links directly to registration/login', () => {
  const gate = app.slice(app.indexOf('function openGiftAuthGate'), app.indexOf('async function openGift'));
  const open = app.slice(app.indexOf('async function openGift'), app.indexOf('let visitorActive'));
  assert.match(open, /if\(!auth\?\.isAuthenticated\|\|!auth\?\.userId\)\{openGiftAuthGate\(\);return\}/);
  assert.match(open, /String\(authNow\.userId\|\|''\)!==claimUserId/);
  assert.match(open, /String\(retryAuth\.userId\|\|''\)!==claimUserId/);
  assert.match(open, /modal\.remove\(\);openGiftAuthGate\(\);return/);
  assert.match(open, /auth session\|not authenticated/);
  assert.match(open, /modal\.remove\(\);openGiftAuthGate\(\);return/);
  assert.match(gate, /Чтобы получить и сохранить награду, сначала войди в аккаунт или зарегистрируйся/);
  assert.match(gate, /ЗАРЕГИСТРИРОВАТЬСЯ/);
  assert.match(gate, /УЖЕ ЕСТЬ АККАУНТ · ВОЙТИ/);
  assert.match(gate, /\.tab\[data-tab="online"\]/);
  assert.match(gate, /signUp|РЕГИСТРАЦИЯ/);
  assert.match(gate, /authEmail/);
});

test('server migration seeds ten distinct boxes and enforces per-account uniqueness', () => {
  const ids = ['aurora','frost','santa','snow_maiden','golden','midnight','candy','reindeer','star','heart'];
  for (const id of ids) assert.match(migration, new RegExp("'" + id + "'"));
  assert.match(migration, /primary key\(user_id,box_id\)/);
  assert.match(migration, /not exists\(select 1 from public\.bc_winter_wonder_box_collection/);
  assert.match(migration, /boxTotal/);
});

test('server calendar contains three UTC event types with server-calculated active and next windows', () => {
  for (const event of ['snowstorm','golden_minute','gift_storm']) assert.match(migration, new RegExp("'" + event + "'"));
  assert.match(migration, /at time zone 'UTC'/);
  assert.match(migration, /starts_at<=clock_timestamp\(\) and ends_at>clock_timestamp\(\)/);
  assert.match(migration, /where starts_at>clock_timestamp\(\)/);
  assert.match(migration, /event_bonus/);
});


test('gift cadence is enforced by the server, not only by the client timer', () => {
  assert.match(cooldownMigration, /max\(created_at\)/);
  assert.match(cooldownMigration, /interval '60 seconds'/);
  assert.match(cooldownMigration, /Подарок ещё перезаряжается/);
  assert.match(cooldownMigration, /if found then[\s\S]*?replayed/);
});

test('Santa, Snow Maiden and courier each have a separate original Web Audio theme', () => {
  assert.match(app, /function playCharacterTheme/);
  for (const character of ['santa','maiden','courier']) assert.match(app, new RegExp(character + ':\\{notes:'));
  assert.match(app, /playCharacterTheme\(ctx,visitor\)/);
});

test('commander album renders ten slots, progress and scheduled event details', () => {
  assert.match(app, /КОЛЛЕКЦИЯ КОРОБОК/);
  assert.match(app, /data\.activeEvent/);
  assert.match(app, /data\.nextEvent/);
  assert.match(app, /bc-ny-box-grid/);
  assert.match(css, /\.bc-ny-box-grid/);
  assert.match(css, /\.bc-ny-event-banner/);
});

test('ten-box completion grants one server-side 500 BCoin reward and unlocks a one-time scene', () => {
  const completion = read('bloodchaos-ban/supabase/migrations/20261218040000_bc_winter_wonder_completion_v4.sql');
  const collectionUi = read('bloodchaos-ban/app/src/main/assets/www/winter-wonder-collection.js');
  const online = read('bloodchaos-ban/app/src/main/assets/www/online.js');
  assert.match(completion, /primary key/);
  assert.match(completion, /reward_amount integer not null default 500/);
  assert.match(completion, /on conflict \(user_id\) do nothing/);
  assert.match(completion, /lifetime_earned = lifetime_earned \+ 500/);
  assert.match(completion, /winter-wonder-completion:/);
  assert.match(completion, /scene_seen_at/);
  assert.match(online, /bc_winter_wonder_completion_action/);
  assert.match(collectionUi, /ДЕД МОРОЗ/);
  assert.match(collectionUi, /СНЕГУРОЧКА/);
  assert.match(collectionUi, /ТАЙНЫЙ КУРЬЕР/);
  assert.match(collectionUi, /scene_seen/);
  assert.match(collectionUi, /\+500 BCoin/);
});

test('guest winter album and collection stay playable and never call authenticated APIs', () => {
  const app = read('bloodchaos-ban/app/src/main/assets/www/new-year-events.js');
  const collection = read('bloodchaos-ban/app/src/main/assets/www/winter-wonder-collection.js');
  const album = app.slice(app.indexOf("albumButton.addEventListener"), app.indexOf("const winterTools"));
  assert.match(album, /openGuestAlbumPreview\(\);return/);
  assert.match(app, /function openGuestAlbumPreview\(/);
  assert.match(app, /ЛИЧНАЯ НАХОДКА ПОСЛЕ ВХОДА/);
  assert.match(app, /window\.BCOpenWinterAuthGate=openGiftAuthGate/);
  assert.match(collection, /function renderGuestPreview\(/);
  assert.match(collection, /if\(!window\.BloodChaosAuth\?\.isAuthenticated\|\|!window\.BloodChaosAuth\?\.userId\)\{renderGuestPreview\(\);return\}/);
  assert.match(collection, /Все праздничные активности, персонажи, подарки и музыка доступны без аккаунта/);
  assert.match(collection, /10 КОРОБОК · ЛИЧНЫЙ ПРОГРЕСС СОХРАНЯЕТСЯ В АККАУНТЕ/);
  assert.match(collection, /ЗАРЕГИСТРИРОВАТЬСЯ/);
  assert.match(collection, /УЖЕ ЕСТЬ АККАУНТ · ВОЙТИ/);
});

test('shared gift drop uses the agreed exclusive BCoin odds and the exact 30-second plus 60-second cycle', () => {
  const rewardMigration = read('bloodchaos-ban/supabase/migrations/20261224183916_bc_winter_gift_rewards_and_cycle_v2.sql');
  const network = read('bloodchaos-ban/app/src/main/assets/www/winter-gift-network.js');
  const networkCss = read('bloodchaos-ban/app/src/main/assets/www/winter-gift-network.css');
  for (const tier of [
    "v_roll<1000", "v_roll<1500", "v_roll<2500", "v_roll<5000", "v_roll<7000",
    "v_base_coins:=777", "v_base_coins:=300", "v_base_coins:=200", "v_base_coins:=100", "v_base_coins:=50", "v_base_coins:=0"
  ]) assert.ok(rewardMigration.includes(tier), 'missing reward tier: ' + tier);
  assert.match(rewardMigration, /interval '90 seconds'/);
  assert.match(rewardMigration, /if v_coins>0 then/);
  assert.match(network, /casino_start/);
  assert.match(network, /casino_roll/);
  assert.match(network, /casino_cashout/);
  assert.match(network, /50% — пройти дальше и ×2 · 30% — сжечь банк · 20% — умножить банк на ×5/);
  assert.match(networkCss, /bc-winter-aurora/);
  assert.match(networkCss, /\.bc-winter-wagon/);
  assert.match(networkCss, /bcWinterGlobeTrain/);
});

test('gift reward reveal uses server BCoin values and never opens casino for a zero-BCoin result', () => {
  const open = app.slice(app.indexOf('async function openGift'), app.indexOf('let visitorActive'));
  assert.match(open, /const amount=Math\.max\(0,Number\(serverReward\.bcoin\)\|\|0\)/);
  assert.match(open, /if\(eventId&&reward\.bcoin>0\)/);
  assert.match(open, /if\(eventId&&reward\.bcoin>0\)[\s\S]*?await window\.BCOpenWinterGiftCasino\(eventId\)/);
  assert.match(open, /ПЕРЕХОДИМ В КАЗИНО/);
  assert.match(open, /ПОВТОРИТЬ ОТКРЫТИЕ КАЗИНО/);
  assert.doesNotMatch(open, /casinoTimer|bc-ny-casino-launch|ЗАПУСТИТЬ КАЗИНО С/);
  assert.match(open, /button\.onclick=\(\)=>\{modal\.remove\(\)/);
  assert.match(open, /БЕЗ BCOIN · 30%/);
  assert.match(open, /50 BCOIN · 20%/);
  assert.match(open, /100 BCOIN · 25%/);
  assert.match(open, /200 BCOIN · 10%/);
  assert.match(open, /300 BCOIN · 5%/);
  assert.match(open, /777 BCOIN · 10%/);
  assert.match(app, /Zvenit_yanvarskaya_vyuga_remix\.mp3/);
});

// Direct gift-to-casino handoff is covered by the winter reward runtime assertions above.

test('retrying a confirmed shared gift resumes its casino and expired events replay existing claims', () => {
  const open = app.slice(app.indexOf('async function openGift'), app.indexOf('let visitorActive'));
  const retry = open.slice(open.indexOf("button.onclick=async()=>"), open.indexOf("}catch(retryError){"));
  assert.match(retry, /const openConfirmedCasino=async\(\)=>/);
  assert.match(retry, /await window\.BCOpenWinterGiftCasino\(eventId\)/);
  assert.match(retry, /ПОВТОРИТЬ ОТКРЫТИЕ КАЗИНО/);
  assert.match(retry, /if\(eventId&&amount>0\)await openConfirmedCasino\(\)/);
  const recovery = read('bloodchaos-ban/supabase/migrations/20261224200848_bc_winter_gift_casino_recovery_v2.sql');
  assert.match(recovery, /select \* into v_claim_row from public\.bc_winter_wonder_claims[\s\S]*?if found then[\s\S]*?bc_winter_wonder_action\('claim',p_event_id\)/);
  assert.match(recovery, /ends_at=clock_timestamp\(\)\+interval '60 seconds'/);
});

test('unplayed shared gift claims are recovered into the casino after app relaunch', () => {
  const network = read('bloodchaos-ban/app/src/main/assets/www/winter-gift-network.js');
  const recovery = read('bloodchaos-ban/supabase/migrations/20261224201123_bc_winter_gift_pending_casino_recovery_v1.sql');
  assert.match(network, /pendingCasinoSeen/);
  assert.match(network, /r\?\.data\?\.pendingCasino/);
  assert.match(network, /window\.BCOpenWinterGiftCasino\(pending\.id\)/);
  assert.match(network, /!document\.getElementById\('bcWinterCasino'\)/);
  assert.match(recovery, /create table if not exists public\.bc_winter_gift_network_events/);
  assert.match(recovery, /insert into public\.bc_winter_gift_network_events/);
  assert.match(recovery, /join public\.bc_winter_gift_network_events e on e\.event_id=c\.request_id/);
  assert.match(recovery, /not exists\([\s\S]*?bc_winter_gift_casino_runs/);
  assert.match(recovery, /'pendingCasino'/);
});


test('winter casino 50% success doubles the current bank while 30% burns and 20% multiplies by five', () => {
  const migration = read('bloodchaos-ban/supabase/migrations/20261225000600_bc_winter_gift_casino_x2_success_v1.sql');
  const network = read('bloodchaos-ban/app/src/main/assets/www/winter-gift-network.js');
  assert.match(migration, /v_roll<50 then[\s\S]*?v_result:='x2'; v_new_bank:=v_run\.bank\*2/);
  assert.match(migration, /v_roll<80 then[\s\S]*?v_result:='burn'; v_new_bank:=0/);
  assert.match(migration, /v_result:='x5'; v_new_bank:=v_run\.bank\*5/);
  assert.match(network, /data\.result==='x2'\?'❄️ УСПЕХ · БАНК УДВОЕН ×2'/);
});


test('shared gift soundtrack starts immediately at track second ten and lasts until the gift is closed or claimed', () => {
  const network = read('bloodchaos-ban/app/src/main/assets/www/winter-gift-network.js');
  const appMusic = read('bloodchaos-ban/app/src/main/assets/www/app.js');
  const events = read('bloodchaos-ban/app/src/main/assets/www/new-year-events.js');
  const scene = network.slice(network.indexOf('function showNetworkDrop'), network.indexOf('function appReadyForWinter'));
  assert.match(scene, /scene\.append\(gift\);\s*giftVisible=true;\s*playMusic\(\)/);
  assert.match(appMusic, /audio\.currentTime=10;[\s\S]*?await audio\.play\(\)/);
  assert.match(appMusic, /audio\.loop=true/);
  assert.match(appMusic, /window\.BloodChaosStopGiftTrack=\(\)=>/);
  assert.match(events, /window\.BloodChaosPlayGiftTrack\(winterGiftMusicTrack\)/);
  assert.doesNotMatch(events, /winterGiftMusicStartTimer|winterGiftMusicStopTimer|30_000|10_000/);
  assert.match(scene, /BCStopWinterEventMusic/);
});

test('shared gifts use weighted no-drop / 1 / 2 / 3 minute cadence and immediate offset soundtrack', () => {
  const migration = read('bloodchaos-ban/supabase/migrations/20261225002000_bc_winter_gift_two_minute_cycle_v1.sql');
  const weighted = read('bloodchaos-ban/supabase/migrations/20261225003000_bc_winter_gift_weighted_cadence_v1.sql');
  const musicPlayer = read('bloodchaos-ban/app/src/main/assets/www/app.js');
  const music = musicPlayer.slice(musicPlayer.indexOf('window.BloodChaosPlayGiftTrack='), musicPlayer.indexOf('const loadMusicTracks='));
  assert.match(migration, /next_drop_at=clock_timestamp\(\)\+interval '2 minutes'/);
  assert.match(weighted, /v_schedule<10/);
  assert.match(weighted, /next_drop_at=clock_timestamp\(\)\+interval '1 minute'/);
  assert.match(weighted, /when v_schedule<20 then interval '1 minute'/);
  assert.match(weighted, /when v_schedule<50 then interval '2 minutes'/);
  assert.match(weighted, /else interval '3 minutes'/);
  assert.match(weighted, /greatest\(next_drop_at,clock_timestamp\(\)\+interval '1 minute'\)/);
  assert.match(music, /audio\.currentTime=10/);
  assert.match(music, /audio\.loop=true/);
  assert.match(music, /window\.BloodChaosStopGiftTrack=/);
  assert.doesNotMatch(music, /setTimeout|10_000|30_000/);
});
