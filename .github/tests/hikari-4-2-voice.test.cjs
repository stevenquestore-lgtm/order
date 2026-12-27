'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, 'bloodchaos-ban/app/src/main/assets/www', file), 'utf8');

test('HIKARI 4.2 exposes sentence-aware speech sequencing for long answers', () => {
 const voice=read('hikari-voice.js'),ai=read('hikari-ai.js');
 assert.match(voice,/function splitSpeech\(line,maxLength=260\)/);
 assert.match(voice,/async function speakSequence\(/);
 assert.match(voice,/speakDynamic\(chunks\[index\].*fromSequence:true,keepFeedPaused:true,preserveElement:true/);
 assert.match(ai,/const speakHikariAnswer=.*speakSequence\|\|api\?\.speakDynamic/);
 assert.match(ai,/async function speakLastAnswer\(\)/);
 assert.match(ai,/speakHikariAnswer\(lastSpokenAnswer,bubble,lastSpokenEmotion,setSpeaking\)/);
});

test('HIKARI 4.2 keeps each speech chunk bounded and stops queued speech on explicit stop', () => {
 const voice=read('hikari-voice.js');
 assert.match(voice,/if\(!preserveSequence\)sequenceToken\+\+/);
 assert.match(voice,/if\(token!==sequenceToken\)return false/);
 assert.match(voice,/stop\(false\);const token=\+\+sequenceToken/);
 assert.match(voice,/const chunks=splitSpeech\(line,260\)/);
 assert.match(voice,/index<chunks\.length-1\)await wait\(180\)/);
});

test('HIKARI 4.2 avoids wasteful retries for client errors and offline requests', () => {
 const voice=read('hikari-voice.js');
 assert.match(voice,/function canUseNetwork\(\)/);
 assert.match(voice,/if\(typeof status\.internet==='boolean'\)return status\.internet/);
 assert.match(voice,/return typeof navigator==='undefined'\|\|navigator\.onLine!==false/);
 assert.match(voice,/async function fetchVoiceCatalog\(url\)/);
 assert.match(voice,/bloodchaos-api-production\.up\.railway\.app\/api\/hikari\/tts/);
 assert.doesNotMatch(voice,/BC_SUPABASE_CONFIG|functions\/v1\/hikari-tts/);
 assert.match(voice,/signal:controller\.signal/);
 assert.match(voice,/response\.status===425\|\|response\.status===429\|\|response\.status>=500/);
 assert.match(voice,/error\.retryable=response\.status!==503&&\(response\.status===408\|\|response\.status===425\|\|response\.status===429\|\|response\.status>=500\)/);
 assert.match(voice,/error\.retryable=!detail\.includes\('SPEECHIFY_API_KEY'\)&&\(response\.status>=500\|\|response\.status===408\)/);
 assert.match(voice,/if\(error&&error\.retryable===false\)break/);
 assert.match(voice,/for\(let attempt=1;attempt<=3;attempt\+\+\)/);
});

test('HIKARI 4.2 prefers Speechify and uses only the native Android fallback when unavailable', () => {
 const voice=read('hikari-voice.js'),gradle=fs.readFileSync(path.join(root,'bloodchaos-ban/app/build.gradle'),'utf8');
 assert.doesNotMatch(voice,/speechSynthesis|SpeechSynthesisUtterance/);
 assert.match(voice,/window\.BloodChaos\.speak\(String\(line\|\|''\)\.trim\(\)\.slice\(0,2500\)\)/);
 assert.match(voice,/hikari\.tts\.native_fallback/);
 assert.match(voice,/Speechify multi-voice/);
 assert.match(gradle,/versionCode\s+[1-9]\d*/);assert.match(gradle,/versionName\s+'\d+\.\d+\.\d+'/);
});


test('HIKARI does not depend on the retired BCoin Central screen', () => {
 const ai=read('hikari-ai.js');
 assert.doesNotMatch(ai,/renderCentralGuide|bcoin-central|BCOIN CENTRAL/);
 assert.match(ai,/const setReply=text=>/);
});
