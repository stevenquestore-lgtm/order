'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');

test('The Android client no longer loads or configures Supabase at runtime',()=>{
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 const online=read('bloodchaos-ban/app/src/main/assets/www/online.js');
 assert.doesNotMatch(html,/vendor\/supabase\.js|supabase-config\.js|id="onlineSetup"/);
 assert.doesNotMatch(online,/function config\(|const config=/);
 assert.doesNotMatch(online,/saveSupabase/);
 assert.match(online,/railwayRequest\('\/api\/auth\/signup'/);
 assert.match(online,/railwayRequest\('\/api\/auth\/login'/);
});

test('Hikari Speechify catalogue and playback are independent of Supabase',()=>{
 const voice=read('bloodchaos-ban/app/src/main/assets/www/hikari-voice.js');
 const server=read('bloodchaos-ban/railway-backend/server.js');
 assert.match(voice,/bloodchaos-api-production\.up\.railway\.app\/api\/hikari\/tts/);
 assert.doesNotMatch(voice,/BC_SUPABASE_CONFIG|functions\/v1\/hikari-tts/);
 assert.match(server,/u\.pathname==="\/api\/hikari\/tts"/);
 assert.match(server,/SPEECHIFY_API_KEY/);
});

test('The production Android workflow no longer requires a Supabase client config',()=>{
 const workflow=read('.github/workflows/bloodchaos-ban.yml');
 assert.doesNotMatch(workflow,/Validate bundled Supabase client configuration|supabase-config\.js/);
 assert.match(read('bloodchaos-ban/railway-backend/server.js'),/speechifyConfigured:!!SPEECHIFY_API_KEY/);
 assert.match(workflow,/Verify Railway production API and account registration database before release/);
 assert.match(workflow,/account registration schema are ready/);
 assert.doesNotMatch(workflow,/api\/hikari\/tts/);
});
