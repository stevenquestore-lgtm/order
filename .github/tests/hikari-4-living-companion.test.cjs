'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const www = path.join(root, 'bloodchaos-ban/app/src/main/assets/www');
const read = file => fs.readFileSync(path.join(www, file), 'utf8');

test('wardrobe previews use Hikari HeyGen voice only and never invoke Android speech fallback', () => {
  const app = read('app.js'), voice = read('hikari-voice.js');
  assert.match(voice, /speakDynamic/);
  assert.match(voice, /HeyGen Alisa TTS only/);
  assert.match(app, /const speakHikariOwnVoice=/);
  assert.match(app, /window\\.HikariVoice\\.speakDynamic\\(line,el,'happy'\\)/);
  const helper = app.slice(app.indexOf('const speakHikariOwnVoice='), app.indexOf('const localPetKeys='));
  assert.doesNotMatch(helper, /BloodChaos\\.speak|BloodPetSpeak|speechSynthesis|speakBrowserFallback/);
  assert.match(app, /Я примерила новый образ/);
  assert.match(app, /Я добавила украшение/);
  assert.match(app, /Готово! Я надела сохранённый образ/);
  assert.match(app, /chooseSkin\\(look\\.skin,\\{silent:true\\}\\)/);
  assert.match(app, /chooseAccessory\\(look\\.accessory,\\{silent:true\\}\\)/);
});

test('Hikari dance UI and playback are fully disabled', () => {
  const html = read('index.html'), vrm = read('hikari-vrm.js');
  const pet = html.slice(html.indexOf('<section id="pet"'), html.indexOf('<section id="music"'));
  assert.doesNotMatch(pet, /hikari-dance-studio|data-hikari-dance=|data-hikari-dance-stop/);
  assert.match(vrm, /playDance\\(\\) \\{ return false; \\}/);
  assert.doesNotMatch(vrm, /data-hikari-dance="auto"/);
});

test('VRM runtime retains safe full-body pose support without an active dance API', () => {
  const vrm = read('hikari-vrm.js');
  for (const bone of ['hips','spine','leftUpperArm','rightUpperArm','leftLowerArm','rightLowerArm','leftUpperLeg','rightUpperLeg','leftLowerLeg','rightLowerLeg']) {
    assert.ok(vrm.includes("bone('" + bone + "')"), 'VRM pose support remains for ' + bone);
  }
  assert.match(vrm, /function isStageVisible/);
  assert.match(vrm, /if \\(!renderer \\|\\| !vrm \\|\\| !isStageVisible\\(\\)\\) return/);
});

test('Hikari update does not change account cosmetics, Supabase schema or economy', () => {
  const gradle = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/build.gradle'), 'utf8');
  const app = read('app.js');
  assert.match(gradle, /versionCode\\s+[1-9]\\d*/);
  assert.match(gradle, /versionName\\s+'\\d+\\.\\d+\\.\\d+'/);
  assert.match(app, /const HIKARI_LOOKS_KEY='bc_hikari_saved_looks_v1'/);
  assert.match(app, /const petServerKeys=\\['skin','accessory'\\]/);
  assert.doesNotMatch(app, /HIKARI_LOOKS_KEY[\\s\\S]{0,300}BloodChaosCoins/);
});
