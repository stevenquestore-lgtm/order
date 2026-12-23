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
 assert.match(html,/stopTimer=setTimeout\\(\\(\\)=>\\{stopped=true;window\\.BC_BOOT_MEME_ACTIVE=false\\},17000\\)/);
 assert.match(audio,/setTimeout\\(stop,17000\\)/);
 assert.match(audio,/},17000\\)/);
 assert.ok(!html.includes('},20000)})();'));
});

test('Hikari has no unsolicited greeting and only reacts to queued game events',()=>{
 assert.match(html,/hikari-reaction-studio hidden/);
 assert.match(autonomy,/lastPresentedGameEvent/);
 assert.match(autonomy,/function pendingGameEvent/);
 assert.match(autonomy,/window\\.HikariVRM\\?\\.react\\?\\.\\(/);
 assert.doesNotMatch(autonomy,/function greeting|speakDynamic|HikariVoice|Доброе утро|С возвращением/);
 assert.match(autonomy,/hikari-vrm-ready/);
 assert.match(vrm,/dispatchEvent\\(new CustomEvent\\('hikari-vrm-ready'\\)\\)/);
});

test('Hikari dance studio and dance playback are removed',()=>{
 const pet=html.slice(html.indexOf('<section id="pet"'),html.indexOf('<section id="music"'));
 assert.doesNotMatch(pet,/hikari-dance-studio|data-hikari-dance=|data-hikari-dance-stop/);
 assert.match(vrm,/playDance\\(\\) \\{ return false; \\}/);
 assert.doesNotMatch(vrm,/data-hikari-dance="auto"/);
});
