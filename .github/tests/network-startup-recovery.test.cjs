const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');

test('Android network changes trigger Supabase recovery even before a user session is restored',()=>{
 const online=read('bloodchaos-ban/app/src/main/assets/www/online.js');
 const native=read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/MainActivity.java');
 assert.ok(native.includes("window.dispatchEvent(new CustomEvent('bc:native-network',{detail:s}));"));
 assert.ok(native.includes('lastDispatchedInternetAvailable'));
 assert.ok(native.includes('if (internetAvailable) web.setNetworkAvailable(true)'),'Android may restore WebView online state but must not force it offline from a transient snapshot');
 assert.ok(!native.includes("new Event(s.online?'online':'offline')"),'native status must not synthesize browser offline events from a transient false snapshot');
 assert.ok(native.includes('onLinkPropertiesChanged'),'DNS and route property changes must trigger a fresh native network status');
 assert.ok(native.includes('onBlockedStatusChanged'),'Android system-level blocked-network state must be observable');
 assert.ok(native.includes('reportWebViewNetworkFailure(error.getErrorCode(), 0, request.isForMainFrame())'),'WebView DNS/TLS/connection errors must be surfaced without bypassing TLS');
 assert.ok(native.includes('final boolean connectivityChanged = lastDispatchedInternetAvailable == null'));
 assert.ok(native.includes("(connectivityChanged"));
 assert.ok(native.includes('(connectivityChanged && internetAvailable'),'native network events may only restore online state, not force a potentially transient offline state');
 assert.ok(!native.includes("new Event(s.online?'online':'offline')"),'native status must not synthesize browser offline events from a transient false snapshot');
 assert.ok(native.includes('status.put("blocked", org.json.JSONObject.NULL)'),'Android must not claim a provider/VPN block is false when it has not tested Supabase reachability');
 assert.ok(native.includes('status.put("systemBlocked"'));
 assert.ok(native.includes('"not_determined"')&&native.includes('"system_blocked"')&&native.includes('"system_allowed"'),'Android system-level blocking must be reported separately from provider/VPN reachability');
 const statusBlock=native.slice(native.indexOf('private org.json.JSONObject currentNetworkStatus()'),native.indexOf('private void dispatchNativeNetworkStatus'));
 assert.ok(statusBlock.indexOf('if (vpn) transport = "vpn"')>=0&&statusBlock.indexOf('if (vpn) transport = "vpn"')<statusBlock.indexOf('TRANSPORT_WIFI'),'VPN must be reported as the active default route before underlying Wi-Fi/cellular transports');
 assert.ok(statusBlock.includes('internet = caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)'));
 assert.ok(statusBlock.includes('validated = caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)'));
 const resume=native.slice(native.indexOf('protected void onResume()'),native.indexOf('protected void onDestroy()'));
 assert.ok(resume.includes('registerNetworkMonitor();'),'Android must retry monitor registration when the Activity resumes');
 assert.ok(online.includes("window.addEventListener('bc:native-network'"));
 const backupHooks=online.slice(online.indexOf('function installBackupHooks()'),online.indexOf('installBackupHooks();'));
 assert.match(backupHooks,/online',\(\)=>\{if\(backupDirty&&user&&client\)scheduleLocalBackup\(\)\}/);
 assert.match(backupHooks,/focus',\(\)=>\{if\(backupDirty&&user&&client\)scheduleLocalBackup\(\)\}/);
 assert.match(online,/if\(!hasPendingDelta&&!Object\.keys\(changes\)\.length&&!deleted\.length&&remoteMatchesLocal\)/);
 assert.match(online,/if\(backupRefreshQueued\)\{backupRefreshQueued=false;if\(backupDirty\)scheduleLocalBackup\(\);return\}/);
 assert.ok(online.includes("window.addEventListener('online',()=>{scheduleAuthRecovery(350,'browser_online');void probeRailwayReachability('browser_online');if(client&&!railwaySession)scheduleSupabaseProbe('browser_online')})"));
 assert.ok(online.includes("async function recoverAuthSession(reason='network')"));
 assert.ok(online.includes('let initPromise=null,networkProbePromise=null,networkProbeTimer=0;'),'startup and endpoint probes need single-flight guards');
 assert.ok(online.includes('function emitNetworkDiagnostics()'));
 assert.ok(online.includes("'/auth/v1/health'"));
 assert.ok(online.includes("errorClass:timedOut?'timeout':'dns_tls_cors_or_connection'"));
 assert.ok(online.includes('initPromise=run.finally(()=>{initPromise=null})'),'Supabase initialization must be single-flight');
 assert.ok(online.includes('init() already restored the persisted session'),'recovery must not duplicate the initial profile synchronization');
 assert.ok(online.includes("const {data,error}=await activeClient.auth.getSession()"));
 assert.ok(!online.includes("if(!client||authRecoveryInProgress)return"),'network recovery must not require user/client globals to be set in the same early guard');
 assert.ok(online.includes("scheduleAuthRecovery(1500,'startup_failure')"),'a failed first startup must schedule another connection attempt');
 assert.ok(online.includes("document.addEventListener('visibilitychange'"),'returning to the foreground must retry a pending connection');
 assert.ok(online.includes("window.addEventListener('online',()=>{scheduleAuthRecovery(350,'browser_online');void probeRailwayReachability('browser_online');if(client&&!railwaySession)scheduleSupabaseProbe('browser_online')})"));
 assert.ok(online.includes("if(client&&!railwaySession)scheduleSupabaseProbe('app_foreground')"));
});


test('Railway health and PostgreSQL are the primary app connectivity checks',async()=>{
 const online=read('bloodchaos-ban/app/src/main/assets/www/online.js');
 const source=online.slice(online.indexOf('async function probeRailwayReachability'),online.indexOf('async function probeSupabaseReachability'));
 const makeProbe=fetchImpl=>{
  const context={railwayApiBase:'https://bloodchaos-api-production.up.railway.app',emitNetworkDiagnostics:()=>{},window:{fetch:fetchImpl,setTimeout:()=>1,clearTimeout:()=>{},BCNetworkDiagnostics:{}},AbortController,Date};
  return vm.runInNewContext(source+'\nprobeRailwayReachability',context);
 };
 const calls=[];
 const ok=await makeProbe(async(url)=>{calls.push(url);return url.endsWith('/health')?{ok:true,status:200,json:async()=>({ok:true,databaseConfigured:true,authConfigured:true})}:{ok:true,status:200,json:async()=>({ok:true,authSchemaReady:true})}})('test');
 assert.equal(ok.state,'reachable');assert.equal(ok.reachable,true);assert.equal(ok.databaseReady,true);
 assert.deepEqual(calls,['https://bloodchaos-api-production.up.railway.app/health','https://bloodchaos-api-production.up.railway.app/health/db']);
 const down=await makeProbe(async()=>{throw new TypeError('network failed')})('test_down');
 assert.equal(down.state,'connection_error');assert.equal(down.reachable,false);
});
test('Railway startup and session recovery do not require a live Supabase endpoint',()=>{
 const online=read('bloodchaos-ban/app/src/main/assets/www/online.js');
 const init=online.slice(online.indexOf('function init(){'),online.indexOf('let authRecoveryInProgress'));
 assert.ok(init.indexOf('const railwayRestored=await restoreRailwaySession()')>init.indexOf('if(c){'));
 assert.ok(init.includes('if(railwayRestored)'));
 assert.ok(init.includes('void probeRailwayReachability'));
 assert.ok(!init.includes("scheduleSupabaseProbe('client_initialized')"));
 const recovery=online.slice(online.indexOf("async function recoverAuthSession"),online.indexOf('async function refreshWholeNetwork'));
 assert.ok(recovery.includes('if(railwaySession)'));
 assert.ok(recovery.includes('await restoreRailwaySession()'));
});

test('native Android network status overrides stale Chromium online flags in both directions',()=>{
 const online=read('bloodchaos-ban/app/src/main/assets/www/online.js');
 const start=online.indexOf('function getNativeNetworkStatus()');
 const end=online.indexOf('function emitNetworkDiagnostics()',start);
 assert.ok(start>=0&&end>start,'native network authority helpers must be isolated');
 const source=online.slice(start,end)+'\nnativeNetworkAvailable()';
 const run=(browserOnline,nativeStatus)=>vm.runInNewContext(source,{navigator:{onLine:browserOnline},window:{BloodChaos:{networkStatus:()=>JSON.stringify(nativeStatus)}}});
 assert.equal(run(false,{internet:true,online:true}),true,'working native Wi-Fi/VPN must remain usable when WebView says offline');
 assert.equal(run(true,{internet:false,online:false}),false,'stale browser online state must not override Android loss of the default route');
});

test('manual network refresh reconnects realtime and probes server without clearing or signing out account data',()=>{
 const online=read('bloodchaos-ban/app/src/main/assets/www/online.js');
 assert.match(online,/async function refreshWholeNetwork\(\)/);
 assert.match(online,/client\.realtime\.disconnect\(\)/);
 assert.match(online,/client\.realtime\.connect\(\)/);
 assert.match(online,/probeSupabaseReachability\('manual_refresh'\)/);
 assert.match(online,/recoverAuthSession\('manual_refresh'\)/);
 assert.match(online,/window\.BloodChaosRefreshNetwork=refreshWholeNetwork/);
 assert.match(online,/refreshNetworkButton/);
 const refresh=online.slice(online.indexOf('async function refreshWholeNetwork'),online.indexOf("window.addEventListener('bc:native-network'"));
 assert.ok(!refresh.includes('localStorage.clear()'));
 assert.ok(!refresh.includes('signOut()'));
});

test('Transient network failures retry only safe read requests and never replay mutations',()=>{
 const online=read('bloodchaos-ban/app/src/main/assets/www/online.js');
 assert.ok(online.includes("const retryableMethod=method==='GET'||method==='HEAD'"));
 assert.ok(online.includes("const retryDelays=[250,750]"));
 assert.ok(online.includes("[408,425,429,500,502,503,504]"));
 assert.ok(online.includes("!(error instanceof TypeError)"));
 assert.ok(online.includes("controller.signal.aborted||(externalSignal&&externalSignal.aborted)"));
 assert.ok(online.includes("authRecoveryAttempts-1,5"),'reconnect retries must use capped exponential backoff');
 assert.ok(online.includes("Math.min(30000"),'network retries must not become a tight infinite loop');
});

test('Network recovery does not reset or rewrite account data',()=>{
 const online=read('bloodchaos-ban/app/src/main/assets/www/online.js');
 assert.ok(online.includes("window.BloodChaosDiagnostics?.configure(client,user.id,null)"));
 assert.ok(online.includes("const ready=await syncProfile()"));
 const start=online.indexOf("async function recoverAuthSession");
 const end=online.indexOf("window.addEventListener('bc:native-network'",start);
 const recovery=online.slice(start,end);
 assert.ok(start>=0&&end>start,'the recovery routine must be isolated and testable');
 assert.ok(!recovery.includes("localStorage.clear()"));
 assert.ok(!recovery.includes("client.auth.signOut()"));
 assert.ok(!recovery.includes("bc_coin_action"));
});

test('Supabase health probe distinguishes HTTP service errors from connection failures and timeouts',async()=>{
 const online=read('bloodchaos-ban/app/src/main/assets/www/online.js');
 const source=online.slice(online.indexOf('async function probeSupabaseReachability'),online.indexOf('function scheduleSupabaseProbe'));
 const makeProbe=fetchImpl=>{
  const context={
   networkProbePromise:null,
   config:()=>({url:'https://xqesmgtcxzafhsclwway.supabase.co'}),
   emitNetworkDiagnostics:()=>{},
   recordNetworkProbe:()=>{},
   window:{fetch:fetchImpl,setTimeout:()=>1,clearTimeout:()=>{},BCNetworkDiagnostics:{android:{validated:true,vpn:true,transport:'vpn'}}},
   AbortController,
   Date
  };
  return vm.runInNewContext(source+'\nprobeSupabaseReachability',context);
 };
 let request=null;
 const reachable=await makeProbe(async(url,options)=>{request={url,options};return{status:204}})('test_reachable');
 assert.equal(reachable.state,'reachable');
 assert.equal(reachable.reachable,true);
 assert.equal(reachable.httpStatus,204);
 assert.equal(request.url,'https://xqesmgtcxzafhsclwway.supabase.co/auth/v1/health');
 assert.equal(request.options.method,'GET');
 assert.equal(request.options.credentials,'omit');
 const serviceError=await makeProbe(async()=>({status:503}))('test_service_error');
 assert.equal(serviceError.state,'service_error');
 assert.equal(serviceError.reachable,true);
 assert.equal(serviceError.httpStatus,503);
 const connectionError=await makeProbe(async()=>{throw new TypeError('fetch failed')})('test_connection_error');
 assert.equal(connectionError.state,'connection_error');
 assert.equal(connectionError.reachable,false);
 assert.equal(connectionError.errorClass,'dns_tls_cors_or_connection');
 const timeout=await makeProbe(async()=>{const error=new Error('timed out');error.name='AbortError';throw error})('test_timeout');
 assert.equal(timeout.state,'timeout');
 assert.equal(timeout.errorClass,'timeout');
});
test('network probe telemetry is allowlisted and contains no endpoint, account, or raw error text',()=>{
 const online=read('bloodchaos-ban/app/src/main/assets/www/online.js');
 const diagnostics=read('bloodchaos-ban/app/src/main/assets/www/bc-diagnostics.js');
 assert.ok(diagnostics.includes("'network.probe':{state:"));
 assert.ok(online.includes("window.BloodChaosDiagnostics?.log('network.probe'"));
 assert.ok(online.includes("error_class:result.errorClass||'none'"));
 assert.ok(!online.includes("log('network.probe',{url:"));
});

test('Railway BCoin storefront uses authenticated API instead of Supabase RPC for Railway accounts',()=>{
 const online=read('bloodchaos-ban/app/src/main/assets/www/online.js');
 const server=read('bloodchaos-ban/railway-backend/server.js');
 const schema=read('bloodchaos-ban/railway-backend/schema.sql');
 const coinApi=online.slice(online.indexOf('window.BloodChaosCoinAPI='),online.indexOf('window.BloodChaosCoinSeason2API='));
 assert.match(coinApi,/if\(railwaySession&&user\)return railwayRequest\('\/api\/coin\/action'/);
 assert.match(server,/u\.pathname==="\/api\/coin\/action"/);
 assert.match(server,/action==="daily_claim"/);
 assert.match(server,/\["load","daily_claim","purchase"\]/);
 assert.match(server,/select c\.id,c\.title,c\.description,c\.price,c\.category,c\.rarity/);
 assert.match(schema,/create table if not exists bc_coin_catalog/);
 assert.match(schema,/create table if not exists bc_coin_inventory/);
 assert.match(schema,/create table if not exists bc_coin_requests/);
 assert.match(schema,/create table if not exists bc_coin_equipment/);
 assert.match(online,/if\(railwaySession&&user\)return railwayRequest\('\/api\/coin\/equipment'/);
});
test('Railway BCoin purchases are server-priced, balance-checked and idempotent',()=>{
 const server=read('bloodchaos-ban/railway-backend/server.js');
 const action=server.slice(server.indexOf('u.pathname==="/api/coin/action"'),server.indexOf('u.pathname==="/api/coin/equipment"'));
 assert.match(action,/select action,response from bc_coin_requests/);
 assert.match(action,/for update/);
 assert.match(action,/select id,title,price,max_per_user from bc_coin_catalog/);
 assert.match(action,/locked\.rows\[0\]\.balance/);
 assert.match(action,/insert into bc_coin_inventory/);
 assert.match(action,/idempotency_key/);
 assert.doesNotMatch(action,/payload\.price|body\.amount/);
});

test('Railway mini-game API uses server-timed sessions for Railway accounts',()=>{
 const online=read('bloodchaos-ban/app/src/main/assets/www/online.js');
 const server=read('bloodchaos-ban/railway-backend/server.js');
 const schema=read('bloodchaos-ban/railway-backend/schema.sql');
 const api=online.slice(online.indexOf('window.BloodChaosArcadeAPI='),online.indexOf('window.BloodChaosDurakAPI='));
 assert.match(api,/if\(railwaySession&&user\)return railwayRequest\('\/api\/arcade\/action'/);
 assert.match(server,/u\.pathname==="\/api\/arcade\/action"/);
 assert.match(server,/action==="start"/);
 assert.match(server,/\["load","start","finish","abandon"\]/);
 assert.match(server,/action==="abandon"/);
 assert.match(server,/verified_sessions=verified_sessions\+1/);
 assert.match(server,/daily_sessions\)>=3/);
 assert.match(schema,/create table if not exists bc_arcade_sessions/);
 assert.match(schema,/create table if not exists bc_arcade_requests/);
});
test('Railway mini-game rewards are time-validated, capped and idempotent',()=>{
 const server=read('bloodchaos-ban/railway-backend/server.js');
 const action=server.slice(server.indexOf('u.pathname==="/api/arcade/action"'),server.indexOf('u.pathname==="/api/wallet"'));
 assert.match(action,/Date\.now\(\)-new Date\(current\.started_at\)/);
 assert.match(action,/elapsed>1800/);
 assert.match(action,/25-Number\(w\.daily_earned/);
 assert.match(action,/arcade-session:/);
 assert.match(action,/mission:three-games:/);
 assert.match(action,/on conflict\(user_id,request_id\) do nothing/);
});

test('Steel Arena garage, runs and seven-wave BCoin rewards use Railway for Railway accounts',()=>{
 const online=read('bloodchaos-ban/app/src/main/assets/www/online.js');
 const server=read('bloodchaos-ban/railway-backend/server.js');
 const schema=read('bloodchaos-ban/railway-backend/schema.sql');
 const garage=online.slice(online.indexOf('window.BloodChaosSteelAPI='),online.indexOf('window.BloodChaosSteelUpgradeAPI='));
 const waves=online.slice(online.indexOf('window.BloodChaosSteelWaveAPI='),online.indexOf('window.BloodChaosSteelProgressionAPI='));
 assert.match(garage,/railwayRequest\('\/api\/steel\/action'/);
 assert.match(waves,/railwayRequest\('\/api\/steel\/wave-reward'/);
 assert.match(server,/u\.pathname==="\/api\/steel\/action"/);
 assert.match(server,/u\.pathname==="\/api\/steel\/wave-reward"/);
 assert.match(server,/action==="start"/);
 assert.match(server,/action==="finish"/);
 assert.match(server,/action==="buy_class"\|\|action==="select_class"/);
 assert.match(server,/validKills\*3\+\(wave===7\?300:0\)/);
 assert.match(server,/3000-Number\(daily\.rows\[0\]\?\.rewarded/);
 assert.match(schema,/create table if not exists bc_steel_accounts/);
 assert.match(schema,/create table if not exists bc_steel_runs/);
 assert.match(schema,/create table if not exists bc_steel_wave_rewards/);
 assert.match(schema,/rewarded between 0 and 3000/);
});
test('Steel Arena server rewards are time-gated and request-idempotent',()=>{
 const server=read('bloodchaos-ban/railway-backend/server.js');
 const start=server.indexOf('u.pathname==="\/api\/steel\/action"');
 const end=server.indexOf('u.pathname==="\/api\/arcade\/action"',start);
 const steel=server.slice(start,end);
 assert.match(steel,/on conflict\(user_id,request_id\) do nothing/);
 assert.match(steel,/for update/);
 assert.match(steel,/elapsed>7200/);
 assert.match(steel,/elapsedToWave\+=duration\+\(i<7\?5:0\)/);
 assert.match(steel,/if\(wave>maxWave\)/);
 assert.match(steel,/validKills<4\+wave\*2/);
 assert.match(steel,/lifetime_earned=lifetime_earned\+\$2/);
});

test('BCoin cases use Railway server-generated odds and atomic BCoin transactions',()=>{
 const online=read('bloodchaos-ban/app/src/main/assets/www/online.js');
 const server=read('bloodchaos-ban/railway-backend/server.js');
 const schema=read('bloodchaos-ban/railway-backend/schema.sql');
 const api=online.slice(online.indexOf('window.BloodChaosCoinCasesAPI='),online.indexOf('window.BloodChaosEquipmentAPI='));
 const route=server.slice(server.indexOf('u.pathname==="/api/coin/cases"'),server.indexOf('u.pathname==="/api/steel/action"'));
 assert.match(api,/railwayRequest\('\/api\/coin\/cases'/);
 assert.match(route,/randomBytes\(4\)/);
 assert.match(route,/supply:90,elite:180,mythic:350/);
 assert.match(route,/case-open:/);
 assert.match(route,/case-duplicate:/);
 assert.match(route,/Math\.max\(10,Math\.floor\(Number\(item\.rows\[0\]\.price\)\*\.25\)\)/);
 assert.match(route,/insert into bc_coin_case_openings/);
 assert.match(schema,/create table if not exists bc_coin_case_openings/);
});
test('BCoin case opening is balance-checked, duplicate-safe and request-idempotent',()=>{
 const server=read('bloodchaos-ban/railway-backend/server.js');
 const start=server.indexOf('u.pathname==="/api/coin/cases"');
 const end=server.indexOf('u.pathname==="/api/steel/action"',start);
 const route=server.slice(start,end);
 assert.match(route,/select \* from bc_coin_case_openings where user_id=\$1 and request_id=\$2/);
 assert.match(route,/Number\(wallet\.balance\)<cost/);
 assert.match(route,/select 1 from bc_coin_inventory where user_id=\$1 and item_id=\$2/);
 assert.match(route,/insert into bc_coin_inventory/);
 assert.match(route,/begin/);
 assert.match(route,/commit/);
});

test('All active Steel Arena garage extensions use the Railway API for Railway accounts',()=>{
 const online=read('bloodchaos-ban/app/src/main/assets/www/online.js');
 const server=read('bloodchaos-ban/railway-backend/server.js');
 const schema=read('bloodchaos-ban/railway-backend/schema.sql');
 for(const [name,next] of [
  ['window.BloodChaosSteelUpgradeAPI=','window.BloodChaosSteelModuleAPI='],
  ['window.BloodChaosSteelModuleAPI=','window.BloodChaosSteelEquipmentAPI='],
  ['window.BloodChaosSteelEquipmentAPI=','window.BloodChaosSteelWaveAPI='],
  ['window.BloodChaosSteelProgressionAPI=','window.BloodChaosSteelCosmeticAPI='],
  ['window.BloodChaosSteelCosmeticAPI=','window.BloodChaosSeasonAPI=']
 ]){
  const adapter=online.slice(online.indexOf(name),online.indexOf(next));
  assert.match(adapter,/railwayRequest\('\/api\/steel\/extra'/,name+' must use Railway');
 }
 assert.match(server,/u\.pathname==="\/api\/steel\/extra"/);
 assert.match(server,/service==="upgrades"/);
 assert.match(server,/service==="modules"/);
 assert.match(server,/service==="equipment"/);
 assert.match(server,/service==="cosmetics"/);
 assert.match(server,/service==="progression"/);
 assert.match(server,/steel-upgrade/);
 assert.match(server,/steel-module/);
 assert.match(server,/steel-equipment/);
 assert.match(server,/steel-cosmetic/);
 assert.match(schema,/create table if not exists bc_steel_upgrades/);
 assert.match(schema,/create table if not exists bc_steel_module_inventory/);
 assert.match(schema,/create table if not exists bc_steel_equipment_inventory/);
 assert.match(schema,/create table if not exists bc_steel_cosmetic_inventory/);
 assert.match(schema,/create table if not exists bc_steel_contract_claims/);
});
test('Steel Arena extension purchases and claims are authenticated, priced and idempotent',()=>{
 const server=read('bloodchaos-ban/railway-backend/server.js');
 const start=server.indexOf('u.pathname==="\/api\/steel\/extra"');
 const end=server.indexOf('u.pathname==="\/api\/coin\/cases"',start);
 const route=server.slice(start,end);
 assert.match(route,/on conflict\(user_id,request_id\) do nothing/);
 assert.match(route,/for update/);
 assert.match(route,/Number\(wallet\.balance\)<cost/);
 assert.match(route,/level>=10/);
 assert.match(route,/targeting_optics:650/);
 assert.match(route,/emblem_wolf:450/);
 assert.match(route,/steel-contract/);
 assert.match(route,/contract_date=current_date/);
});

test('HIKARI Durak v2 runs through Railway with server-authoritative state and BCoin rewards',()=>{
 const schema=read('bloodchaos-ban/railway-backend/schema.sql');
 const server=read('bloodchaos-ban/railway-backend/server.js');
 const online=read('bloodchaos-ban/app/src/main/assets/www/online.js');
 assert.ok(schema.includes('create table if not exists bc_hikari_durak_sessions'));
 assert.ok(schema.includes('create table if not exists bc_hikari_durak_daily'));
 assert.ok(schema.includes('create table if not exists bc_hikari_durak_requests'));
 assert.match(schema,/create or replace function public\.bc_hikari_durak_action\(\s*p_user_id uuid, p_action text/);
 assert.ok(schema.includes('bc_coin_ledger(user_id,amount,reason,reference,idempotency_key)'));
 assert.ok(schema.includes('v_reward:=case v_daily_wins when 0 then 300 when 1 then 350 else 400 end'));
 assert.ok(server.includes('/api/hikari/durak/action'));
 assert.ok(server.includes('authUser(req),body=await readJson(req,24000)'));
 assert.ok(server.includes('public.bc_hikari_durak_action($1,$2,$3::jsonb,$4::uuid)'));
 assert.ok(online.includes("railwayRequest('/api/hikari/durak/action'"));
});

test('general chat and direct messages are retired while Railway admin and reports remain',()=>{
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 const online=read('bloodchaos-ban/app/src/main/assets/www/online.js');
 const server=read('bloodchaos-ban/railway-backend/server.js');
 assert.ok(!html.includes('id="globalChat"'));
 assert.ok(!html.includes('id="directChat"'));
 assert.ok(!html.includes('id="bcAdminChat"'));
 assert.ok(!online.includes('chat_messages'));
 assert.ok(!online.includes('direct_messages'));
 assert.ok(online.includes('window.BloodChaosAdminAPI='));
 assert.ok(online.includes('bcAdminBootstrapEntry'));
 assert.ok(server.includes('/api/admin/action'));
 assert.ok(server.includes('/api/admin/bootstrap'));
 assert.ok(server.includes('/api/report'));
 assert.ok(server.includes('/api/notifications/action'));
});

test('Railway admin bootstrap, moderation, reports and notifications are server-backed',()=>{
 const schema=read('bloodchaos-ban/railway-backend/schema.sql');
 const server=read('bloodchaos-ban/railway-backend/server.js');
 const online=read('bloodchaos-ban/app/src/main/assets/www/online.js');
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 for(const table of ['bc_admin_roles','bc_user_reports','bc_user_sanctions','bc_admin_audit','bc_notifications','bc_admin_bootstrap'])assert.ok(schema.includes('create table if not exists '+table));
 assert.match(server,/\/api\/admin\/bootstrap/);
 assert.match(server,/\/api\/admin\/action/);
 assert.match(server,/\/api\/notifications\/action/);
 assert.match(server,/\/api\/report/);
 assert.match(server,/bc_user_is_restricted\(\$1,'account_lock'\)/);
 assert.match(online,/BloodChaosAdminAPI\.bootstrap/);
 assert.match(online,/BloodChaosNotificationAPI\.action\('load'/);
 assert.match(html,/id="bcAdminBootstrapEntry"/);
 assert.ok(!html.includes('id="globalChat"'));
 assert.ok(!html.includes('id="directChat"'));
 assert.ok(!online.includes('chat_messages'));
 assert.ok(!online.includes('direct_messages'));
});

test('Railway Hikari snowball reward and BLOOD Casino use the shared BCoin wallet',()=>{
 const schema=read('bloodchaos-ban/railway-backend/schema.sql');
 const server=read('bloodchaos-ban/railway-backend/server.js');
 const online=read('bloodchaos-ban/app/src/main/assets/www/online.js');
 const app=read('bloodchaos-ban/app/src/main/assets/www/app.js');
 for(const column of ['lifetime_earned','lifetime_spent','daily_earned','daily_date'])assert.match(schema,new RegExp('add column if not exists '+column));
 assert.match(schema,/create table if not exists bc_casino_accounts/);
 assert.match(schema,/create table if not exists bc_casino_requests/);
 assert.match(schema,/create or replace function public\.bc_casino_action\(\s*p_user_id uuid/);
 assert.match(schema,/public\.bc_wallets set balance=v_balance/);
 assert.match(schema,/bc_coin_ledger\(user_id,amount,reason,reference,idempotency_key\)/);
 assert.match(server,/\/api\/casino\/action/);
 assert.match(server,/\/api\/snowball\/reward/);
 assert.match(online,/railwayRequest\('\/api\/casino\/action'/);
 assert.match(app,/BloodChaosSnowballAPI\.action\(\)/);
});

test('WINTER WONDER seasonal rewards and collection use Railway PostgreSQL',()=>{
 const schema=read('bloodchaos-ban/railway-backend/schema.sql');
 const server=read('bloodchaos-ban/railway-backend/server.js');
 const online=read('bloodchaos-ban/app/src/main/assets/www/online.js');
 for(const table of ['bc_winter_wonder_claims','bc_winter_wonder_box_catalog','bc_winter_wonder_box_collection','bc_winter_wonder_completion_rewards','bc_winter_wonder_event_schedule'])assert.ok(schema.includes('create table if not exists '+table));
 assert.match(schema,/create or replace function public\.bc_winter_wonder_action\(\s*p_user_id uuid/);
 assert.match(schema,/create or replace function public\.bc_winter_wonder_completion_action\(\s*p_user_id uuid/);
 assert.match(server,/\/api\/winter\/wonder\/action/);
 assert.match(server,/\/api\/winter\/wonder\/completion/);
 assert.match(online,/railwayRequest\('\/api\/winter\/wonder\/action'/);
 assert.match(online,/railwayRequest\('\/api\/winter\/wonder\/completion'/);
 assert.match(online,/startsAt:d\.nextEvent\.startsAt/);
});

test('New Year contest and shared winter gift network are server-authoritative on Railway',()=>{
 const schema=read('bloodchaos-ban/railway-backend/schema.sql');
 const server=read('bloodchaos-ban/railway-backend/server.js');
 const online=read('bloodchaos-ban/app/src/main/assets/www/online.js');
 for(const table of ['bc_new_year_contest_meta','bc_new_year_contest_entries','bc_new_year_contest_winners','bc_winter_gift_network_state','bc_winter_gift_casino_runs'])assert.ok(schema.includes('create table if not exists '+table));
 assert.match(schema,/create or replace function public\.bc_new_year_contest_action\(p_user_id uuid/);
 assert.match(schema,/create or replace function public\.bc_winter_gift_network_action\(p_user_id uuid/);
 assert.match(schema,/next_drop_at=clock_timestamp\(\)\+interval '5 minutes'/);
 assert.match(schema,/ends_at=clock_timestamp\(\)\+interval '60 seconds'/);
 assert.match(schema,/v_result:='x2';v_new_bank:=v_run\.bank\*2/);
 assert.match(server,/\/api\/new-year\/contest/);
 assert.match(server,/\/api\/winter\/gift-network\/action/);
 assert.match(online,/railwayRequest\('\/api\/new-year\/contest'/);
 assert.match(online,/railwayRequest\('\/api\/winter\/gift-network\/action'/);
 assert.match(schema,/v_code:='winter_777'.*v_base_coins:=777/s);
});

test('HIKARI AI requests are proxied through Railway, never from the app to Supabase Edge Functions',()=>{
 const server=read('bloodchaos-ban/railway-backend/server.js');
 const online=read('bloodchaos-ban/app/src/main/assets/www/online.js');
 assert.match(server,/\/api\/hikari\/ai/);
 assert.match(server,/api\.groq\.com\/openai\/v1\/chat\/completions/);
 assert.match(server,/process\.env\.GROQ_API_KEY/);
 assert.match(online,/railwayRequest\('\/api\/hikari\/ai'/);
 assert.ok(!online.includes('/functions/v1/blood-ai'));
});

test('Hikari appearance persistence is migrated without reviving pet progression',()=>{
 const schema=read('bloodchaos-ban/railway-backend/schema.sql');
 const server=read('bloodchaos-ban/railway-backend/server.js');
 const online=read('bloodchaos-ban/app/src/main/assets/www/online.js');
 assert.match(schema,/create table if not exists bc_pet_accounts/);
 assert.match(schema,/create table if not exists bc_pet_requests/);
 assert.match(schema,/create or replace function public\.bc_pet_action\(\s*p_user_id uuid/);
 assert.match(schema,/create or replace function public\.bc_pet_import_legacy\(p_user_id uuid/);
 assert.match(server,/\/api\/hikari\/appearance\/action/);
 assert.match(server,/\/api\/hikari\/appearance\/import/);
 assert.match(online,/railwayRequest\('\/api\/hikari\/appearance\/action'/);
 assert.match(online,/railwayRequest\('\/api\/hikari\/appearance\/import'/);
 assert.match(online,/window\.BloodChaosSeasonAPI=\{action:async\(\)=>\(\{data:\{archived:true/);
});
