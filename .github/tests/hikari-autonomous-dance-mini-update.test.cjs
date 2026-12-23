'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const www=path.join(root,'bloodchaos-ban/app/src/main/assets/www');
const html=fs.readFileSync(path.join(www,'index.html'),'utf8');
const vrm=fs.readFileSync(path.join(www,'hikari-vrm.js'),'utf8');
const autonomy=fs.readFileSync(path.join(www,'hikari-autonomy.js'),'utf8');
const audio=fs.readFileSync(path.join(www,'boot-audio.js'),'utf8');

test('startup screen and intro soundtrack both use a 17-second cutoff',()=>{
 assert.ok(html.includes('},17000)})();'));
 assert.ok(html.includes('stopTimer=setTimeout(()=>{stopped=true;window.BC_BOOT_MEME_ACTIVE=false},17000)'));
 assert.ok(audio.includes('setTimeout(stop,17000)'));
 assert.ok(audio.includes('},17000)'));
 assert.ok(!html.includes('},20000)})();'));
});

test('Hikari has no unsolicited greeting and only reacts to queued game events',()=>{
 assert.ok(html.includes('hikari-reaction-studio hidden'));
 assert.ok(autonomy.includes('lastPresentedGameEvent'));
 assert.ok(autonomy.includes('function pendingGameEvent'));
 assert.ok(autonomy.includes('window.HikariVRM?.react?.('));
 assert.ok(!autonomy.includes('function greeting'));
 assert.ok(!autonomy.includes('speakDynamic'));
 assert.ok(!autonomy.includes('HikariVoice'));
 assert.ok(autonomy.includes('hikari-vrm-ready'));
 assert.ok(vrm.includes("dispatchEvent(new CustomEvent('hikari-vrm-ready'))"));
});

test('Hikari dance studio and dance playback are removed',()=>{
 const pet=html.slice(html.indexOf('<section id="pet"'),html.indexOf('<section id="music"'));
 assert.ok(!pet.includes('hikari-dance-studio'));
 assert.ok(!pet.includes('data-hikari-dance='));
 assert.ok(!pet.includes('data-hikari-dance-stop'));
 assert.ok(vrm.includes('playDance() { return false; }'));
});
