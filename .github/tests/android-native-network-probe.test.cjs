const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

test('Android does not override WebView network state or run native reachability probes', () => {
  const native = read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/MainActivity.java');
  assert.match(native, /setBlockNetworkLoads\(false\)/);
  assert.doesNotMatch(native, /setNetworkAvailable\(/);
  assert.doesNotMatch(native, /registerDefaultNetworkCallback|registerNetworkMonitor|dispatchNativeNetworkStatus/);
  assert.doesNotMatch(native, /runNetworkProbe|probeHttpsEndpoint|currentNetworkStatus|networkStatus\(\)/);
  assert.doesNotMatch(native, /reportWebViewNetworkFailure|BLOODCHAOS-NETWORK/);
  assert.doesNotMatch(native, /ProxySelector\.setDefault|new\s+TrustManager|ALLOW_ALL_HOSTNAME_VERIFIER/);
});

test('No early diagnostic bootstrap or app-level network reset UI is loaded', () => {
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  assert.doesNotMatch(html, /network-bootstrap\.js|refreshNetworkButton|ВОССТАНОВИТЬ СЕТЬ ПРИЛОЖЕНИЯ/);
  assert.match(html, /<script src="vendor\/supabase\.js"><\/script>/);
});

test('WebView TLS validation remains strict and the app stays outside Cluster Ban VPN routing', () => {
  const manifest = read('bloodchaos-ban/app/src/main/AndroidManifest.xml');
  const vpn = read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/FilterVpnService.java');
  const config = read('bloodchaos-ban/app/src/main/assets/www/supabase-config.js');
  const online = read('bloodchaos-ban/app/src/main/assets/www/online.js');
  const native = read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/MainActivity.java');
  assert.match(manifest, /android\.permission\.INTERNET/);
  assert.match(manifest, /android\.permission\.ACCESS_NETWORK_STATE/);
  assert.match(manifest, /usesCleartextTraffic="false"/);
  assert.doesNotMatch(manifest, /networkSecurityConfig/);
  assert.match(native, /handler\.cancel\(\)/);
  assert.doesNotMatch(native, /handler\.proceed\(\)/);
  assert.match(vpn, /addAllowedApplication\("com\.tanksblitz"\)/);
  assert.doesNotMatch(vpn, /addRoute\("(0\.0\.0\.0|::)"\s*,\s*0\)/);
  assert.match(config, /https:\/\/xqesmgtcxzafhsclwway\.supabase\.co/);
  assert.match(online, /const CANONICAL_SUPABASE_URL='https:\/\/xqesmgtcxzafhsclwway\.supabase\.co'/);
});
