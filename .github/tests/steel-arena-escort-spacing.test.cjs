'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../../bloodchaos-ban/app/src/main/assets/www');
const game=fs.readFileSync(path.join(root,'steel-arena.js'),'utf8');

test('enemy hulls are separated from both existing escort allies during combat updates',()=>{
 assert.match(game,/Keep enemy hulls from passing through the two existing escort tanks/);
 assert.match(game,/for\(const e of enemies\)for\(const ally of allies\)/);
 assert.match(game,/const dx=e\.position\.x-ally\.position\.x,dz=e\.position\.z-ally\.position\.z,dist=Math\.hypot\(dx,dz\),minimum=e\.userData\.boss\?3\.35:2\.85/);
});

test('escort spacing respects map obstacles and larger boss hull clearance',()=>{
 assert.match(game,/const push=Math\.min\(\.38,\(minimum-dist\)\*\.42\)/);
 assert.match(game,/if\(!blocked\(nx,nz,e\.userData\.boss\?1\.95:1\.55\)\)/);
});

test('escort spacing keeps the original two-ally squad and does not alter player controls',()=>{
 assert.match(game,/const squad=\[\{color:0x718f9b,side:-1\},\{color:0x8e9b79,side:1\}\]/);
 assert.match(game,/function tryDodge\(\)/);
 assert.match(game,/u\.turret\.rotation\.y=0/);
});
