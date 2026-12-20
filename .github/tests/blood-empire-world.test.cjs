'use strict';
const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const root=path.resolve(__dirname,'../..');const read=f=>fs.readFileSync(path.join(root,f),'utf8');
test('BLOODCHAOS keeps a short static loading screen with no moving portraits',()=>{
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 const intro=read('bloodchaos-ban/app/src/main/assets/www/rapper-intro.js');
 const css=read('bloodchaos-ban/app/src/main/assets/www/blood-empire-world.css');
 assert.ok(html.includes('id="bootScreen" class="boot-screen"'));
 assert.ok(html.includes('<script src="rapper-intro.js"></script>'));
 assert.ok(intro.includes("getElementById('bootScreen')"));
 assert.ok(intro.includes('BLOODCHAOS'));
 assert.ok(intro.includes('1150'));
 assert.ok(!intro.includes('getElementById(\'bootCountdown\')'));
 assert.ok(!intro.includes('BLOOD <em>EMPIRE</em>'));
 for(const old of ['Wikimedia','SNOOP DOGG','2PAC','EMINEM','THE NOTORIOUS','https://'])assert.ok(!intro.includes(old),'legacy remote intro removed: '+old);
 assert.ok(css.includes('.bc-classic-boot'));
 assert.ok(css.includes('#bootScreen .boot-vignette'));
});
test('winter tree is a visible home-screen centerpiece above the commander card',()=>{
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 const tree=html.indexOf('<section class="hero be-seasonal-home">'),commander=html.indexOf('<div class="home-commander"');
 assert.ok(tree>=0&&commander>tree,'tree must appear before the commander card');
 assert.ok(!html.includes('СЕЗОННЫЙ АРХИВ'));
 assert.ok(!html.includes('<details class="be-seasonal-details">'));
 for(const id of ['tree','treeExperience','tree3dToggle','treeWorkshop','treePreviewApply','treeClearDecor'])assert.ok(html.includes('id="'+id+'"'),id+' remains available');
 assert.ok(html.includes("archive=tree.closest('details.be-seasonal-details')"));
});
test('ambient sound toggle, particle canvas and old snow/aurora loops are retired',()=>{
 const world=read('bloodchaos-ban/app/src/main/assets/www/blood-empire-world.js');
 const css=read('bloodchaos-ban/app/src/main/assets/www/blood-empire-world.css');
 for(const old of ["createElement('canvas')","createElement('button')",'AudioContext','setTimeout(','requestAnimationFrame'])assert.ok(!world.includes(old),'ambient code removed: '+old);
 assert.ok(world.includes("getElementById('beSoundToggle')?.remove()"));
 assert.ok(css.includes('#beSoundToggle,#beWorldCanvas{display:none!important}'));
 assert.ok(css.includes('#snow,.aurora{display:none!important}'));
});
test('BCOIN CENTRAL retries after lazy modules finish loading',()=>{
 const central=read('bloodchaos-ban/app/src/main/assets/www/bcoin-central.js');
 assert.ok(central.includes('window.BloodChaosCentralRefresh=(force=true)=>load(!!force)'));
 assert.ok(central.includes("window.addEventListener('bc:lazy-modules-loaded'"));
 assert.ok(central.includes("event.detail?.name==='bcoin-central'"));
});
test('login falls back to account metadata while profile lookup is delayed and never writes a replacement profile',()=>{
 const online=read('bloodchaos-ban/app/src/main/assets/www/online.js');
 const sync=online.slice(online.indexOf('async function syncProfileForUser'),online.indexOf('async function ensureSupabaseLibrary'));
 assert.ok(sync.includes('fallbackName=String(account.user_metadata'));
 assert.ok(sync.includes('maybeSingle()'));
 assert.ok(sync.includes('Promise.race(['));
 assert.ok(sync.includes('bc:auth-identity'));
 assert.ok(sync.includes('prepareLegacyBackupForImport()'));
 for(const write of ['.insert(','.upsert(','.update('])assert.ok(!sync.includes(write),'login fallback must not write profile data');
});
test('BCOIN CENTRAL is a primary navigation destination and Market remains available',()=>{
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 const navStart=html.indexOf('<nav class="tabs"'),navEnd=html.indexOf('</nav>',navStart);
 const nav=html.slice(navStart,navEnd);
 assert.ok(nav.includes('data-tab="bcoin-central"'));
 assert.ok(nav.includes('data-tab="market"'));
});
test('Hikari entry points and account controls remain intact',()=>{
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 const app=read('bloodchaos-ban/app/src/main/assets/www/app.js');
 const online=read('bloodchaos-ban/app/src/main/assets/www/online.js');
 for(const id of ['authPanel','authEmail','authPassword','authUsername','signUp','signIn','authStatus','petHomeOpen','petHomeStatus'])assert.ok(html.includes('id="'+id+'"'),id);
 assert.ok(online.includes("$('signIn').onclick"));
 assert.ok(online.includes("$('signUp').onclick"));
 assert.ok(app.includes("$('petHomeOpen')"));
});
test('BLOOD EMPIRE visual layer has mobile and reduced-motion treatments',()=>{
 const css=read('bloodchaos-ban/app/src/main/assets/www/blood-empire-world.css');
 assert.ok(css.includes('.be-seasonal-home'));
 assert.ok(css.includes('@media(max-width:390px)'));
 assert.ok(css.includes('prefers-reduced-motion'));
});