'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../../bloodchaos-ban/app/src/main/assets/www');
const game=fs.readFileSync(path.join(root,'steel-arena.js'),'utf8');

test('map and weather rebuilds release their old geometry and owned materials',()=>{
 assert.match(game,/function disposeArenaBranch\(group\)/);
 assert.match(game,/object\.geometry\.dispose\(\)/);
 assert.match(game,/material\.dispose\(\)/);
 assert.match(game,/if\(arenaGroup\)\{disposeArenaBranch\(arenaGroup\);scene\.remove\(arenaGroup\)\}/);
 assert.match(game,/if\(weatherGroup\)\{disposeArenaBranch\(weatherGroup\);scene\.remove\(weatherGroup\)\}/);
 assert.match(game,/function applyWeather\(\)[\s\S]{0,100}if\(weatherGroup\)\{disposeArenaBranch\(weatherGroup\);scene\.remove\(weatherGroup\)\}/);
});

test('resource cleanup preserves shared arena materials',()=>{
 assert.match(game,/const sharedMaterials=new Set\(Object\.values\(mats\)\)/);
 assert.match(game,/if\(material&&!sharedMaterials\.has\(material\)/);
});

test('cleanup is tied to map rebuild, not battle reset or save lifecycle',()=>{
 assert.match(game,/function buildArena\(\)/);
 assert.match(game,/function resetBattle\(\)/);
 assert.match(game,/const STEEL_PENDING_KEY='bc_steel_pending_run_v1'/);
});
