const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');

test('Android network changes trigger Supabase recovery even before a user session is restored',()=>{
 const online=read('bloodchaos-ban/app/src/main/assets/www/online.js');
 const native=read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/MainActivity.java');
 assert.ok(native.includes("window.dispatchEvent(new CustomEvent('bc:native-network',{detail:s}));"));
 assert.ok(native.includes("window.dispatchEvent(new Event(s.online?'online':'offline'));"));
 assert.ok(native.includes('status.put("blocked", org.json.JSONObject.NULL)'),'Android must not claim a provider/VPN block is false when it has not tested Supabase reachability');
 assert.ok(native.includes('status.put("blockStatus", "not_determined")'));
 const resume=native.slice(native.indexOf('protected void onResume()'),native.indexOf('protected void onDestroy()'));
 assert.ok(resume.includes('registerNetworkMonitor();'),'Android must retry monitor registration when the Activity resumes');
 assert.ok(online.includes("window.addEventListener('bc:native-network'"));
 assert.ok(online.includes("window.addEventListener('online',()=>{scheduleAuthRecovery(350,'browser_online');scheduleSupabaseProbe('browser_online')})"));
 assert.ok(online.includes("async function recoverAuthSession(reason='network')"));
 assert.ok(online.includes('let initPromise=null,networkProbePromise=null,networkProbeTimer=0;'),'startup and endpoint probes need single-flight guards');
 assert.ok(online.includes('function emitNetworkDiagnostics()'));
 assert.ok(online.includes("'/auth/v1/health'"));
 assert.ok(online.includes("errorClass:timedOut?'timeout':'dns_tls_cors_or_connection'"));
 assert.ok(online.includes('initPromise=run.finally(()=>{initPromise=null})'),'Supabase initialization must be single-flight');
 assert.ok(online.includes('init() already restored the persisted session'),'recovery must not duplicate the initial profile synchronization');
 assert.ok(online.includes("const {data,error}=await activeClient.auth.getSession()"));
 assert.ok(!online.includes("if(!client||authRecoveryInProgress)return"),'network recovery must not require user/client globals to be set in the same early guard');
 assert.ok(online.includes("scheduleAuthRecovery(1200,'startup_failure')"),'a failed first startup must schedule another connection attempt');
 assert.ok(online.includes("document.addEventListener('visibilitychange'"),'returning to the foreground must retry a pending connection');
 assert.ok(online.includes("window.addEventListener('online',()=>{scheduleAuthRecovery(350,'browser_online');scheduleSupabaseProbe('browser_online')})"));
 assert.ok(online.includes("scheduleSupabaseProbe('app_foreground')"));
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
