'use strict';
const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const root=path.resolve(__dirname,'../..');const read=f=>fs.readFileSync(path.join(root,f),'utf8');
test('BLOODCHAOS restores the original classic loading screen and app identity',()=>{
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 const intro=read('bloodchaos-ban/app/src/main/assets/www/rapper-intro.js');
 const css=read('bloodchaos-ban/app/src/main/assets/www/style.css');
 assert.ok(html.includes('<title>BLOODCHAOS</title>'));
 assert.ok(html.includes('id="bootScreen"'));
 assert.ok(html.includes('class="boot-tanks"'));
 assert.ok(html.includes('id="bootMemeText"'));
 assert.ok(html.includes('id="authPanel"'));
 assert.ok(html.includes('<script src="rapper-intro.js"></script>'));
 assert.ok(html.includes('15000'));
 assert.ok(intro.includes('BLOODCHAOS'));
 assert.ok(css.includes('.online-account'));
 assert.ok(!html.includes('blood-empire.css'));
 assert.ok(!html.includes('blood-empire-world.css'));
 assert.ok(!html.includes('bc-visual-rebirth'));
});
test('original commander, Hikari and tree order is restored',()=>{
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 const commander=html.indexOf('<div class="home-commander"'),hikari=html.indexOf('id="petHomeOpen"'),tree=html.indexOf('<section class="hero">');
 assert.ok(commander>=0&&hikari>commander&&tree>hikari);
 for(const id of ['tree','treeExperience','tree3dToggle','treeWorkshop','treePreviewApply','treeClearDecor'])assert.ok(html.includes('id="'+id+'"'),id);
});
test('experimental Empire skin and ambience are not loaded by the app',()=>{
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 assert.ok(!html.includes('blood-empire.css'));
 assert.ok(!html.includes('blood-empire-world.css'));
 assert.ok(!html.includes('blood-empire-world.js'));
 assert.ok(!html.includes('bc-visual-rebirth'));
 assert.ok(!html.includes('beSoundToggle'));
 assert.ok(!html.includes('beWorldCanvas'));
});
test('classic local theme keeps commander and Hikari controls styled',()=>{
 const css=read('bloodchaos-ban/app/src/main/assets/www/style.css');
 assert.ok(css.includes('.home-commander{'));
 assert.ok(css.includes('.pet-home-card{'));
 assert.ok(css.includes('.online-account'));
 assert.ok(css.includes('.boot-screen'));
 assert.ok(!css.includes('fonts.googleapis.com'));
});
