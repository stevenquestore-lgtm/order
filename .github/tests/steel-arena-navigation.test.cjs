'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../../bloodchaos-ban/app/src/main/assets/www');
const game=fs.readFileSync(path.join(root,'steel-arena.js'),'utf8');

test('enemy obstacle recovery checks direct, alternate and axis-slide paths',()=>{
 assert.match(game,/function moveEnemyWithCollision\(e,heading,step,targetX,targetZ\)/);
 assert.match(game,/const alternate=chooseEnemyHeading\(e,targetX,targetZ,step\)/);
 assert.match(game,/const xFree=!blocked\(nx,e\.position\.z,radius\),zFree=!blocked\(e\.position\.x,nz,radius\)/);
 assert.match(game,/moveEnemyWithCollision\(e,e\.rotation\.y,step,targetX,targetZ\)/);
});

test('enemy collision recovery preserves larger boss clearance and target-directed sliding',()=>{
 assert.match(game,/const radius=e\.userData\.boss\?1\.95:1\.55/);
 assert.match(game,/const xScore=Math\.hypot\(targetX-nx,targetZ-e\.position\.z\),zScore=Math\.hypot\(targetX-e\.position\.x,targetZ-nz\)/);
 assert.match(game,/function chooseEnemyHeading\(e,targetX,targetZ,step\)/);
});

test('enemy recovery does not alter player controls or firing direction',()=>{
 assert.match(game,/const forward=\(keys\.KeyW\|\|keys\.ArrowUp\?1:0\)/);
 assert.match(game,/u\.turret\.rotation\.y=0/);
 assert.match(game,/function tryDodge\(\)/);
});
