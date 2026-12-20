'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const online = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/src/main/assets/www/online.js'), 'utf8');
const app = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/src/main/assets/www/app.js'), 'utf8');

test('BCOIN CENTRAL scripts do not preload during app startup', () => {
  const index = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/src/main/assets/www/index.html'), 'utf8');
  assert.match(index, /window\.addEventListener\('bc-view-changed',ensureActiveSection\)/);
  assert.match(index, /const tab=event\.target\.closest\('\[data-tab="bcoin-central"\]'\)/);
  assert.doesNotMatch(index, /Preload BCOIN CENTRAL|Central preload failed/);
  assert.match(index, /loadGroup\('bcoin-central'\)/);
});

test('post-login optional services wait until their matching app section is opened', () => {
  const arcade = app.slice(app.indexOf('function isArcadePageActive'), app.indexOf('const dayKey='));
  assert.ok(arcade.includes("if(e.detail?.authenticated)loadArcadeServer()"));
  assert.ok(arcade.includes("if(window.BloodChaosAuth?.isAuthenticated)loadArcadeServer()"));
  assert.ok(arcade.includes("window.addEventListener('bc-view-changed',()=>{if(isArcadePageActive())loadArcadeServer()})"));
  assert.ok(arcade.includes("if(!isArcadePageActive())return;"));
  const casino = app.slice(app.indexOf('function isCasinoPageActive'), app.indexOf('const achievements='));
  assert.ok(casino.includes("if(isCasinoPageActive())void refreshServerState()"));
  assert.ok(casino.includes("if(isCasinoPageActive()&&window.BloodChaosAuth?.isAuthenticated)void refreshServerState()"));
  assert.doesNotMatch(casino, /waitUntil/);
  const season = app.slice(app.indexOf('function isMissionsPageActive'), app.indexOf('/* STEEL ARENA'));
  assert.ok(season.includes('if(isMissionsPageActive())void refresh()'));
  assert.ok(season.includes("if(isMissionsPageActive()&&authenticated)void refresh()"));
  const commanderStart = app.indexOf('function isCommanderProfileActive');
  const commander = app.slice(commanderStart, app.indexOf('/* Temporary event inbox', commanderStart));
  assert.ok(commander.includes("if(isCommanderProfileActive())void refreshCommanderRating()"));
  assert.ok(commander.includes("if(isCommanderProfileActive()&&window.BloodChaosAuth?.isAuthenticated)void refreshCommanderRating()"));
  const pet = app.slice(app.indexOf('function isHikariPageActive'), app.indexOf('const stage=()=>stageNames'));
  assert.ok(pet.includes("if(isHikariPageActive())"));
  assert.ok(pet.includes("window.addEventListener('bc-view-changed',()=>{if(isHikariPageActive()"));
  assert.ok(pet.includes("if(isHikariPageActive()&&window.BloodChaosAuth?.isAuthenticated)void loadPetServer()"));
  assert.ok(app.includes('render();if(window.BloodChaosAuth&&window.BloodChaosAuth.isAuthenticated&&isHikariPageActive())void loadPetServer()'));
});

test('authenticated UI does not wait for the optional profile display-name query', () => {
  const sync = online.slice(online.indexOf('async function syncProfileForUser'), online.indexOf('async function ensureSupabaseLibrary'));
  assert.ok(sync.includes('const accessResult=await Promise.allSettled([checkAccountAccess()])'));
  assert.ok(sync.includes('void profilePromise.then(profileResult=>'));
  assert.ok(sync.indexOf('showApp();') < sync.indexOf('void profilePromise.then(profileResult=>'));
  assert.ok(sync.includes("new Promise(resolve=>{profileTimer=window.setTimeout(()=>resolve({data:null,error:{message:'PROFILE_LOOKUP_TIMEOUT'}}),8000)})"));
  assert.match(sync, /profileSyncEpoch!==epoch\|\|!user\|\|user\.id!==requestedUserId/);
});

