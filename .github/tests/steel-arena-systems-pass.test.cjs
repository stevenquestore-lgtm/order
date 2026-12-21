'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../../bloodchaos-ban/app/src/main/assets/www');
const game=fs.readFileSync(path.join(root,'steel-arena.js'),'utf8');
const hangar=fs.readFileSync(path.join(root,'steel-arena-hangar.js'),'utf8');
const modules=fs.readFileSync(path.join(root,'steel-arena-modules.js'),'utf8');
const equipment=fs.readFileSync(path.join(root,'steel-arena-equipment.js'),'utf8');

test('hangar speed uses the same km/h conversion as the combat HUD',()=>{
 assert.match(game,/Math\.round\(Math\.abs\(u\.driveVelocity\)\*7\.2\)/);
 assert.match(hangar,/speedNode\.textContent=\(speed\*7\.2\)\.toFixed\(0\)/);
 assert.match(hangar,/saStatSpeed[\s\S]{0,80}КМ\/Ч/);
});

test('purchased turret and targeting stabilization bonuses affect recoil recovery',()=>{
 assert.match(game,/u\.recoil=Math\.max\(0,\(u\.recoil\|\|0\)-dt\*1\.9\*\(1\+THREE\.MathUtils\.clamp\(Number\(u\.aimBonus\)\|\|0,0,\.3\)\)\)/);
 for(const label of ['+4% скорость стабилизации орудия','+8% скорость стабилизации орудия','+12% скорость стабилизации орудия'])assert.ok(modules.includes(label));
 for(const label of ['+5% скорость стабилизации орудия','+2% стабилизация','+8% скорость стабилизации орудия'])assert.ok(equipment.includes(label));
});

test('stabilization bonuses remain bounded and cannot create negative recoil',()=>{
 assert.match(game,/THREE\.MathUtils\.clamp\(Number\(u\.aimBonus\)\|\|0,0,\.3\)/);
 assert.match(game,/u\.recoil=Math\.max\(0,/);
});
