'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
test('Hikari exposes only verified active Russian female HeyGen voices and keeps Alisa as the default',()=>{
 const voice=read('bloodchaos-ban/app/src/main/assets/www/hikari-voice.js');
 const tts=read('supabase/functions/hikari-tts/index.ts');
 const ids=['cb404f2d35334184839c66cbab7937b2','86c8273fd10b407092f725aa3d9ebb4a','e73c775c2e6f4400a125dd6ee2f07e2e','655364e79506483a8f768ba50199cbb4','cc484a0bd95445c589a86316513cc64c','1az9h58igeqXtVLsW4FP','PRIrTq8BsZXJnFV4mUD2','U9FnQtfVsN1sKGhJSIm6'];
 for(const id of ids){assert.ok(voice.includes(id),'client catalog missing '+id);assert.ok(tts.includes(id),'server allowlist missing '+id)}
 assert.match(voice,/DEFAULT_VOICE_ID='cb404f2d35334184839c66cbab7937b2'/);
 assert.match(tts,/const DEFAULT_VOICE_ID = "cb404f2d35334184839c66cbab7937b2"/);
});
test('Hikari voice choice persists locally and every generated reply sends the selected voice ID',()=>{
 const voice=read('bloodchaos-ban/app/src/main/assets/www/hikari-voice.js');
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 assert.match(voice,/bc_hikari_voice_v1/);
 assert.match(voice,/localStorage\\.setItem\\(VOICE_STORAGE_KEY,voice\\.id\\)/);
 assert.match(voice,/voiceId:settings\\.voiceId\\|\\|selectedVoice\\(\\)\\.id/);
 assert.match(html,/id="hikariVoiceSelect"/);
 assert.match(html,/id="hikariVoicePreview"/);
 assert.match(voice,/async function preview\\(voiceId\\)/);
});
test('Hikari voice endpoint keeps old clients on Alisa and rejects arbitrary voice IDs',()=>{
 const tts=read('supabase/functions/hikari-tts/index.ts');
 assert.match(tts,/body\\.voiceId !== undefined && !ALLOWED_VOICE_IDS\\.has\\(requestedVoiceId\\)/);
 assert.match(tts,/requestedVoiceId \\|\\| DEFAULT_VOICE_ID/);
 assert.match(tts,/voice_id: voiceId/);
 assert.match(tts,/const suppliedKey = req\\.headers\\.get\\("apikey"\\)/);
 assert.match(tts,/recent\\.length >= 8/);
});
test('Hikari multi-voice UI does not add browser or Android fallback speech',()=>{
 const voice=read('bloodchaos-ban/app/src/main/assets/www/hikari-voice.js');
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 assert.doesNotMatch(voice,/speechSynthesis|SpeechSynthesisUtterance|BloodChaos\\.speak/);
 assert.match(html,/ГОЛОС ХИКАРИ/);
});
