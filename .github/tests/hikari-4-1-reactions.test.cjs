'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const www = path.join(root, 'bloodchaos-ban/app/src/main/assets/www');
const read = file => fs.readFileSync(path.join(www, file), 'utf8');

test('HIKARI 4.1 exposes expressive reactions and routes them through Hikari voice', () => {
 const html=read('index.html'), app=read('app.js'), vrm=read('hikari-vrm.js');
 for(const action of ['smile','curious','shy','heart','bow','laugh']) assert.match(html,new RegExp('data-hikari-reaction="'+action+'"'));
 assert.match(app,/hikariReactionStudio\?\.addEventListener/);
 assert.match(app,/speakHikariOwnVoice\(line\[1\]\)/);
 assert.match(vrm,/react\(action='smile'\)/);
 assert.match(vrm,/getMood\(\)/);
});

test('VRM mood state is bounded and returns to neutral without a background timer', () => {
 const vrm=read('hikari-vrm.js');
 assert.match(vrm,/activeMood = 'neutral', moodUntil = 0, nextIdleAt = 0/);
 assert.match(vrm,/clamp\(Number\(duration\) \|\| 3200, 500, 12000\)/);
 assert.match(vrm,/if \(moodUntil && now >= moodUntil\) \{ activeMood = 'neutral'; moodUntil = 0; \}/);
 assert.match(vrm,/const idleGestures = \['curious','glance','shy','smile'\]/);
 assert.match(vrm,/if \(!renderer \|\| !vrm \|\| !isStageVisible\(\)\) return/);
});

test('HIKARI 4.1 preserves cosmetics and advances Android candidate version', () => {
 const app=read('app.js'), gradle=fs.readFileSync(path.join(root,'bloodchaos-ban/app/build.gradle'),'utf8');
 const versionCode=gradle.match(/versionCode\\s+(\\d+)/);
 const versionName=gradle.match(/versionName\\s+'(\\d+\\.\\d+\\.\\d+)'/);
 assert.ok(versionCode && Number(versionCode[1]) >= 444, 'Android versionCode must be at least the current candidate baseline 444');
 assert.ok(versionName, 'Android versionName must use semantic major.minor.patch format');
 const actualVersion=versionName[1].split('.').map(Number);
 const minimumVersion=[1,7,328];
 const advancesBaseline=actualVersion.every((part,index)=>part===minimumVersion[index]) ||
   actualVersion.some((part,index)=>part>minimumVersion[index] && actualVersion.slice(0,index).every((prior,i)=>prior===minimumVersion[i]));
 assert.ok(advancesBaseline, 'Android versionName must be at least the current candidate baseline 1.7.328');
 assert.match(app,/const HIKARI_LOOKS_KEY='bc_hikari_saved_looks_v1'/);
 assert.match(app,/const petServerKeys=\['skin','accessory'\]/);
});
