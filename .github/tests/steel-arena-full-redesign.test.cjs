'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../../bloodchaos-ban/app/src/main/assets/www');
const hangar=fs.readFileSync(path.join(root,'steel-arena-hangar.js'),'utf8');
const css=fs.readFileSync(path.join(root,'steel-arena-polish.css'),'utf8');
const game=fs.readFileSync(path.join(root,'steel-arena.js'),'utf8');

test('Steel Arena hangar uses the full-screen 3D stage instead of a minimized picture-in-picture window',()=>{
 assert.ok(css.includes('#gameRoot.sa-hangar-open #gameViewport{'));
 assert.ok(css.includes('grid-template-rows:auto minmax(0,1fr) auto'));
 assert.ok(css.includes('.sa-hangar[hidden]{display:none!important}'));
 assert.ok(!hangar.includes('saHangarRestore'));
 assert.ok(!hangar.includes('data-sa-minimize'));
 assert.ok(!hangar.includes('sa-minimize'));
});

test('hangar has responsive command navigation, vehicle stats, and a clear deploy action',()=>{
 for(const tab of ['garage','upgrades','modules','equipment','progression','appearance','mission'])assert.ok(hangar.includes('data-sa-tab="'+tab+'"'));
 for(const id of ['saVehicleName','saStatHp','saStatSpeed','saStatDamage','saStatReload','saActionSlot'])assert.ok(hangar.includes(id));
 assert.ok(css.includes('@media(max-width:680px)'));
 assert.ok(css.includes('@media(orientation:landscape) and (max-height:520px)'));
 assert.ok(css.includes('overscroll-behavior:contain'));
});

test('renderer lowers mobile pixel ratio, caps menu rendering, and pauses while the app is backgrounded',()=>{
 assert.ok(game.includes('renderer.setPixelRatio(Math.min(devicePixelRatio||1,lowPower?1:1.35))'));
 assert.ok(game.includes("frameLimit=state==='menu'?33:(matchMedia('(pointer:coarse)').matches?20:0)"));
 assert.ok(game.includes('if(document.hidden){raf=0;return}'));
 assert.ok(game.includes('if(document.hidden){if(raf)cancelAnimationFrame(raf);raf=0;fireHeld=false;keys={}}'));
});

test('combat HUD keeps the radar visible and separates fire, dodge, movement and class ability controls on touch screens',()=>{
 for(const token of ['.radar-panel{display:block!important','.class-ability-button{position:absolute!important;right:94px!important','.fire-button{position:absolute!important;right:12px!important','.dodge-button{position:absolute!important;right:17px!important','.mobile-controls{left:10px!important'])assert.ok(css.includes(token));
 assert.ok(css.includes('.hud-stat:not(.objective-stat):not(.armor-stat):not(.wave-progress-stat)'));
});
