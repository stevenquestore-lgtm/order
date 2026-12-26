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

test('Railway retries only safe reads without replacing the Android WebView fetch implementation',()=>{
 const online=read('bloodchaos-ban/app/src/main/assets/www/online.js');
 const request=online.slice(online.indexOf('async function railwayRequest'),online.indexOf('async function restoreRailwaySession'));
 assert.ok(online.includes("window.BloodChaos.networkStatus"));
 assert.ok(request.includes("async function railwayRequest(path,options={},retryAuth=true)"));
 assert.ok(request.includes("retryableMethod=method==='GET'||method==='HEAD'"));
 assert.ok(request.includes("retryDelays=[250,750]"));
 assert.ok(request.includes("[408,425,429,500,502,503,504]"));
 assert.ok(request.includes("options.signal?.aborted"));
 assert.ok(request.includes("error instanceof TypeError"));
 assert.ok(request.includes("response.body?.cancel()"));
 assert.ok(request.includes("await new Promise(resolve=>window.setTimeout(resolve,retryDelays[attempt]))"));
 assert.ok(!online.includes("createBoundedSupabaseFetch"));
 assert.ok(!online.includes("window.supabase.createClient"));
 assert.ok(!online.includes("/auth/v1/health"));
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
