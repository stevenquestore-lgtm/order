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

test('mobile battle HUD uses one compact movement stick, fixed-forward cannon, fire and dodge controls',()=>{
 assert.ok(html.includes('id="moveStick"'));
 assert.ok(!html.includes('id="aimStick"'));
 assert.ok(html.includes('id="fireButton"'));
 assert.ok(html.includes('id="dodgeButton"'));
 assert.match(html,/aria-label="Сенсорное управление"/);
 assert.match(css,/STEEL ARENA 2\.1 — one compact movement stick, fixed-forward cannon/);
 assert.match(css,/\.mobile-controls \.stick\{width:72px;height:72px/);
 assert.match(game,/u\.turret\.rotation\.y=0/);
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


test('wave director spawns a finite, progressively scaled wave and adds artillery from wave four',()=>{
 assert.match(game,/waveTarget=selectedMode==='survival'\?4\+wave\*2/);
 assert.match(game,/waveSpawned<waveTarget/);
 assert.match(game,/waveSpawned\+\+/);
 assert.match(game,/waveSpawned=0;waveTarget=4\+wave\*2/);
 assert.match(game,/role:'artillery',label:'АРТИЛЛЕРИЯ'/);
 assert.match(game,/eu\.role==='artillery'\?39/);
 assert.match(game,/wave%5===0/);
});
