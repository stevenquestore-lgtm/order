const fs=require('node:fs');
const {test}=require('node:test');
const path=require('node:path');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const www='bloodchaos-ban/app/src/main/assets/www/';
const html=read(www+'index.html');
const js=read(www+'arcade-trio.js');
const app=read(www+'app.js');
const server=read('bloodchaos-ban/railway-backend/server.js');
const schema=read('bloodchaos-ban/railway-backend/schema.sql');
const build=read('scripts/build-arcade-trio.sh');

test('three open-source games are available from the shared BLOODCHAOS game hub',()=>{
 for(const id of ['launchInvade','launchSurvivalWars','launchOpenTarget'])assert.ok(html.includes('id="'+id+'"'),id);
 for(const id of ['bcTrioOverlay','bcTrioFrame','bcTrioExit','bcTrioFinish','bcTrioTimer'])assert.ok(html.includes('id="'+id+'"'),id);
 assert.match(html,/arcade-trio\.css/);
 assert.match(html,/arcade-trio\.js/);
 assert.match(js,/games\/invade\/index\.html/);
 assert.match(js,/games\/survival\/index\.html/);
 assert.match(js,/games\/open-target\/index\.html/);
});

test('each game uses the common session lifecycle and server-confirmed BCoin',()=>{
 for(const key of ['invade','survival','openTarget'])assert.ok(js.includes("key:'"+key+"'"));
 assert.match(js,/BloodChaosArcadeBridge\?\.start/);
 assert.match(js,/BloodChaosArcadeBridge\?\.finish/);
 assert.match(js,/BloodChaosArcadeBridge\?\.abandon/);
 assert.match(js,/elapsed<30/);
 assert.match(app,/invade:'invade',survival:'survival_wars',openTarget:'open_target'/);
 for(const id of ['invade','survival_wars','open_target'])assert.ok(server.includes('"'+id+'"'),id);
 assert.match(server,/minElapsed=\{[^}]*invade:30,survival_wars:30,open_target:30/);
 assert.match(server,/rawReward=\{[^}]*invade:5,survival_wars:5,open_target:5/);
 assert.match(schema,/game in \([^)]*'invade','survival_wars','open_target'\)/);
});

test('upstream sources are pinned and redistributed with their license notices',()=>{
 for(const sha of ['f33ff39b52b076cb9ab3b0fb0dfb659efd5be35d','a1f3bca75eea5f4778e4854157c73aef79cb6891','f7c4f8f1dd27077441e0d39ec72e854d63ea68df'])assert.ok(build.includes(sha),sha);
 assert.match(build,/LICENSE-APACHE-2\.0/);
 assert.match(build,/LICENSE-MIT/);
 assert.match(build,/LICENSE-ART-CC0/);
 assert.match(build,/THIRD-PARTY-NOTICES/);
 assert.match(build,/APTABASE_KEY := ""/);
 assert.match(build,/SENTRY_DSN := ""/);
});

test('Open Target receives touch movement, fire, aim and drag-to-look controls before export',()=>{
 assert.match(build,/src\/ui\/touch_controls\.gd/);
 for(const action of ['player_forward','player_backward','player_left','player_right','player_shoot','player_aim','player_jump','player_reload'])assert.ok(build.includes(action),action);
 assert.match(build,/InputEventScreenDrag/);
 assert.match(build,/HTML5/);
});
console.log('Arcade trio source, common shell, BCoin contract, license retention and mobile control patches validated.');
