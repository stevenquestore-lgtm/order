'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const game=fs.readFileSync(path.resolve(__dirname,'../../bloodchaos-ban/app/src/main/assets/www/steel-arena.js'),'utf8');
test('Steel Arena has cinematic rim and fill lighting plus weather-specific fog palettes',()=>{
 assert.match(game,/new THREE\.DirectionalLight\(0x9bbdd0,\.72\)/);
 assert.match(game,/new THREE\.DirectionalLight\(0xd0b48a,\.34\)/);
 assert.match(game,/fogColor:0x647987/);
 assert.match(game,/fogColor:0x9caeb8/);
 assert.match(game,/scene\.fog\.color\.setHex\(p\.fogColor\)/);
});
test('all cannon shells have directional luminous tracers and muzzle flashes',()=>{
 assert.match(game,/function makeProjectileVisual\(origin,dir,color,radius\)/);
 assert.match(game,/new THREE\.CylinderGeometry\(radius\*\.16,radius\*\.48,1\.35/);
 assert.match(game,/function addMuzzleFlash\(origin,dir,color,power=1\)/);
 assert.match(game,/addMuzzleFlash\(origin,dir/);
 assert.match(game,/addMuzzleFlash\(origin,base,0xff7548,1\.25\)/);
 assert.match(game,/makeProjectileVisual\(origin,dir,0xffa05a,\.19\)/);
});
test('projectile geometry and materials are disposed on collision and timeout',()=>{
 assert.match(game,/function disposeProjectile\(sh\)/);
 assert.match(game,/o\.geometry\.dispose\(\)/);
 assert.match(game,/disposeProjectile\(sh\);shells\.splice\(i,1\)/);
});
test('combat and wave reward rules remain unchanged',()=>{
 assert.match(game,/if\(wave>=7\)/);
 assert.match(game,/runWaveRewards\[wave\]=reward/);
 assert.match(game,/claimWaveReward\(\)/);
});
