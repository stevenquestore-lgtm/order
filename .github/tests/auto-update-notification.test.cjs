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

test('production updates are always complete APK releases, never delta asset patches', () => {
  const workflow = fs.readFileSync(path.join(root, '.github/workflows/bloodchaos-ban.yml'), 'utf8');
  assert.doesNotMatch(native, /DeltaAssetUpdater|checkForDeltaUpdates/);
  assert.doesNotMatch(app, /scheduleDeltaAssetCheck|checkForDeltaUpdates|BloodChaosReceiveDeltaUpdate/);
  assert.ok(workflow.includes('branches: [main]'));
  assert.match(workflow, /paths:\s*- 'bloodchaos-ban\\/app\\/\\*\\*'/);
  assert.ok(workflow.includes('workflow_dispatch'));
});
