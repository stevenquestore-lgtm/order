'use strict';
const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const root=path.resolve(__dirname,'../..');const read=f=>fs.readFileSync(path.join(root,f),'utf8');
test('BLOOD EMPIRE preserves a cinematic loading screen and the original fortress identity',()=>{
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 const intro=read('bloodchaos-ban/app/src/main/assets/www/rapper-intro.js');
 const world=read('bloodchaos-ban/app/src/main/assets/www/blood-empire-world.css');
 assert.match(html,/href="blood-empire\.css"/);assert.match(html,/href="blood-empire-world\.css"/);
 assert.match(html,/<body class="[^"]*bc-visual-rebirth/);
 for(const id of ['bcCoinHeader','bcNotificationBell','moreToggle','tree','tree3dToggle','authPanel','bcCentralDashboard'])assert.ok(html.includes('id="'+id+'"'));
 assert.match(html,/id="bootScreen" class="boot-screen"/);assert.match(html,/<script src="rapper-intro\.js"><\/script>/);
 assert.match(intro,/bootScreen/);assert.match(intro,/BLOOD <em>EMPIRE/);assert.match(intro,/bootCountdown/);
 assert.match(world,/#bootScreen \.be-splash-panel/);assert.match(world,/blood-empire-fortress\.svg/);
});
test('BLOOD EMPIRE home tree is not hidden in a seasonal archive',()=>{
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 assert.match(html,/<section class="hero be-seasonal-home">/);assert.doesNotMatch(html,/СЕЗОННЫЙ АРХИВ|be-seasonal-details/);
 assert.ok(html.indexOf('be-seasonal-home')<html.indexOf('home-commander'));
});
test('ambient sound controls and legacy visual loops are absent',()=>{
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 const world=read('bloodchaos-ban/app/src/main/assets/www/blood-empire-world.js');
 assert.doesNotMatch(html,/ЗВУК АТМОСФЕРЫ|beSoundToggle|beWorldCanvas/);
 assert.doesNotMatch(world,/AudioContext|requestAnimationFrame|setTimeout\(/);
 assert.match(world,/be-world-ready/);
 assert.match(world,/beSoundToggle.*remove/);
});
test('Empire visual components preserve focus, touch and reduced-motion behavior',()=>{
 const world=read('bloodchaos-ban/app/src/main/assets/www/blood-empire-world.css');
 const css=read('bloodchaos-ban/app/src/main/assets/www/blood-empire.css');
 assert.match(world,/prefers-reduced-motion/);assert.match(world,/\.be-seasonal-home/);
 assert.match(css,/\.tabs \.tab\.active/);assert.match(css,/\.home-commander\{/);assert.match(css,/\.pet-home-card\{/);assert.match(css,/\.store-head h2/);
});
