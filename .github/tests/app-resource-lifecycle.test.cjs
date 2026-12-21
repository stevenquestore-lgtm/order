'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');

test('Tik Blood does not preload audio at app startup and releases the track on exit',()=>{
 const js=read('bloodchaos-ban/app/src/main/assets/www/tik-blood.js');
 assert.match(js,/soundtrack\.preload\s*=\s*"none"/);
 assert.match(js,/function activateFeed\([\s\S]*?loadSoundtrackLibrary\(\)/);
 assert.match(js,/soundtrack\.removeAttribute\("src"\)[\s\S]*?soundtrack\.load\(\)/);
 const eager=js.slice(js.indexOf('function startSoundtrack'),js.indexOf('const soundButton'));
 assert.doesNotMatch(eager,/loadSoundtrackLibrary\(\)\.then/);
});

test('System event history is memory-only and bounded; old local event storage is cleared',()=>{
 const app=read('bloodchaos-ban/app/src/main/assets/www/app.js');
 const section=app.slice(app.indexOf('/* Temporary event inbox'),app.indexOf('/* Winter garage:'));
 assert.match(section,/localStorage\.removeItem\('bc_notifications'\)/);
 assert.doesNotMatch(section,/localStorage\.getItem\('bc_notifications'\)|localStorage\.setItem\('bc_notifications'/);
 assert.match(section,/items=items\.slice\(0,8\)/);
 assert.match(section,/bc:temporary-notice/);
});

test('original snow and aurora background is restored without the experimental ambient controls',()=>{
 const app=read('bloodchaos-ban/app/src/main/assets/www/app.js');
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 assert.doesNotMatch(app,/syncSnowLoop|drawSnow|getElementById\('snow'\)|snowFrame/);
 assert.match(html,/id="snow"/);
 assert.match(html,/class="aurora"/);
 assert.doesNotMatch(html,/id="beSoundToggle"|blood-empire-world\.js|beWorldCanvas/);
});

test('BCOIN CENTRAL limits concurrent server panels and lazy loader continues after an optional failure',()=>{
 const central=read('bloodchaos-ban/app/src/main/assets/www/bcoin-central.js');
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 assert.match(central,/void Promise\.all\(panelJobs\.map\(job=>job\(\)\)\)/,'optional panels load in the background after the wallet snapshot');
 assert.match(central,/lastLoadedAt=Date\.now\(\);lastLoadedUserId=requestUserId;[\s\S]*?void Promise\.all/,'the main wallet becomes ready before optional panels finish');
 assert.match(central,/Array\.from\(\{length:Math\.min\(2,jobs\.length\)\}/,'deferred tasks and underground RPCs are capped at two concurrent requests');
 assert.match(central,/while\(cursor<jobs\.length\)/,'deferred loader drains every queued job after optional failures');
 assert.match(html,/Тайм-аут загрузки модуля/);
 assert.match(html,/catch\(error\)\{report\.failed\.push\(file\)/);
 assert.match(html,/bc:lazy-modules-loaded/);
 assert.match(html,/bcCentralRetryModules/);
 assert.match(html,/function retryCentralModules\(group=/);
});

test('BCOIN CENTRAL loads the actual wallet API instead of the retired season XP API',()=>{
 const central=read('bloodchaos-ban/app/src/main/assets/www/bcoin-central.js');
 assert.match(central,/BloodChaosCoinAPI/);
 assert.doesNotMatch(central,/BloodChaosCoinSeasonAPI/);
 assert.match(central,/state\.balance/);
 assert.match(central,/state\.earned/);
 assert.match(central,/state\.spent/);
 assert.match(central,/state\.dailyEarned/);
});

test('Cloud notification Realtime uses the existing RLS policy instead of a failing column filter',()=>{
 const online=read('bloodchaos-ban/app/src/main/assets/www/online.js');
 const block=online.slice(online.indexOf("notificationChannel=client.channel"),online.indexOf("if(!user||user.id!==postLoginUid)",online.indexOf("notificationChannel=client.channel")));
 assert.match(block,/table:'bc_notifications'\},payload=>/);
 assert.doesNotMatch(block,/filter:/);
 assert.match(block,/notificationRow\?\.user_id&&notificationRow\.user_id!==notificationUid/);
});

test('HIKARI voice releases decoded audio and suspends competing Tik Blood playback',()=>{
 const voice=read('bloodchaos-ban/app/src/main/assets/www/hikari-voice.js');
 assert.match(voice,/function releaseDynamicAudio\([\s\S]*?removeAttribute\('src'\)[\s\S]*?\.load\(\)/);
 assert.match(voice,/stop\(false,settings\.fromSequence===true\);if\(!settings\.fromSequence\)\{try\{window\.BCTikBloodCleanup/);
 assert.match(voice,/resumeTikBloodIfVisible\(\)/);
 assert.match(voice,/if\(error\)reject\(error\);else resolve\(true\)/);
 assert.match(voice,/audio\.onerror=\(\)=>finish\(new Error/);
});

test('HIKARI custom 3D renderer starts only while its page is visible',()=>{
 const vrm=read('bloodchaos-ban/app/src/main/assets/www/hikari-vrm.js');
 assert.match(vrm,/function isStageVisible\(\)/);
 assert.match(vrm,/function startFrameLoop\(\)/);
 assert.match(vrm,/function stopFrameLoop\(\)/);
 assert.match(vrm,/if \(!renderer \|\| !vrm \|\| !isStageVisible\(\)\) return/);
 assert.match(vrm,/window\.addEventListener\('bc-view-changed', syncFrameLoop\)/);
 assert.match(vrm,/if \(isStageVisible\(\)\) boot\(\)/);
});

test('HIKARI portrait asset is lazy-loaded instead of occupying startup memory',()=>{
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 assert.match(html,/hikari-snow-goddess\.webp[^>]*loading="lazy"/);
});

test('BCOIN CENTRAL aborts Supabase RPCs when panels time out or the user leaves the screen',()=>{
 const central=read('bloodchaos-ban/app/src/main/assets/www/bcoin-central.js');
 const online=read('bloodchaos-ban/app/src/main/assets/www/online.js');
 assert.match(central,/new AbortController\(\)/);
 assert.match(central,/api\.action\(\.\.\.args,\{signal:controller\.signal\}\)/);
 assert.match(central,/controller\.abort\(\)/);
 assert.match(central,/cancelPanelRequests\(\)/);
 assert.match(central,/void Promise\.all\(panelJobs\.map\(job=>job\(\)\)\)/);
 assert.match(central,/if\(request!==seq\)return/);
 assert.match(central,/activePanelControllers\.add\(controller\)/);
 assert.match(central,/activePanelControllers\.delete\(controller\)/);
 assert.match(central,/if\(request!==seq\)return null/);
 assert.match(central,/window\.BloodChaosCentralRefresh=\(force=true\)=>load\(!!force\)/);
 assert.ok(central.includes("window.addEventListener('bc:lazy-modules-loaded'"));
 assert.ok(central.includes("event.detail?.name==='bcoin-central'"));
 assert.ok(central.includes('load(true)'));
 assert.match(online,/const withAbortSignal=/);
 for(const api of ['bc_coin_action','bc_coin_contracts_action','bc_commander_progress_action','bc_underground_action','bc_underground_boss_action','bc_underground_room_action','bc_underground_story_action','bc_commander_training_action','bc_commander_weekly_exam_action']) {
  const line=online.split('\n').find(value=>value.includes("rpc('"+api+"'"));
  assert.ok(line,'missing API '+api);
  assert.ok(line.includes('withAbortSignal'),api+' does not accept abort signals');
 }
});
