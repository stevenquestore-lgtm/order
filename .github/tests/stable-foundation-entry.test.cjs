'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');

test('stable foundation keeps the original login, Hikari portrait and non-Godot Christmas tree',()=>{
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 assert.match(html,/class="app-booting bc-v14-shell"/);
 assert.match(html,/src="\.\/hikari-snow-goddess\.webp"/);
 assert.doesNotMatch(html,/hikari-snow-goddess-v2\.svg|godot-sanctuary|blood-empire-world\.css|blood-empire\.css|bc-visual-rebirth/);
 assert.match(html,/<script src="tree-3d\.js"><\\/script>/);
 assert.match(html,/id="tree"/);
 assert.match(html,/class="boot-tanks"/);
 assert.match(html,/class="boot-meme-card"/);
 assert.match(html,/rapper-intro\.js/);
});

test('entry waits exactly 20 seconds and starts the requested local snow track',()=>{
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 const app=read('bloodchaos-ban/app/src/main/assets/www/app.js');
 const gradle=read('bloodchaos-ban/app/build.gradle');
 assert.equal((html.match(/20000/g)||[]).length,3,'the main boot fail-safe, meme timeout and final overlay fallback must all be 20 seconds');
 assert.match(app,/const duration=20000/);
 assert.match(app,/music\\/tracks\\/\x27\+encodeURIComponent\(\x27Da_budet_sneg\.mp3\x27\)/);
 assert.match(app,/setTimeout\(stop,20000\)/);
 assert.match(app,/setTimeout\(\(\)=>\{if\(!stopped\)stop\(\)\},20500\)/);
 assert.match(gradle,/Da_budet_sneg\.mp3/);
});
