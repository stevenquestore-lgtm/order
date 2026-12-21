'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../../bloodchaos-ban/app/src/main/assets/www');
const game=fs.readFileSync(path.join(root,'steel-arena.js'),'utf8');
const html=fs.readFileSync(path.join(root,'steel-arena.html'),'utf8');
const css=fs.readFileSync(path.join(root,'steel-arena.css'),'utf8');

test('one joystick controls hull movement and steering without any turret input surface',()=>{
 assert.match(html,/id="moveStick"/);
 assert.doesNotMatch(html,/aimStick|ПРАВЫЙ СТИК/);
 assert.match(game,/bindStick\('moveStick'/);
 assert.doesNotMatch(game,/aimInputX|bindStick\('aimStick'/);
 assert.match(game,/u\.turret\.rotation\.y=0/);
 assert.match(game,/u\.aimAngle=0/);
});

test('player cannon direction is locked to the hull and desktop mouse does not aim',()=>{
 assert.doesNotMatch(game,/requestPointerLock|player\.userData\.aimAngle=THREE\.MathUtils\.clamp/);
 assert.match(game,/e\.pointerType==='mouse'&&e\.button===0\)\{fireHeld=true/);
 assert.match(html,/ПУШКА ВСЕГДА СМОТРИТ ВПЕРЁД/);
});

test('waves spawn the complete server-verifiable target count before the intermission',()=>{
 assert.match(game,/waveTarget=selectedMode==='survival'\?4\+wave\*2/);
 assert.match(game,/waveSpawned<waveTarget/);
 assert.match(game,/waveSpawned\+\+/);
 assert.match(game,/waveSpawned=0;waveTarget=4\+wave\*2/);
 assert.match(game,/waveBreak<=0&&enemies\.length===0/);
 assert.match(game,/claimWaveReward\(\)/);
});

test('later waves add a ranged artillery role and bosses retain five-wave cadence',()=>{
 assert.match(game,/wave>=4&&roll<\.58\)type=\{role:'artillery'/);
 assert.match(game,/eu\.role==='artillery'\?39/);
 assert.match(game,/wave%5===0/);
 assert.match(game,/eliteUpgradePool/);
});

test('wave HUD reports kills inside the current wave and compact joystick sizing',()=>{
 assert.match(html,/id="waveKillsValue"/);
 assert.match(game,/waveKillsNode\.textContent/);
 assert.match(css,/STEEL ARENA 2\.1 — one compact movement stick, fixed-forward cannon/);
 assert.match(css,/\.mobile-controls \.stick\{width:72px;height:72px/);
 assert.match(css,/\.wave-progress-stat\{display:block!important\}/);
});
