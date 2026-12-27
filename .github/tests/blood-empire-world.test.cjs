'use strict';
const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const root=path.resolve(__dirname,'../..');const read=f=>fs.readFileSync(path.join(root,f),'utf8');
test('BLOODCHAOS keeps the original classic entry with the rapper intro with the rapper intro',()=>{
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 const intro=read('bloodchaos-ban/app/src/main/assets/www/rapper-intro.js');
 assert.ok(html.includes('id="bootScreen"'));
 assert.ok(html.includes('class="boot-tanks"'));
 assert.ok(html.includes('id="bootMemeText"'));
 assert.ok(html.includes('class="boot-countdown-row"'));
 assert.ok(html.includes('17000'));
 assert.ok(intro.includes('4 LEGENDS'));
 assert.ok(intro.includes('2100'));
});
test('the original Three.js Christmas tree remains in the home layout without Godot runtime',()=>{
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 const tree=read('bloodchaos-ban/app/src/main/assets/www/tree-3d.js');
 const commander=html.indexOf('<div class="home-commander"'),treeSection=html.indexOf('<section class="hero">');
 assert.ok(commander>=0&&treeSection>commander);
 for(const id of ['tree','treeExperience','tree3dToggle','treeWorkshop','treePreviewApply','treeClearDecor'])assert.ok(html.includes('id="'+id+'"'),id);
 assert.ok(tree.includes('THREE.WebGLRenderer'));
 assert.ok(!tree.includes('godot-sanctuary'));
 assert.ok(!html.includes('godot-sanctuary'));
 assert.ok(!html.includes('СЕЗОННЫЙ АРХИВ'));
});
test('entry uses the requested local soundtrack instead of the experimental ambience layer',()=>{
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 const audio=read('bloodchaos-ban/app/src/main/assets/www/boot-audio.js');
 assert.ok(html.includes('boot-audio.js'));
 assert.ok(!html.includes('beSoundToggle'));
 assert.ok(!html.includes('beWorldCanvas'));
 assert.ok(!html.includes('blood-empire-world.js'));
 assert.ok(audio.includes('Da_budet_sneg (1).mp3'));
 assert.ok(audio.includes('setTimeout(stop,17000)'));
});
test('BCOIN CENTRAL retries after lazy modules finish loading',()=>{
 const central=read('bloodchaos-ban/app/src/main/assets/www/bcoin-central.js');
 assert.ok(central.includes('window.BloodChaosCentralRefresh=(force=true)=>load(!!force)'));
 assert.ok(central.includes("window.addEventListener('bc:lazy-modules-loaded'"));
 assert.ok(central.includes("event.detail?.name==='bcoin-central'"));
});
test('Railway login uses account metadata and never writes a replacement profile',()=>{
 const online=read('bloodchaos-ban/app/src/main/assets/www/online.js');
 const start=online.indexOf('async function syncProfileForUser');
 const firstFallback=online.indexOf(' const fallbackName=',start+100);
 const legacyFallback=online.indexOf(' const fallbackName=',firstFallback+1);
 const railway=online.slice(start,legacyFallback);
 assert.ok(railway.includes('if(railwaySession)'));
 assert.ok(railway.includes('fallbackName=String(account.user_metadata'));
 assert.ok(railway.includes('profile={id:requestedUserId,username:fallbackName}'));
 assert.ok(railway.includes('bc:auth-identity'));
 assert.ok(railway.includes('legacyMigrationReadyForBackup=true'));
 for(const write of ['.insert(','.upsert(','.update('])assert.ok(!railway.includes(write),'Railway login must not write a replacement profile');
});
test('Products is a primary navigation destination and BCOIN showcase is in More without legacy Market',()=>{
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 const navStart=html.indexOf('<nav class="tabs"'),navEnd=html.indexOf('</nav>',navStart),nav=html.slice(navStart,navEnd);
 const moreStart=nav.indexOf('id="moreMenu"'),more=nav.slice(moreStart);
 assert.ok(nav.includes('data-tab="products"'));
 assert.ok(more.includes('data-tab="bcoins"'));
 assert.ok(!nav.includes('data-tab="market"'));
 assert.ok(!html.includes('<section id="market"'));
 assert.ok(!nav.includes('data-tab="bcoin-central"'));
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
