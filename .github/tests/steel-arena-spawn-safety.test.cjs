'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../../bloodchaos-ban/app/src/main/assets/www');
const game=fs.readFileSync(path.join(root,'steel-arena.js'),'utf8');

test('enemy spawn retries are tracked and unsafe random samples trigger a safe fallback',()=>{
 assert.match(game,/let x=0,z=0,foundSpawn=false/);
 assert.match(game,/if\(!blocked\(x,z,2\.2\)&&Math\.hypot\(x-player\.position\.x,z-player\.position\.z\)>22\)\{foundSpawn=true;break\}/);
 assert.match(game,/if\(!foundSpawn\)\{[\s\S]*const candidates=\[\]/);
});

test('fallback enemy spawn candidates stay inside arena bounds and outside obstacle collisions',()=>{
 assert.match(game,/candidates\.push\(\{x:-68,z:t\},\{x:68,z:t\},\{x:t\*1\.65,z:-44\},\{x:t\*1\.65,z:44\}\)/);
 assert.match(game,/const safe=candidates\.filter\(p=>!blocked\(p\.x,p\.z,2\.2\)&&Math\.hypot\(p\.x-player\.position\.x,p\.z-player\.position\.z\)>22\)/);
 assert.match(game,/if\(safe\.length\)\{x=safe\[0\]\.x;z=safe\[0\]\.z\}/);
});

test('spawn fallback preserves the existing enemy archetype and boss selection logic',()=>{
 assert.match(game,/const boss=wave%5===0&&bossSpawnedWave!==wave/);
 assert.match(game,/const archetypes=\[/);
 assert.match(game,/e\.userData\.hp=type\.hp/);
});
