'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const www = path.join(root, 'bloodchaos-ban/app/src/main/assets/www');
const read = file => fs.readFileSync(path.join(www, file), 'utf8');

function importMap(html) {
  const match = html.match(/<script type="importmap">([\\s\\S]*?)<\\/script>/i);
  assert.ok(match, 'Hikari must have an import map');
  return JSON.parse(match[1]).imports;
}

test('Hikari Three.js r160 local loader dependencies are packaged and version-aligned', () => {
  const imports = importMap(read('index.html'));
  const manifest = JSON.parse(read('vendor/hikari-vrm-dependencies.json'));
  const threeSource = read('vendor/three.module.min.js');
  assert.equal(manifest.runtime.three.version, '0.160.0');
  assert.match(threeSource.slice(0, 1000), /const t="160"/);
  assert.equal(imports.three, './vendor/three.module.min.js');
  assert.equal(imports['three/addons/'], './vendor/three-addons/');
  assert.equal(imports['@pixiv/three-vrm'], './vendor/three-vrm.bundle.js');
  for (const key of ['gltfLoader', 'bufferGeometryUtils']) {
    const item = manifest.runtime[key];
    assert.equal(item.version, manifest.runtime.three.version, key + ' must match the vendored Three.js revision');
    assert.equal(item.verified, true, key + ' must be verified before use');
    assert.ok(fs.existsSync(path.join(www, item.path)), item.path + ' must be tracked locally');
  }
  assert.match(read(manifest.runtime.gltfLoader.path), /from 'three'/);
  assert.match(read(manifest.runtime.bufferGeometryUtils.path), /from 'three'/);
});

test('Official Pixiv VRM module is pinned and packaged locally during Android build', () => {
  const manifest = JSON.parse(read('vendor/hikari-vrm-dependencies.json'));
  const plugin = manifest.runtime.pixivThreeVrm;
  const gradle = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/build.gradle'), 'utf8');
  const runtime = read('hikari-vrm.js');
  assert.equal(plugin.version, '2.1.2');
  assert.equal(plugin.path, 'vendor/three-vrm.bundle.js');
  assert.equal(plugin.verified, true);
  assert.match(plugin.source, /@pixiv\\/three-vrm@2\\.1\\.2/);
  assert.match(gradle, /@pixiv\\/three-vrm@2\\.1\\.2\\/lib\\/three-vrm\\.module\\.min\\.js/);
  assert.match(gradle, /VRMLoaderPlugin/);
  assert.match(gradle, /exclude 'www\\/vendor\\/three-addons\\/\\*\\*'/);
  assert.match(gradle, /exclude 'www\\/vendor\\/three-vrm\\.bundle\\.js'/);
  assert.match(runtime, /import\\('@pixiv\\/three-vrm'\\)/);
  assert.equal(manifest.policy.runtimeLoadsOnlyPackagedLocalFiles, true);
  assert.equal(manifest.policy.networkCdnRequired, false,
    'installed app must load the packaged local module rather than a runtime CDN');
  assert.equal(manifest.policy.defaultPortraitFallbackRequired, true);
  assert.match(runtime, /catch \\(error\\)/);
});
