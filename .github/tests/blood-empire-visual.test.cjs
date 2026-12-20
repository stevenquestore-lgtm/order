'use strict';
const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const root=path.resolve(__dirname,'../..');const read=f=>fs.readFileSync(path.join(root,f),'utf8');
test('BLOODCHAOS preserves a static classic loading screen and the app identity',()=>{
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 const intro=read('bloodchaos-ban/app/src/main/assets/www/rapper-intro.js');
 const world=read('bloodchaos-ban/app/src/main/assets/www/blood-empire-world.css');
 assert.ok(html.includes('href="blood-empire.css"'));
 assert.ok(html.includes('href="blood-empire-world.css"'));
 assert.ok(html.includes('bc-visual-rebirth'));
 for(const id of ['bcCoinHeader','bcNotificationBell','moreToggle','tree','tree3dToggle','authPanel','bcCentralDashboard','bootScreen'])assert.ok(html.includes('id="'+id+'"'));
 assert.ok(html.includes('<script src="rapper-intro.js"></script>'));
 assert.ok(intro.includes('BLOODCHAOS'));
 assert.ok(intro.includes('1150'));
 assert.ok(world.includes('.bc-classic-boot'));
 assert.ok(world.includes('#bootScreen .boot-vignette'));
 assert.doesNotMatch(intro,/BLOOD <em>EMPIRE<\\/em>/);
});
test('BLOOD EMPIRE home tree is not hidden in a seasonal archive',()=>{
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 assert.ok(html.includes('<section class="hero be-seasonal-home">'));
 assert.ok(!html.includes('СЕЗОННЫЙ АРХИВ'));
 assert.ok(!html.includes('<details class="be-seasonal-details">'));
 assert.ok(html.indexOf('be-seasonal-home')<html.indexOf('home-commander'));
});
test('ambient sound controls and legacy visual loops are absent',()=>{
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 const world=read('bloodchaos-ban/app/src/main/assets/www/blood-empire-world.js');
 assert.ok(!html.includes('ЗВУК АТМОСФЕРЫ'));
 assert.ok(!html.includes('beSoundToggle'));
 assert.ok(!html.includes('beWorldCanvas'));
 assert.ok(!world.includes('AudioContext'));
 assert.ok(!world.includes('requestAnimationFrame'));
 assert.ok(world.includes('be-world-ready'));
 assert.ok(world.includes("getElementById('beSoundToggle')?.remove()"));
});
test('Empire visual components preserve focus, touch and reduced-motion behavior',()=>{
 const world=read('bloodchaos-ban/app/src/main/assets/www/blood-empire-world.css');
 const css=read('bloodchaos-ban/app/src/main/assets/www/blood-empire.css');
 assert.ok(world.includes('prefers-reduced-motion'));
 assert.ok(world.includes('.be-seasonal-home'));
 assert.ok(css.includes('.tabs .tab.active'));
 assert.ok(css.includes('.home-commander{'));
 assert.ok(css.includes('.pet-home-card{'));
 assert.ok(css.includes('.store-head h2'));
});
