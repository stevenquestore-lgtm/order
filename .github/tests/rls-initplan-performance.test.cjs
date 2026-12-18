'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const migration=fs.readFileSync(path.join(__dirname,'../../bloodchaos-ban/supabase/migrations/20261218161819_optimize_auth_uid_rls_initplans_v1.sql'),'utf8');

test('RLS initplan optimization only rewrites auth.uid() expressions on reviewed tables',()=>{
 assert.match(migration,/replace\(p\.qual,'auth\.uid\(\)','\(select auth\.uid\(\)\)'\)/);
 assert.match(migration,/replace\(p\.with_check,'auth\.uid\(\)','\(select auth\.uid\(\)\)'\)/);
 for(const table of ['chat_messages','direct_messages','duel_authority','duel_rooms','profiles','user_backups','user_blocks','user_reports','xp_ledger'])assert.ok(migration.includes("'"+table+"'"));
 assert.doesNotMatch(migration,/drop policy|create policy/i);
});
