'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const game=read('bloodchaos-ban/app/src/main/assets/www/steel-arena.js');
const html=read('bloodchaos-ban/app/src/main/assets/www/steel-arena.html');
test('Steel Arena uses cinematic color mapping without changing game rules',()=>{
 assert.match(game,/THREE\.ACESFilmicToneMapping/);
 assert.match(game,/toneMappingExposure=1\.12/);
 assert.match(game,/saturate\(1\.08\) contrast\(1\.035\)/);
 assert.match(html,/steel-arena\.js/);
 assert.match(game,/if\(wave>=7\)/);
 assert.match(game,/runWaveRewards\[wave\]=reward/);\n assert.match(game,/claimWaveReward\(\)/);
});
test('all three battle maps receive detailed procedural ground textures',()=>{
 assert.match(game,/function makeArenaGroundTexture\(mapName\)/);
 for(const map of ['depot','canyon','arctic'])assert.ok(game.includes(map+':'));
 assert.match(game,/new THREE\.CanvasTexture\(canvas\)/);
 assert.match(game,/texture\.anisotropy=Math\.min\(4/);
 assert.match(game,/arenaGroundTexture=makeArenaGroundTexture\(selectedMap\)/);
});
test('battlefield surface markings and weather-aware material details are added without touching reward APIs',()=>{
 assert.match(game,/function addBattlefieldSurfaceDetails\(parent,mapName\)/);
 assert.match(game,/addBattlefieldSurfaceDetails\(arenaGroup,selectedMap\)/);
 assert.match(game,/depthWrite:false/);
 assert.match(game,/function addSeasonalLandmarks/);
});
