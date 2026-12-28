'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const www='bloodchaos-ban/app/src/main/assets/www/';
const tik=read(www+'tik-blood.js');
const html=read(www+'index.html');
const music=read(www+'music-pack.js');
const java=read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/MainActivity.java');

test('Tik Blood stays a single mixed feed and streams video through the Railway proxy',()=>{
 assert.match(tik,/const FEED_URL = "https:\/\/bloodchaos-api-production\.up\.railway\.app\/api\/tik-blood\/feed"/);
 assert.match(tik,/let activeCategory = "all"/);
 assert.match(tik,/new URL\("\/api\/tik-blood\/video", new URL\(FEED_URL\)\.origin\)/);
 assert.match(tik,/proxy\.searchParams\.set\("url", parsed\.href\)/);
 assert.match(tik,/return proxy\.href/);
 assert.doesNotMatch(html,/tbGenre|tbTrackTitle|tbTrackName/);
});

test('Tik Blood cleanup and offline music archive have separate lifecycle ownership',()=>{
 assert.match(tik,/window\.BCTikBloodCleanup/);
 assert.match(tik,/clearMedia\(video\)/);
 assert.match(music,/bc-view-will-change/);
 assert.match(music,/detail\.to==='tikblood'/);
 assert.match(music,/pauseDownloadForNavigation\(\)/);
 assert.match(music,/startDownload\('manual'\)/);
 assert.doesNotMatch(music,/startDownload\('tikblood'\)/);
});

test('network restoration and archive update never auto-start a 431 MB download',()=>{
 const online=music.slice(music.indexOf("window.addEventListener('online'"),music.indexOf("window.addEventListener('bc:music-pack-updated'"));
 const updated=music.slice(music.indexOf("window.addEventListener('bc:music-pack-updated'"),music.indexOf("window.addEventListener('bc-view-will-change'"));
 assert.doesNotMatch(online,/startDownload/);
 assert.doesNotMatch(updated,/startDownload/);
 assert.match(music,/const button=\$\('bcMusicPackDownload'\);if\(button\)button\.addEventListener\('click',\(\)=>startDownload\('manual'\)\)/);
});

test('archive pauses before Android suspends WebView timers and preserves resumable partial bytes',()=>{
 const pause=java.slice(java.indexOf('@Override protected void onPause()'),java.indexOf('@Override protected void onResume()'));
 assert.ok(pause.indexOf('pauseMusicPackDownload(false)')>=0);
 assert.ok(pause.indexOf('pauseMusicPackDownload(false)')<pause.indexOf('web.evaluateJavascript'));
 assert.ok(pause.indexOf('web.evaluateJavascript')<pause.indexOf('web.pauseTimers()'));
 assert.match(java,/if \(musicPackPauseRequested\)[\s\S]*?preservePartialArchive = archive\.isFile\(\) && archive\.length\(\) > 0L/);
 assert.match(java,/setRequestProperty\("Range"/);
 assert.match(java,/MessageDigest\.getInstance\("SHA-256"\)/);
});
