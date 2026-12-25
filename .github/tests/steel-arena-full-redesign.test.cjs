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
 assert.match(css,/#gameRoot\\.sa-hangar-open #gameViewport\\{[\\s\\S]{0,180}inset:0!important/);
 assert.match(css,/grid-template-rows:auto minmax\\(0,1fr\\) auto/);\n assert.match(css,/\\.sa-hangar\\[hidden\\]\\{display:none!important\\}/);
 assert.doesNotMatch(hangar,/saHangarRestore|data-sa-minimize|sa-minimize/);
 assert.doesNotMatch(hangar,/restore\\.addEventListener/);
});

test('hangar has responsive command navigation, vehicle stats, and a clear deploy action',()=>{
 for(const tab of ['garage','upgrades','modules','equipment','progression','appearance','mission'])assert.ok(hangar.includes('data-sa-tab="'+tab+'"'));
 for(const id of ['saVehicleName','saStatHp','saStatSpeed','saStatDamage','saStatReload','saActionSlot'])assert.ok(hangar.includes(id));
 assert.match(css,/@media\\(max-width:680px\\)/);
 assert.match(css,/@media\\(orientation:landscape\\) and \\(max-height:520px\\)/);
 assert.match(css,/overscroll-behavior:contain/);
});

test('renderer lowers mobile pixel ratio, caps menu rendering, and pauses while the app is backgrounded',()=>{
 assert.match(game,/renderer\\.setPixelRatio\\(Math\\.min\\(devicePixelRatio\\|\\|1,lowPower\\?1:1\\.35\\)\\)/);
 assert.match(game,/frameLimit=state==='menu'\\?33:\\(matchMedia\\('\\(pointer:coarse\\)'\\)\\.matches\\?20:0\\)/);
 assert.match(game,/if\\(document\\.hidden\\)\\{raf=0;return\\}/);
 assert.match(game,/if\\(document\\.hidden\\)\\{if\\(raf\\)cancelAnimationFrame\\(raf\\);raf=0;fireHeld=false;keys=\\{\\}\\}/);
});
