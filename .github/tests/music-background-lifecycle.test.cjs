'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('Leaving Tik Blood stops and releases only its own soundtrack and both video decoders', () => {
  const tik = read('bloodchaos-ban/app/src/main/assets/www/tik-blood.js');
  const cleanup = tik.slice(tik.indexOf('function deactivateFeed()'), tik.indexOf('window.BCTikBloodCleanup'));
  assert.match(cleanup, /clearMedia\(video\)/);
  assert.match(cleanup, /clearMedia\(standby\)/);
  assert.match(cleanup, /soundtrack\.pause\(\)/);
  assert.match(cleanup, /soundtrack\.currentTime\s*=\s*0/);
  assert.match(cleanup, /soundtrack\.removeAttribute\("src"\)/);
  assert.match(cleanup, /soundtrack\.load\(\)/);
  assert.match(tik, /window\.BCTikBloodCleanup\s*=\s*deactivateFeed/);
  assert.match(tik, /window\.addEventListener\("bc-view-changed"/);
});

test('BLOODCHAOS MUSIC records explicit play intent and automatically advances after a track ends', () => {
  const app = read('bloodchaos-ban/app/src/main/assets/www/app.js');
  assert.match(app, /let giftPlayback=false,musicPlaybackRequested=false/);
  assert.match(app, /window\.BloodChaosMusicBackgroundActive=\(\)=>musicPlaybackRequested/);
  assert.match(app, /function play\(\)\{\s*musicPlaybackRequested=true/);
  assert.match(app, /musicPlaybackRequested=false,audio\.pause\(\)/);
  assert.match(app, /audio\.addEventListener\('play',\(\)=>\{musicPlaybackRequested=true/);
  assert.match(app, /audio\.addEventListener\('ended',[\s\S]*?audio\.ended\)next\(\)/);
  assert.match(app, /trackLoadGeneration/);
  assert.match(app, /audio\.addEventListener\('canplay',start,\{once:true\}\)/);
  assert.match(app, /audio\.play\(\)\.then\(/);
});

test('Android pauses the WebView only after Tik Blood cleanup and preserves active music playback in background', () => {
  const java = read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/MainActivity.java');
  const pause = java.slice(java.indexOf('@Override protected void onPause()'), java.indexOf('@Override protected void onResume()'));
  assert.match(pause, /window\.BCTikBloodCleanup/);
  assert.match(pause, /window\.BloodChaosMusicBackgroundActive/);
  assert.match(pause, /value\s*->\s*\{/);
  assert.match(pause, /if\s*\(!keepMusicAlive && web != null\)/);
  assert.match(pause, /web\.onPause\(\)/);
  assert.match(pause, /web\.pauseTimers\(\)/);
  assert.ok(pause.indexOf('pauseMusicPackDownload(false)') < pause.indexOf('web.evaluateJavascript'));
  assert.ok(pause.indexOf('web.evaluateJavascript') < pause.indexOf('web.pauseTimers()'));
});


test('Tik Blood keeps the full music archive out of video playback and preserves explicit Music downloads', () => {
  const tik = read('bloodchaos-ban/app/src/main/assets/www/tik-blood.js');
  const cleanup = tik.slice(tik.indexOf('function deactivateFeed()'), tik.indexOf('window.BCTikBloodCleanup'));
  const resume = tik.slice(tik.indexOf('window.BCTikBloodResume'), tik.indexOf('window.addEventListener("online"'));
  const playerEvents = tik.slice(tik.indexOf('function attachMediaEvents'), tik.indexOf('const categoryButtons'));
  assert.doesNotMatch(tik, /BloodChaosMusicPack\?\.download\?\.\(['"]tikblood['"]\)/);
  assert.match(tik, /Do not compete with active video playback for bandwidth\./);
  assert.match(resume, /activateFeed\(\)/);
  assert.doesNotMatch(playerEvents, /downloadMusicPack|cancelDownload/);
  assert.match(cleanup, /BloodChaosMusicPack\?\.cancelDownload\?\.\("tikblood"\)/);
  assert.match(tik, /soundtrack\.loop = true/);
});

test('Returning to the app advances or resumes a BLOODCHAOS MUSIC track that ended while backgrounded', () => {
  const app = read('bloodchaos-ban/app/src/main/assets/www/app.js');
  const java = read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/MainActivity.java');
  assert.match(app, /window\.BloodChaosMusicOnForeground=\(\)=>/);
  assert.match(app, /if\(audio\.ended\)\{trackAdvancePending=false;next\(\)/);
  assert.match(java, /BloodChaosMusicOnForeground/);
});


test('Leaving Music or entering Tik Blood pauses the full archive and preserves resumable progress', () => {
  const java = read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/MainActivity.java');
  const manager = read('bloodchaos-ban/app/src/main/assets/www/music-pack.js');
  assert.match(java, /private void pauseMusicPackDownload\(boolean tikBloodOnly\)/);
  assert.match(java, /musicPackPauseRequested = true/);
  assert.match(java, /musicPackCancelRequested = true/);
  assert.match(java, /if \(musicPackPauseRequested\)[\s\S]*?preservePartialArchive = archive\.isFile\(\) && archive\.length\(\) > 0L/);
  assert.match(manager, /bc-view-will-change/);
  assert.match(manager, /detail\.from==='music'&&detail\.to!=='music'/);
  assert.match(manager, /detail\.to==='tikblood'/);
  assert.match(manager, /native\.pauseMusicPackDownload\(\)/);
  assert.doesNotMatch(manager, /if\(isTikBloodVisible\(\)&&!state\.installed&&!state\.downloading\)startDownload\('tikblood'\)/);
});

