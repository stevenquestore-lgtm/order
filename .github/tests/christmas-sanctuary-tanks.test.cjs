const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('the original Three.js tree keeps its three tank models and direct fire interaction', () => {
  const bridge = read('bloodchaos-ban/app/src/main/assets/www/tree-3d.js');
  assert.match(bridge, /tankModels/);
  assert.match(bridge, /tankGroup/);
  assert.match(bridge, /fireTank/);
  assert.match(bridge, /tankId/);
  assert.match(bridge, /raycaster/);
  assert.match(bridge, /window\.BloodChaosCycleTreeLook/);
});

test('tree decorations and tank interaction stay in the original renderer, not a Godot bridge', () => {
  const bridge = read('bloodchaos-ban/app/src/main/assets/www/tree-3d.js');
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  assert.match(bridge, /ornamentGroup/);
  assert.match(bridge, /syncOrnaments/);
  assert.match(bridge, /bc_tree_garage/);
  assert.doesNotMatch(bridge, /godot-sanctuary|Godot|iframe/);
  assert.doesNotMatch(html, /godot-sanctuary|godot-sanctuary\.css/);
});

test('no Godot tank scene or WebAssembly runtime is packaged in the Android app', () => {
  const activity = read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/MainActivity.java');
  const gradle = read('bloodchaos-ban/app/build.gradle');
  assert.doesNotMatch(activity, /application\/wasm|\.wasm/);
  assert.doesNotMatch(gradle, /godot|Godot/);
  assert.equal(fs.existsSync(path.join(root,'bloodchaos-ban/app/src/main/assets/www/godot-sanctuary')), false);
});
