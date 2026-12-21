'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const www = path.join(root, 'bloodchaos-ban/app/src/main/assets/www');
const read = file => fs.readFileSync(path.join(www, file), 'utf8');

test('HIKARI 4.3 keeps the five server-approved cosmetic IDs while enriching 3D outfits', () => {
  const app = read('app.js');
  const vrm = read('hikari-vrm.js');
  const wardrobe = vrm.slice(vrm.indexOf('function createIceWardrobe()'), vrm.indexOf('function createIceAccessories()'));
  assert.match(app, /const petServerKeys=\['skin','accessory'\]/);
  assert.match(app, /skinUnlocks=\{standard:1,carbon:1,frost:1,inferno:1,royal:1\}/);
  assert.match(app, /accessoryUnlocks=\{none:1,crown:1,glasses:1,armor:1,santa:1\}/);
  for (const id of ['standard','carbon','frost','inferno','royal']) assert.match(wardrobe, new RegExp(id + ':\\{'));
  for (const detail of ['inner','waist','shoulder','piping','centerGem']) assert.match(wardrobe, new RegExp('\\b' + detail + '\\b'));
  assert.match(vrm, /Keep the existing account-state keys stable/);
  assert.doesNotMatch(app, /petServerKeys=\[[^\]]*(?:outfit|wardrobe|preset)/);
});

test('HIKARI 4.3 preset gallery applies existing outfit and accessory IDs without new persistence keys', () => {
  const app = read('app.js');
  const html = read('index.html');
  for (const preset of ['aurora','midnight','crimson','queen','classic','random']) assert.match(html, new RegExp('data-hikari-outfit-preset="' + preset + '"'));
  for (const preset of ['aurora','midnight','crimson','queen','classic']) assert.match(app, new RegExp("id:'" + preset + "'"));
  assert.match(app, /await chooseSkin\(preset\.skin,\{silent:true\}\)/);
  assert.match(app, /await chooseAccessory\(preset\.accessory,\{silent:true\}\)/);
  assert.match(app, /speakHikariOwnVoice\(preset\.line\)/);
  assert.match(app, /const HIKARI_LOOKS_KEY='bc_hikari_saved_looks_v1'/);
  assert.match(html, /id="hikariSavedLooks"/);
});

test('HIKARI 4.3 advances only the Android candidate version', () => {
  const gradle = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/build.gradle'), 'utf8');
  assert.match(gradle, /versionCode\s+[1-9]\d*/);
  assert.match(gradle, /versionName\s+'\d+\.\d+\.\d+'/);
});
