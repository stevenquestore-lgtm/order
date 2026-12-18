'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'../../bloodchaos-ban/app/src/main/assets/www');
const js=fs.readFileSync(path.join(root,'bc-project-blood-board.js'),'utf8');
const online=fs.readFileSync(path.join(root,'online.js'),'utf8');
const index=fs.readFileSync(path.join(root,'index.html'),'utf8');
const css=fs.readFileSync(path.join(root,'style.css'),'utf8');
const sql=fs.readFileSync(path.join(__dirname,'../../bloodchaos-ban/supabase/migrations/20261218060000_bc_command_center_project_blood_investigation_board_v10.sql'),'utf8');
const gate=fs.readFileSync(path.join(__dirname,'../../bloodchaos-ban/supabase/migrations/20261218061000_bc_command_center_project_blood_board_identity_gate_v11.sql'),'utf8');
test('the deduction board loads after the existing campaign and visual investigation',()=>{
 assert.ok(index.indexOf("'bc-project-blood-investigation.js'")<index.indexOf("'bc-project-blood-board.js'"),'investigation must load before the board');
 assert.match(js,/bc-pbc-secret/);
 assert.match(js,/MutationObserver/);
});
test('all photo, document and suspect cards are represented in the board',()=>{
 for(const id of ['photo_voiceprint','photo_operator_badge','photo_core_chamber','doc_service_log','doc_founder_manifest','doc_identity_key','doc_origin_record','suspect_architect','suspect_archivist','suspect_external'])assert.ok(js.includes(id),id);
 assert.match(js,/СОЕДИНИТЬ/);
 assert.match(js,/ЗАВЕРШИТЬ РАССЛЕДОВАНИЕ/);
});
test('the client sends evidence links to the authenticated server RPC',()=>{
 assert.match(online,/BloodChaosProjectBloodBoardAPI/);
 assert.match(online,/bc_command_center_project_blood_board_action/);
 assert.match(js,/api\(name,nodes\)/);
 assert.match(js,/action\('connect',Array\.from\(selected\)\)/);
 assert.match(js,/action\('submit'\)/);
});
test('server gates access on the completed campaign and all six secret clues',()=>{
 assert.match(sql,/v_campaign\.current_phase\s*>=\s*5/);
 assert.match(sql,/v_base\.project_blood_completed_at\s+is not null/);
 assert.match(sql,/v_clue_count\s*>=\s*6/);
});
test('server validates exact deduction combinations and stores successful links',()=>{
 for(const id of ['internal_command','voice_identity','origin_creator'])assert.ok(sql.includes(id),id);
 assert.match(sql,/verified_links\s*=\s*verified_links\s*\|\|\s*jsonb_build_array\(v_link\)/);
 assert.match(sql,/attempts\s*=\s*attempts\s*\+\s*1/);
 assert.match(sql,/completed_at\s*=\s*clock_timestamp\(\)/);
 assert.match(sql,/jsonb_array_length\(v_state\.verified_links\)\s*<\s*3/);
});
test('server state is private and function rejects unauthenticated callers',()=>{
 assert.match(sql,/enable row level security/);
 assert.match(sql,/revoke all on table .* from public, anon, authenticated/);
 assert.match(sql,/auth\.uid\(\)/);
 assert.match(sql,/bc_user_is_restricted\('account_lock'\)/);
 assert.match(sql,/revoke all on function .* from public, anon/);
 assert.match(sql,/grant execute on function .* to authenticated/);
});
test('the final identity reveal requires a completed board without resetting legacy reveals',()=>{
 assert.match(gate,/before update of secret_identity_revealed/);
 assert.match(gate,/new\.secret_identity_revealed and not old\.secret_identity_revealed/);
 assert.match(gate,/b\.completed_at is not null/);
 assert.match(js,/revealButton\.disabled=busy\|\|!completed/);
 assert.match(js,/СНАЧАЛА ДОКАЖИ ВЕРСИЮ НА ДОСКЕ/);
});
test('board styling supports mobile layouts and selectable evidence cards',()=>{
 assert.match(css,/\.bc-pbb-panel/);
 assert.match(css,/\.bc-pbb-card\.is-selected/);
 assert.match(css,/@media\(max-width:720px\)/);
 assert.match(css,/@media\(max-width:420px\)/);
});
