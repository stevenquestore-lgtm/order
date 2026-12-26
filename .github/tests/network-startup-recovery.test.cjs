const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');

test('Android WebView uses the ordinary system network without a native route controller',()=>{
 const native=read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/MainActivity.java');
 const create=native.slice(native.indexOf('public void onCreate'),native.indexOf('public void onNewIntent'));
 assert.match(create,/s\.setBlockNetworkLoads\(false\)/);
 assert.match(create,/s\.setCacheMode\(WebSettings\.LOAD_DEFAULT\)/);
 assert.doesNotMatch(native,/setNetworkAvailable\(/);
 assert.doesNotMatch(native,/registerDefaultNetworkCallback|registerNetworkMonitor|dispatchNativeNetworkStatus/);
 assert.doesNotMatch(native,/currentNetworkStatus\(|networkStatus\(\)|runNetworkProbe/);
 assert.doesNotMatch(native,/reportWebViewNetworkFailure|bc:native-network/);
 assert.doesNotMatch(create,/onReceivedError|onReceivedHttpError/);
 assert.match(create,/handler\.cancel\(\)/);
});

test('Supabase uses its normal SDK fetch path and browser-native reconnect events',()=>{
 const online=read('bloodchaos-ban/app/src/main/assets/www/online.js');
 assert.match(online,/window\.supabase\.createClient\(c\.url,c\.key\);/);
 assert.doesNotMatch(online,/createBoundedSupabaseFetch|global:\{fetch:/);
 assert.doesNotMatch(online,/BloodChaosProbeNetwork|probeSupabaseReachability|scheduleSupabaseProbe|bc:native-network/);
 assert.match(online,/window\.addEventListener\('online',\(\)=>\{scheduleAuthRecovery\(350,'browser_online'\)\}\)/);
 assert.match(online,/window\.addEventListener\('pageshow',[\s\S]*scheduleAuthRecovery\(500,'page_show'\)/);
 assert.match(online,/document\.addEventListener\('visibilitychange',[\s\S]*scheduleAuthRecovery\(500,'app_foreground'\)/);
 assert.match(online,/async function recoverAuthSession\(reason='network'\)/);
 assert.match(online,/initPromise=run\.finally\(\(\)=>\{initPromise=null\}\)/);
});

test('network diagnostic bootstrap and app-level network reset controls are removed',()=>{
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 const java=read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/MainActivity.java');
 const app=read('bloodchaos-ban/app/src/main/assets/www/app.js');
 assert.doesNotMatch(html,/network-bootstrap\.js|refreshNetworkButton|ВОССТАНОВИТЬ СЕТЬ ПРИЛОЖЕНИЯ/);
 assert.doesNotMatch(java,/runNetworkProbe|networkStatus\(\)|BLOODCHAOS-Network-Probe/);
 assert.doesNotMatch(app,/BloodChaosProbeNetwork|networkStatus\(\)/);
 assert.match(app,/async function runDiagnostics\(\)/);
});

test('reconnect recovery never clears local data or signs out the commander',()=>{
 const online=read('bloodchaos-ban/app/src/main/assets/www/online.js');
 const start=online.indexOf('async function recoverAuthSession');
 const end=online.indexOf("window.addEventListener('online'",start);
 const recovery=online.slice(start,end);
 assert.ok(start>=0&&end>start);
 assert.ok(!recovery.includes('localStorage.clear()'));
 assert.ok(!recovery.includes('client.auth.signOut()'));
 assert.ok(!recovery.includes('bc_coin_action'));
 assert.ok(online.includes("window.BloodChaosDiagnostics?.configure(client,user.id,null)"));
 assert.ok(online.includes('const ready=await syncProfile()'));
});
