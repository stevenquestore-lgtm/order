'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

test('Cluster Ban controls are embedded in the Private VIP room', () => {
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  const app = read('bloodchaos-ban/app/src/main/assets/www/app.js');
  const activity = read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/MainActivity.java');
  const service = read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/FilterVpnService.java');
  assert.doesNotMatch(html, /data-tab="cluster-ban"/, "Cluster Ban must not remain in general navigation");
  assert.match(html, /id="privateClusterOpen"/);
  assert.match(html, /id="cluster-ban" class="private-cluster-module hidden"/);
  assert.equal((html.match(/id="cluster-ban"/g)||[]).length, 1, "there must be only one Cluster Ban module");
  assert.doesNotMatch(html, /<section id="cluster-ban" class="store hidden">/, "the old standalone page must be removed");
  assert.match(html, /id="privateClusterBack"/);
  assert.match(html, /id="privateLibrary"[\s\S]*?id="privateClusterOpen"[\s\S]*?id="cluster-ban"/);
  assert.match(html, /<script src="vendor\/supabase\.js"><\/script>/);
  const clusterUi = html.slice(html.indexOf('<section class="cluster-manager"'), html.indexOf('</section>', html.indexOf('<section class="cluster-manager"')) + 10);
  assert.match(clusterUi, /id="clusterPingCheck"/);
  assert.match(clusterUi, /id="clusterRefresh"/);
  assert.match(clusterUi, /id="clusters"/);
  assert.doesNotMatch(clusterUi, /data-mode=|unlockAllClusters|ПЕРЕДАТЬ ПРОФИЛЬ В HAPP|ВКЛЮЧИТЬ ФИЛЬТР/);
  assert.match(app, /BloodChaos\.start\('CUSTOM',csv\)/);
  assert.match(app, /function hasPrivateClusterAccess\(\)[\s\S]*?window\.BloodChaosPrivateIsUnlocked/);
  assert.match(app, /if\(!hasPrivateClusterAccess\(\)\)/);
  assert.match(app, /BloodChaos\.stop\(\)/);
  assert.match(app, /window\.BloodChaosClusterPings/);
  assert.match(app, /БЛОКИРОВКА ВКЛ/);
  assert.match(app, /БЛОКИРОВКА ВЫКЛ/);
  assert.match(app, /⭐ Лучший:/);
  const clusterLogic = app.slice(0, app.indexOf('const treeLooks=['));
  assert.doesNotMatch(clusterLogic, /happ:\/\/routing\/onadd|BloodChaos\.openUrl/);
  assert.match(activity, /@JavascriptInterface public void checkClusterPings\(\)/);
  assert.match(activity, /new InetSocketAddress\(address, Integer\.parseInt\(hosts\[index\]\[1\]\)\)/);
  assert.match(activity, /@JavascriptInterface public void start\(String mode, String blockedCsv\)/);
  assert.match(activity, /@JavascriptInterface public void stop\(\)/);
  assert.match(service, /buildNxDomainResponse\(dnsQuery\)/);
  assert.match(service, /forwardDnsToUpstream\(dnsQuery\)/);
});

test('Supabase browser SDK is bundled locally with no runtime CDN dependency', () => {
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  const online = read('bloodchaos-ban/app/src/main/assets/www/online.js');
  const gradle = read('bloodchaos-ban/app/build.gradle');
  assert.match(html, /vendor\/supabase\.js/);
  assert.doesNotMatch(online, /cdn\.jsdelivr\.net|unpkg\.com/);
  assert.match(gradle, /downloadSupabaseBrowserLibrary/);
  assert.match(gradle, /into 'www\/vendor'/);
  assert.match(gradle, /dist\/umd\/supabase\.js/);
});

