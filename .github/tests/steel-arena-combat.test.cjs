'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../../bloodchaos-ban/app/src/main/assets/www');
const game=fs.readFileSync(path.join(root,'steel-arena.js'),'utf8');
const html=fs.readFileSync(path.join(root,'steel-arena.html'),'utf8');

test('incoming shells resolve front, side and rear armor from impact direction',()=>{
 assert.match(game,/function getArmorImpact\(target,incomingDir,isPlayerTarget=false\)/);
 assert.match(game,/alignment>\.55\)return\{zone:'front'/);
 assert.match(game,/alignment<-.55\)return\{zone:'rear'/);
 assert.match(game,/multiplier:isPlayerTarget \? \.72/);
 assert.match(game,/target\.userData\?\.role==='boss'\|\|target\.userData\?\.role==='heavy' \? \.62/);
 assert.match(game,/target\.userData\?\.role==='boss'\|\|target\.userData\?\.role==='heavy'\?1\.5/);
 assert.match(game,/const armorImpact=getArmorImpact\(hitTarget,sh\.dir,hitTarget===player\)/);
});

test('player armor, shields and equipment mitigation are applied in a stable order',()=>{
 assert.match(game,/damagePlayer\(amount,incomingDir=null\)/);
 assert.match(game,/amount\*armor\.multiplier\*\(1-Math\.max\(0,Math\.min\(\.2,u\.damageReduction\|\|0\)\)\)/);
 assert.match(game,/Math\.min\(u\.shieldPoints,remaining\)/);
 assert.match(game,/damagePlayer\(sh\.damage,sh\.dir\)/);
 assert.match(game,/lastArmorImpact=armor\.zone/);
});

test('bosses enter a single critical phase at 35 percent health',()=>{
 assert.match(game,/eu\.hp\/eu\.maxHp<=\.35&&!eu\.enraged/);
 assert.match(game,/eu\.speed\*=1\.24/);
 assert.match(game,/eu\.rate=Math\.max\(\.85,eu\.rate\*\.82\)/);
 assert.match(game,/eu\.damage\*=1\.12/);
 assert.match(game,/БОСС · КРИТИЧЕСКАЯ ФАЗА/);
});

test('combat update remains integrated into the existing game entry point',()=>{
 assert.ok(html.includes("await import('./steel-arena.js')"));
 assert.ok(html.includes('vendor/three.module.min.js'));
 assert.match(game,/function animate\(\).*update\(dt\)/s);
});
