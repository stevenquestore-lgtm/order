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
const migration=read('bloodchaos-ban/supabase/migrations/20261223165806_hikari_durak_rules_overhaul.sql');
const classicMigration=read('bloodchaos-ban/supabase/migrations/20261223174251_hikari_durak_classic_only.sql');
const recoveryMigration=read('bloodchaos-ban/supabase/migrations/20261223182328_hikari_durak_restart_recovery.sql');

test('Hikari Durak exposes only classic 36-card podkidnoy and the correct turn controls',()=>{
 for(const id of ['hikariDurakLaunch','hikariDurakOverlay','hikariDurakLobby','hikariDurakStart','hikariDurakMatch','hikariDurakHand','hikariDurakTable','hikariDurakPickup','hikariDurakFinishAttack','hikariDurakFinishDefense','hikariDurakResult','hikariDurakRestart'])assert.ok(html.includes('id="'+id+'"'),id);
 assert.match(html,/КЛАССИЧЕСКИЙ ПОДКИДНОЙ · 36 КАРТ/);
 assert.doesNotMatch(html,/ПЕРЕВОДНОЙ|ПОТАЙНОЙ|hikariDurakTransfer|data-durak-mode/);
 assert.match(html,/hikari-durak\.css/);
 assert.ok(html.includes('<script src="online.js"></script><script src="hikari-durak.js">'));
 assert.match(css,/safe-area-inset-top/);
 assert.match(css,/hd-pair/);
 assert.match(css,/hd-classic-rules/);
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
 assert.match(js,/finish_attack/);
 assert.match(js,/finish_defense/);
 assert.match(js,/lastSpokenLine/);
 assert.match(js,/voiceQueue/);
 assert.match(js,/voiceCurrentLine/);
 assert.match(js,/drainVoiceQueue/);
 assert.match(js,/speakEvent/);
 assert.match(js,/hikari_throwin/);
 assert.match(js,/message\.textContent=line/);
 assert.match(js,/HikariVoice\?\.speakSequence/);
 assert.match(js,/bc:coins-updated/);
 assert.match(js,/bc:auth-state/);
 assert.doesNotMatch(js,/const lines=\{/);
});

test('Durak engine enforces classic podkidnoy rules and returns the attack to the player after a successful defense',()=>{
 assert.match(migration,/create or replace function public\.bc_hikari_durak_can_beat/);
 assert.match(migration,/legalAttackCards/);
 assert.match(migration,/legalDefenseCards/);
 assert.match(migration,/finish_attack/);
 assert.match(migration,/finish_defense/);
 assert.match(migration,/hikari_throwin/);
 assert.match(migration,/v_table:=v_table\|\|jsonb_build_array/);
 assert.match(migration,/Этой картой нельзя побить выбранную карту/);
 assert.match(classicMigration,/v_phase:='player_attack';\s*v_defender_limit:=0;\s*v_event:='player_attack';\s*v_message:='Отлично отбился/);
 assert.match(classicMigration,/v_mode<>'podkidnoy'/);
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

test('Durak exposes a real restart button and safely recovers expired server sessions',()=>{
 assert.ok(html.includes('id="hikariDurakRestartMatch"'));
 assert.match(js,/async function restartGame\(/);
 assert.match(js,/call\('start',\{mode:'podkidnoy',restart:true\}/);
 assert.match(js,/function showExpired\(/);
 assert.match(js,/recovered\.status!=='active'/);
 assert.match(recoveryMigration,/coalesce\(p_payload->>'restart','false'\)='true'/);
 assert.match(recoveryMigration,/set status='expired',finished_at=clock_timestamp\(\),updated_at=clock_timestamp\(\)/);
 assert.match(recoveryMigration,/return jsonb_build_object\('session_id',v_session\.id,'status','expired'/);
});


test('Durak awards the win to the player who empties their hand, not the opponent, after successful defense',()=>{
 const fix=read('bloodchaos-ban/supabase/migrations/20261224190000_hikari_durak_winner_resolution.sql');
 assert.match(fix,/if cardinality\(v_deck\)=0 and cardinality\(v_ah\)=0 then\s+v_winner:='ai'/);
 assert.match(fix,/elsif cardinality\(v_deck\)=0 and cardinality\(v_ph\)=0 then\s+v_winner:='player'/);
 assert.match(fix,/Persist the final hands, deck and table even when this action ends the match/);
 assert.match(fix,/v_state:=jsonb_set\(v_state,'\{player_hand\}',to_jsonb\(v_ph\),true\)/);
 assert.match(fix,/v_state:=jsonb_set\(v_state,'\{ai_hand\}',to_jsonb\(v_ah\),true\)/);
 assert.match(fix,/if v_winner='player' then[\s\S]*?bc_coin_ledger/);
});


test('completed Durak result offers both rematch and a real exit back to the app',()=>{
 assert.match(html,/id="hikariDurakRestart">РЕВАНШ/);
 assert.match(html,/id="hikariDurakExit">ВЫЙТИ ИЗ ИГРЫ/);
 assert.match(js,/\$\('hikariDurakExit'\)\.addEventListener\('click',close\)/);
 assert.match(js,/function close\(\)\{if\(busy\)return;hide\(\);if\(game\)setStatus\('ПАРТИЯ СОХРАНЕНА · МОЖНО ВЕРНУТЬСЯ'\)\}/);
});


test('post-match exit action has distinct mobile-friendly styling',()=>{
 assert.match(css,/hd-result-actions/);
 assert.match(css,/hd-result-actions \.hd-exit/);
});
