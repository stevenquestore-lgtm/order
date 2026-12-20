const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('Godot tank turrets remain independent and expose a working fire command', () => {
  const godot = read('godot/christmas-sanctuary/scripts/sanctuary.gd');
  assert.match(godot, /tank_turrets\.append\(turret\)/);
  assert.ok(godot.includes('tank_flashes: Array[MeshInstance3D]'));
  assert.ok(godot.includes('create_tween()'));
  assert.ok(godot.includes('tween_property(turret, "rotation:x"'));
  assert.ok(godot.includes('flash.visible = true'));
  assert.match(godot, /"tank\.fire"/);
  assert.match(godot, /func _fire_tank\(index: int\)/);
  assert.match(godot, /emission_enabled = true/);
  assert.match(godot, /"type": "tank\.fired"/);
});

test('tank division keeps the inspector and direct fire control in the parent app', () => {
  const bridge = read('bloodchaos-ban/app/src/main/assets/www/tree-3d.js');
  const css = read('bloodchaos-ban/app/src/main/assets/www/blood-empire-world.css');
  const godot = read('godot/christmas-sanctuary/scripts/sanctuary.gd');
  assert.match(bridge, /tree-tank-inspector/);
  assert.match(bridge, /tree-tank-fire/);
  assert.match(bridge, /tank\.selected/);
  assert.match(bridge, /tank\.fire/);
  assert.match(godot, /"type": "tank\.selected"/);
  assert.match(css, /\.tree-tank-inspector/);
  assert.match(css, /\.tree-tank-fire/);
});

test('Godot tank tracks and hull remain lightweight and all three named units are present', () => {
  const godot = read('godot/christmas-sanctuary/scripts/sanctuary.gd');
  for (const name of ['СТАЛЬНОЙ ВОЛК','ЛЕДЯНОЙ КЛЫК','ПУСТЫННЫЙ ГРОМ']) assert.ok(godot.includes(name));
  assert.match(godot, /for wheel_index in range\(5\)/);
  assert.match(godot, /tank_turrets: Array\[Node3D\]/);
  assert.match(godot, /MultiMeshInstance3D/);
  assert.doesNotMatch(godot, /for child in get_children\(\)/);
});
