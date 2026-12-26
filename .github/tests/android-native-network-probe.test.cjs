const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

test('Android restores the v1.7.417 native WebView connectivity monitor', () => {
  const native = read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/MainActivity.java');
  assert.match(native, /setBlockNetworkLoads\\(false\\)/);
  assert.match(native, /setNetworkAvailable\\(true\\)/);
  assert.match(native, /registerNetworkMonitor\\(\\)/);
  assert.match(native, /onBlockedStatusChanged/);
  assert.match(native, /dispatchNativeNetworkStatus/);
  assert.match(native, /currentNetworkStatus/);
  assert.doesNotMatch(native, /handler\\.proceed\\(\\)/);
  assert.doesNotMatch(native, /ProxySelector\\.setDefault|ALLOW_ALL_HOSTNAME_VERIFIER/);
});

test('Supabase, Hikari voice and music use the restored native network signal', () => {
  const online = read('bloodchaos-ban/app/src/main/assets/www/online.js');
  const voice = read('bloodchaos-ban/app/src/main/assets/www/hikari-voice.js');
  const music = read('bloodchaos-ban/app/src/main/assets/www/music-pack.js');
  assert.match(online, /createBoundedSupabaseFetch/);
  assert.match(online, /bc:native-network/);
  assert.match(voice, /native\\.networkStatus/);
  assert.match(voice, /bc:native-network/);
  assert.match(music, /native\\.networkStatus/);
});

test('app retains ordinary Android system routing and strict TLS validation', () => {
  const manifest = read('bloodchaos-ban/app/src/main/AndroidManifest.xml');
  const vpn = read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/FilterVpnService.java');
  const native = read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/MainActivity.java');
  assert.match(manifest, /android\\.permission\\.INTERNET/);
  assert.match(manifest, /usesCleartextTraffic="false"/);
  assert.doesNotMatch(native, /handler\\.proceed\\(\\)/);
  assert.match(vpn, /addAllowedApplication\\("com\\.tanksblitz"\\)/);
  assert.doesNotMatch(vpn, /addRoute\\("(0\\.0\\.0\\.0|::)"\\s*,\\s*0\\)/);
});
