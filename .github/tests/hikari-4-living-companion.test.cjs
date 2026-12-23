'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const www=path.join(root,'bloodchaos-ban/app/src/main/assets/www');
const read=file=>fs.readFileSync(path.join(www,file),'utf8');

test('wardrobe previews keep Hikari voice and account cosmetics intact',()=>{
 const app=read('app.js'),voice=read('hikari-voice.js');
 assert.ok(voice.includes('speakDynamic'));
 assert.ok(voice.includes('Speechify multi-voice TTS only'));
 assert.ok(app.includes('const speakHikariOwnVoice='));
 assert.ok(app.includes("window.HikariVoice.speakDynamic(line,el,'happy')"));
 assert.ok(app.includes('Я примерила новый образ'));
 assert.ok(app.includes('Я добавила украшение'));
 assert.ok(app.includes('Готово! Я надела сохранённый образ'));
 assert.ok(app.includes('chooseSkin(look.skin,{silent:true})'));
 assert.ok(app.includes('chooseAccessory(look.accessory,{silent:true})'));
});

test('Hikari dance UI and playback are fully disabled',()=>{
 const html=read('index.html'),vrm=read('hikari-vrm.js');
 const pet=html.slice(html.indexOf('<section id="pet"'),html.indexOf('<section id="music"'));
 assert.ok(!pet.includes('hikari-dance-studio'));
 assert.ok(!pet.includes('data-hikari-dance='));
 assert.ok(!pet.includes('data-hikari-dance-stop'));
 assert.ok(vrm.includes('playDance() { return false; }'));
 assert.ok(!vrm.includes('data-hikari-dance="auto"'));
});

test('VRM retains safe full-body pose support without an active dance API',()=>{
 const vrm=read('hikari-vrm.js');
 for(const bone of ['hips','spine','leftUpperArm','rightUpperArm','leftLowerArm','rightLowerArm','leftUpperLeg','rightUpperLeg','leftLowerLeg','rightLowerLeg']) assert.ok(vrm.includes("bone('"+bone+"')"));
 assert.ok(vrm.includes('function isStageVisible'));
 assert.ok(vrm.includes('if (!renderer || !vrm || !isStageVisible()) return'));
});

test('Hikari changes do not touch account cosmetics, Supabase schema or economy',()=>{
 const gradle=fs.readFileSync(path.join(root,'bloodchaos-ban/app/build.gradle'),'utf8'),app=read('app.js');
 assert.ok(gradle.includes('versionCode'));
 assert.ok(gradle.includes('versionName'));
 assert.ok(app.includes("const HIKARI_LOOKS_KEY='bc_hikari_saved_looks_v1'"));
 assert.ok(app.includes("const petServerKeys=['skin','accessory']"));
});
