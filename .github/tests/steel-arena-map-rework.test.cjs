'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../../bloodchaos-ban/app/src/main/assets/www');
const game=fs.readFileSync(path.join(root,'steel-arena.js'),'utf8');
const html=fs.readFileSync(path.join(root,'steel-arena.html'),'utf8');
const css=fs.readFileSync(path.join(root,'steel-arena.css'),'utf8');

test('existing three battlefields are expanded without replacing the saved map choices',()=>{
 assert.match(game,/depot:\{ground:[\s\S]*?\[-39,0,3,3,9\],\[39,0,3,3,9\]/);
 assert.match(game,/canyon:\{ground:[\s\S]*?\[-40,0,3,5,14\],\[40,0,3,5,14\]/);
 assert.match(game,/arctic:\{ground:[\s\S]*?\[-40,0,3,3\.5,13\],\[40,0,3,3\.5,13\]/);
 assert.match(game,/PlaneGeometry\(132,132\)/);
 assert.match(game,/GridHelper\(130,65/);
 assert.match(game,/Math\.abs\(x\)>59-r\|\|Math\.abs\(z\)>42-r/);
 assert.match(game,/x=side===0\?-48:side===1\?48/);
 assert.match(game,/z=side===2\?-37:side===3\?37/);
});

test('winter operation adds non-colliding seasonal landmarks and decorations to every existing map',()=>{
 assert.match(game,/function addSeasonalLandmarks\(parent,mapName\)/);
 assert.match(game,/function addHolidayDecorations\(parent\)/);
 assert.match(game,/addSeasonalLandmarks\(arenaGroup,selectedMap\)/);
 assert.match(game,/addHolidayDecorations\(arenaGroup\)/);
 assert.match(game,/treeSpots=\[\[-54,-27\],\[-54,0\],\[-54,27\]/);
 assert.match(game,/giftSpots=/);
 assert.match(game,/const snowman=new THREE\.Group\(\)/);
 assert.match(game,/selectedWeather='snow'/);
 assert.match(game,/positions\[i\*3\]=\(Math\.random\(\)-\.5\)\*110/);
 assert.equal((game.match(/obstacles\.push\(\{x,z,w,d\}\)/g)||[]).length,1,'seasonal props must not enter the collision obstacle registry');
});

test('menu clearly communicates the winter operation and keeps snow selected by default',()=>{
 assert.match(html,/НОВОГОДНЯЯ ОПЕРАЦИЯ/);
 assert.match(html,/РАСШИРЕННАЯ АРЕНА · СНЕГОПАД · ЁЛКИ И ОГНИ/);
 assert.match(html,/<button class="choice-chip selected" data-weather="snow">СНЕГ<\/button>/);
 assert.match(css,/\.season-brief/);
});
