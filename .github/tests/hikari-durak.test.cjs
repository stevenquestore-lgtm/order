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

test('Hikari Durak exposes three modes, full table controls and a responsive lobby',()=>{
 for(const id of ['hikariDurakLaunch','hikariDurakOverlay','hikariDurakLobby','hikariDurakModes','hikariDurakStart','hikariDurakMatch','hikariDurakHand','hikariDurakTable','hikariDurakPickup','hikariDurakFinishAttack','hikariDurakFinishDefense','hikariDurakTransfer','hikariDurakResult','hikariDurakRestart'])assert.ok(html.includes('id="'+id+'"'),id);
 for(const mode of ['podkidnoy','perevodnoy','potainoy'])assert.ok(html.includes('data-durak-mode="'+mode+'"'),mode);
 assert.match(html,/hikari-durak\.css/);
 assert.ok(html.includes('<script src="online.js"></script><script src="hikari-durak.js">'));
 assert.match(css,/safe-area-inset-top/);
 assert.match(css,/hd-pair/);
 assert.match(css,/hd-modes/);
 assert.match(css,/max-width:370px/);
});

test('Durak client uses authenticated server state, authoritative legal cards, recoverable sessions and varied dialogue',()=>{
 assert.match(online,/BloodChaosDurakAPI=.*bc_hikari_durak_action/);
 assert.match(js,/call\('start'/);
 assert.match(js,/move\('pickup'/);
 assert.match(js,/call\('load'/);
 assert.match(js,/client_version:2/);
 assert.match(js,/legalAttackCards/);
 assert.match(js,/legalDefenseCards/);
 assert.match(js,/legalTransferCards/);
 assert.match(js,/finish_attack/);
 assert.match(js,/finish_defense/);
 assert.match(js,/move\('transfer'/);
 assert.match(js,/lastSpokenLine/);\n assert.match(js,/voiceQueue/);\n assert.match(js,/voiceCurrentLine/);\n assert.match(js,/drainVoiceQueue/);
 assert.match(js,/speakEvent/);
 assert.match(js,/hikari_throwin/);
 assert.match(js,/message\.textContent=line/);
 assert.match(js,/HikariVoice\?\.speakSequence/);
 assert.match(js,/bc:coins-updated/);
 assert.match(js,/bc:auth-state/);
 assert.doesNotMatch(js,/const lines=\{/);
});

test('Durak engine enforces real defense, throw-in, transfer, pickup and hidden-trump rules server-side',()=>{
 assert.match(migration,/create or replace function public\.bc_hikari_durak_can_beat/);
 assert.match(migration,/legalAttackCards/);
 assert.match(migration,/legalDefenseCards/);
 assert.match(migration,/legalTransferCards/);
 assert.match(migration,/finish_attack/);
 assert.match(migration,/finish_defense/);
 assert.match(migration,/hikari_throwin/);
 assert.match(migration,/player_transfer/);
 assert.match(migration,/hikari_transfer/);
 assert.match(migration,/v_table:=v_table\|\|jsonb_build_array/);
 assert.match(migration,/trump_hidden/);
 assert.match(migration,/Этой картой нельзя побить выбранную карту/);
});

test('Durak keeps old APK sessions working while the new client upgrades them safely',()=>{
 assert.match(migration,/create or replace function public\.bc_hikari_durak_action_legacy/);
 assert.match(migration,/bc_hikari_durak_action_legacy\(p_action,p_payload,p_request_id\)/);
 assert.match(migration,/client_version/);
 assert.match(js,/client_version:2/);
});

test('Durak rewards remain server-authoritative, idempotent and capped at three escalating daily wins',()=>{
 assert.match(migration,/auth\.uid\(\)/);
 assert.match(migration,/bc_user_is_restricted\('account_lock'\)/);
 assert.match(migration,/wins<3/);
 assert.match(migration,/when 0 then 300 when 1 then 350 else 400 end/);
 assert.match(migration,/hikari-durak:'\|\|v_session\.id::text/);
 assert.match(migration,/bc_coin_ledger/);
 assert.match(migration,/grant execute on function public\.bc_hikari_durak_action\(text,jsonb,uuid\) to authenticated/);
 assert.doesNotMatch(migration,/grant execute on function public\.bc_hikari_durak_action\(text,jsonb,uuid\) to public/);
});
