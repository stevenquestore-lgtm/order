'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const migration=fs.readFileSync(path.join(__dirname,'../../bloodchaos-ban/supabase/migrations/20261218161527_fix_command_center_mastery_json_escaping_v1.sql'),'utf8');

test('PROJECT BLOOD mastery builds JSONB arrays without invalid escaped JSON text',()=>{
 assert.match(migration,/jsonb_build_array\\('bp01','bp02','bp03','bp04','bp05','bp06','bp07','bp08','bp09','bp10'\\)/);
 assert.equal((migration.match(/jsonb_build_array\\('bp01'/g)||[]).length,2);
 assert.match(migration,/jsonb_build_array\\('bp11'\\)/);
 assert.equal(migration.includes('\\\\\\\"bp'),false);
});
test('mastery RPC retains its authenticated security boundary',()=>{
 assert.match(migration,/SECURITY DEFINER/);
 assert.match(migration,/SET search_path TO ''/);
 assert.match(migration,/auth\\.uid\\(\\)/);
 assert.match(migration,/bc_user_is_restricted\\('account_lock'\\)/);
});
