const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '../../bloodchaos-ban/app/src/main/assets/www');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');

test('ROB RUN is isolated and wired into the BLOODCHAOS arcade', () => {
  const html = read('index.html');
  const gameHtml = read('rob-run.html');
  const app = read('app.js');
  const js = read('rob-run.js');
  assert.match(html, /id="launchRobRun"/);
  assert.match(html, /id="robRunOverlay"/);
  assert.match(html, /id="robRunFrame"/);
  assert.match(gameHtml, /id="saveState"/);
  assert.match(gameHtml, /GLOBAL EVOLUTION 1\.1/);
  assert.match(html, /document\.addEventListener\('click',[\s\S]*?closest\('#launchRobRun'\)[\s\S]*?new URL\('\.\/rob-run\.html',window\.location\.href\)/);
  assert.match(app, /ROB RUN launch is delegated early from index\.html/);
  assert.match(js, /window\.location\.replace\(new URL\('index\.html',document\.baseURI\)\.href\)/);
  assert.match(js, /const SAVE_KEY='bloodchaos\.rob-run\.save\.v1'/);
  assert.match(js, /function saveRun\(\)/);
  assert.match(js, /visibilitychange/);
  assert.match(js, /storedRun\.x/);
});

test('Hikari routes dynamic BLOOD AI replies through the configured Speechify TTS voice without a reserve voice', () => {
  const voice = read('hikari-voice.js');
  const ai = read('hikari-ai.js');
  const tts = fs.readFileSync(path.join(__dirname, '../../bloodchaos-ban/railway-backend/server.js'), 'utf8');
  assert.match(voice, /bloodchaos-api-production\\.up\\.railway\\.app\\/api\\/hikari\\/tts/);
  assert.doesNotMatch(voice, /BC_SUPABASE_CONFIG|functions\\/v1\\/hikari-tts/);
  assert.match(voice, /speakDynamic/);
  assert.match(tts, /https:\/\/api\.speechify\.ai\/v1\/audio\/speech/);
  assert.match(tts, /SPEECHIFY_API_KEY/);
  assert.doesNotMatch(voice, /browserFallback|speechSynthesis|SpeechSynthesisUtterance/);
  assert.match(ai, /озвучивай тем же постоянным голосом Хикари/);
  assert.match(ai, /speakDynamic\(answer,bubble,emotion\)/);
});

test('ROB RUN loads the local Three.js module and exposes its core gameplay loop', () => {
  const html = read('rob-run.html');
  const js = read('rob-run.js');
  const css = read('rob-run.css');
  assert.match(html, /rob-run\.css/);
  assert.match(html, /type="module" src="rob-run\.js"/);
  assert.match(html, /type="importmap"/);
  assert.match(js, /GLTFLoader/);
  assert.match(js, /Soldier\.glb/);
  assert.match(js, /AnimationMixer/);
  assert.match(js, /from '\.\/vendor\/three\.module\.min\.js'/);
  for (const feature of ['makeCharacter', 'enterCar', 'leaveCar', 'setWanted', 'mission===1', 'mission===2', 'mission>=3', 'storyStage', 'evidencePickup', 'safehouseDrop', 'policeBackup', 'contractStage', 'contractTimer', 'upgradeEngine', 'upgradeArmor', 'engineLevel', 'armorLevel', 'requestAnimationFrame(frame)']) {
    assert.ok(js.includes(feature), 'Missing ROB RUN feature: ' + feature);
  }
  assert.match(html, /id="mobileTune"/);
  assert.match(css, /@media\(max-width:700px\)/);
  assert.ok(js.includes("https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js"));
});

test('ROB RUN global evolution fixes WASD, weapon orientation, and traffic hijacking', () => {
  const js = read('rob-run.js');
  assert.match(js, /keyLeft=!!\(keys\.KeyA\|\|keys\.ArrowLeft\),keyRight=!!\(keys\.KeyD\|\|keys\.ArrowRight\)/);
  assert.match(js, /strafe=\(keyRight\?1:0\)-\(keyLeft\?1:0\)/);
  assert.match(js, /deagle\.rotation\.set\(-\.04,Math\.PI,0\)/);
  assert.match(js, /model\.rotation\.y=Math\.PI/);
  assert.match(js, /npc\.add\(label\.sprite\)/);
  assert.match(js, /function enterCar\(\)[\s\S]*\.\.\.aiCars/);
  assert.match(js, /МАШИНА УГНАНА/);
  assert.match(js, /function setTrafficHeading/);
  assert.match(js, /showroom\[\(i\*5\+3\)%showroom\.length\]/);
});
test('ROB RUN expands the city and uses animated detailed NPCs with adaptive rendering', () => {
  const js = read('rob-run.js');
  assert.match(js, /box\(scene,720,\.4,720/);
  assert.match(js, /const cityGrid=innerWidth<700\?6:8/);
  assert.match(js, /SkeletonUtilsClone\(model\)/);
  assert.match(js, /new THREE\.AnimationMixer\(clone\)/);
  assert.match(js, /perfFrames>=120/);
  assert.match(js, /THREE\.MathUtils\.clamp\(player\.position\.x,-336,336\)/);
});

test('ROB RUN adds multi-store robberies, collectible valuables, resale and police reinforcements', () => {
 const js=read('rob-run.js');
 assert.match(js,/makeRobStore\('ROYAL JEWELS'/);
 assert.match(js,/makeRobStore\('TECH ZONE'/);
 assert.match(js,/makeRobStore\('ART VAULT'/);
 assert.match(js,/pawnMarker/);
 assert.match(js,/heistLootValue\+=loot\.userData\.value/);
 assert.match(js,/spawnPoliceWave\(8,1\)/);
 assert.match(js,/activeHeist&&policeWave===1\)\{spawnPoliceWave\(8,2\)/);
 assert.match(js,/activeHeist&&policeWave===2\)\{spawnPoliceWave\(10,3\)/);
 assert.match(js,/F · ПРОДАТЬ ЦЕННОСТИ/);
});
test('ROB RUN uses speed-dependent car steering and visible front wheel pivots', () => {
 const js=read('rob-run.js');
 assert.match(js,/g\.userData\.frontWheels=\[\]/);
 assert.match(js,/speedFactor=THREE\.MathUtils\.clamp\(Math\.abs\(vel\)\/7,0,1\)/);
 assert.match(js,/wheel\.rotation\.y=vehicle\.userData\.steerAngle/);
});


test('ROB RUN global loot update has correct strafe, five-shot NPCs, persistent inventory and new districts', () => {
  const js = read('rob-run.js');
  const html = read('rob-run.html');
  const css = read('rob-run.css');
  assert.match(js, /const rightDir=new THREE\.Vector3\(-Math\.cos\(yaw\),0,Math\.sin\(yaw\)\)/);
  assert.match(js, /hit\.userData\.hp=Math\.max\(0,\(hit\.userData\.hp\?\?100\)-20\)/);
  assert.match(js, /officer\.userData\.hp=100/);
  assert.match(js, /SAVE_KEY='bloodchaos\.rob-run\.save\.v1'/);
  assert.match(js, /lootInventory,collectedLoot:\[\.\.\.collectedLoot\]/);
  assert.match(js, /function renderInventory/);
  assert.match(js, /function sellLoot/);
  for (const district of ['INDUSTRIAL DOCKS', 'HILLSIDE BUNKER', 'NEON MARKET', 'ABANDONED MALL']) {
    assert.ok(js.includes(district), 'Missing district: ' + district);
  }
  assert.match(js, /makeLootCache\('docks'/);
  assert.match(js, /makeLootCache\('bunker'/);
  assert.match(js, /makeLootCache\('market'/);
  assert.match(js, /makeLootCache\('mall'/);
  assert.match(js, /ornamentColors=\[/);
  assert.match(js, /mapClock>=\.12/);
  assert.match(js, /renderer\.shadowMap\.enabled=innerWidth>900/);
  assert.match(html, /id="inventoryPanel"/);
  assert.match(html, /id="mobileInventory"/);
  assert.match(css, /\.rr-inventory\.show/);
});

test('ROB RUN safely relocates saved player and NPC spawn points outside buildings', () => {
  const js = read('rob-run.js');
  assert.match(js, /function findSafeSpawn\(x=0,z=12\)/);
  assert.match(js, /const spawn=findSafeSpawn\(THREE\.MathUtils\.clamp\(storedRun\.x/);
  assert.match(js, /const npcSpawn=findSafeSpawn\(/);
  assert.match(js, /blockedAt\(px,pz,\.95\)/);
});
test('ROB RUN performance profile disables expensive shadows and reduces scene workload', () => {
  const js = read('rob-run.js');
  assert.match(js, /antialias:false,powerPreference:'low-power'/);
  assert.match(js, /renderer\.shadowMap\.enabled=false/);
  assert.match(js, /sun\.castShadow=false/);
  assert.match(js, /const cityGrid=innerWidth<700\?4:6/);
  assert.match(js, /innerWidth<700\?10:16/);
  assert.match(js, /innerWidth<700\?8:12/);
  assert.match(js, /mapClock>=\.35/);
  assert.match(js, /distanceToSquared\(player\.position\)>140\*140/);
});
