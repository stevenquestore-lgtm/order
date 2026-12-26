const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

test('native network diagnostics use system DNS, TLS trust and system proxy without overrides', () => {
  const native = read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/MainActivity.java');
  assert.match(native, /openConnection\(\)/);
  assert.match(native, /setConnectTimeout\(8000\)/);
  assert.match(native, /setReadTimeout\(8000\)/);
  assert.match(native, /UnknownHostException/);
  assert.match(native, /SSLException/);
  assert.match(native, /onReceivedSslError/);
  assert.match(native, /handler\.cancel\(\)/);
  assert.match(native, /systemDnsServers/);
  assert.match(native, /systemProxyConfigured/);
  assert.doesNotMatch(native, /setDefault\(new Proxy|ProxySelector\.setDefault|new\s+TrustManager|ALLOW_ALL_HOSTNAME_VERIFIER/);
});

test('early diagnostics bootstrap loads before app.js and can invoke native probes', () => {
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  const bootstrap = read('bloodchaos-ban/app/src/main/assets/www/network-bootstrap.js');
  assert.ok(html.indexOf('<script src="network-bootstrap.js"></script>') < html.indexOf('<script src="app.js"></script>'));
  assert.match(bootstrap, /runNetworkProbe/);
  assert.match(bootstrap, /bc:native-network-probe/);
  assert.match(bootstrap, /addEventListener\('click'/);
});

test('WebView reports JavaScript console and never accepts invalid TLS certificates', () => {
  const native = read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/MainActivity.java');
  assert.match(native, /onConsoleMessage/);
  assert.match(native, /BLOODCHAOS-JS/);
  assert.match(native, /handler\.cancel\(\)/);
  assert.doesNotMatch(native, /handler\.proceed\(\)/);
});
