'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../../bloodchaos-ban/app/src/main/assets/www');
const html=fs.readFileSync(path.join(root,'steel-arena.html'),'utf8');
const hangar=fs.readFileSync(path.join(root,'steel-arena-hangar.js'),'utf8');
const arena=fs.readFileSync(path.join(root,'steel-arena.js'),'utf8');
const polish=fs.readFileSync(path.join(root,'steel-arena-polish.js'),'utf8');
const css=fs.readFileSync(path.join(root,'steel-arena-polish.css'),'utf8');

test('Steel Arena polish scripts load after the existing runtime without replacing it',()=>{
 assert.match(html,/steel-arena-polish\.css/);
 assert.match(html,/steel-arena-polish\.js/);
 assert.ok(html.indexOf('steel-arena-hangar.js')<html.indexOf('steel-arena-polish.js'));
 assert.match(html,/<small>01 — 06<\/small>/);
});

test('vehicle briefing uses effective persistent, module and equipment stats',()=>{
 assert.match(arena,/window\.BCSteelArenaStats=\(\)=>\(\{selectedClass,permanent:/);
 assert.match(hangar,/window\.BCSteelArenaStats\?\.\(\)/);
 for(const key of ['armor','engine','cannon','reload'])assert.ok(hangar.includes('permanent.'+key));
 assert.match(hangar,/bc-steel-modules-updated/);
 assert.match(hangar,/bc-steel-equipment-updated/);
 assert.match(hangar,/bc-steel-effective-stats-updated/);
});

test('operation briefing matches the actual selected mode, map and weather',()=>{
 for(const mode of ['survival','capture','defense'])assert.ok(polish.includes(mode+':{name:'));
 for(const map of ['depot:','canyon:','arctic:'])assert.ok(polish.includes(map));
 for(const weather of ['clear:','rain:','snow:','dust:'])assert.ok(polish.includes(weather));
 for(const detail of ['goal','support','enemy','win'])assert.ok(polish.includes('data-brief="'+detail+'"'));
 assert.match(polish,/aria-pressed/);
 assert.doesNotMatch(polish,/addEventListener\\('bc-steel-effective-stats-updated',syncStats/);
});

test('mobile layout keeps seven tabs readable and avoids three-column equipment cards',()=>{
 assert.match(css,/\.sa-hangar \.sa-tabs\{grid-template-columns:repeat\(4,minmax\(0,1fr\)\)!important/);
 assert.match(css,/\.steel-equipment-grid\{grid-template-columns:1fr/);
 assert.match(css,/\.sa-main\{padding-bottom:calc\(112px/);
 assert.match(css,/focus-visible/);
});

test('polish is presentation-only and does not add currency, modes, vehicles or storage mutations',()=>{
 assert.doesNotMatch(polish,/localStorage|sessionStorage|BloodChaosSteelAPI|BCoin|XP|purchase|buy_class/);
 assert.doesNotMatch(polish,/data-mode="(?!survival|capture|defense)[^"]+"/);
 assert.doesNotMatch(polish,/data-class="(?!medium|scout|heavy|assault|destroyer|artillery)[^"]+"/);
});
