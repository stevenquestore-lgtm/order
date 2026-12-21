const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const base = path.join(root, 'godot/christmas-sanctuary');

test('Godot sanctuary remains a standalone 4.3+ archive project with a main scene', () => {
  const project = fs.readFileSync(path.join(base, 'project.godot'), 'utf8');
  const scene = fs.readFileSync(path.join(base, 'scenes/sanctuary.tscn'), 'utf8');
  assert.match(project, /config\/name="BLOOD EMPIRE/);
  assert.match(project, /config\/features=PackedStringArray\("4\.3"/);
  assert.match(project, /run\/main_scene="res:\/\/scenes\/sanctuary\.tscn"/);
  assert.match(scene, /res:\/\/scripts\/sanctuary\.gd/);
});

test('the archived prototype retains its tree, three named tanks, camera orbit and snow', () => {
  const script = fs.readFileSync(path.join(base, 'scripts/sanctuary.gd'), 'utf8');
  for (const name of ['СТАЛЬНОЙ ВОЛК', 'ЛЕДЯНОЙ КЛЫК', 'ПУСТЫННЫЙ ГРОМ']) assert.ok(script.includes(name));
  for (const feature of ['_build_tree()', '_build_tanks()', '_build_snow()', 'GPUParticles3D.new()', 'InputEventScreenDrag', 'InputEventMouseMotion', 'PhysicsRayQueryParameters3D']) assert.ok(script.includes(feature));
});

test('the archived Godot prototype is isolated from the live app and player economy', () => {
  const gradle = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/build.gradle'), 'utf8');
  const script = fs.readFileSync(path.join(base, 'scripts/sanctuary.gd'), 'utf8');
  assert.doesNotMatch(gradle, /godot|Godot/);
  assert.doesNotMatch(script, /Supabase|BCoin|PlayerPrefs|user:\/|FileAccess/);
});

test('the live app uses the original Three.js tree and has no Godot runtime references', () => {
  const bridge = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/src/main/assets/www/tree-3d.js'), 'utf8');
  const html = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/src/main/assets/www/index.html'), 'utf8');
  const activity = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/MainActivity.java'), 'utf8');
  assert.match(bridge, /THREE\.WebGLRenderer/);
  assert.doesNotMatch(bridge, /godot-sanctuary|Godot|iframe/);
  assert.doesNotMatch(html, /godot-sanctuary|godot-sanctuary\.css/);
  assert.doesNotMatch(activity, /application\/wasm|\.wasm/);
});

test('Godot Web export files are not packaged into Android assets', () => {
  const output = path.join(root, 'bloodchaos-ban/app/src/main/assets/www/godot-sanctuary');
  assert.equal(fs.existsSync(output), false);
});

test('the live app does not dispatch Godot tree lifecycle events', () => {
  const app = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/src/main/assets/www/app.js'), 'utf8');
  assert.doesNotMatch(app, /bc-godot-tree-active|bc-godot-tree-inactive/);
});
