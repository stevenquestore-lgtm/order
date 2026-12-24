'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const app = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/src/main/assets/www/app.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/src/main/assets/www/index.html'), 'utf8');
const native = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/MainActivity.java'), 'utf8');
test('home update banner clearly announces a new BLOODCHAOS version and download action', () => {
  assert.match(html, /id="updateBanner"/);
  assert.match(html, /ВЫШЛО НОВОЕ ОБНОВЛЕНИЕ/);
  assert.match(html, /id="downloadUpdateButton"[^>]*>СКАЧАТЬ ОБНОВЛЕНИЕ/);
});
test('native updater checks automatically on startup and when app regains connectivity or focus', () => {
  assert.match(app, /setTimeout\(scheduleAutomaticUpdateCheck,1800\)/);
  assert.match(app, /addEventListener\('online',scheduleAutomaticUpdateCheck\)/);
  assert.match(app, /addEventListener\('focus',scheduleAutomaticUpdateCheck\)/);
  assert.match(app, /addEventListener\('visibilitychange'/);
  assert.match(app, /AUTO_CHECK_COOLDOWN=15\*60\*1000/);
  assert.match(native, /@JavascriptInterface public void checkForUpdates\(\)/);
});
test('APK download remains explicit and automatic check never starts installation', () => {
  assert.match(app, /downloadButton\.addEventListener\('click',\(\)=>startDownload\(true\)\)/);
  const automatic = app.slice(app.indexOf('function scheduleAutomaticUpdateCheck'), app.indexOf('window.BloodChaosCheckUpdates'));
  assert.doesNotMatch(automatic, /startDownload\(/);
});
test('failed transient checks do not hide an already-discovered update banner', () => {
  assert.match(app, /if\(!updateUrl&&banner\)banner\.classList\.add\('hidden'\)/);
});

test('native delta updater applies only changed web resources without replacing the APK', () => {
  const delta = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/DeltaAssetUpdater.java'), 'utf8');
  assert.match(native, /@JavascriptInterface public void checkForDeltaUpdates\(\)/);
  assert.match(native, /DeltaAssetUpdater\.intercept\(MainActivity\.this, uri\)/);
  assert.match(delta, /delta-assets\.installing/);
  assert.match(delta, /MessageDigest\.getInstance\("SHA-256"\)/);
  assert.match(delta, /matchesPackagedAsset/);
  assert.match(delta, /downloadVerified/);
  assert.match(app, /scheduleDeltaAssetCheck\(\)/);
  assert.match(app, /checkForDeltaUpdates/);
});
