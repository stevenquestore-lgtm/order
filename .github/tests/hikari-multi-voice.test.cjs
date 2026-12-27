'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');

test('Hikari loads a Railway-hosted Speechify Russian female voice catalog',()=>{
 const voice=read('bloodchaos-ban/app/src/main/assets/www/hikari-voice.js');
 const server=read('bloodchaos-ban/railway-backend/server.js');
 assert.match(voice,/action:'list_voices'/);
 assert.match(voice,/bloodchaos-api-production\.up\.railway\.app\/api\/hikari\/tts/);
 assert.doesNotMatch(voice,/BC_SUPABASE_CONFIG|functions\/v1\/hikari-tts/);
 assert.match(server,/u\.pathname==="\/api\/hikari\/tts"/);
 assert.match(server,/https:\/\/api\.speechify\.ai\/v1\/voices/);
 assert.match(server,/SPEECHIFY_VOICE_ID/);
 assert.match(server,/simba-3\.5/);
 assert.match(server,/preview_audio/);
});

test('Hikari saves the selected voice locally and sends its ID with every generated reply',()=>{
 const voice=read('bloodchaos-ban/app/src/main/assets/www/hikari-voice.js');
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 assert.match(voice,/localStorage\.setItem\(VOICE_STORAGE_KEY,voice\.id\)/);
 assert.match(voice,/voiceId:settings\.voiceId\|\|selectedVoiceId\|\|undefined/);
 assert.match(html,/id="hikariVoiceSelect"/);
 assert.match(html,/id="hikariVoicePreview"/);
 assert.match(voice,/async function preview\(voiceId\)/);
});

test('Speechify validates selected voice IDs against its current Russian female catalog',()=>{
 const server=read('bloodchaos-ban/railway-backend/server.js');
 assert.match(server,/requestedVoiceId&&requestedVoiceId!==configuredVoiceId/);
 assert.match(server,/voices\.some\(voice=>voice\.id===requestedVoiceId\)/);
 assert.match(server,/body\.action==="list_voices"/);
 assert.match(server,/voice_id:voiceId/);
 assert.match(server,/SPEECHIFY_API_KEY/);
 assert.match(server,/limit=listRequest\?4:8/);
 assert.match(server,/hikariVoiceListRequests/);
});

test('Hikari multi-voice UI avoids browser speech but permits native Android fallback',()=>{
 const voice=read('bloodchaos-ban/app/src/main/assets/www/hikari-voice.js');
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 assert.doesNotMatch(voice,/speechSynthesis|SpeechSynthesisUtterance/);
 assert.match(voice,/window\.BloodChaos&&typeof window\.BloodChaos\.speak==='function'/);
 assert.match(html,/ГОЛОС ХИКАРИ/);
});

test('Hikari Android packaging does not depend on an expired fixed HeyGen MP3 URL',()=>{
 const gradle=read('bloodchaos-ban/app/build.gradle');
 assert.doesNotMatch(gradle,/downloadHikariVoicePack|resource2\.heygen\.ai/);
 assert.match(gradle,/downloadHikari3dRuntime/);
 assert.match(gradle,/downloadHikariDefaultModel/);
});
