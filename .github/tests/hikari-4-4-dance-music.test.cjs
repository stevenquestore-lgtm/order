'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const www = path.join(root, 'bloodchaos-ban/app/src/main/assets/www');
const app = fs.readFileSync(path.join(www, 'app.js'), 'utf8');
const gradle = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/build.gradle'), 'utf8');

function between(source, start, end) {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from + start.length);
  assert.notEqual(from, -1, 'start marker must exist');
  assert.notEqual(to, -1, 'end marker must exist');
  return source.slice(from, to);
}

test('HIKARI dance music uses the packaged offline library, not a separate picker or remote source', () => {
  const music = between(app, '/* BLOODCHAOS MUSIC · shuffled offline mix', '/* BLOOD PET REBORN */');
  assert.match(music, /music\/tracks\/manifest\.json/);
  assert.match(music, /files\.filter\(name=>typeof name==='string'&&\/\\.\(mp3\|m4a\)\$\/i\.test\(name\)\)/);
  assert.match(music, /tracks=audioFiles\.map\(\(name,index\)=>\(\{id:index\+1,name,url:window\.BloodChaosMusicPack\?window\.BloodChaosMusicPack\.trackUrl\(name\):'music\/tracks\/'\+encodeURIComponent\(name\)\}\)\)/);
  assert.match(music, /window\.BloodChaosHikariDanceMusic=/);
  assert.match(music, /const track=pickHikariDanceTrack\(\)/);
  assert.match(music, /player\.src=new URL\(track\.url,document\.baseURI\)\.href/);
  assert.doesNotMatch(music, /https?:\/\//);
  assert.doesNotMatch(music, /track\.name[^;]*(?:textContent|innerHTML)/);
});

test('Dance playback shuffles without immediate repeats and restores the previous Blood Music state', () => {
  const music = between(app, '/* BLOODCHAOS MUSIC · shuffled offline mix', '/* BLOOD PET REBORN */');
  assert.match(music, /hikariDanceBag=tracks\.map\(\(_,index\)=>index\)\.filter\(index=>tracks\[index\]\.name!==hikariDanceLastTrack\)/);
  assert.match(music, /hikariDancePrevious=\{src:audio\.src,time:audio\.currentTime\|\|0,wasPlaying:!audio\.paused\}/);
  assert.match(music, /audio\.pause\(\)/);
  assert.match(music, /audio\.play\(\)\.catch/);
  assert.match(music, /player\.loop=true/);
  assert.match(music, /player\.volume=\.68/);
  assert.match(music, /setTimeout\(\(\)=>stopHikariDanceMusic\(true\),ms\)/);
  assert.match(music, /stop\(\)\{stopHikariDanceMusic\(true\);return true\}/);
  assert.match(music, /stopHikariDanceMusic\(false,true\)/);
});

test('Starting or stopping a Hikari dance controls music automatically without a track-selection UI', () => {
  const dance = between(app, ' const hikariDanceStudio=$(', ' const hikariReactionStudio=$(');
  assert.match(dance, /window\.BloodChaosHikariDanceMusic\?\.start\?\.\(18000\)/);
  assert.match(dance, /window\.BloodChaosHikariDanceMusic\?\.stop\?\.\(\)/);
  assert.match(dance, /data-hikari-dance-stop/);
  assert.doesNotMatch(dance, /data-hikari-dance-track|data-dance-track-select|hikariDancePlaylist/);
});

test('HIKARI 4.4 advances the Android candidate version only', () => {
  assert.match(gradle, /versionCode\s+[1-9]\d*/);
  assert.match(gradle, /versionName\s+'\d+\.\d+\.\d+'/);
});
