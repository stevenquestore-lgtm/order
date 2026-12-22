'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

test('BLOOD SPACE uses a pinned and integrity-checked upstream asset set', () => {
  const manifest = JSON.parse(read('bloodchaos-ban/blastar-assets.json'));
  assert.equal(manifest.repository, 'dyoburon/blastar');
  assert.match(manifest.commit, /^[a-f0-9]{40}$/);
  assert.equal(manifest.license, 'MIT');
  assert.equal(manifest.files.length, 85);
  assert.ok(manifest.files.every(file => /^[a-f0-9]{40}$/.test(file.sha) && Number(file.size) > 0));
  assert.equal(new Set(manifest.files.map(file => file.target)).size, manifest.files.length);
  const gradle = read('bloodchaos-ban/app/build.gradle');
  assert.match(gradle, /downloadBlastarAssets/);
  assert.match(gradle, /MessageDigest\.getInstance\('SHA-1'\)/);
  assert.match(gradle, /from\(downloadBlastarAssets\)\s*\{\s*into 'blastar'/);
  assert.match(gradle, /BLOOD SPACE asset SHA-1 mismatch/);
});

test('native game stays isolated and is not an exported launcher activity', () => {
  const manifest = read('bloodchaos-ban/app/src/main/AndroidManifest.xml');
  assert.match(manifest, /com\.bloodchaos\.ban\.blastar\.MainActivity/);
  assert.match(manifest, /android:exported="false"[\s\S]*?android:screenOrientation="landscape"/);
  const game = read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/blastar/MainActivity.java');
  assert.match(game, /package com\.bloodchaos\.ban\.blastar;/);
  assert.match(game, /getAssets\(\)\.open\("blastar\/" \+ fname\)/);
  assert.match(game, /finishWithGameResult/);
  assert.doesNotMatch(game, /System\.exit\s*\(/);
  assert.doesNotMatch(game, /android\.support\.v7/);
  const play = read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/blastar/PlayScreen.java');
  assert.match(play, /act\.onLevelCompleted\(currentLevel, score, enemiesDestroyed, starsEarned\)/);
  assert.match(play, /new java\.io\.File\(act\.getFilesDir\(\), HIGHSCORE_FILE\)/);
});

test('Android bridge returns completed BLOOD SPACE sessions to the WebView', () => {
  const host = read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/MainActivity.java');
  assert.match(host, /startBlastarGame\(String sessionId\)/);
  assert.match(host, /BLASTAR_REQUEST/);
  assert.match(host, /BloodChaosBlastarResult/);
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  assert.match(html, /id="launchBlastar"/);
  assert.match(html, /id="blastarLaunchStatus"/);
  assert.match(html, /ДО 10 BC · ДНЕВНОЙ ЛИМИТ 25 BC/);
  assert.match(html, /ещё \+15 BC/);
  assert.match(html, /licenses\/blastar-MIT\.txt/);
  const app = read('bloodchaos-ban/app/src/main/assets/www/app.js');
  assert.match(app, /startArcadeServerSession\('blastar'\)/);
  assert.match(app, /finishArcadeServerSession\('blastar'\)/);
  assert.match(app, /window\.BloodChaosBlastarResult/);
});

test('BLOOD SPACE rewards use the existing server BCoin arcade contract', () => {
  const sql = read('bloodchaos-ban/supabase/migrations/20261222030000_blastar_bcoin_arcade_integration.sql');
  assert.match(sql, /'range'::text,'quiz'::text,'blastar'::text/);
  assert.match(sql, /v_game not in \('range','quiz','blastar'\)/);
  assert.match(sql, /when 'blastar' then 30/);
  assert.match(sql, /p_reward in \(5,7,10\)/);
  assert.match(sql, /when 'blastar' then 10/);
  assert.equal((sql.match(/\$function\$\s*;/g) || []).length, 3);
  assert.match(sql, /arcade-session:/);
  assert.match(sql, /mission:three-games:/);
  assert.match(sql, /25-v_account\.daily_earned/);
});
