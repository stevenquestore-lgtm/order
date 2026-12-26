const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

test('Android restores the v1.7.417 native WebView connectivity monitor', () => {
  const native = read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/MainActivity.java');
  assert.ok(native.includes('setBlockNetworkLoads(false)'));
  assert.ok(native.includes('setNetworkAvailable(true)'));
  assert.ok(native.includes('registerNetworkMonitor()'));
  assert.ok(native.includes('onBlockedStatusChanged'));
  assert.ok(native.includes('dispatchNativeNetworkStatus'));
  assert.ok(native.includes('currentNetworkStatus'));
  assert.ok(!native.includes('handler.proceed()'));
  assert.ok(!native.includes('ProxySelector.setDefault'));
  assert.ok(!native.includes('ALLOW_ALL_HOSTNAME_VERIFIER'));
});

test('Supabase, Hikari voice and music use the restored native network signal', () => {
  const online = read('bloodchaos-ban/app/src/main/assets/www/online.js');
  const voice = read('bloodchaos-ban/app/src/main/assets/www/hikari-voice.js');
  const music = read('bloodchaos-ban/app/src/main/assets/www/music-pack.js');
  assert.ok(online.includes('createBoundedSupabaseFetch'));
  assert.ok(online.includes('bc:native-network'));
  assert.ok(voice.includes('networkStatus'));
  assert.ok(voice.includes('bc:native-network'));
  assert.ok(music.includes('networkStatus'));
});

test('app retains ordinary Android system routing and strict TLS validation', () => {
  const manifest = read('bloodchaos-ban/app/src/main/AndroidManifest.xml');
  const vpn = read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/FilterVpnService.java');
  const native = read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/MainActivity.java');
  assert.ok(manifest.includes('android.permission.INTERNET'));
  assert.ok(manifest.includes('usesCleartextTraffic="false"'));
  assert.ok(!native.includes('handler.proceed()'));
  assert.ok(vpn.includes('addAllowedApplication("com.tanksblitz")'));
  assert.ok(!vpn.includes('addRoute("0.0.0.0", 0)'));
  assert.ok(!vpn.includes('addRoute("::", 0)'));
});
