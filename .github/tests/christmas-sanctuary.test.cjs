const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('the original Three.js tree keeps saved ornaments and local garage state', () => {
  const bridge = read('bloodchaos-ban/app/src/main/assets/www/tree-3d.js');
  const app = read('bloodchaos-ban/app/src/main/assets/www/app.js');
  assert.match(bridge, /bc_tree_garage/);
  assert.match(bridge, /syncOrnaments/);
  assert.match(bridge, /bc-tree-3d-change/);
  assert.match(bridge, /localStorage\.setItem\('bc_tree_garage'/);
  assert.match(app, /saved\.equipped=equipped/);
  assert.match(app, /localStorage\.getItem\('bc_tree_garage'\)/);
});

test('the stable Christmas tree uses the original Three.js scene and renderer', () => {
  const bridge = read('bloodchaos-ban/app/src/main/assets/www/tree-3d.js');
  assert.match(bridge, /THREE\.WebGLRenderer/);
  assert.match(bridge, /new THREE\.Scene/);
  assert.match(bridge, /ornamentGroup/);
  assert.match(bridge, /tankGroup/);
  assert.match(bridge, /raycaster/);
  assert.doesNotMatch(bridge, /godot-sanctuary|Godot|iframe/);
});

test('the original home layout keeps commander, Hikari and tree controls in order', () => {
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  const commander = html.indexOf('<div class="home-commander"');
  const hikari = html.indexOf('id="petHomeOpen"');
  const tree = html.indexOf('<section class="hero">');
  assert.ok(commander >= 0 && hikari > commander && tree > hikari);
  for (const id of ['tree','treeExperience','tree3dToggle','treeWorkshop','treePreviewApply','treeClearDecor']) {
    assert.ok(html.includes('id="' + id + '"'), id + ' remains available');
  }
});

test('Godot is not part of the live Android tree bundle', () => {
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  const bridge = read('bloodchaos-ban/app/src/main/assets/www/tree-3d.js');
  const gradle = read('bloodchaos-ban/app/build.gradle');
  assert.doesNotMatch(html, /godot-sanctuary|godot-sanctuary\.css/);
  assert.doesNotMatch(bridge, /godot-sanctuary|Godot|iframe/);
  assert.doesNotMatch(gradle, /godot|Godot/);
  assert.equal(fs.existsSync(path.join(root,'bloodchaos-ban/app/src/main/assets/www/godot-sanctuary')), false);
});
