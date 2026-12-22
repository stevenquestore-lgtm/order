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
 assert.match(html,/stopTimer=setTimeout\(\(\)=>\{stopped=true;window\.BC_BOOT_MEME_ACTIVE=false\},17000\)/);
 assert.match(audio,/setTimeout\(stop,17000\)/);
 assert.match(audio,/},17000\)/);
 assert.ok(!html.includes('},20000)})();'));
});

test('manual emotion picker is hidden and autonomous reactions wait for the VRM model',()=>{
 assert.match(html,/hikari-reaction-studio hidden/);
 assert.match(autonomy,/lastVisualAt/);
 assert.match(autonomy,/\['greet','smile','curious','shy','heart','cheer'\]/);
 assert.match(autonomy,/window\.HikariVRM\?\.react\?\.\(action\)/);
 assert.match(autonomy,/hikari-vrm-ready/);
 assert.match(vrm,/dispatchEvent\(new CustomEvent\('hikari-vrm-ready'\)\)/);
 assert.match(autonomy,/!window\.HikariVRM/);
});

test('Hikari dance studio exposes one automatic choreography with eight changing styles',()=>{
 const start=html.indexOf('<div class="hikari-dance-studio"');
 const end=html.indexOf('<div class="hikari-reaction-studio',start);
 const studio=html.slice(start,end);
 assert.match(studio,/data-hikari-dance="auto"/);
 assert.doesNotMatch(studio,/data-hikari-dance="(?:aurora|ballet|pop|victory)"/);
 assert.ok(vrm.includes("['sixseven','shuffle','wave','step','twirl','pop','ballet','victory']"));
 assert.ok(vrm.includes("Math.floor(elapsed / 5) % 8"));
 assert.match(vrm,/playDance\('auto', 40000\)/);
 assert.match(studio,/data-hikari-dance-stop/);
});
