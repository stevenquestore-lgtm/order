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

test('startup screen is reduced from 20 to 17 seconds consistently',()=>{
 assert.match(html,/\},17000\)\}\)\(\);/);
 assert.match(html,/stopTimer=setTimeout\(\(\)=>\{stopped=true;window\.BC_BOOT_MEME_ACTIVE=false\},17000\)/);
 assert.doesNotMatch(html,/\},20000\)\}\)\(\);/);
});

test('manual emotion picker is hidden and replaced by autonomous visit reactions',()=>{
 assert.match(html,/hikari-reaction-studio hidden/);
 assert.match(autonomy,/lastVisualAt/);
 assert.match(autonomy,/\['greet','smile','curious','shy','heart','cheer'\]/);
 assert.match(autonomy,/window\.HikariVRM\?\.react\?\.\(action\)/);
});

test('Hikari dance studio exposes one automatic choreography control',()=>{
 const studio=html.match(/<div class="hikari-dance-studio"[\s\S]*?<\/div><\/details>/)?.[0]||'';
 assert.match(studio,/data-hikari-dance="auto"/);
 assert.doesNotMatch(studio,/data-hikari-dance="(?:aurora|ballet|pop|victory)"/);
 assert.match(vrm,/\['aurora','pop','ballet','victory'\]\[Math\.floor\(elapsed \/ 3\.5\) % 4\]/);
 assert.match(vrm,/playDance\('auto', 18000\)/);
 assert.match(vrm,/data-hikari-dance-stop/);
});
