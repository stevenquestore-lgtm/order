'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

test('cluster ban uses the native Android VPN service, not Happ profile handoff', () => {
  const app = read('bloodchaos-ban/app/src/main/assets/www/app.js');
  const activity = read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/MainActivity.java');
  const service = read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/FilterVpnService.java');
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  assert.match(app, /BloodChaos\.start\(mode,csv\)/);
  assert.match(app, /BloodChaos\.stop\(\)/);
  assert.doesNotMatch(app, /happ:\/\/routing\/onadd|BloodChaos\.openUrl\(buildHappRoutingLink/);
  assert.match(activity, /@JavascriptInterface public void start\(String mode, String blockedCsv\)/);
  assert.match(activity, /@JavascriptInterface public void stop\(\)/);
  assert.match(activity, /VpnService\.prepare\(MainActivity\.this\)/);
  assert.match(service, /login0\.tanksblitz\.ru/);
  assert.match(service, /buildNxDomainResponse\(dnsQuery\)/);
  assert.match(service, /forwardDnsToUpstream\(dnsQuery\)/);
  assert.match(html, /ВКЛЮЧИТЬ ФИЛЬТР/);
  assert.match(html, /КЛАСТЕРНЫЙ БАН/);
});

test('cluster selection restarts the native filter and unlock-all stops it', () => {
  const app = read('bloodchaos-ban/app/src/main/assets/www/app.js');
  assert.match(app, /if\(active\)applyCurrentFilter/);
  assert.match(app, /stopCurrentFilter\('Все 6 кластеров открыты/);
  assert.match(app, /Array\.from\(blocked\)\.sort/);
  assert.match(app, /s==='active'/);
  assert.doesNotMatch(app, /ПРОФИЛЬ ПЕРЕДАН В HAPP|HAPP-ФИЛЬТР АКТИВЕН/);
});
