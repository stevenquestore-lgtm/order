'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const game=read('bloodchaos-ban/app/src/main/assets/www/steel-arena.js');
test('player and enemy tanks receive continuous track belts, road-wheel hubs and armored side skirts',()=>{
 assert.match(game,/new THREE\.TorusGeometry\(1,\.105,8,40\)/);
 assert.match(game,/new THREE\.TorusGeometry\(1,\.035,6,40\)/);
 assert.match(game,/cylinder\(hull,\.135,\.135,\.08,steel/);
 assert.match(game,/const skirt=box\(hull,\.16,\.3,\.48,paint/);
 assert.match(game,/const exhaust=box\(hull,\.28,\.22,\.42,trim/);
});
test('turrets gain commander optics, mantlet reinforcement and visible identification lights',()=>{
 assert.match(game,/const mantlet=box\(turret,\.58,\.48,\.28,trim/);
 assert.match(game,/const optic=box\(turret,\.32,\.13,\.2,steel/);
 assert.match(game,/new THREE\.SphereGeometry\(\.085,10,8\)/);
 assert.match(game,/new THREE\.BoxGeometry\(\.13,\.09,\.08\)/);
});
test('combat destruction bursts use an expanding shockwave, sparks and dissipating smoke',()=>{
 assert.match(game,/function burst\(pos,color=0xe4b978,power=1\)/);
 assert.match(game,/new THREE\.TorusGeometry\(\.42,\.055,7,28\)/);
 assert.match(game,/smoke:!spark/);
 assert.match(game,/p\.mesh\.scale\.multiplyScalar\(1\+dt\*1\.8\)/);
 assert.match(game,/f\.ring\.scale\.multiplyScalar\(1\+dt\*2\.6\)/);
});
test('visual additions do not change wave limits or reward formulas',()=>{
 assert.match(game,/if\(wave>=7\)/);
 assert.match(game,/runWaveRewards\[wave\]=reward/);
 assert.match(game,/claimWaveReward\(\)/);
});
