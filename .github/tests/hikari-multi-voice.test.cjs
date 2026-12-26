'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
test('Hikari loads a live Speechify Russian female voice catalog and keeps the configured voice as default',()=>{
 const voice=read('bloodchaos-ban/app/src/main/assets/www/hikari-voice.js');
 const tts=read('bloodchaos-ban/railway-backend/server.js');
 assert.match(voice,/action:'list_voices'/);\n assert.match(voice,/bloodchaos-api\\.production\\.up\\.railway\\.app\\/api\\/hikari\\/tts/);\n assert.doesNotMatch(voice,/BC_SUPABASE_CONFIG|functions\\/v1\\/hikari-tts/);
 assert.match(voice,/bc_hikari_voice_v1/);
 assert.match(tts,/https:\/\/api\.speechify\.ai\/v1\/voices/);
 assert.match(tts,/SPEECHIFY_VOICE_ID/);
 assert.match(tts,/simba-3\.5/);
 assert.match(tts,/preview_audio/);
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
test('Speechify validates selected voice IDs against its own current Russian female catalog',()=>{
 const tts=read('bloodchaos-ban/railway-backend/server.js');
 assert.match(tts,/requestedVoiceId !== configuredVoiceId/);
 assert.match(tts,/voices\.some\(voice => voice\.id === requestedVoiceId\)/);
 assert.match(tts,/body\.action === "list_voices"/);
 assert.match(tts,/voice_id: voiceId/);
 assert.match(tts,/SPEECHIFY_API_KEY/);
 assert.match(tts,/requestLimit = isVoiceListRequest \? 4 : 8/);
 assert.match(tts,/voiceListRequests/);
});
test('Hikari multi-voice UI does not add browser or Android fallback speech',()=>{
 const voice=read('bloodchaos-ban/app/src/main/assets/www/hikari-voice.js');
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 assert.doesNotMatch(voice,/speechSynthesis|SpeechSynthesisUtterance|BloodChaos\.speak/);
 assert.match(html,/ГОЛОС ХИКАРИ/);
});

test('Hikari Android packaging does not depend on an expired fixed HeyGen MP3 URL',()=>{
 const gradle=read('bloodchaos-ban/app/build.gradle');
 assert.doesNotMatch(gradle,/downloadHikariVoicePack|resource2\.heygen\.ai/);
 assert.match(gradle,/downloadHikari3dRuntime/);
 assert.match(gradle,/downloadHikariDefaultModel/);
});