test('cluster blocks are session-only and never restored after app restart', () => {
  const app = read('bloodchaos-ban/app/src/main/assets/www/app.js');
  const clusterLogic = app.slice(0, app.indexOf('const treeLooks=['));
  assert.match(clusterLogic, /localStorage\.removeItem\('bc_cluster_blocked_v1'\)/);
  assert.match(clusterLogic, /let blocked=new Set\(\)/);
  assert.doesNotMatch(clusterLogic, /localStorage\.getItem\('bc_cluster_blocked_v1'\)/);
  assert.match(clusterLogic, /function toggleCluster\(i\)[\s\S]*?saveBlockedClusters\(\);render\(\);applyCurrentFilter\(\)/);
  assert.match(clusterLogic, /Array\.from\(blocked\)\.sort\(\(a,b\)=>a-b\)\.join\(','\)/);
  assert.match(clusterLogic, /if\(blocked\.size===0\)\{stopCurrentFilter\(\);return\}/);
  assert.doesNotMatch(clusterLogic, /if\(blocked\.size>0\)window\.setTimeout\(\(\)=>applyCurrentFilter\(\),0\)/);
  assert.match(app, /active=s==='starting'\|\|s==='active'/);
});


test('cluster VPN cleanup is idempotent across Activity and service lifecycle', () => {
  const activity = read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/MainActivity.java');
  const service = read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/FilterVpnService.java');
  const manifest = read('bloodchaos-ban/app/src/main/AndroidManifest.xml');
  assert.doesNotMatch(activity, /resetClusterBanState\("onPause"\)/);
  assert.doesNotMatch(activity, /resetClusterBanState\("onStop"\)/);
  assert.match(manifest, /android:stopWithTask="false"/);
  assert.match(activity, /resetClusterBanState\("onDestroy"\)/);
  assert.match(activity, /clusterBanResetDone/);
  assert.match(activity, /cluster_ban_active/);
  assert.match(activity, /hasActiveVpnNetwork/);
  assert.match(activity, /another VPN is already active/);
  assert.match(activity, /Отключи внешний VPN/);
  assert.match(activity, /showExternalVpnSwitchPrompt\(\)/);
  assert.match(activity, /setPositiveButton\("Проверить снова"/);
  assert.match(activity, /showClusterBanLaunchConfirmation\(\)/);
  assert.match(activity, /setPositiveButton\("Запустить Cluster Ban"/);
  assert.match(activity, /requestClusterBanVpnPermission\(\)/);
  assert.match(service, /hasCompetingVpn\(\)/);
  assert.match(service, /replacingOwnTunnel/);
  assert.match(service, /if \(!replacingOwnTunnel && hasCompetingVpn\(\)\)/);
  assert.match(service, /Refusing to establish Cluster Ban while another VPN transport is active/);
  assert.match(service, /@Override public void onRevoke\(\)/);
  assert.match(service, /@Override public void onTaskRemoved\(Intent rootIntent\)/);
  assert.match(service, /private synchronized void stopTunnel\(\)/);
  assert.match(service, /addAllowedApplication\("com\.tanksblitz"\)/);
  assert.match(service, /blockedHosts\.clear\(\)/);
  assert.match(activity, /BloodChaosResetClusterBan/);
});


test('Cluster Ban is reachable only from the unlocked Private room', () => {
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  const privateJs = read('bloodchaos-ban/app/src/main/assets/www/private.js');
  const app = read('bloodchaos-ban/app/src/main/assets/www/app.js');
  const privateCss = read('bloodchaos-ban/app/src/main/assets/www/private.css');
  assert.match(privateJs, /window\.BloodChaosPrivateIsUnlocked=\(\)=>[\s\S]*?bc_private_open/);
  assert.match(privateJs, /privateClusterOpen[\s\S]*?showCluster/);
  assert.match(privateJs, /privateClusterBack[\s\S]*?showPrivateHome/);
  assert.match(app, /if\(!hasPrivateClusterAccess\(\)\)\{setFilterStatus/);
  assert.match(app, /function requestClusterPings\(\)\{\s*if\(!hasPrivateClusterAccess\(\)\)/);
  assert.match(privateCss, /\.private-cluster-entry/);
  assert.match(privateCss, /\.private-cluster-module/);
  assert.match(html, /privateClusterOpen[\s\S]*?privateVideoList/);
});
