const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const base = path.join(root, 'godot/christmas-sanctuary');

test('Godot sanctuary is a standalone 4.3+ project and has a main scene', () => {
  const project = fs.readFileSync(path.join(base, 'project.godot'), 'utf8');
  const scene = fs.readFileSync(path.join(base, 'scenes/sanctuary.tscn'), 'utf8');
  assert.match(project, /config\/name="BLOOD EMPIRE/);
  assert.match(project, /config\/features=PackedStringArray\("4\.3"/);
  assert.match(project, /run\/main_scene="res:\/\/scenes\/sanctuary\.tscn"/);
  assert.match(scene, /res:\/\/scripts\/sanctuary\.gd/);
});

test('first scene preserves the tree, three named tanks, camera orbit and snow', () => {
  const script = fs.readFileSync(path.join(base, 'scripts/sanctuary.gd'), 'utf8');
  for (const name of ['СТАЛЬНОЙ ВОЛК', 'ЛЕДЯНОЙ КЛЫК', 'ПУСТЫННЫЙ ГРОМ']) assert.ok(script.includes(name));
  for (const feature of ['_build_tree()', '_build_tanks()', '_build_snow()', 'GPUParticles3D.new()', 'InputEventScreenDrag', 'InputEventMouseMotion', 'PhysicsRayQueryParameters3D']) assert.ok(script.includes(feature));
});

test('Godot prototype stays isolated from live app and persistent economy data', () => {
  const gradle = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/build.gradle'), 'utf8');
  assert.doesNotMatch(gradle, /godot|Godot/);
  const script = fs.readFileSync(path.join(base, 'scripts/sanctuary.gd'), 'utf8');
  assert.doesNotMatch(script, /Supabase|BCoin|PlayerPrefs|user:\/|FileAccess/);
});


test('the home-page 3D toggle uses the lazy Godot Web scene instead of the heavy Three.js renderer', () => {
  const bridge = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/src/main/assets/www/tree-3d.js'), 'utf8');
  const html = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/src/main/assets/www/index.html'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/src/main/assets/www/godot-sanctuary.css'), 'utf8');
  assert.match(bridge, /godot-sanctuary\/index\.html/);
  assert.doesNotMatch(bridge, /https?:\/\//);
  assert.match(bridge, /postMessage\(JSON\.stringify/);
  assert.match(bridge, /bc-tree-3d-change/);
  assert.match(bridge, /20000/);
  assert.match(bridge, /GODOT 3D НЕ ЗАГРУЗИЛАСЬ/);
  assert.doesNotMatch(bridge, /THREE\.WebGLRenderer|powerPreference:\s*['"]high-performance/);
  assert.match(html, /godot-sanctuary\.css/);
  assert.match(css, /\.godot-tree-frame/);
});

test('Godot web scene receives view, theme, ornament and pause commands without writing player data', () => {
  const script = fs.readFileSync(path.join(base, 'scripts/sanctuary.gd'), 'utf8');
  assert.match(script, /JavaScriptBridge\.create_callback/);
  assert.match(script, /tree\.theme/);
  assert.match(script, /tree\.ornaments/);
  assert.match(script, /tree\.pause/);
  assert.match(script, /_apply_ornaments/);
  assert.match(script, /MultiMeshInstance3D/);
});


test('Android WebView serves the Godot WebAssembly asset with its required MIME type', () => {
  const activity = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/MainActivity.java'), 'utf8');
  assert.match(activity, /endsWith\("\.wasm"\)/);
  assert.match(activity, /application\/wasm/);
  assert.match(activity, /assetLoader\.shouldInterceptRequest\(uri\)/);
});


test('Android assets contain a complete Godot Web export, not only the editor project', () => {
  const output = path.join(root, 'bloodchaos-ban/app/src/main/assets/www/godot-sanctuary');
  for (const file of ['index.html', 'index.js', 'index.wasm', 'index.pck']) {
    const target = path.join(output, file);
    assert.ok(fs.existsSync(target), 'missing Godot runtime asset ' + file);
    assert.ok(fs.statSync(target).size > 1024, 'Godot runtime asset is unexpectedly empty: ' + file);
  }
});


test('Godot mode preserves saved tree zoom, rotation, scene and auto-rotate state', () => {
  const bridge = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/src/main/assets/www/tree-3d.js'), 'utf8');
  const app = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/src/main/assets/www/app.js'), 'utf8');
  const godot = fs.readFileSync(path.join(root, 'godot/christmas-sanctuary/scripts/sanctuary.gd'), 'utf8');
  assert.match(bridge, /bc_tree_view_v1/);
  assert.match(bridge, /saveTreeView/);
  assert.match(bridge, /tree\.reset/);
  assert.match(bridge, /tree\.zoom/);
  assert.match(bridge, /tree\.auto/);
  assert.match(bridge, /tree\.view/);
  assert.match(godot, /"type": "tree\.view"/);
  assert.match(app, /bc-godot-tree-active/);
  assert.match(app, /bc-godot-tree-inactive/);
});
