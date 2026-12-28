'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const server=read('bloodchaos-ban/railway-backend/server.js');
const online=read('bloodchaos-ban/app/src/main/assets/www/online.js');
const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
const schema=read('bloodchaos-ban/railway-backend/schema.sql');

test('signup creates the user, profile, wallet and session in one database transaction',()=>{
 assert.match(server,/async function createSession\(user,executor=pool\)/);
 const start=server.indexOf('if\(req.method==="POST"&&u.pathname==="\/api\/auth\/signup"');
 const end=server.indexOf('if(req.method==="POST"&&u.pathname==="/api/auth/password-reset/request")',start);
 const route=server.slice(start,end);
 assert.match(route,/await db\.query\("begin"\)/);
 assert.match(route,/session=await createSession\(\{id,email,username\},db\)/);
 assert.match(route,/await db\.query\("commit"\)/);
 assert.match(route,/await db\.query\("rollback"\)/);
 assert.ok(route.indexOf('createSession({id,email,username},db)')<route.indexOf('await db.query("commit")'));
});

test('password reset requests do not reveal whether an email is registered',()=>{
 const start=server.indexOf('u.pathname==="/api/auth/password-reset/request"');
 const end=server.indexOf('u.pathname==="/api/auth/reset"',start);
 const route=server.slice(start,end);
 assert.match(route,/const generic=\{ok:true,message:/);
 assert.match(route,/return send\(res,200,generic\)/);
 assert.match(route,/allowAttempt\("password-reset:"\+email,3,/);
 assert.match(route,/if\(found\.rowCount\)\{try\{await issuePasswordReset/);
 const issuer=server.slice(server.indexOf('async function issuePasswordReset'),server.indexOf('async function issueVerification'));
 assert.match(issuer,/purpose,expires_at\) values\(\$1,\$2,\$3,'reset',now\(\)\+interval '30 minutes'\)/);
 assert.match(issuer,/sha\(token\)/);
});

test('reset confirmation is single-use, expires, hashes the new password and revokes existing sessions',()=>{
 const start=server.indexOf('u.pathname==="/api/auth/password-reset/confirm"');
 const end=server.indexOf('u.pathname==="/api/auth/login"',start);
 const route=server.slice(start,end);
 assert.match(route,/update bc_email_tokens set used_at=now\(\).*purpose='reset'.*used_at is null and expires_at>now\(\) returning user_id/);
 assert.match(route,/const passwordHash=await hashPassword\(password\)/);
 assert.match(route,/update bc_users set password_hash=\$1,updated_at=now\(\) where id=\$2/);
 assert.match(route,/update bc_sessions set revoked_at=now\(\) where user_id=\$1 and revoked_at is null/);
 assert.match(route,/await db\.query\("begin"\)/);
 assert.match(route,/await db\.query\("commit"\)/);
 assert.match(route,/await db\.query\("rollback"\)/);
});

test('the recovery form is served without caching and the app exposes the email-based reset action',()=>{
 assert.match(server,/if\(req.method==="GET"&&u\.pathname==="\/api\/auth\/reset"\)/);
 assert.match(server,/function sendHtml\(res,status,html\)/);
 assert.match(server,/"Cache-Control":"no-store"/);
 assert.match(html,/id="passwordResetRequest"/);
 assert.match(online,/\/api\/auth\/password-reset\/request/);
 assert.match(online,/ЕСЛИ АККАУНТ СУЩЕСТВУЕТ/);
});

test('the existing email-token schema supports expiring one-time reset tokens without a new migration',()=>{
 assert.match(schema,/create table if not exists bc_email_tokens/);
 assert.match(schema,/token_hash text not null unique/);
 assert.match(schema,/purpose text not null check \(purpose in \('verify','reset'\)\)/);
 assert.match(schema,/expires_at timestamptz not null/);
 assert.match(schema,/used_at timestamptz/);
});
