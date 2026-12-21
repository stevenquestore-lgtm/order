'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const www = path.join(root, 'bloodchaos-ban/app/src/main/assets/www');
const read = file => fs.readFileSync(path.join(www, file), 'utf8');

function importMap(html) {
  const marker = '<script type="importmap">';
  const start = html.indexOf(marker);
  assert.notEqual(start, -1, 'Hikari must have an import map');
  const end = html.indexOf('</script>', start + marker.length);
  assert.notEqual(end, -1, 'Hikari import map script must close');
  return JSON.parse(html.slice(start + marker.length, end)).imports;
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
  const vrmLicense = read('vendor/THREE-VRM-LICENSE.txt');
  assert.ok(vrmLicense.includes('Copyright (c) 2019-2026 pixiv Inc.'));
  assert.ok(vrmLicense.includes('MIT License'));
  assert.match(gradle, /versionCode\s+[1-9]\d*/);
  assert.match(gradle, /versionName\s+'\d+\.\d+\.\d+'/);
  assert.equal(plugin.version, '2.1.2');
  assert.equal(plugin.path, 'vendor/three-vrm.bundle.js');
  assert.equal(plugin.verified, true);
  assert.ok(plugin.source.includes('@pixiv/three-vrm@2.1.2'));
  assert.ok(gradle.includes('@pixiv/three-vrm@2.1.2/lib/three-vrm.module.min.js'));
  assert.ok(gradle.includes('VRMLoaderPlugin'));
  assert.ok(gradle.includes('HIKARI 3D SHA-256 '));
  for (const key of ['gltfLoader','bufferGeometryUtils','pixivThreeVrm']) {
    assert.match(manifest.runtime[key].sha256, /^[a-f0-9]{64}$/);
    assert.ok(gradle.includes(manifest.runtime[key].sha256), key + ' SHA-256 must be pinned in Gradle');
  }
  assert.equal(manifest.policy.defaultVrmEnabledOnlyAfterAllRuntimeEntriesVerified, true);
  assert.equal(manifest.defaultModel.enabledByDefault, true);
  assert.ok(gradle.includes("exclude 'www/vendor/three-addons/**'"));
  assert.ok(gradle.includes("exclude 'www/vendor/three-vrm.bundle.js'"));
  assert.ok(runtime.includes("import('@pixiv/three-vrm')"));
  assert.ok(runtime.includes("./hikari/hikari-default.vrm"));
  const model = manifest.defaultModel;
  assert.equal(model.name, 'Vita');
  assert.equal(model.license, 'CC0');
  assert.equal(model.bytes, 14359044);
  assert.equal(model.gitBlobSha1, '1d0e68333e7cee8f3df13b036aa55dc00a63282a');
  assert.ok(gradle.includes(model.sourceCommit));
  assert.ok(gradle.includes(model.gitBlobSha1));
  assert.ok(gradle.includes("from(downloadHikariDefaultModel) { into 'www/hikari' }"));
  assert.ok(gradle.includes("modelFile.length() != expectedSize"));
  assert.ok(gradle.includes("meta.licenseName != 'CC0'"));
  assert.equal(manifest.policy.runtimeLoadsOnlyPackagedLocalFiles, true);
  assert.equal(manifest.policy.networkCdnRequired, false,
    'installed app must load the packaged local module rather than a runtime CDN');
  assert.equal(manifest.policy.defaultPortraitFallbackRequired, true);
  assert.ok(runtime.includes('catch (error)'));
  assert.ok(runtime.includes('function createIceAccessories()'));
  assert.ok(runtime.includes('function createIceWardrobe()'));
  assert.ok(runtime.includes('new THREE.CylinderGeometry(shape.top,shape.bottom,shape.height'));
  for (const style of ['standard','carbon','frost','inferno','royal']) assert.ok(runtime.includes(style+':{'), style + ' 3D mantle style must exist');
  assert.ok(runtime.includes('if (!loadedCustomModel) createIceWardrobe()'));
  assert.ok(runtime.includes('new THREE.OctahedronGeometry'));
  assert.ok(runtime.includes('function createSnowField()'));
  assert.ok(runtime.includes('new THREE.Points(snowGeometry,material)'));
  assert.ok(runtime.includes("glasses:'earrings'"));
  assert.ok(runtime.includes("santa:'wings'"));
  const app = read('app.js');
  const html = read('index.html');
  assert.ok(html.includes('id="hikariSavedLooks"'));
  assert.ok(app.includes("HIKARI_LOOKS_KEY='bc_hikari_saved_looks_v1'"));
  assert.ok(app.includes('chooseSkin(look.skin,{silent:true})'));
  assert.ok(app.includes('chooseAccessory(look.accessory,{silent:true})'));
});
