'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const www = path.join(root, 'bloodchaos-ban/app/src/main/assets/www');
const read = file => fs.readFileSync(path.join(www, file), 'utf8');

test('wardrobe previews use Hikari HeyGen voice only and never invoke Android speech fallback', () => {
  const app = read('app.js');
  const voice = read('hikari-voice.js');
  assert.match(voice, /speakDynamic/);
  assert.match(voice, /HeyGen Alisa TTS only/);
  assert.match(app, /const speakHikariOwnVoice=/);
  assert.match(app, /window\.HikariVoice\.speakDynamic\(line,el,'happy'\)/);
  const helper = app.slice(app.indexOf('const speakHikariOwnVoice='), app.indexOf('const localPetKeys='));
  assert.doesNotMatch(helper, /BloodChaos\.speak|BloodPetSpeak|speechSynthesis|speakBrowserFallback/);
  assert.match(app, /Я примерила новый образ/);
  assert.match(app, /Я добавила украшение/);
  assert.match(app, /Готово! Я надела сохранённый образ/);
  assert.doesNotMatch(app, /function chooseSkin\(id\)[\s\S]{0,1300}say\('Ледяной образ применён/);
  assert.doesNotMatch(app, /function chooseAccessory\(id\)[\s\S]{0,1300}say\('Кристаллический аксессуар установлен/);
  assert.match(app, /chooseSkin\(look\.skin,\{silent:true\}\)/);
  assert.match(app, /chooseAccessory\(look\.accessory,\{silent:true\}\)/);
});

test('dance studio exposes one automatic choreography and a stop control', () => {
  const html = read('index.html');
  const app = read('app.js');
  const vrm = read('hikari-vrm.js');
  assert.match(html, /data-hikari-dance="auto"/);
  assert.equal((html.match(/data-hikari-dance="/g) || []).length, 1);
  assert.match(vrm, /playDance\('auto', 40000\)/);
  assert.match(vrm, /danceName === 'auto' \? \['sixseven','shuffle','wave','step','twirl','pop','ballet','victory'\]/);
  assert.match(vrm, /5000/);
  assert.match(app, /auto:'Автотанец Хикари'/);
  assert.match(html, /data-hikari-dance-stop/);
  assert.match(app, /stopDance/);
});

test('VRM runtime animates normalized full-body bones and exposes a bounded dance API', () => {
  const vrm = read('hikari-vrm.js');
  for (const bone of ['hips','spine','leftUpperArm','rightUpperArm','leftLowerArm','rightLowerArm','leftUpperLeg','rightUpperLeg','leftLowerLeg','rightLowerLeg']) {
    assert.match(vrm, new RegExp("bone\\('" + bone + "'\\)"));
  }
  assert.match(vrm, /playDance\(style='aurora', duration=40000\)/);
  assert.match(vrm, /clamp\(Number\(duration\)\|\|40000,5000,45000\)/);
  assert.match(vrm, /stopDance\(\)/);
  assert.match(vrm, /danceName === 'auto' \? \['sixseven','shuffle','wave','step','twirl','pop','ballet','victory'\]/);
  assert.match(vrm, /danceStyle === 'ballet'/);
  assert.match(vrm, /danceStyle === 'pop'/);
  assert.match(vrm, /danceStyle === 'victory'/);
  assert.match(vrm, /if \(!reducedMotion\)/);
  assert.match(vrm, /function isStageVisible/);
  assert.match(vrm, /if \(!renderer \|\| !vrm \|\| !isStageVisible\(\)\) return/);
});

test('HIKARI 4.0 does not change account cosmetics, Supabase schema or economy', () => {
  const gradle = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/build.gradle'), 'utf8');
  const app = read('app.js');
  // Release metadata advances independently of Hikari feature changes.
  // Validate its shape without pinning this regression test to an old release.
  assert.match(gradle, /versionCode\s+[1-9]\d*/);
  assert.match(gradle, /versionName\s+'\d+\.\d+\.\d+'/);
  assert.match(app, /const HIKARI_LOOKS_KEY='bc_hikari_saved_looks_v1'/);
  assert.match(app, /const petServerKeys=\['skin','accessory'\]/);
  assert.doesNotMatch(app, /HIKARI_LOOKS_KEY[\s\S]{0,300}BloodChaosCoins/);
});


test('HIKARI auto dance runs eight original full-body choreography phases for 40 seconds then settles to idle', () => {
  const html = read('index.html');
  const vrm = read('hikari-vrm.js');
  const app = read('app.js');
  assert.ok(html.includes('АВТОТАНЕЦ · 40 СЕКУНД'));
  assert.match(vrm, /\['sixseven','shuffle','wave','step','twirl','pop','ballet','victory'\]\[Math\.floor\(elapsed \/ 5\) % 8\]/);
  assert.match(vrm, /danceUntil=danceStarted\+clamp\(Number\(duration\)\|\|40000,5000,45000\)/);
  assert.match(vrm, /if \(danceName && !danceLoop && now >= danceUntil\) danceName = ''/);
  for (const phase of ['sixseven','shuffle','wave','step','twirl']) assert.ok(vrm.includes("danceStyle === '" + phase + "'"));
  assert.match(app, /playDance\?\.\(style,40000\)/);
  assert.match(app, /start\?\.\(40000\)/);
});

test('Commander badge is upgraded to ELITE and the three retired games are removed from the visible lobby only', () => {
  const html = read('index.html');
  assert.ok(html.includes('<b>ELITE</b>'));
  assert.ok(!html.includes('<b>PRO</b>'));
  for (const retired of ['Космическая операция','BRICK BLAST · РАЗРУШИТЕЛЬ','SNAPPY FROG · ПРЫЖОК']) assert.ok(!html.includes(retired));
  assert.ok(html.includes('СТАЛЬНАЯ АРЕНА'));
});
