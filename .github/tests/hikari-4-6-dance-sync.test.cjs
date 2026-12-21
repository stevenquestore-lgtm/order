'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const www = path.join(root, 'bloodchaos-ban/app/src/main/assets/www');
const app = fs.readFileSync(path.join(www, 'app.js'), 'utf8');
const vrm = fs.readFileSync(path.join(www, 'hikari-vrm.js'), 'utf8');
const gradle = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/build.gradle'), 'utf8');

function between(source,start,end){
  const from=source.indexOf(start),to=source.indexOf(end,from+start.length);
  assert.notEqual(from,-1,'start marker must exist');
  assert.notEqual(to,-1,'end marker must exist');
  return source.slice(from,to);
}

test('HIKARI dance music feeds live low-frequency transients into the VRM choreography',()=>{
  const music=between(app,'/* BLOODCHAOS MUSIC · shuffled offline mix','/* BLOOD PET REBORN */');
  assert.match(music,/function connectHikariDanceAnalyser\(player\)/);
  assert.match(music,/window\.AudioContext\|\|window\.webkitAudioContext/);
  assert.match(music,/context\.createMediaElementSource\(player\)/);
  assert.match(music,/context\.createAnalyser\(\)/);
  assert.match(music,/analyser\.getByteFrequencyData\(data\)/);
  assert.match(music,/raw>\.2&&raw>previous\*1\.35&&now-lastBeat>260/);
  assert.match(music,/window\.HikariVRM\?\.setDanceAudio\?\.\(smoothed,beat\)/);
  assert.match(music,/if\(!AudioContextClass\)return false/);
  assert.match(music,/player\.src=new URL\(track\.url,document\.baseURI\)\.href/);
});

test('Audio analysis resources are released with the dance and music fallback stays available',()=>{
  const music=between(app,'/* BLOODCHAOS MUSIC · shuffled offline mix','/* BLOOD PET REBORN */');
  assert.match(music,/cancelAnimationFrame\(hikariDanceFrame\)/);
  assert.match(music,/hikariDanceSource\?\.disconnect\(\)/);
  assert.match(music,/hikariDanceAnalyser\?\.disconnect\(\)/);
  assert.match(music,/context\.close\(\)\.catch/);
  assert.match(music,/window\.HikariVRM\?\.setDanceAudio\?\.\(0,0\)/);
  assert.match(music,/if\(document\.hidden\)\{window\.HikariVRM\?\.stopDance\?\.\(\);stopHikariDanceMusic\(true\)\}/);
  assert.match(vrm,/setDanceAudio\(\) \{ return 0; \}/);
});

test('VRM audio response is bounded, adds beat accents, and resets on Stop',()=>{
  assert.match(vrm,/setDanceAudio\(level=0,beat=0\)/);
  assert.match(vrm,/danceAudioLevel=clamp\(Number\(level\)\|\|0,0,1\)/);
  assert.match(vrm,/danceBeatUntil=performance\.now\(\)\+240/);
  assert.match(vrm,/const beatPulse = now < danceBeatUntil \? danceBeatPulse : 0/);
  assert.match(vrm,/danceAudioLevel \* \.18/);
  assert.match(vrm,/danceAudioLevel=0;danceBeatPulse=0;danceBeatUntil=0/);
  assert.match(vrm,/danceName=style;\s*danceAudioLevel=0;danceBeatPulse=0;danceBeatUntil=0/);
});

test('HIKARI 4.6 advances the Android candidate version only',()=>{
  assert.match(gradle, /versionCode\\s+[1-9]\\d*/);
  assert.match(gradle, /versionName\\s+'\\d+\\.\\d+\\.\\d+'/);
});
