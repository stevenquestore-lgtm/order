'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../../bloodchaos-ban/app/src/main/assets/www');
const game=fs.readFileSync(path.join(root,'steel-arena.js'),'utf8');
const html=fs.readFileSync(path.join(root,'steel-arena.html'),'utf8');
const css=fs.readFileSync(path.join(root,'steel-arena.css'),'utf8');

test('all six tank classes have unique server-independent tactical abilities',()=>{
 for(const id of ['medium','scout','heavy','assault','destroyer','artillery'])assert.match(game,new RegExp(id+':\\{name:'));
 assert.match(game,/ПОЛЕВОЙ РЕМОНТ/);
 assert.match(game,/РАЗВЕДЫМПУЛЬС/);
 assert.match(game,/БРОНЕЩИТ/);
 assert.match(game,/ШТУРМОВОЙ РЕЖИМ/);
 assert.match(game,/БРОНЕБОЙНЫЙ РЕЖИМ/);
 assert.match(game,/БЫСТРЫЙ ЗАЛП/);
});

test('class abilities have a 24-second cooldown, expire their temporary bonuses and support touch plus keyboard',()=>{
 assert.match(game,/u\.abilityCooldown=24/);
 assert.match(game,/u\.abilityTime=Math\.max\(0,u\.abilityTime-dt\)/);
 assert.match(game,/u\.damageBonus=Math\.max\(0,\(u\.damageBonus\|\|0\)-\(u\.abilityDamageBonus\|\|0\)\)/);
 assert.match(game,/classAbilityButton/);
 assert.match(game,/e\.code==='KeyE'/);
 assert.match(html,/id="classAbilityButton"/);
 assert.match(html,/id="classAbilityHint"/);
 assert.match(css,/\.class-ability-button/);
});

test('signature ability is visible on each hangar class card',()=>{
 for(const text of ['ПОЛЕВОЙ РЕМОНТ','РАЗВЕДИМПУЛЬС','БРОНЕЩИТ','ШТУРМОВОЙ РЕЖИМ','БРОНЕБОЙНЫЙ РЕЖИМ','БЫСТРЫЙ ЗАЛП'])assert.ok(html.includes(text));
 assert.match(css,/\.tank-choice button>small\.tank-ability/);
});
