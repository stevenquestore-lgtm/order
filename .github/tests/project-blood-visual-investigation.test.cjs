'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'../../bloodchaos-ban/app/src/main/assets/www');
const js=fs.readFileSync(path.join(root,'bc-project-blood-investigation.js'),'utf8');
const online=fs.readFileSync(path.join(root,'online.js'),'utf8');
const index=fs.readFileSync(path.join(root,'index.html'),'utf8');
const css=fs.readFileSync(path.join(root,'style.css'),'utf8');
const sql=fs.readFileSync(path.join(__dirname,'../../bloodchaos-ban/supabase/migrations/20261218050000_bc_command_center_project_blood_visual_investigation_v6.sql'),'utf8');
const readPolicy=fs.readFileSync(path.join(__dirname,'../../bloodchaos-ban/supabase/migrations/20261218051000_bc_command_center_project_blood_visual_investigation_read_policy_v7.sql'),'utf8');
const assembleFix=fs.readFileSync(path.join(__dirname,'../../bloodchaos-ban/supabase/migrations/20261218053000_bc_command_center_project_blood_visual_investigation_assemble_gate_v9.sql'),'utf8');
test('visual investigation is loaded after the existing campaign without replacing it',()=>{
 assert.ok(index.indexOf("'bc-project-blood-campaign.js'")<index.indexOf("'bc-project-blood-investigation.js'")&&index.indexOf("'bc-project-blood-investigation.js'")<index.indexOf("'bc-project-blood-board.js'"),'PROJECT BLOOD modules must preserve dependency order in the lazy loader');
 assert.match(js,/bc-pbc-secret/);
 assert.match(js,/MutationObserver/);
});
test('client uses the authenticated server RPC for all persistent progress',()=>{
 assert.match(online,/BloodChaosProjectBloodInvestigationAPI/);
 assert.match(online,/bc_command_center_project_blood_investigation_action/);
 for(const action of ['inspect_object','open_container','solve_terminal','assemble_document'])assert.ok(sql.includes("'"+action+"'"));
});
test('server gates the three rooms and validates the three puzzle codes',()=>{
 assert.match(sql,/v_phase>=2/);
 assert.match(sql,/v_phase>=3/);
 assert.match(sql,/v_phase>=5 and v_project_done/);
 for(const code of ['731','0917','0512'])assert.ok(sql.includes("'"+code+"'"));
});
test('server persists unique evidence and requires all evidence before assembling dossier',()=>{
 for(const field of ['inspected_objects','opened_containers','solved_terminals','document_fragments'])assert.ok(sql.includes(field));
 assert.match(sql,/jsonb_array_length\(v_state\.document_fragments\)<>3/);
 assert.match(sql,/document_assembled=true/);
 assert.match(sql,/auth\.uid\(\)/);
 assert.match(sql,/enable row level security/);
 assert.match(sql,/revoke all on function .* from public, anon/);
 assert.match(readPolicy,/using\s*\(\(select auth\.uid\(\)\) = user_id\)/);
 assert.match(assembleFix,/if v_action<>'assemble_document' then/);
});
test('visual interface exposes zoom, terminals, containers, and fragments',()=>{
 for(const marker of ['data-pbi-zoom','data-pbi-solve','data-pbi-open','data-pbi-assemble','bc-pbi-fragments','!isOpen||busy'])assert.ok(js.includes(marker));
 assert.match(css,/\.bc-pbi-lens/);
 assert.match(css,/@media\(max-width:620px\)/);
});
