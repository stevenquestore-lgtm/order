'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const online = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/src/main/assets/www/online.js'), 'utf8');
const app = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/src/main/assets/www/app.js'), 'utf8');

test('temporary sanction verification failure preserves the authenticated session', () => {
  const check = online.slice(online.indexOf('async function checkAccountAccess'), online.indexOf('function renderCloudNotifications'));
  assert.match(check, /ПРОВЕРКА ОГРАНИЧЕНИЙ ВРЕМЕННО НЕДОСТУПНА/);
  assert.doesNotMatch(check, /await closeOnlineSession\('НЕ УДАЛОСЬ ПРОВЕРИТЬ ОГРАНИЧЕНИЯ/);
  assert.match(check, /if\(!profile\)\{\$\('authPanel'\)/);
  assert.match(check, /ПРОВЕРКА ОГРАНИЧЕНИЙ ВРЕМЕННО НЕДОСТУПНА/);
  assert.match(check, /if\(error\|\|!Array\.isArray\(data\)\)[\s\S]*return true;/);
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

test('Hikari AI requests use an abortable deadline and bounded retries', () => {
  assert.ok(online.includes('const timer=window.setTimeout(()=>controller.abort(),14000)'));
  assert.ok(online.includes('for(let attempt=1;attempt<=2;attempt++)'));
  assert.ok(online.includes('signal:controller.signal'));
  assert.ok(online.includes('window.clearTimeout(timer)'));
  assert.ok(online.includes("headers.Authorization='Bearer '+accessToken"));
  assert.ok(!online.includes('Promise.race([request,timeout])'));
});

test('Supabase auth refresh and profile requests have shorter bounded timeouts', () => {
  assert.match(online, /function createBoundedSupabaseFetch/);
  assert.match(online, /isRefreshToken/);
  assert.ok(online.includes('timeoutMs=isRefreshToken?12000:(isAuthRequest?12000:(isAuthProfile?8000:25000))'));
  assert.match(online, /Сессия сохранена; проверь подключение к интернету/);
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
  assert.doesNotMatch(online.slice(online.indexOf('function switchOnlineTab'), online.indexOf('async function presence')), /loadPlayers\(\)|loadRanking\(\)/);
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
  assert.match(app, /window\.addEventListener\('online',\(\)=>\{if\(window\.BloodChaosAuth\?\.isAuthenticated\)void refreshServerState\(\)\}\)/);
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


test('signup and password recovery use bounded requests and a secure email verification flow', () => {
  const html = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/src/main/assets/www/index.html'), 'utf8');
  const java = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/MainActivity.java'), 'utf8');
  const manifest = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/src/main/AndroidManifest.xml'), 'utf8');
  assert.match(online, /let signUpBusy=false/);
  assert.ok(online.includes("client.auth.resetPasswordForEmail(email,{redirectTo:'bloodchaos://auth-callback'})"));
  assert.ok(online.includes("client.auth.resend({type:'signup',email,options:{emailRedirectTo:'bloodchaos://auth-callback'}})"));
  assert.ok(online.includes('signup|verify|recover|resend|otp|token|user'));
  assert.match(html,/id="resendConfirmation"/);
  assert.ok(online.includes('client.auth.verifyOtp({token_hash:tokenHash,type})'));
  assert.ok(online.includes('client.auth.updateUser({password})'));
  assert.match(online, /Сервер авторизации не ответил за 12 секунд/);
  assert.match(html, /id="forgotPassword"/);
  assert.match(html, /id="authRecoveryPanel"/);
  assert.match(java, /handleAuthCallbackIntent\(getIntent\(\)\)/);
  assert.match(java, /onNewIntent\(Intent intent\)/);
  assert.match(java, /BloodChaosHandleAuthCallback/);
  assert.match(manifest, /android:path="\/auth\/v1\/verify"/);
});

test('Online removes player lists, leaderboard, visitor demo and Tank Duel missions', () => {
  const html = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/src/main/assets/www/index.html'), 'utf8');
  const missions = app.slice(app.indexOf('const challengeDefs='), app.indexOf('function saveChallenges'));
  const commanderMissions = app.slice(app.indexOf('function paintMissions()'), app.indexOf('const diagRow='));
  assert.doesNotMatch(html, /ЕДИНАЯ СЕТЬ КОМАНДИРОВ|ТВОЙ ЭКИПАЖ НА СВЯЗИ|АКТИВНОСТЬ ВИТРИНЫ/);
  assert.doesNotMatch(html, /data-online-tab="players"|data-online-tab="ranking"|id="players"|id="ranking"/);
  assert.doesNotMatch(html, /class="online-stats/);
  assert.match(html, /class="duel-hub online-hidden"/);
  assert.doesNotMatch(missions, /duels|ТАНКОВАЯ ДУЭЛЬ/);
  assert.doesNotMatch(commanderMissions, /ТАНКОВАЯ ДУЭЛЬ/);
  assert.match(online, /async function duelTryResume\(\)\{[\s\S]*?return;/);
  assert.doesNotMatch(online.slice(online.indexOf('function switchOnlineTab'), online.indexOf('async function presence')), /loadPlayers\(\)|loadRanking\(\)/);
});


test('registration guidance explains all required fields and the email-confirm-then-login sequence through Hikari text and voice', () => {
  assert.match(online, /authRegistrationGuideText='Командир,[\s\S]*?почту[\s\S]*?пароль[\s\S]*?игровой ник[\s\S]*?РЕГИСТРАЦИЯ[\s\S]*?подтвердить[\s\S]*?ВОЙТИ/);
  assert.match(online, /authConfirmationGuideText='Командир,[\s\S]*?открой почту[\s\S]*?подтверждения[\s\S]*?Спам[\s\S]*?ВОЙТИ/);
  assert.match(online, /window\.HikariReplyUI\?\.show\?\.\(message\)/);
  assert.match(online, /window\.HikariVoice[\s\S]*?speakDynamic\(message,null,'',null/);
  assert.match(online, /\$\('authUsername'\)\?\.addEventListener\('focus'/);
  assert.match(online, /\$\('signUp'\)\?\.addEventListener\('click'/);
  assert.match(online, /showAuthRegistrationGuide\('confirmation',true\)/);
});
