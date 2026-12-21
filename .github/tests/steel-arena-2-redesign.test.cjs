'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../../bloodchaos-ban/app/src/main/assets/www');
const game=fs.readFileSync(path.join(root,'steel-arena.js'),'utf8');
const html=fs.readFileSync(path.join(root,'steel-arena.html'),'utf8');
const css=fs.readFileSync(path.join(root,'steel-arena.css'),'utf8');
const hangar=fs.readFileSync(path.join(root,'steel-arena-hangar.js'),'utf8');

test('battle exit returns to the Steel Arena hangar instead of closing the parent app',()=>{
 assert.match(html,/id="exitGame" class="hud-exit"[^>]*>\s*<span>←<\/span> В АНГАР/);
 assert.match(game,/function returnToHangar\(\)/);
 assert.match(game,/\$\('exitGame'\)\.addEventListener\('click',returnToHangar\)/);
 assert.match(game,/function closeGame\(\)\{try\{window\.parent\.postMessage\(\{type:'bc-steel-exit'\}/);
 assert.match(game,/\$\('backToMenu'\)\.addEventListener/);
});

test('hangar has a clear vehicle inspection stage and responsive information hierarchy',()=>{
 assert.match(hangar,/screen\.id='hangarScreen'/);
 assert.match(hangar,/data-sa-panel="garage"/);
 assert.match(hangar,/id="saVehicleSlot"/);
 assert.match(css,/STEEL ARENA 2\.0 — redesigned hangar and readable combat HUD/);
 assert.match(css,/\.sa-main\s*\{/);
 assert.match(css,/\.sa-content\{width:100%;max-width:440px/);
 assert.match(css,/\.sa-panel\s*\{/);
 assert.match(css,/@media\(max-width:680px\)/);
});

test('mobile battle HUD separates movement, turret aim, fire and dodge controls',()=>{
 for(const id of ['moveStick','aimStick','fireButton','dodgeButton'])assert.ok(html.includes('id="'+id+'"'),id);
 assert.match(html,/aria-label="Сенсорное управление"/);
 assert.match(css,/\.mobile-controls\{display:flex!important/);
 assert.match(css,/\.mobile-controls \.aim-stick-wrap\{margin-right:82px\}/);
 assert.match(css,/\.fire-button\{position:absolute;right:14px/);
 assert.match(css,/\.dodge-button\{position:absolute;right:21px/);
 assert.match(html,/id="combatHelp"/);
 assert.match(game,/combatHelpClose/);
});

test('enemy navigation probes safe forward routes and does not push tanks through solid map geometry',()=>{
 assert.match(game,/Math\.abs\(x\)>73-r\|\|Math\.abs\(z\)>49-r/);
 assert.match(game,/function chooseEnemyHeading\(e,targetX,targetZ,step\)/);
 assert.match(game,/chooseEnemyHeading\(e,targetX,targetZ,step\)/);
 assert.match(game,/function keepTanksApart\(\)[\s\S]*?if\(!blocked\(ex,ez,1\.55\)\)/);
 assert.match(game,/for\(const offset of \[\.55,-\.55,1\.05,-1\.05,1\.6,-1\.6,Math\.PI\]\)/);
});
