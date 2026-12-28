'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const server=read('bloodchaos-ban/railway-backend/server.js');
const schema=read('bloodchaos-ban/railway-backend/schema.sql');
const online=read('bloodchaos-ban/app/src/main/assets/www/online.js');

test('Railway account backup stores an additive per-namespace revision',()=>{
 assert.match(schema,/revision bigint not null default 1 check \(revision >= 1\)/);
 assert.match(schema,/alter table bc_user_state add column if not exists revision bigint not null default 1/);
 const route=server.slice(server.indexOf('u.pathname==="/api/state"'),server.indexOf('u.pathname==="/api/tik-blood/video"'));
 assert.match(route,/select payload,updated_at,revision from bc_user_state/);
 assert.match(route,/revision:Number\(r\.rows\[0\]\?\.revision\|\|0\)/);
});

test('backup writes lock the account namespace row and merge only changed keys over the latest payload',()=>{
 const route=server.slice(server.indexOf('u.pathname==="/api/state"'),server.indexOf('u.pathname==="/api/tik-blood/video"'));
 assert.match(route,/insert into bc_user_state\(user_id,namespace,payload\).*on conflict\(user_id,namespace\) do nothing/);
 assert.match(route,/select payload,revision from bc_user_state where user_id=\$1 and namespace=\$2 for update/);
 assert.match(route,/const baseData=b\.baseData/);
 assert.match(route,/const changed=had!==has\|\|\(had&&JSON\.stringify\(baseData\[key\]\)!==JSON\.stringify\(nextData\[key\]\)\)/);
 assert.match(route,/if\(has\)merged\[key\]=nextData\[key\];else delete merged\[key\]/);
 assert.match(route,/revision=revision\+1/);
 assert.match(route,/return send\(res,200,\{ok:true,namespace,data:saved\.rows\[0\]\.payload,revision:Number\(saved\.rows\[0\]\.revision\)/);
});

test('current Railway client sends the remote snapshot as a delta base and adopts the server-merged payload',()=>{
 const sync=online.slice(online.indexOf('async function syncRailwayBackup'),online.indexOf('async function syncLocalBackup'));
 assert.match(sync,/body:JSON\.stringify\(\{data:merged,baseData:remote\}\)/);
 assert.match(sync,/const savedPayload=saved\.data/);
 assert.match(sync,/payload:savedPayload,revision:Number\(saved\.revision\|\|0\)/);
 assert.match(sync,/backupInitialSnapshot=savedPayload/);
 assert.match(sync,/changedDuring/);
});

test('database health endpoint verifies the new additive backup and winter-riddle tables',()=>{
 const health=server.slice(server.indexOf('u.pathname==="/health/db"'),server.indexOf('u.pathname==="/api/auth/signup"'));
 assert.match(health,/to_regclass\('public\.bc_email_tokens'\)/);
 assert.match(health,/to_regclass\('public\.bc_user_state'\)/);
 assert.match(health,/to_regclass\('public\.bc_winter_tree_riddle_answers'\)/);
 assert.match(health,/to_regclass\('public\.bc_winter_tree_riddle_requests'\)/);
 assert.match(health,/table_name='bc_user_state' and column_name='revision'/);
 assert.match(health,/backupRevisionReady/);
 assert.match(health,/winterRiddleTablesReady/);
 assert.match(health,/return send\(res,ok\?200:503/);
});
