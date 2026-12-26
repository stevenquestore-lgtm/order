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

test('BCOIN CENTRAL and the retired Command Center cannot be opened from active navigation',()=>{
 const app=read('bloodchaos-ban/app/src/main/assets/www/app.js');
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 assert.match(app,/if\(!target\|\|target==='bcoin-central'\|\|target===activeView\)return/);
 assert.match(html,/id="bcoin-central" class="store hidden bc-central"/);
 assert.doesNotMatch(html,/<button[^>]*data-tab="bcoin-central"/);
 assert.match(html,/if\(!section\|\|section\.classList\.contains\('hidden'\)\)return/);
 assert.doesNotMatch(html,/<script[^>]+src="(?:bcoin-central|bc-command-center)[^"]*\.js"/);
});

test('Railway notification count loads without Supabase Realtime for authenticated users',()=>{
 const online=read('bloodchaos-ban/app/src/main/assets/www/online.js');
 const count=online.slice(online.indexOf('async function loadCloudNotificationCount'),online.indexOf('async function loadCloudNotifications'));
 const start=online.indexOf('async function syncProfileForUser');
 const firstFallback=online.indexOf(' const fallbackName=',start+100);
 const branchEnd=online.indexOf(' const fallbackName=',firstFallback+1);
 const railwayBranch=online.slice(start,branchEnd);
 assert.match(count,/if\(railwaySession\)\{const result=await window\.BloodChaosNotificationAPI\.action\('count'\)/);
 assert.match(railwayBranch,/if\(railwaySession\)/);
 assert.match(railwayBranch,/void loadCloudNotificationCount\(\)/);
 assert.doesNotMatch(railwayBranch,/client\.channel|client\.removeChannel/);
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

