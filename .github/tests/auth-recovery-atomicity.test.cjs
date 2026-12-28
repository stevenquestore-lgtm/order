'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const server=read('bloodchaos-ban/railway-backend/server.js');
const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
const online=read('bloodchaos-ban/app/src/main/assets/www/online.js');

test('signup creates the refresh session inside the same transaction as account and wallet rows',()=>{
 const create=server.slice(server.indexOf('async function createSession'),server.indexOf('async function sendVerification'));
 assert.match(create,/async function createSession\(user,executor=pool\)/);
 assert.match(create,/executor\.query\("insert into bc_sessions/);
 const signup=server.slice(server.indexOf('u.pathname==="/api/auth/signup"'),server.indexOf('u.pathname==="/api/auth/resend-verification"'));
 assert.ok(signup.indexOf('session=await createSession({id,email,username},db)')<signup.indexOf('await db.query("commit")'));
 assert.doesNotMatch(signup,/const session=await createSession\(\{id,email,username\}\);/);
});

test('password reset request does not reveal whether an email belongs to an account',()=>{
 const route=server.slice(server.indexOf('u.pathname==="/api/auth/password-reset/request"'),server.indexOf('u.pathname==="/api/auth/reset"'));
 assert.match(route,/allowAttempt\("password-reset:"\+email,3,60\*60\*1000\)/);
 assert.match(route,/Если аккаунт существует, письмо восстановления будет отправлено/);
 assert.match(route,/select id,email from bc_users where email=\$1/);
 assert.match(route,/return send\(res,200,generic\)/);
});

test('reset token expires, is one-time, updates password and revokes every active session',()=>{
 assert.match(server,/purpose,expires_at\) values\(\$1,\$2,\$3,'reset',now\(\)\+interval '30 minutes'\)/);
 const confirm=server.slice(server.indexOf('u.pathname==="/api/auth/password-reset/confirm"'),server.indexOf('u.pathname==="/api/auth/login"'));
 assert.match(confirm,/purpose='reset' and used_at is null and expires_at>now\(\) returning user_id/);
 assert.match(confirm,/update bc_users set password_hash=\$1/);
 assert.match(confirm,/update bc_sessions set revoked_at=now\(\) where user_id=\$1 and revoked_at is null/);
 assert.match(confirm,/begin/);
 assert.match(confirm,/commit/);
 assert.match(confirm,/rollback/);
});

test('ONLINE exposes the forgot-password control and sends only the account email',()=>{
 assert.match(html,/id="passwordResetRequest"/);
 assert.match(online,/passwordResetRequest'\)\?\.addEventListener/);
 assert.match(online,/\/api\/auth\/password-reset\/request/);
 assert.match(online,/ЕСЛИ АККАУНТ СУЩЕСТВУЕТ/);
 assert.doesNotMatch(online,/passwordResetRequest[\s\S]{0,800}refresh_token/);
});
