'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'../..');
const asset=path.join(root,'bloodchaos-ban/app/src/main/assets/www');
const source=fs.readFileSync(path.join(asset,'bc-diagnostics.js'),'utf8');
const online=fs.readFileSync(path.join(asset,'online.js'),'utf8');
const index=fs.readFileSync(path.join(asset,'index.html'),'utf8');
const voice=fs.readFileSync(path.join(asset,'hikari-voice.js'),'utf8');
const tik=fs.readFileSync(path.join(asset,'tik-blood.js'),'utf8');
const workflow=fs.readFileSync(path.join(root,'.github/workflows/bloodchaos-validation.yml'),'utf8');
function harness(){
 const winListeners={},docListeners={},calls=[],timers=new Map();let id=0;
 const window={addEventListener(n,fn){(winListeners[n]||=[]).push(fn)}};
 const document={hidden:false,addEventListener(n,fn){(docListeners[n]||=[]).push(fn)}};
 const context={window,document,Date,Number,Object,Array,Set,Math,Promise,setTimeout(fn,delay){const key=++id;timers.set(key,{fn,delay});return key},clearTimeout(key){timers.delete(key)}};
 vm.runInNewContext(source,context,{filename:'bc-diagnostics.js'});
 const client={from(table){assert.equal(table,'bc_admin_diagnostics');return{insert(rows){calls.push(rows);return Promise.resolve({error:null})}}}};
 return{api:window.BloodChaosDiagnostics,client,calls,winListeners,docListeners,timers};
}
test('diagnostics remain disabled until server-confirmed owner role',async()=>{
 const h=harness();
 assert.equal(h.api.log('network.response',{category:'auth',method:'GET',status:200}),false);
 assert.equal(h.api.configure(h.client,'player-1','admin'),false);
 assert.equal(h.api.log('network.response',{category:'auth',method:'GET',status:200}),false);
 await h.api.flush();assert.equal(h.calls.length,0);
});
test('only allowlisted technical fields persist; URLs, ids, text and credentials are stripped',async()=>{
 const h=harness();assert.equal(h.api.configure(h.client,'owner-1','owner'),true);
 assert.equal(h.api.log('network.response',{category:'profile',method:'GET',status:503,duration_ms:120000,url:'/rest/v1/profiles?select=*',user_id:'private-id',message:'private text',token:'secret-token',email:'private@example.com'}),true);
 await h.api.flush();assert.equal(h.calls.length,1);assert.equal(h.calls[0][0].user_id,'owner-1');
 assert.deepEqual(JSON.parse(JSON.stringify(h.calls[0][0].details)),{category:'profile',method:'GET',status:503,duration_ms:120000});
 assert.equal(h.api.log('ui.click',{id:'secret-button'}),false);
});
test('switching account clears queued events and never attributes old events to new owner',async()=>{
 const h=harness();h.api.configure(h.client,'owner-1','owner');h.api.log('js.error',{error_name:'TypeError'});
 h.api.configure(h.client,'owner-2','owner');h.api.log('js.error',{error_name:'ReferenceError'});await h.api.flush();
 assert.equal(h.calls.length,1);assert.equal(h.calls[0].length,1);assert.equal(h.calls[0][0].user_id,'owner-2');assert.equal(h.calls[0][0].details.error_name,'ReferenceError');
});
test('queue is bounded by the per-minute event cap',async()=>{
 const h=harness();h.api.configure(h.client,'owner-1','owner');let accepted=0;
 for(let i=0;i<40;i++)if(h.api.log('js.error',{error_name:'Error'}))accepted++;
 assert.equal(accepted,30);await h.api.flush();assert.equal(h.calls.flat().length,20);
});
test('no click collection or permanent polling timer',()=>{
 assert.doesNotMatch(source,/addEventListener\(['"]click/);assert.doesNotMatch(source,/setInterval\(/);
 assert.match(source,/MAX_EVENTS_PER_MINUTE=30/);assert.match(source,/MAX_QUEUE=60/);assert.match(source,/document.hidden/);
});
test('module loads before online auth and diagnostics reset on auth transitions',()=>{
 assert.ok(index.includes('<script src="bc-diagnostics.js"></script><script src="online.js"></script>'));
 assert.ok(online.includes('BloodChaosDiagnostics?.configure(client,uid,adminRole)'));
 assert.ok(online.indexOf('BloodChaosDiagnostics?.configure(client,uid,adminRole)')>online.indexOf("client.rpc('bc_current_admin_role')"));
 assert.ok(online.includes('BloodChaosDiagnostics?.configure(null,null,null)'));
 assert.ok(!online.includes('BloodChaosDiagnostics?.configure(client,user.id,null)'));
});
test('network diagnostics classify requests without recording URL paths or response bodies',()=>{
 assert.ok(online.includes("BloodChaosDiagnostics?.log('network.response'"));
 assert.ok(online.includes("BloodChaosDiagnostics?.log('network.error'"));
 assert.ok(online.includes('category,method,status:response.status,duration_ms:durationMs'));
 assert.doesNotMatch(online,/bcDiagQueue|ui\.click/);
});
test('HIKARI voice and Tik Blood report only bounded technical counters',()=>{
 assert.ok(voice.includes("BloodChaosDiagnostics?.log(event,details)"));
 assert.ok(tik.includes('BloodChaosDiagnostics?.log(event, details)'));
 assert.ok(tik.includes("'tik.feed.response'"));
 assert.ok(tik.includes("'tik.feed.failure'"));
 assert.ok(tik.includes("'tik.media.state'"));
});
test('validation workflow runs the owner diagnostics regression suite',()=>{
 assert.ok(workflow.includes('node --test .github/tests/owner-diagnostics-runtime.test.cjs'));
});
test('tracked diagnostics migrations enforce owner-only RLS and never grant anonymous access', () => {
  const first = fs.readFileSync(path.join(root, 'bloodchaos-ban/supabase/migrations/20261218030839_bc_admin_diagnostics_owner_only.sql'), 'utf8');
  const hardening = fs.readFileSync(path.join(root, 'bloodchaos-ban/supabase/migrations/20261218032014_bc_admin_diagnostics_owner_role_policy.sql'), 'utf8');
  for (const sql of [first, hardening]) {
    assert.ok(sql.toLowerCase().includes('for insert'));
    assert.ok(sql.toLowerCase().includes('to authenticated'));
    assert.ok(sql.toLowerCase().includes('for select'));
    assert.ok(sql.includes('(select auth.uid())'));
    assert.ok(sql.includes("public.bc_current_admin_role() = 'owner'"));
    assert.doesNotMatch(sql.toLowerCase(), /to anon/);
  }
  assert.ok(first.toLowerCase().includes('enable row level security'));
  assert.ok(first.includes('revoke all on table public.bc_admin_diagnostics from public, anon, authenticated'));
  assert.ok(first.includes('grant select, insert on table public.bc_admin_diagnostics to authenticated'));
  assert.doesNotMatch(first.toLowerCase(), /grant (update|delete|all)/);
});
