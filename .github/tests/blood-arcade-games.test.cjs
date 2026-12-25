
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
 for(const id of ['bcArcadeOverlay','bcArcadeCanvas','bcArcadeExit','bcArcadeRetry'])assert.ok(html.includes('id="'+id+'"'),id);
 assert.ok(!html.includes('id="launchBrickBlast"'));
 assert.ok(!html.includes('id="launchSnappyFrog"'));
 assert.match(html,/arcade-games\.css/);assert.match(html,/arcade-games\.js/);
 assert.match(js,/class BrickBlast/);assert.match(js,/class SnappyFrog/);
 assert.match(js,/\$\('launchBrickBlast'\)\?\.addEventListener/);
 assert.match(js,/\$\('launchSnappyFrog'\)\?\.addEventListener/);
 assert.match(js,/BloodChaosArcadeBridge\?\.start\?\.\(key\)/);
 assert.match(js,/BloodChaosArcadeBridge\?\.finish\?\.\(gameKey\)/);
 assert.match(js,/30/);
 assert.match(css,/bc-arcade-overlay/);
});
test('new arcade modes keep the existing BCoin-only server wallet and no XP references',()=>{
 const app=read('bloodchaos-ban/app/src/main/assets/www/app.js');
 assert.match(app,/BloodChaosArcadeBridge/);
 assert.match(app,/brick:'brick_blast',frog:'snappy_frog'/);
 assert.match(app,/finishArcadeServerSession\(game\)/);
 assert.doesNotMatch(app,/arcadeGamesXP|arcade_xp/);
});

test('Brick Blast and Snappy Frog use distinct server game IDs in the one BCoin arcade economy',()=>{
 const app=read('bloodchaos-ban/app/src/main/assets/www/app.js');
 const migration=read('bloodchaos-ban/supabase/migrations/20261222120000_unified_bcoin_arcade_games.sql');
 assert.match(app,/brick:'brick_blast',frog:'snappy_frog'/);
 assert.match(app,/pending\.game!==game/);
 assert.match(app,/reward_bc/);
 assert.match(migration,/'brick_blast'::text,'snappy_frog'::text/);
 assert.match(migration,/when 'brick_blast' then 5 when 'snappy_frog' then 5/);
 assert.match(migration,/when 'brick_blast' then 30 when 'snappy_frog' then 30/);
 assert.match(migration,/25-v_account\.daily_earned/);
 assert.match(migration,/mission:three-games:/);
 assert.match(migration,/bc_coin_award_verified_game/);
});

test('Burp Seven has seven progressive tasks, synthesized level-scaled sounds and an isolated arcade session',()=>{
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 const js=read('bloodchaos-ban/app/src/main/assets/www/arcade-games.js');
 const app=read('bloodchaos-ban/app/src/main/assets/www/app.js');
 const migration=read('bloodchaos-ban/supabase/migrations/20261225170000_burp_seven_arcade.sql');
 assert.match(html,/id="launchBurpSeven"/);
 assert.match(html,/ОТРЫЖКА: СЕМЬ УРОВНЕЙ/);
 assert.match(js,/class BurpSeven/);
 assert.match(js,/this\.level>=7/);
 assert.match(js,/this\.burp\(this\.level\)/);
 assert.match(js,/\.12\+level\*\.045/);
 assert.match(js,/ЗАРЯДИ ФИНАЛЬНЫЙ ЗВУК/);
 assert.match(js,/canvas\.addEventListener\('pointerdown',this\.down\)/);
 assert.match(app,/burp:'burp_seven'/);
 assert.match(migration,/'burp_seven'/);
 assert.match(migration,/when 'burp_seven' then 5/);
 assert.match(migration,/when 'burp_seven' then 30/);
});
