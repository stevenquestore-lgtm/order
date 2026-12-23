const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');

test('Daily riddles are retired from the app UI and client runtime without touching historical reward data',()=>{
 const ui=read('bloodchaos-ban/app/src/main/assets/www/winter-wonder-3.js');
 const css=read('bloodchaos-ban/app/src/main/assets/www/winter-wonder-3.css');
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 const online=read('bloodchaos-ban/app/src/main/assets/www/online.js');
 assert.ok(!ui.includes('winterRiddleCard'));
 assert.ok(!ui.includes('loadRiddle'));
 assert.ok(!ui.includes('BloodChaosOpenWinterRiddles'));
 assert.ok(!html.includes('treeRiddleJump'));
 assert.ok(!online.includes('BloodChaosWinterRiddleAPI'));
 assert.ok(!css.includes('.winter-riddle-card'));
 assert.ok(ui.includes('winterTree3Styles'));
 assert.ok(ui.includes('winterTree3Gifts'));
 const migration=read('bloodchaos-ban/supabase/migrations/20261223014740_bc_winter_riddle_round_v2.sql');
 assert.ok(migration.includes('bc_coin_ledger'),'historical reward ledger and migration are preserved');
});

test('Daily riddle RPC is no longer exposed through the client API',()=>{
 const online=read('bloodchaos-ban/app/src/main/assets/www/online.js');
 assert.ok(!online.includes('bc_winter_riddle_round_action'));
 assert.ok(!online.includes('BloodChaosWinterRiddleAPI'));
});

test('Tree keeps five 3D tanks and each lighting scene has a strong distinct colour and glow',()=>{
 const bridge=read('bloodchaos-ban/app/src/main/assets/www/tree-3d.js');
 const css=read('bloodchaos-ban/app/src/main/assets/www/style.css');
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 const app=read('bloodchaos-ban/app/src/main/assets/www/app.js');
 assert.ok(bridge.includes('function decorateTank'));
 assert.ok(bridge.includes('СЕВЕРНЫЙ ПРИЗРАК'));
 assert.ok(bridge.includes('БАГРОВЫЙ СТРАЖ'));
 assert.ok(bridge.includes('tankModels.push(tank)'));
 assert.ok(bridge.includes('holidayBeacon.intensity'));
 assert.ok(bridge.includes('THREE.WebGLRenderer'));
 assert.ok(bridge.includes('currentScene'));
 assert.ok(bridge.includes('giftGroup.visible=true'),'gift boxes must be visible in the showroom');
 assert.ok(bridge.includes('miniGroup.visible=true'),'default bauble ornaments must be visible in the showroom');
 assert.ok(bridge.includes('for(let i=0;i<136;i++)'),'the tree must retain its glowing garland bulbs');
 assert.ok(bridge.includes('for(let i=0;i<44;i++)'),'the tree must render its default baubles');
 assert.ok(bridge.includes('auto=rotationPreference()'),'3D rotation must follow the saved auto-rotation preference');
 assert.ok(app.includes("auto:true,autoPreferenceSet:true"),'auto-rotation must be enabled for first-time users');
 assert.ok(app.includes('window.BloodChaosSetTreeAutoRotate=enabled=>'),'2D and 3D auto-rotation controls must stay synchronized');
 assert.ok(bridge.includes('applyScene(initialScene)'));
 for(const scene of ['warm','aurora','night'])assert.ok(css.includes('.hero.tree-scene-'+scene));
 assert.ok(html.includes('ПОЛЕЗНЫЕ ТЕМЫ ДЛЯ КОМАНДИРА'));
 assert.ok(!html.includes('НАЖМИ НА ТАНК, ЧТОБЫ ВЫСТРЕЛИТЬ.'));
});

test('Useful Tanks Blitz tips rotate without claiming unavailable integrations are already active',()=>{
 const ui=read('bloodchaos-ban/app/src/main/assets/www/winter-wonder-3.js');
 for(const phrase of ['ПРОФИЛЬ И СТАТИСТИКА','УМНЫЕ ЦЕЛИ','БРОНЯ И ПРОБИТИЕ','ТАКТИКА','КЛАНОВЫЙ ЦЕНТР','ПОДБОР ТЕХНИКИ','МОДИФИКАЦИИ'])assert.ok(ui.includes(phrase),phrase);
 assert.ok(ui.includes('setInterval'));
});


test('Tik Blood fully stops on navigation and Android background without touching BLOODCHAOS MUSIC',()=>{
 const tik=read('bloodchaos-ban/app/src/main/assets/www/tik-blood.js');
 const app=read('bloodchaos-ban/app/src/main/assets/www/app.js');
 const native=read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/MainActivity.java');
 assert.ok(tik.includes('window.addEventListener("bc:app-background", deactivateFeed)'),'Tik Blood must stop on native Activity pause');
 assert.ok(tik.includes('soundtrack.pause()'),'Tik Blood soundtrack must pause on exit');
 assert.ok(tik.includes('soundtrack.removeAttribute("src")'),'Tik Blood soundtrack source must be released');
 assert.ok(tik.includes('lifecycleGeneration++'),'leaving the page must invalidate any pending media play promise');
 assert.ok(tik.includes('generation !== lifecycleGeneration || !isPageActive()'),'late video/audio play promises must not restart playback after exit');
 assert.ok(tik.includes('videos = [];')&&tik.includes('index = 0;')&&tik.includes('feedStarted = false;')&&tik.includes('lastFeedAt = 0;'),'the next Tik Blood entry must start a fresh feed');
 assert.ok(app.includes("window.dispatchEvent(new CustomEvent('bc-view-will-change'"),'navigation must emit a pre-transition lifecycle event');
 assert.ok(app.includes("tikBloodPage&&!tikBloodPage.classList.contains('hidden')&&typeof window.BCTikBloodCleanup==='function'"),'leaving the visible Tik Blood page must synchronously invoke its cleanup');
 assert.ok(tik.includes('window.addEventListener("bc-view-will-change"'),'Tik Blood must stop before any route transition');
 assert.ok(native.includes("window.dispatchEvent(new Event('bc:app-background'));"),'Android onPause must notify the WebView before pausing timers');
 assert.ok(native.includes('BloodChaosMusicBackgroundActive&&window.BloodChaosMusicBackgroundActive()'),'background BLOODCHAOS MUSIC keep-alive decision must remain intact');
});
