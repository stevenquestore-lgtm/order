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
const online = read('bloodchaos-ban/app/src/main/assets/www/online.js');

test('gift reward is claimed from the authenticated server and retries reuse a stable request id', () => {
  const open = app.slice(app.indexOf('async function openGift'), app.indexOf('let visitorActive'));
  assert.match(open, /claimWinterGift\(requestId\)/);
  assert.equal((open.match(/claimWinterGift\(requestId\)/g)||[]).length,2);
  assert.doesNotMatch(open, /BloodChaosWinterWonderAPI\.action\('claim'/);
  assert.match(open, /claimWinterGift\(requestId\)[\s\S]*?const confirmed=retry\?\.data/);
  assert.match(open, /button\.onclick=async\(\)=>[\s\S]*?button\.onclick=\(\)=>modal\.remove\(\)/);
  assert.match(open, /serverReward\?\.claimed/);
  assert.match(app, /window\.crypto\|\|null/);
  assert.match(app, /getRandomValues/);
  assert.match(app, /Math\.random\(\)\*256/);
  assert.doesNotMatch(open, /pickReward\s*\(/);
});

test('gift claim RPC has a 12-second abort watchdog and retries with the same idempotency key', () => {
  const wrapper = online.slice(online.indexOf('window.BloodChaosWinterWonderAPI='), online.indexOf('window.BloodChaosWinterCollectionAPI='));
  assert.match(wrapper, /options=\{\}/);
  assert.match(wrapper, /withAbortSignal/);
  assert.match(app, /async function claimWinterGift\(requestId\)/);
  assert.match(app, /setTimeout\(\(\)=>controller\.abort\(\),12000\)/);
  assert.match(app, /claimWinterGift\(requestId\)/);
  assert.match(app, /clearPendingWinterRequestId\(giftUserId,requestId\)/);
});
test('gift claim reuses a durable per-account request id until the server confirms it', () => {
  assert.match(app, /function pendingWinterRequestId\(userId\)/);
  assert.match(app, /bc:winter-wonder:pending:/);
  assert.match(app, /localStorage\.setItem\(key,id\)/);
  assert.match(app, /function clearPendingWinterRequestId\(userId,requestId\)/);
  const open = app.slice(app.indexOf('async function openGift'), app.indexOf('let visitorActive'));
  assert.match(open, /const giftUserId=String\(auth\.userId\)/);
  assert.match(open, /requestId=pendingWinterRequestId\(giftUserId\)/);
  assert.match(open, /clearPendingWinterRequestId\(giftUserId,requestId\)/);
  assert.equal((open.match(/claimWinterGift\(requestId\)/g)||[]).length,2);
  assert.doesNotMatch(open, /BloodChaosWinterWonderAPI\.action\('claim'/);
  assert.match(open, /СТАТУС НЕИЗВЕСТЕН/);
});
test('unauthenticated gift pickup explains account requirement and links directly to registration/login', () => {
  const gate = app.slice(app.indexOf('function openGiftAuthGate'), app.indexOf('async function openGift'));
  const open = app.slice(app.indexOf('async function openGift'), app.indexOf('let visitorActive'));
  assert.match(open, /if\(!auth\?\.isAuthenticated\|\|!auth\?\.userId\)\{openGiftAuthGate\(\);return\}/);
  assert.match(open, /authNow\?\.userId/);
  assert.match(open, /retryAuth\?\.userId/);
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
