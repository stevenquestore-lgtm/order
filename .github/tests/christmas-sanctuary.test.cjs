const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('Christmas Sanctuary passes saved ornaments from the app into the Godot scene', () => {
  const bridge = read('bloodchaos-ban/app/src/main/assets/www/tree-3d.js');
  const app = read('bloodchaos-ban/app/src/main/assets/www/app.js');
  const godot = read('godot/christmas-sanctuary/scripts/sanctuary.gd');
  assert.match(bridge, /bc_tree_garage/);
  assert.match(bridge, /garage\.equipped/);
  assert.match(bridge, /tree\.ornaments/);
  assert.match(bridge, /bc-tree-3d-change/);
  assert.match(app, /saved\.equipped=equipped/);
  assert.match(app, /localStorage\.getItem\('bc_tree_garage'\)/);
  assert.match(godot, /tree\.ornaments/);
  assert.match(godot, /_apply_ornaments/);
});

test('Christmas Sanctuary uses the optimized Godot tank trio and lightweight scene', () => {
  const bridge = read('bloodchaos-ban/app/src/main/assets/www/tree-3d.js');
  const godot = read('godot/christmas-sanctuary/scripts/sanctuary.gd');
  for (const name of ['СТАЛЬНОЙ ВОЛК', 'ЛЕДЯНОЙ КЛЫК', 'ПУСТЫННЫЙ ГРОМ']) assert.ok(godot.includes(name));
  assert.ok(godot.includes('snow_particles.amount = 48'));
  assert.match(godot, /MultiMeshInstance3D/);
  assert.match(godot, /key\.shadow_enabled = false/);
  assert.match(godot, /for wheel_index in range\(5\)/);
  assert.match(bridge, /godot-sanctuary\/index\.html/);
  assert.doesNotMatch(bridge, /THREE\.WebGLRenderer|powerPreference:\s*['"]high-performance/);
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
  assert.ok(scene.includes('ornaments.instance_count = 95'));
  assert.ok(scene.includes('garland.instance_count = 7 * 32'));
  assert.ok(scene.includes('snow_particles.amount = 48'));
  assert.match(scene, /key\.shadow_enabled = false/);
  assert.match(scene, /var tank_turrets: Array\[Node3D\]/);
  assert.ok(scene.includes('_add_multimesh(wheel_mesh, wheel_transforms, wheel_colors)'));
  assert.ok(!scene.includes('OmniLight3D.new()'));
  assert.ok(scene.includes('set_process(false)'));
  assert.ok(scene.includes('create_tween()'));
  assert.ok(scene.includes('load("res://scenes/tank_pick_area.tscn")'));
  const pickScene = read('godot/christmas-sanctuary/scenes/tank_pick_area.tscn');
  assert.match(pickScene, /CollisionShape3D/);
  assert.doesNotMatch(scene, /for child in get_children\(\)/);
  assert.match(scene, /_update_camera\(\)/);
  assert.match(project, /viewport_width=640/);
  assert.match(project, /viewport_height=1136/);
  assert.match(project, /renderer\/rendering_method\.mobile="gl_compatibility"/);
});