test('legacy backup warning is shown only when backup preparation failed', () => {
  const sync = online.slice(online.indexOf('async function syncProfileForUser'), online.indexOf('async function ensureSupabaseLibrary'));
  assert.ok(sync.includes("if(legacyMigrationReadyForBackup)await syncLocalBackup();\n  else say('authStatus'"));
  const warningAt = sync.indexOf("else say('authStatus','Перенос старых сохранений ещё не подтверждён");
  assert.ok(warningAt >= 0 && sync.indexOf("if(!user||user.id!==postLoginUid)return false", warningAt) > warningAt);
});

test('temporary sanction verification failure preserves the authenticated session', () => {
  const check = online.slice(online.indexOf('async function checkAccountAccess'), online.indexOf('function renderCloudNotifications'));
  assert.match(check, /ПРОВЕРКА ОГРАНИЧЕНИЙ ВРЕМЕННО НЕДОСТУПНА/);
  assert.doesNotMatch(check, /await closeOnlineSession\('НЕ УДАЛОСЬ ПРОВЕРИТЬ ОГРАНИЧЕНИЯ/);
  assert.match(check, /if\(!profile\)\{\$\('authPanel'\)/);
  assert.match(check, /ПРОВЕРКА ОГРАНИЧЕНИЙ ВРЕМЕННО НЕДОСТУПНА/);
  assert.match(check, /if\(error\|\|!Array\.isArray\(data\)\)[\s\S]*return true;/);
});

test('a stalled sanction RPC is bounded so restored sessions can reach the app', () => {
  const check = online.slice(online.indexOf('async function checkAccountAccess'), online.indexOf('function renderCloudNotifications'));
  assert.ok(check.includes("client.rpc('bc_my_active_sanction')"));
  assert.ok(check.includes("new Promise((_,reject)=>window.setTimeout(()=>reject(new Error('ACCOUNT_ACCESS_TIMEOUT')),8000))"));
  assert.ok(check.includes('ПРОВЕРКА ОГРАНИЧЕНИЙ ВРЕМЕННО НЕДОСТУПНА'));
  assert.ok(check.includes('if(error||!Array.isArray(data))'));
  assert.ok(check.includes('return true;'));
});

test('only a confirmed active account lock signs out the commander', () => {
  const check = online.slice(online.indexOf('async function checkAccountAccess'), online.indexOf('function renderCloudNotifications'));
  assert.match(check, /const lock=data\.find\(x=>x\?\.kind==='account_lock'\)/);
  assert.match(check, /if\(!lock\)return true/);
  assert.match(check, /await closeOnlineSession\('ДОСТУП ОГРАНИЧЕН'/);
});

test('password sign-in is single-flight and reports profile sync failures without clearing the session', () => {
  assert.match(online, /let signInBusy=false/);
  assert.ok(online.includes('if(signInBusy)return;'));
  assert.ok(online.includes('signInWithPassword({email,password})'));
  assert.ok(online.includes('const ready=await syncProfile()'));
  assert.match(online, /СЕССИЯ СОХРАНЕНА/);
  assert.match(online, /ВХОД ПОДТВЕРЖДЁН, НО НЕ УДАЛОСЬ ЗАГРУЗИТЬ ПРОФИЛЬ/);
  assert.ok(online.includes('}finally{\n  signInBusy=false;if(button)button.disabled=false;'));
});

test('BCoin Central records allowlisted latency and failures for each independent panel', () => {
  const diagnostics = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/src/main/assets/www/bc-diagnostics.js'), 'utf8');
  const central = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/src/main/assets/www/bcoin-central.js'), 'utf8');
  assert.ok(diagnostics.includes("'central.panel':{panel:['contracts','commander','season2','underground','bosses','rooms','codex','story','training','weekly_exam'],result:['success','failure','timeout'],duration_ms:'number'}"));
  assert.ok(central.includes("window.BloodChaosDiagnostics?.log('central.panel'"));
  assert.ok(central.includes("panelResult=error?.message?.includes('превышено время ожидания')?'timeout':'failure'"));
  assert.ok(central.includes("if(diagnosticPanel)window.BloodChaosDiagnostics?.log"));
});

test('Hikari AI requests time out instead of leaving the companion thinking forever', () => {
  assert.match(online, /setTimeout\(\(\)=>reject\(new Error\('Хикари не получила ответ от сервера за 25 секунд/);
  assert.match(online, /Promise\.race\(\[request,timeout\]\)/);
  assert.match(online, /finally\{clearTimeout\(timer\)\}/);
});

test('Supabase auth refresh and profile requests have shorter bounded timeouts', () => {
  assert.match(online, /function createBoundedSupabaseFetch/);
  assert.match(online, /isRefreshToken/);
  assert.ok(online.includes('timeoutMs=isRefreshToken?12000:(isAuthProfile?8000:25000)'));
  assert.match(online, /Сессия сохранена; проверь VPN и подключение/);
  assert.match(online, /window\.addEventListener\('online'/);
  assert.match(online, /authRecoveryInProgress/);
  assert.match(online, /global:\{fetch:createBoundedSupabaseFetch\(c\.url\)\}/);
  const init = online.slice(online.indexOf('async function init'), online.indexOf("window.addEventListener('online'"));
  assert.doesNotMatch(init, /signOut|localStorage\.clear/);
});
test('commander profile opens before optional backup and auth-state is always broadcast', () => {
  const sync = online.slice(online.indexOf('async function syncProfile'), online.indexOf('async function init'));
  assert.ok(sync.indexOf('showApp();') < sync.indexOf('prepareLegacyBackupForImport()'));
  assert.match(sync, /const legacyImportsPromise=bloodAuthChanged\(\)/);
  assert.match(sync, /legacyMigrationReadyForBackup=!!legacyBackupReady/);
  assert.doesNotMatch(sync, /legacyMigrationReadyForBackup=!!\(legacyBackupReady&&legacyImportsReady\)/);
  assert.doesNotMatch(sync, /legacyBackupReady&&await bloodAuthChanged/);
});

test('all BLOODCHAOS clients use the canonical Supabase project and release builds reject a wrong endpoint', () => {
  const workflow = fs.readFileSync(path.join(root, '.github/workflows/bloodchaos-ban.yml'), 'utf8');
  assert.match(online, /const CANONICAL_SUPABASE_URL='https:\/\/xqesmgtcxzafhsclwway\.supabase\.co'/);
  assert.match(online, /localStorage\.setItem\(cfgKey,JSON\.stringify\(resolved\)\)/);
  assert.match(workflow, /Validate bundled Supabase client configuration/);
  assert.match(workflow, /const expectedUrl = 'https:\/\/xqesmgtcxzafhsclwway\.supabase\.co'/);
  assert.doesNotMatch(workflow, /secrets\.SUPABASE_URL/);
});

test('Supabase browser SDK is loaded from local APK assets without runtime CDN requests', () => {
  const index = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/src/main/assets/www/index.html'), 'utf8');
  assert.match(index, /<script src="vendor\/supabase\.js"><\/script>/);
  assert.match(online, /async function ensureSupabaseLibrary\(\)/);
  assert.match(online, /if\(window\.supabase\?\.createClient\)return window\.supabase/);
  assert.match(online, /Встроенная библиотека Supabase не загрузилась из ресурсов приложения/);
  assert.doesNotMatch(online, /cdn\.jsdelivr\.net|unpkg\.com|script\.async=true/);
  assert.match(online, /showApp\(\);\$\('authPanel'\)\.classList\.remove\('online-hidden'\)/);
});

test('AI identity is broadcast before optional cloud-backup migration completes', () => {
  assert.match(online, /bc:auth-identity/);
  const sync = online.slice(online.indexOf('async function syncProfile'), online.indexOf('async function init'));
  assert.ok(sync.indexOf('bc:auth-identity') < sync.indexOf('prepareLegacyBackupForImport()'));
  const hikari = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/src/main/assets/www/hikari-ai.js'), 'utf8');
  const bloodAi = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/src/main/assets/www/blood-ai.js'), 'utf8');
  assert.match(hikari, /bc:auth-identity/);
  assert.match(bloodAi, /bc:auth-identity/);
});

test('Supabase request timeout remains active until the response body is consumed or cancelled', () => {
  const start = online.indexOf('function createBoundedSupabaseFetch');
  const end = online.indexOf('const CANONICAL_SUPABASE_URL=', start);
  const bounded = online.slice(start, end);
  assert.match(bounded, /streamOwnsTimer/);
  assert.match(bounded, /new ReadableStream/);
  assert.match(bounded, /reader\.read\(\)/);
  assert.match(bounded, /target\.close\(\)/);
  assert.match(bounded, /streamController\.error\(makeTimeoutError\(\)\)/);
  assert.match(bounded, /cancel\(reason\)/);
  assert.match(bounded, /if\(!streamOwnsTimer\)cleanup\(\)/);
});


test('post-login cloud initialization is single-flight per account across reconnects', () => {
  assert.ok(online.includes('let postLoginUserId=null,postLoginPromise=null,postLoginReadyUserId=null;'));
  const sync = online.slice(online.indexOf('async function syncProfile'), online.indexOf('async function ensureSupabaseLibrary'));
  assert.ok(sync.includes('if(postLoginReadyUserId===postLoginUid||postLoginPromise)return true;'));
  assert.ok(sync.includes('postLoginPromise=(async()=>'));
  assert.ok(sync.includes('postLoginReadyUserId=postLoginUid'));
  assert.ok(sync.includes('postLoginPromise=null'));
});

test('Online chat, presence and ranking start only when the Online section is opened', () => {
  const sync = online.slice(online.indexOf('async function syncProfile'), online.indexOf('async function ensureSupabaseLibrary'));
  assert.doesNotMatch(sync, /await loadGlobal\(\)|await presence\(\)|await loadRanking\(\)/);
  assert.match(online, /function isOnlinePageActive\(\)/);
  assert.match(online, /async function ensureOnlineServices\(\)/);
  assert.match(online, /window\.addEventListener\('bc-view-changed',[\s\S]*ensureOnlineServices\(\)/);
  assert.match(online, /if\(id==='players'\)loadPlayers\(\);if\(id==='ranking'\)loadRanking\(\)/);
  assert.match(online, /let onlineServicesUserId=null,onlineServicesReadyUserId=null,onlineServicesPromise=null,onlineServicesGeneration=0/);
  assert.match(online, /onlineServicesGeneration\+\+/);
  assert.match(online, /const isCurrent=\(\)=>onlineServicesGeneration===generation&&!!user&&user\.id===uid/);
  assert.match(online, /if\(!user\|\|user\.id!==uid\|\|activeRoom!==room\)return/);
});

test('cloud notification history loads on demand while login only refreshes unread count', () => {
  const sync = online.slice(online.indexOf('async function syncProfile'), online.indexOf('async function ensureSupabaseLibrary'));
  assert.doesNotMatch(sync, /await loadCloudNotifications\(/);
  assert.match(sync, /void loadCloudNotificationCount\(\)/);
  assert.match(online, /async function loadCloudNotificationCount\(\)/);
  assert.match(online, /select\('id',\{count:'exact',head:true\}\)/);
  assert.match(online, /async function loadCloudNotifications\(force=false\)/);
  assert.match(online, /cloudNotificationsLoadedUserId===uid/);
  assert.match(online, /if\(isSystemPageActive\(\)\)loadCloudNotifications\(true\);else loadCloudNotificationCount\(\)/);
  assert.match(online, /if\(isSystemPageActive\(\)\)loadCloudNotifications\(\)\.catch/);
  assert.match(online, /resetCloudNotificationState\(\)/);
});

test('sign-out resets per-account startup guards so the same account can initialize again', () => {
  assert.match(online, /postLoginUserId=null;postLoginPromise=null;postLoginReadyUserId=null;resetCloudNotificationState\(\)/);
});

test('release candidate upgrade validation uses the current stable APK and derives artifact name from Gradle version', () => {
  const workflow = fs.readFileSync(path.resolve(__dirname, '../workflows/bloodchaos-validation.yml'), 'utf8');
  assert.match(workflow, /releases\/assets\/902181681/);
  assert.match(workflow, /Accept: application\/octet-stream/);
  assert.match(workflow, /Authorization: Bearer \$GH_TOKEN/);
  assert.match(workflow, /--retry-all-errors/);
  assert.doesNotMatch(workflow, /BLOODCHAOS-1\.3\.48-signed/);
  assert.match(workflow, /VERSION_NAME=.*versionName/);
  assert.match(workflow, /BLOODCHAOS-\$\{\{ steps\.candidate_meta\.outputs\.version_name \}\}-signed-candidate/);
});


test('profile synchronization is single-flight per account and ignores stale account responses', () => {
  assert.match(online, /const profileSyncByUser=new Map\(\)/);
  assert.match(online, /async function syncProfile\(\)[\s\S]*const epoch=profileSyncEpoch,existing=profileSyncByUser\.get\(uid\);if\(existing\)return existing/);
  assert.match(online, /async function syncProfileForUser\(requestedUserId,epoch\)[\s\S]*profileSyncEpoch!==epoch\|\|!user\|\|user\.id!==requestedUserId/);
  assert.match(online, /fallbackName=.*user_metadata/);
  assert.match(online, /PROFILE_LOOKUP_TIMEOUT/);
  assert.match(online, /\.eq\('id',requestedUserId\)\.maybeSingle\(\)/);
  assert.match(online, /profileSyncEpoch\+\+;profileSyncActiveUserId=null;profileSyncByUser\.clear\(\)/);
  const postLogin = online.slice(online.indexOf('const postLoginUid=requestedUserId'), online.indexOf('async function ensureSupabaseLibrary'));
  assert.match(postLogin, /if\(!user\|\|user\.id!==postLoginUid\)return false/);
});


test('optional casino legacy import cannot block unrelated cloud-save recovery and retries after reconnect', () => {
  const sync = online.slice(online.indexOf('async function syncProfile'), online.indexOf('async function ensureSupabaseLibrary'));
  assert.match(sync, /const legacyImportsPromise=bloodAuthChanged\(\)/);
  assert.match(sync, /void legacyImportsPromise\.then\(ready=>/);
  assert.match(sync, /legacyMigrationReadyForBackup=!!legacyBackupReady/);
  assert.match(app, /window\.addEventListener\('online',\(\)=>\{if\(window\.BloodChaosAuth\?\.isAuthenticated&&isCasinoPageActive\(\)\)void refreshServerState\(\)\}\)/);
  assert.match(app, /bc_casino_v1/);
});


test('optional admin role lookup cannot delay save recovery and ignores stale account results', () => {
  const sync = online.slice(online.indexOf('async function syncProfile'), online.indexOf('async function ensureSupabaseLibrary'));
  assert.match(sync, /void bcAdminCheck\(\)\.catch/);
  assert.doesNotMatch(sync, /await bcAdminCheck\(\)/);
  const admin = online.slice(online.indexOf('async function bcAdminCheck'), online.indexOf('function bcAdminStatus'));
  assert.match(admin, /const uid=user\.id/);
  assert.match(admin, /if\(!user\|\|user\.id!==uid\)return/);
});


test('records the auth restore and BCoin wallet diagnostic stages without account data', () => {
  const diagnostics = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/src/main/assets/www/bc-diagnostics.js'), 'utf8');
  assert.match(diagnostics, /'auth\.restore':\{result:\['start','session','empty','failure'\],duration_ms:'number'\}/);
  assert.match(diagnostics, /'auth\.profile':\{result:\['start','success','fallback','blocked'\],duration_ms:'number'\}/);
  assert.match(diagnostics, /'central\.wallet':\{result:\['start','success','failure'\],duration_ms:'number'\}/);
  assert.match(online, /BloodChaosDiagnostics\?\.log\('auth\.restore'/);
  assert.match(online, /BloodChaosDiagnostics\?\.log\('auth\.profile'/);
  const central = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/src/main/assets/www/bcoin-central.js'), 'utf8');
  assert.match(central, /BloodChaosDiagnostics\?\.log\('central\.wallet'/);
});
