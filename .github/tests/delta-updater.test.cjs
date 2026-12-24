'use strict';
// Validate the currently published manifest after the delta publisher has completed.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '../..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const manifest = JSON.parse(read('bloodchaos-ban/delta-manifest.json'));
const native = read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/DeltaAssetUpdater.java');
const activity = read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/MainActivity.java');
const app = read('bloodchaos-ban/app/src/main/assets/www/app.js');

test('delta manifest hashes and byte sizes exactly match the packaged web resources', () => {
  assert.equal(manifest.schemaVersion, 1);
  assert.equal(manifest.minAppVersionCode, 526);
  assert.ok(manifest.assetVersion >= 3);
  assert.ok(Array.isArray(manifest.files) && manifest.files.length > 0);
  const seen = new Set();
  for (const item of manifest.files) {
    assert.ok(!seen.has(item.path), 'duplicate delta path: ' + item.path);
    seen.add(item.path);
    assert.match(item.path, /^[A-Za-z0-9._/-]+$/);
    assert.ok(!item.path.includes('..'));
    const bytes = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/src/main/assets/www', item.path));
    assert.equal(bytes.length, item.size, 'byte size mismatch: ' + item.path);
    assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), item.sha256, 'SHA-256 mismatch: ' + item.path);
  }
});

test('native delta updater only accepts repository web assets and validates every file before activation', () => {
  assert.match(native, /raw\.githubusercontent\.com\/stevenquestore-lgtm\/order\/main\/bloodchaos-ban\/app\/src\/main\/assets\/www\//);
  assert.match(native, /isSafeAssetPath/);
  assert.match(native, /MAX_FILE_BYTES/);
  assert.match(native, /MAX_TOTAL_BYTES/);
  assert.match(native, /SHA-256/);
  assert.match(native, /expectedHash\.equals\(actualHash\)/);
  assert.match(native, /delta-assets\.installing/);
  assert.match(native, /delta-assets\.previous/);
  assert.match(native, /sameTree\(current, staging\)/);
});

test('WebView serves verified private overrides before packaged assets and checks deltas on startup', () => {
  assert.match(activity, /DeltaAssetUpdater\.prepare\(this\)/);
  assert.match(activity, /DeltaAssetUpdater\.intercept\(MainActivity\.this, uri\)/);
  assert.match(activity, /@JavascriptInterface public void checkForDeltaUpdates\(\)/);
  const deltaBridge = activity.slice(activity.indexOf('@JavascriptInterface public void checkForDeltaUpdates()'), activity.indexOf('@JavascriptInterface public void downloadUpdate(String url)'));
  assert.doesNotMatch(deltaBridge, /web\.reload\(\)/);
  assert.match(app, /BloodChaosReceiveDeltaUpdate/);
  assert.match(app, /checkForDeltaUpdates/);
  assert.match(app, /scheduleDeltaAssetCheck\(\)/);
});
