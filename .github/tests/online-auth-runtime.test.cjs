'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const online=read('bloodchaos-ban/app/src/main/assets/www/online.js');
const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
const workflow=read('.github/workflows/bloodchaos-ban.yml');

test('signup uses Railway, validates the repeated password and saved-password acknowledgement',()=>{
 assert.match(online,/let signUpBusy=false/);
 assert.match(online,/railwayRequest\('\/api\/auth\/signup'/);
 assert.match(online,/password!==passwordConfirm/);
 assert.match(online,/if\(!saved\)/);
 assert.match(online,/authPasswordSaved/);
 assert.match(html,/id="authPasswordConfirm"/);
 assert.match(html,/id="authPasswordSaved"/);
 assert.match(html,/ЗАРЕГИСТРИРОВАТЬСЯ/);
 assert.doesNotMatch(online,/client\.auth\.signUp|client\.auth\.signInWithPassword/);
});

test('login is single-flight and persists a Railway access/refresh session',()=>{
 assert.match(online,/let signInBusy=false/);
 assert.match(online,/railwayRequest\('\/api\/auth\/login'/);
 assert.match(online,/storeRailwaySession\(result\.session\)/);
 assert.match(online,/localStorage\.setItem\(railwaySessionKey,JSON\.stringify\(railwaySession\)\)/);
 assert.match(online,/if\(signInBusy\)return/);
});

test('Railway session restoration refreshes tokens and validates the authenticated account',()=>{
 const restore=online.slice(online.indexOf('async function restoreRailwaySession'),online.indexOf('async function probeRailwayReachability'));
 assert.match(restore,/railwayRequest\('\/api\/auth\/refresh'/);
 assert.match(restore,/railwayRequest\('\/api\/auth\/me'/);
 assert.match(restore,/localStorage\.removeItem\(railwaySessionKey\)/);
 assert.match(online,/if\(railwaySession&&user\)return true/);
});

test('profile, BCoin and local cloud backups use Railway state and wallet routes',()=>{
 assert.match(online,/railwayRequest\('\/api\/state\?namespace=app_backup'/);
 assert.match(online,/railwayRequest\('\/api\/state\?namespace=app_backup',\{method:'PUT'/);
 assert.match(online,/railwayRequest\('\/api\/coin\/action'/);
 assert.match(online,/railwayRequest\('\/api\/coin\/equipment'/);
});

test('Hikari AI uses a bounded Railway request with abort and retry',()=>{
 assert.match(online,/railwayRequest\('\/api\/hikari\/ai'/);
 assert.match(online,/window\.setTimeout\(\(\)=>controller\.abort\(\),16000\)/);
 assert.match(online,/signal:controller\.signal/);
 assert.match(online,/window\.clearTimeout\(timer\)/);
 assert.match(online,/for\(let attempt=1;attempt<=2;attempt\+\+\)/);
});

test('commander rating, notifications and administration use Railway endpoints',()=>{
 assert.match(online,/railwayRequest\('\/api\/commander\/progress'/);
 assert.match(online,/railwayRequest\('\/api\/notifications\/action'/);
 assert.match(online,/railwayRequest\('\/api\/admin\/action'/);
 assert.match(online,/railwayRequest\('\/api\/admin\/bootstrap'/);
});

test('Supabase SDK, configuration, manual setup and unfinished password recovery are absent from the app UI',()=>{
 assert.doesNotMatch(html,/vendor\/supabase\.js|supabase-config\.js|id="onlineSetup"|id="forgotPassword"|id="authRecoveryPanel"/);
 assert.doesNotMatch(online,/function config\(|const config=/);
 assert.doesNotMatch(online,/saveSupabase|BloodChaosHandleAuthCallback|client\.auth\.resetPasswordForEmail/);
 assert.match(online,/if\(!client\)return;/);
 assert.doesNotMatch(online,/client_wait/);
 assert.doesNotMatch(workflow,/Validate bundled Supabase client configuration|supabase-config\.js/);
});

test('general chat is removed and Tank Duel remains hidden from the player-facing Online page',()=>{
 assert.doesNotMatch(html,/id="globalChat"|id="onlineMessages"|data-online-tab="players"|data-online-tab="ranking"/);
 assert.match(html,/class="duel-hub online-hidden"/);
});
