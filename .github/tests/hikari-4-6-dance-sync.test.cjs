'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const www=path.join(root,'bloodchaos-ban/app/src/main/assets/www');
const read=file=>fs.readFileSync(path.join(www,file),'utf8');

test('Hikari dance music and live choreography are no longer exposed',()=>{
 const html=read('index.html'),vrm=read('hikari-vrm.js');
 const pet=html.slice(html.indexOf('<section id="pet"'),html.indexOf('<section id="music"'));
 assert.ok(!pet.includes('hikari-dance-studio'));
 assert.ok(!pet.includes('data-hikari-dance='));
 assert.ok(!pet.includes('data-hikari-dance-stop'));
 assert.ok(vrm.includes('playDance() { return false; }'));
 assert.ok(!vrm.includes('data-hikari-dance="auto"'));
});

test('Hikari no longer exposes audio-reactive dance controls',()=>{
 const vrm=read('hikari-vrm.js');
 assert.ok(vrm.includes('stopDance()'));
 assert.ok(!vrm.includes('playDance(style='));
});
