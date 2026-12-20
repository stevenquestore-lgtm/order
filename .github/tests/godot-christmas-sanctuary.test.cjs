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
