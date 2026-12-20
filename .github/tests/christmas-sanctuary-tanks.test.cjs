const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('tank turrets rotate as independent assemblies and cannon follows turret aim', () => {
  const tree = read('bloodchaos-ban/app/src/main/assets/www/tree-3d.js');
  assert.match(tree, /root\.userData\.turret=turret/);
  assert.match(tree, /turret\.position\.set\(0,\.83,-\.02\)/);
  assert.match(tree, /new THREE\.Vector3\(0,\.31,1\.45\)/);
  assert.match(tree, /turretPart\(new THREE\.CylinderGeometry\(\.34,\.4/);
  assert.match(tree, /turretPart\(new THREE\.CylinderGeometry\(\.052,\.073,1\.02/);
  assert.match(tree, /tank\.userData\.turret\?\.rotation\.y/);
  assert.match(tree, /turret\.localToWorld\(muzzle\)/);
  assert.match(tree, /turret\.getWorldQuaternion/);
});

test('tank division exposes unit details and a direct fire control', () => {
  const tree = read('bloodchaos-ban/app/src/main/assets/www/tree-3d.js');
  const css = read('bloodchaos-ban/app/src/main/assets/www/blood-empire-world.css');
  assert.match(tree, /function ensureTankInspector\(/);
  assert.match(tree, /function selectTank\(/);
  assert.match(tree, /tankInspectorTitle\.textContent=profile\.name/);
  assert.match(tree, /tankFireButton\.addEventListener\('click'/);
  assert.match(tree, /selectTank\(tank\);fireTank\(tank\)/);
  assert.match(css, /\.tree-tank-inspector/);
  assert.match(css, /\.tree-tank-fire/);
});

test('tank tracks and hull animate with bounded lightweight motion', () => {
  const tree = read('bloodchaos-ban/app/src/main/assets/www/tree-3d.js');
  assert.match(tree, /root\.userData\.trackWheels=trackWheels/);
  assert.match(tree, /wheel\.rotation\.x\+=\.0035/);
  assert.match(tree, /Math\.sin\(time\*1\.7\+phase\)\*\.008/);
  assert.match(tree, /Math\.sin\(time\*\.42\+phase\)\*\.075/);
  for (const name of ['СТАЛЬНОЙ ВОЛК','ЛЕДЯНОЙ КЛЫК','ПУСТЫННЫЙ ГРОМ']) assert.ok(tree.includes(name));
});
