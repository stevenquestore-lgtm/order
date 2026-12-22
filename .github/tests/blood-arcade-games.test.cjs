
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
test('Brick Blast and Snappy Frog are isolated offline arcade modes',()=>{
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 const js=read('bloodchaos-ban/app/src/main/assets/www/arcade-games.js');
 const css=read('bloodchaos-ban/app/src/main/assets/www/arcade-games.css');
 for(const id of ['launchBrickBlast','launchSnappyFrog','bcArcadeOverlay','bcArcadeCanvas','bcArcadeExit','bcArcadeRetry'])assert.ok(html.includes('id="'+id+'"'),id);
 assert.match(html,/arcade-games\.css/);assert.match(html,/arcade-games\.js/);
 assert.match(js,/class BrickBlast/);assert.match(js,/class SnappyFrog/);
 assert.match(js,/BloodChaosArcadeBridge\?\.start/);
 assert.match(js,/BloodChaosArcadeBridge\?\.finish/);
 assert.match(js,/30/);
 assert.match(css,/bc-arcade-overlay/);
});
test('new arcade modes keep the existing BCoin-only server wallet and no XP references',()=>{
 const app=read('bloodchaos-ban/app/src/main/assets/www/app.js');
 assert.match(app,/BloodChaosArcadeBridge/);
 assert.match(app,/startArcadeServerSession\('blastar'\)/);
 assert.match(app,/finishArcadeServerSession\('blastar'\)/);
 assert.doesNotMatch(app,/arcadeGamesXP|arcade_xp/);
});
