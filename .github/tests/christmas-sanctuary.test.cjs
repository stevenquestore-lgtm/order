const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('Christmas Sanctuary restores saved ornaments into the 3D tree', () => {
  const tree = read('bloodchaos-ban/app/src/main/assets/www/tree-3d.js');
  const app = read('bloodchaos-ban/app/src/main/assets/www/app.js');
  assert.match(tree, /const equippedIds=\(\)=>\{const ids=saved\(\)\.equipped/);
  assert.match(tree, /filter\(id=>ornamentCatalogIds\.includes\(id\)\)/);
  assert.match(tree, /equippedIds\(\)\.forEach/);
  assert.match(app, /saved\.equipped=equipped/);
  assert.match(app, /localStorage\.getItem\('bc_tree_garage'\)/);
  for (const id of ['ruby','gold','ice','bell','candy','snow','sapphire','halo','comet','crown','lantern','snowglobe','sapphirestar','moon','rubyheart','icecrown','goldenbell','auroraring','crystalwing','bloodorb','frostfire','royalcrest','polarstar','bloodcrown']) {
    assert.ok(tree.includes("'" + id + "'"), '3D catalog contains ' + id);
  }
});

test('Christmas Sanctuary keeps the existing tank trio and upgrades tree detail', () => {
  const tree = read('bloodchaos-ban/app/src/main/assets/www/tree-3d.js');
  assert.match(tree, /СТАЛЬНОЙ ВОЛК/);
  assert.match(tree, /ЛЕДЯНОЙ КЛЫК/);
  assert.match(tree, /ПУСТЫННЫЙ ГРОМ/);
  assert.match(tree, /snowCount=mobileTree\?260:520/);
  assert.match(tree, /needleCount=mobileTree\?1900:2900/);
  assert.match(tree, /ExtrudeGeometry\(starShape/);
  assert.match(tree, /buildHolidayCharacters\(\);buildTanks\(\)/);
  assert.match(tree, /-1\.62,\.08,1\.32,-\.48/);
  assert.match(tree, /0,\.08,2\.32,0/);
  assert.match(tree, /1\.62,\.08,1\.32,\.48/);
  assert.match(tree, /sanctuaryRing/);
  assert.match(tree, /snowDeck/);
});

test('Christmas Sanctuary visual layer keeps the home tree and respects reduced motion', () => {
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  const css = read('bloodchaos-ban/app/src/main/assets/www/blood-empire-world.css');
  assert.ok(html.includes('<section class="hero be-seasonal-home">'));
  assert.ok(html.includes('id="tree"'));
  assert.ok(html.includes('id="tree3dToggle"'));
  assert.match(css, /CHRISTMAS SANCTUARY 2\.0 · Phase 1/);
  assert.match(css, /beTreeStarPulse/);
  assert.match(css, /prefers-reduced-motion:reduce/);
});


test('Godot sanctuary batches repeated decorations and keeps mobile rendering lightweight', () => {
  const scene = read('godot/christmas-sanctuary/scripts/sanctuary.gd');
  const project = read('godot/christmas-sanctuary/project.godot');
  assert.match(scene, /MultiMeshInstance3D/);
  assert.match(scene, /ornaments\.instance_count = 95/);
  assert.match(scene, /beads\.instance_count = count/);
  assert.match(scene, /particles\.amount = 96/);
  assert.match(scene, /key\.shadow_enabled = false/);
  assert.match(scene, /var tank_turrets: Array\[Node3D\]/);
  assert.doesNotMatch(scene, /for child in get_children\(\)/);
  assert.match(scene, /_update_camera\(\)/);
  assert.match(project, /viewport_width=720/);
  assert.match(project, /viewport_height=1280/);
  assert.match(project, /renderer\/rendering_method\.mobile="gl_compatibility"/);
});
