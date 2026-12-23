'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..','..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const www='bloodchaos-ban/app/src/main/assets/www/';
const js=read(www+'hikari-durak.js');
const css=read(www+'hikari-durak.css');
const html=read(www+'index.html');
const online=read(www+'online.js');
const migration=read('bloodchaos-ban/supabase/migrations/20261223163819_hikari_durak_rules_overhaul.sql');

test('Hikari Durak is isolated, reachable from Arcade and has its own responsive overlay',()=>{
 for(const id of ['hikariDurakLaunch','hikariDurakOverlay','hikariDurakLobby','hikariDurakModes','hikariDurakStart','hikariDurakMatch','hikariDurakHand','hikariDurakTable','hikariDurakPickup','hikariDurakFinishAttack','hikariDurakFinishDefense','hikariDurakTransfer','hikariDurakResult','hikariDurakRestart'])assert.ok(html.includes('id="'+id+'"'),id);
 assert.match(html,/hikari-durak\.css/);
 assert.ok(html.includes('<script src="online.js"></script><script src="hikari-durak.js">'));
 assert.match(css,/safe-area-inset-top/);
 assert.match(css,/max-width:370px/);\n assert.match(css,/hd-pair/);\n assert.match(css,/hd-modes/);\n for(const mode of ['podkidnoy','perevodnoy','potainoy'])assert.ok(html.includes('data-mode="'+mode+'"'),mode);
});

test('Durak client uses authenticated server state, legal defense affordance and recovers after network loss',()=>{
 assert.match(online,/BloodChaosDurakAPI=.*bc_hikari_durak_action/);
 assert.match(js,/call\('start'/);
 assert.match(js,/canPlay\?'attack':'defend'/);
 assert.match(js,/move\('pickup'/);
 assert.match(js,/call\('load'/);
 assert.match(js,/session_id/);
 assert.match(js,/canBeat\(/);
 assert.match(js,/ПАРТИЯ СИНХРОНИЗИРОВАНА/);
 assert.match(js,/HikariVoice\?\.speakSequence/);
 assert.match(js,/bc:coins-updated/);
 assert.match(js,/bc:auth-state/);
});

test('Durak rewards are server-authoritative, idempotent and capped at three escalating daily wins',()=>{
 assert.match(migration,/create table if not exists public\.bc_hikari_durak_sessions/);
 assert.match(migration,/create table if not exists public\.bc_hikari_durak_requests/);
 assert.match(migration,/primary key\(user_id,request_id\)/);
 assert.match(migration,/auth\.uid\(\)/);
 assert.match(migration,/bc_user_is_restricted\('account_lock'\)/);
 assert.match(migration,/wins<3/);
 assert.match(migration,/when 0 then 300 when 1 then 350 else 400 end/);
 assert.match(migration,/hikari-durak:'\|\|v_session\.id::text/);
 assert.match(migration,/bc_coin_ledger/);
 assert.match(migration,/grant execute on function public\.bc_hikari_durak_action\(text,jsonb,uuid\) to authenticated/);
 assert.doesNotMatch(migration,/grant execute on function public\.bc_hikari_durak_action\(text,jsonb,uuid\) to public/);
});
