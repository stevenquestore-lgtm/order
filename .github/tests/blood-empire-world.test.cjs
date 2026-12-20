'use strict';
const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const root=path.resolve(__dirname,'../..');const read=f=>fs.readFileSync(path.join(root,f),'utf8');
test('BLOOD EMPIRE keeps the loading screen and replaces meme cards with a local cinematic intro',()=>{
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 const intro=read('bloodchaos-ban/app/src/main/assets/www/rapper-intro.js');
 const css('bloodchaos-ban/app/src/main/assets/www/blood-empire-world.css');
 assert.match(html,/id="bootScreen" class="boot-screen"/);assert.match(html,/<script src="rapper-intro\.js"><\/script>/);
 assert.match(intro,/getElementById\('bootScreen'\)/);assert.match(intro,/getElementById\('bootCountdown'\)/);
 assert.match(intro,/BLOOD <em>EMPIRE<\/em>/);assert.match(intro,/beSplashProgress/);
 assert.doesNotMatch(intro,/Wikimedia|SNOOP DOGG|2PAC|EMINEM|THE NOTORIOUS|https:\/\//);
 assert.match(css,/#bootScreen \.be-splash-panel/);assert.match(css,/blood-empire-fortress\.svg/);
});
test('winter tree is a visible home-screen centerpiece above the commander card',()=>{
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 const tree=html.indexOf('<section class="hero be-seasonal-home">'),commander=html.indexOf('<div class="home-commander"');
 assert.ok(tree>=0&&commander>tree,'tree must appear before the commander card');
 assert.doesNotMatch(html,/СЕЗОННЫЙ АРХИВ|<details class="be-seasonal-details">/);
 for(const id of ['tree','treeExperience','tree3dToggle','treeWorkshop','treePreviewApply','treeClearDecor'])assert.ok(html.includes('id="'+id+'"'),id+' remains available');
 assert.match(html,/archive=tree\.closest\('details\.be-seasonal-details'\)/);
});
test('ambient sound toggle, particle canvas and old snow/aurora loops are retired',()=>{
 const world=read('bloodchaos-ban/app/src/main/assets/www/blood-empire-world.js');
 const css=read('bloodchaos-ban/app/src/main/assets/www/blood-empire-world.css');
 assert.doesNotMatch(world,/createElement\('canvas'\)|createElement\('button'\)|AudioContext|setTimeout\(|requestAnimationFrame/);
 assert.match(world,/getElementById\('beSoundToggle'\)\?\.remove\(\)/);
 assert.match(css,/#beSoundToggle,#beWorldCanvas\{display:none!important\}/);
 assert.match(css,/#snow,\.aurora\{display:none!important\}/);
});
test('BCOIN CENTRAL retries after lazy modules finish loading',()=>{
 const central=read('bloodchaos-ban/app/src/main/assets/www/bcoin-central.js');
 assert.match(central,/window\.BloodChaosCentralRefresh=\(force=true\)=>load\(!!force\)/);
 assert.match(central,/bc:lazy-modules-loaded[\s\S]*?event\.detail\?\.name==='bcoin-central'[\s\S]*?load\(true\)/);
});
test('login falls back to account metadata while profile lookup is delayed and never writes a replacement profile',()=>{
 const online=read('bloodchaos-ban/app/src/main/assets/www/online.js');
 const sync=online.slice(online.indexOf('async function syncProfileForUser'),online.indexOf('async function ensureSupabaseLibrary'));
 assert.match(sync,/fallbackName=.*user_metadata/);
 assert.match(sync,/maybeSingle\(\)/);
 assert.match(sync,/Promise\.race\(\[/);
 assert.match(sync,/bc:auth-identity/);
 assert.match(sync,/prepareLegacyBackupForImport\(\)/);
 assert.doesNotMatch(sync,/\.insert\(|\.upsert\(|\.update\(/);
});
test('BCOIN CENTRAL is a primary navigation destination and Market remains available',()=>{
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 const nav=html.slice(html.indexOf('<nav class="tabs"'),html.indexOf('</nav>',html.indexOf('<nav class="tabs"')));
 assert.match(nav,/data-tab="bcoin-central"><span>◈<\/span>BCOIN/);assert.match(nav,/data-tab="market"/);
});
test('Hikari entry points and account controls remain intact',()=>{
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 const app=read('bloodchaos-ban/app/src/main/assets/www/app.js');
 const online=read('bloodchaos-ban/app/src/main/assets/www/online.js');
 for(const id of ['authPanel','authEmail','authPassword','authUsername','signUp','signIn','authStatus','petHomeOpen','petHomeStatus'])assert.ok(html.includes('id="'+id+'"'),id);
 assert.match(online,/\$\('signIn'\)\.onclick/);assert.match(online,/\$\('signUp'\)\.onclick/);assert.match(app,/\$\('petHomeOpen'\)/);
});
test('BLOOD EMPIRE visual layer has mobile and reduced-motion treatments',()=>{
 const css=read('bloodchaos-ban/app/src/main/assets/www/blood-empire-world.css');
 assert.match(css,/\.be-seasonal-home/);assert.match(css,/@media\(max-width:390px\)/);assert.match(css,/prefers-reduced-motion/);
});