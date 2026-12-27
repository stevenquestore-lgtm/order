'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '../..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const assertAppVersion = gradle => {
  const code = Number(gradle.match(/versionCode\s+(\d+)/)?.[1]);
  const name = gradle.match(/versionName\s+'([^']+)'/)?.[1] || '';
  assert.ok(Number.isInteger(code) && code > 0, 'Android versionCode must be a positive integer');
  assert.match(name, /^\d+\.\d+\.\d+$/, 'Android versionName must be semantic version text');
};

class MockAudio {
  static instances = [];
  constructor(url) {
    this.url = url;
    this.readyState = 1;
    this.duration = 360;
    this.seekable = { length: 1 };
    this.paused = true;
    this._currentTime = 0;
    this.listeners = new Map();
    this.playCalls = [];
    MockAudio.instances.push(this);
  }
  addEventListener(type, fn, options = {}) {
    const list = this.listeners.get(type) || [];
    list.push({ fn, once: !!options.once });
    this.listeners.set(type, list);
  }
  removeEventListener(type, fn) {
    const list = this.listeners.get(type) || [];
    this.listeners.set(type, list.filter(x => x.fn !== fn));
  }
  dispatch(type) {
    const list = [...(this.listeners.get(type) || [])];
    for (const item of list) {
      item.fn();
      if (item.once) this.removeEventListener(type, item.fn);
    }
  }
  get currentTime() { return this._currentTime; }
  set currentTime(value) {
    this._currentTime = Number(value);
    queueMicrotask(() => this.dispatch('seeked'));
  }
  play() {
    this.paused = false;
    this.playCalls.push(this._currentTime);
    return Promise.resolve();
  }
  pause() { this.paused = true; }
  load() {
    this.readyState = 1;
    queueMicrotask(() => this.dispatch('loadedmetadata'));
  }
}

function loadVoice() {
  MockAudio.instances = [];
  const math = Object.create(Math);
  math.random = () => 0;
  const sandbox = {
    window: {},
    document: { baseURI: 'file:///bloodchaos/index.html' },
    Audio: MockAudio,
    URL,
    Math: math,
    setTimeout,
    clearTimeout,
    console
  };
  vm.runInNewContext(read('bloodchaos-ban/app/src/main/assets/www/hikari-voice.js'), sandbox);
  return sandbox.window.HikariVoice;
}

test('Hikari uses generated speech instead of replaying fixed MP3 intro cues', () => {
  const voice = loadVoice();
  assert.equal(voice.speak('Пора на патруль!'), false, 'legacy fixed-cue playback stays disabled');
  assert.equal(MockAudio.instances.length, 0, 'ordinary lines must not replay an unrelated audio intro');
  assert.equal(typeof voice.speakDynamic, 'function', 'AI replies use generated per-line audio');
  assert.equal(typeof voice.browserFallback, 'undefined', 'Hikari must use Speechify only; no reserve voice');
});

test('unknown Hikari text does not accidentally play the first intro cue', () => {
  const voice = loadVoice();
  assert.equal(voice.speak('Совершенно уникальный фрагмент без совпадений'), false);
  assert.equal(MockAudio.instances.length, 0);
});

test('Hikari splits long replies into sentence-aware chunks within the TTS size limit', () => {
  const voice = loadVoice();
  const source = Array.from({length: 40}, (_, i) => `Предложение ${i + 1} содержит полезную подсказку.`).join(' ');
  const chunks = voice.splitSpeech(source);
  assert.ok(chunks.length > 1, 'long answers must be split into sequential speech chunks');
  assert.ok(chunks.every(chunk => chunk.length <= 260), 'each generated speech request must stay within 260 characters');
  assert.equal(chunks.join(' '), source, 'chunking must preserve the complete spoken text and punctuation');
  assert.equal(typeof voice.speakSequence, 'function', 'the public Hikari voice API exposes the sequence player');
});

test('Hikari keeps only lightweight account-scoped quest events, not an autonomous pet memory loop',()=>{
 const source=read('bloodchaos-ban/app/src/main/assets/www/hikari-personality.js');
 assert.match(source,/bc_hikari_personality_v1:'\+uid/);
 assert.match(source,/function gameEvent\(detail\)/);
 assert.match(source,/lastGameEvent/);
 assert.match(source,/window\.addEventListener\('bc:game-event'/);
 assert.doesNotMatch(source,/memories|lastThoughtAt|function react\(|function greet\(|function make\(|setInterval|bc:pet-action-complete|bc:xp-awarded|bc:pet-milestone/);
 assert.doesNotMatch(source,/speakDynamic|HikariVoice/,'quest event capture must not start autonomous voice lines');
});

test('the legacy app does not force voice on or run a second welcome speech', () => {
  const app = read('bloodchaos-ban/app/src/main/assets/www/app.js');
  assert.match(app, /pet\.voiceEnabled=pet\.voiceEnabled!==false;/, "Hikari voice should preserve the user's saved enabled preference");
  assert.match(app, /if\(!speak\|\|!pet\.voiceEnabled\)return/, 'ordinary speech must respect the saved mute preference');
  assert.match(app, /function runVoiceTest\(\)\{if\(!pet\.voiceEnabled\)\{pet\.voiceEnabled=true;save\(\);render\(\)\}voiceTest\(\)\}/, 'an explicit user voice test may re-enable speech');
  assert.doesNotMatch(app, /petWelcomedThisSession|say\(comeback,pet\.voiceEnabled\)/, 'legacy duplicate greetings must be removed');
});

test('Hikari keeps account-scoped quest context without loading the retired companion OS',()=>{
 const personality=read('bloodchaos-ban/app/src/main/assets/www/hikari-personality.js');
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 assert.match(personality,/bc_hikari_personality_v1:'\+uid/);
 assert.match(personality,/lastGameEvent/);
 assert.doesNotMatch(personality,/supabase\.from\s*\(|memories|setInterval/);
 assert.doesNotMatch(html,/pet-companion-os\.js|pet-brain\.js/);
});

test('Hikari UI is a compact voiced guide without learning and memory panels', () => {
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  const pet = html.slice(html.indexOf('<section id="pet"'), html.indexOf('<section id="music"'));
  assert.ok(pet.includes('hikari-avatar-art'), 'the Hikari character art remains visible');
  assert.ok(pet.includes('id="hikariListenButton"') && pet.includes('id="hikariVoiceStatus"'), 'voice input remains available');
  assert.ok(pet.includes('id="hikariChatForm"') && pet.includes('id="hikariChatInput"'), 'a compact text fallback remains available');
  assert.ok(pet.includes('id="hikariReplyShell"') && pet.includes('id="petSpeech"'), 'Hikari replies appear beside her character');
  for (const id of ['hikariRandom','hikariKnowledge','hikariFun','hikariGuideExplain','hikariGuideSteps','hikariGuideNext','hikariGuideError','hikariMemoryPanel','hikariLearningPanel']) {
   assert.equal(pet.includes('id="'+id+'"'), false, 'redundant Hikari UI must stay removed: '+id);
  }
  assert.equal(html.includes('<script src="hikari-memory.js"></script>'), false, 'unused memory UI module must not load');
  assert.equal(html.includes('<script src="hikari-learning.js"></script>'), false, 'unused learning UI module must not load');
  assert.ok(html.includes('<script src="hikari-ai.js"></script>'), 'Hikari AI voice module must load');
  assert.ok(html.includes('<script src="hikari-guide.js"></script>'), 'contextual guide engine remains available to voice/chat');
});

// BCOIN CENTRAL is retired; Hikari must not depend on that screen.
test('Hikari assistant stays independent of the retired BCOIN CENTRAL screen and keeps voice replies',()=>{
 const ai=read('bloodchaos-ban/app/src/main/assets/www/hikari-ai.js');
 assert.doesNotMatch(ai,/renderCentralGuide|centralGuideCard|bcoin-central|BCOIN CENTRAL/);
 assert.match(ai,/const setReply=text=>/);
 assert.match(ai,/speakHikariAnswer\(answer,bubble/);
 assert.match(ai,/speakSequence\|\|api\?\.speakDynamic/);
});

test('Hikari voice retries Speechify and has a playback progress watchdog without a reserve voice', () => {
  const voice = read('bloodchaos-ban/app/src/main/assets/www/hikari-voice.js');
  const java = read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/MainActivity.java');
  const app = read('bloodchaos-ban/app/src/main/assets/www/app.js');
  assert.match(app, /petConnectionStatus/);
  assert.match(app, /petServerError/);
  assert.doesNotMatch(voice, /browserFallback|speechSynthesis|SpeechSynthesisUtterance/, 'no browser or system reserve voice is allowed');
  assert.match(voice, /for\(let attempt=1;attempt<=3;attempt\+\+\)/, 'Speechify gets three attempts');
  assert.match(voice, /playbackTimer=setTimeout/);
  assert.match(voice, /audio\.onplay=/, 'the VRM mouth animation follows actual Speechify playback');
  assert.match(java, /petSpeechLastStartedAt\(\)/);
  assert.match(java, /petSpeechLastStartedAt = System\.currentTimeMillis\(\)/);
});

test('Hikari voice input shows live transcript and relies on automatic Android silence endpointer', () => {
  const java = read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/MainActivity.java');
  const ai = read('bloodchaos-ban/app/src/main/assets/www/hikari-ai.js');
  assert.match(java, /onPartialResults\(Bundle partialResults\)[\s\S]*?notifyHikariVoice\("partial", liveText\)/);
  assert.doesNotMatch(java, /EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS|EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS/);
  assert.match(ai, /state==='partial'[\s\S]*?setReply\('Ты: '\+text\)/);
  assert.match(ai, /recognition\.interimResults=false/, 'the 1.6.7 browser fallback submits the completed phrase automatically');
  assert.match(ai, /listening\?'🎙 СЛУШАЮ ТЕБЯ…'/);
  assert.doesNotMatch(ai, /ОСТАНОВИТЬ/, 'normal hands-free conversation must not require a stop button');
  assert.match(java, /EXTRA_PREFER_OFFLINE, false/, 'online speech recognition must be preferred');
  assert.match(java, /lastPartialText\[0\]/, 'partial words must be sent to BLOOD AI if Android omits a final result');
  assert.match(java, /notifyHikariVoice\("level"/, 'the UI must report when microphone audio reaches Android');
});

test('Hikari voice input has a visible microphone button and text reply area', () => {
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  const app = read('bloodchaos-ban/app/src/main/assets/www/app.js');
  const css = read('bloodchaos-ban/app/src/main/assets/www/style.css');
  const ai = read('bloodchaos-ban/app/src/main/assets/www/hikari-ai.js');
  assert.ok(html.includes('id="hikariListenButton"') && html.includes('id="hikariVoiceStatus"'));
  assert.match(app, /pet\.voiceEnabled=pet\.voiceEnabled!==false;/);
  assert.match(ai, /window\.BloodChaos\.startVoiceRecognition/);
  assert.match(ai, /setReply\(answer\)/);
  assert.match(css, /\.hikari-voice-bar/);
});

test('Android fallback prefers a feminine Russian voice for Hikari', () => {
  const java = read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/MainActivity.java');
  assert.match(java, /candidateFemale/);
  assert.match(java, /bestFemale/);
  assert.match(java, /petSpeech\.setPitch\(1\.08f\)/);
});


test('Hikari uses a rigged 3D VRM model with expression controls and choreographed movement', () => {
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  const app = read('bloodchaos-ban/app/src/main/assets/www/app.js');
  const css = read('bloodchaos-ban/app/src/main/assets/www/style.css');
  const vrm = read('bloodchaos-ban/app/src/main/assets/www/hikari-vrm.js');
  const start = html.indexOf('<div class="hikari-vrm-stage"');
  const end = html.indexOf('</div>', start);
  const art = html.slice(start, end);
  assert.match(art, /id="hikariVrmCanvas"/, 'the character must render to a real WebGL canvas');
  assert.match(vrm, /VRMLoaderPlugin/);
  assert.match(vrm, /getNormalizedBoneNode\(name\)/);
  assert.match(vrm, /setExpression\('blink'/);
  assert.match(vrm, /setExpression\('aa'/);
  assert.doesNotMatch(vrm, /VRMUtils\.combineSkeletons\s*\(/, 'do not call optional VRMUtils helpers that are absent in the bundled runtime');
  assert.match(vrm, /typeof VRMUtils\.removeUnnecessaryVertices\s*===\s*'function'/, 'optional VRM optimizations must be guarded by feature detection');
  for (const outfit of ['standard','carbon','frost','inferno','royal']) assert.ok(vrm.includes(outfit), 'VRM wardrobe mapping must include ' + outfit);
  for (const move of ['pet-dance-spin','pet-dance-wave','pet-dance-step','pet-dance-twirl','pet-fly-loop']) {
    assert.ok(app.includes(move), 'dance selector must be available: ' + move);
    assert.ok(css.includes('#petTankWrap.' + move), 'dance animation must be styled: ' + move);
  }
});

test('Pet actions recover from a stuck cloud request and remain usable offline', () => {
  const app = read('bloodchaos-ban/app/src/main/assets/www/app.js');
  assert.match(app, /let petLastLoadStartedAt=0/);
  assert.match(app, /elapsed<350[\s\S]*?setTimeout\(resolve,350-elapsed\)/, 'server load calls must be spaced beyond the RPC throttle');
  assert.match(app, /withPetTimeout\(window\.BloodChaosPetAPI\.action\(action,payload\|\|\{\},requestId\),12000\)/, 'a stuck RPC must release the busy state');
  assert.match(app, /if\(!petServerReady\)return offlinePetAction\(action,payload,uid,petUuid\(\)\)/, 'actions must still work when the cloud is unavailable');
  assert.match(app, /OFFLINE_PET_QUEUE/, 'offline actions must be queued for later cloud synchronization');
  assert.match(app, /async function flushOfflinePetQueue\(uid\)/, 'queued actions must sync outside the initial blocking load');
  assert.match(app, /async function loadPetServer\(\)\{if\(petServerBusy\)return/, 'focus events must not queue endless repeated syncs');
  assert.match(app, /setTimeout\(\(\)=>flushOfflinePetQueue\(uid\),0\)/, 'the initial pet snapshot must unlock controls before queue replay');
  assert.doesNotMatch(app, /el\.disabled=!petServerReady\|\|petServerBusy/, 'ordinary actions must not be disabled solely because initial sync has not finished');
  assert.doesNotMatch(app, /petDailyGift'\)\.disabled=!petServerReady/, 'gift must remain tappable so it can explain a sync/login issue');
  assert.doesNotMatch(app, /petAccessories'\)\.querySelectorAll\('\[data-accessory\]'\)\.forEach\(b=>b\.disabled=petServerBusy\)/, 'accessories must remain tappable during initial sync');
  assert.doesNotMatch(app, /petSkins'\)\.querySelectorAll\('\[data-skin\]'\)\.forEach\(b=>b\.disabled=petServerBusy\)/, 'outfits must remain tappable during initial sync');
  assert.match(app, /petServerBusy\?offlinePetAction\('cosmetic_update'/, 'wardrobe changes must apply locally and queue during an active cloud request');
  assert.match(app, /hasOwnProperty\.call\(payload,'accessory'\)\)pet\.accessory=payload\.accessory/, 'selecting no accessory must clear the equipped accessory');
  assert.match(app, /setTimeout\(\(\)=>\{if\(petServerReady&&!petServerBusy\)flushOfflinePetQueue\(uid\)\},1200\)/, 'cosmetic taps during a busy sync must be replayed after the lock releases');
});


test('Hikari command deck removes filler panels, preserves customization and stores only the latest quest event', () => {
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  const pet = html.slice(html.indexOf('<section id="pet"'), html.indexOf('<section id="music"'));
  const css = read('bloodchaos-ban/app/src/main/assets/www/style.css');
  const personality = read('bloodchaos-ban/app/src/main/assets/www/hikari-personality.js');
  assert.doesNotMatch(pet, /ПОЛИГОН МЕТКОСТИ|ОПЕРАЦИЯ «КРАСНЫЙ РУБЕЖ»|ЕЖЕДНЕВНЫЙ КОНТРАКТ/);
  assert.match(pet, /id="petAccessories"[\s\S]*?id="petSkins"/, 'all accessory and camouflage choices remain available');
  assert.doesNotMatch(css,/\.pet-os-card|\.pet-brain-/,'retired pet brain/companion OS styles must not ship');
  assert.match(css, /\.pet-skins\{grid-template-columns:repeat\(auto-fit,minmax\(94px,1fr\)\)/);
  assert.match(personality, /lastGameEvent/);
  assert.doesNotMatch(personality, /memories|lastThoughtAt|setInterval/);
  for (const id of ['hikariRandom','hikariKnowledge','hikariFun','hikariGuideExplain','hikariGuideSteps','hikariGuideNext','hikariGuideError','hikariMemoryPanel','hikariLearningPanel']) {
    assert.equal(pet.includes('id="'+id+'"'), false, 'redundant Hikari UI stays removed: '+id);
  }
  assert.doesNotMatch(pet, /data-hikari-talk=/, 'the retired shortcut deck must stay removed');
  assert.doesNotMatch(personality, /querySelectorAll\('\[data-hikari-talk\]'\)/, 'the removed quick-action deck must not keep an event handler');
  assert.match(personality, /window\.addEventListener\('bc:game-event'/);
});


test('Removing optional Hikari mission panels cannot break the main pet render or event wiring', () => {
  const app = read('bloodchaos-ban/app/src/main/assets/www/app.js');
  assert.match(app, /if\(missionState\)missionState\.textContent/);
  assert.match(app, /if\(missionBar\)missionBar\.style\.width/);
  assert.match(app, /if\(missionText\)missionText\.textContent/);
  assert.match(app, /\$\('petTrainingStart'\)\?\.addEventListener/);
  assert.match(app, /\$\('petExpeditionStart'\)\?\.addEventListener/);
});


test('Hikari wardrobe swaps real outfits on one character and removes the old memory history', () => {
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  const app = read('bloodchaos-ban/app/src/main/assets/www/app.js');
  const css = read('bloodchaos-ban/app/src/main/assets/www/style.css');
  assert.match(html, /ГАРДЕРОБ ХИКАРИ/);
  assert.doesNotMatch(html, /НАШИ ВОСПОМИНАНИЯ|КАМУФЛЯЖИ И ОБРАЗЫ|pet-memory-card/);assert.match(html,/hikari-personality\.js/);
  assert.match(app, /dataset\.skin=pet\.skin/);
  assert.match(app, /dataset\.accessory=pet\.accessory/);
  for (const outfit of ['tactical','elegant','winter','casual','martial']) assert.match(css,new RegExp('#outfit-'+outfit+'\\{display:inline\\}|#outfit-'+outfit+'\\{display:none\\}|#outfit-'+outfit));
  assert.match(css, /#petStageCard\[data-skin="frost"\] #outfit-winter/);
  assert.match(css, /#petStageCard\[data-accessory="santa"\] #hkAccSanta/);
});


test('Hikari remains a full-body heroine while removed daily actions stay out of the UI', () => {
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  const app = read('bloodchaos-ban/app/src/main/assets/www/app.js');
  const css = read('bloodchaos-ban/app/src/main/assets/www/style.css');
  const pet = html.slice(html.indexOf('<section id="pet"'), html.indexOf('<section id="music"'));
  assert.match(pet, /aria-label="Хикари — взрослая аниме-девушка/);
  assert.match(pet, /id="hikariVrmCanvas"/);
  assert.match(html, /hikari-vrm\.js/);
  assert.doesNotMatch(pet, /<g id="hkTank"|<path[^>]+tank/i);
  for (const id of ['petFeed','petPlay','petDance','petSing','petDailyGift','petPatrol','petVoiceTest','petVoiceToggle','petSecretEvent']) {
    assert.doesNotMatch(pet, new RegExp('id="' + id + '"'));
  }
  assert.doesNotMatch(pet, /id="petFly"|id="petTrick"/, 'flight and trick controls were intentionally retired');
  assert.doesNotMatch(pet, /hikari-dialogue-actions|hikari-guide-actions|hikariFun/, 'retired filler controls must stay absent');
  assert.match(pet, /id="hikariRandomAction"/);
  assert.match(pet, /id="hikariKnowledgeAction"/);
  assert.match(pet, /id="hikariMoodAction"/);
  assert.match(pet, /class="hikari-quick-actions"[\s\S]*?<\/div>\s*<div class="hikari-reply-shell"/,'quick actions must be outside the clipped showcase and directly visible below Hikari');
  assert.doesNotMatch(app, /bindPetAction\('petFly',fly\)|bindPetAction\('petTrick',trick\)/, 'retired controls must not be rebound');
  assert.match(css, /\.pet-showcase\{height:clamp\(490px,132vw,610px\)/);
});


test('Hikari snowball arcade is a 60-second dodge game with server-confirmed BCoin rewards', () => {
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 const app=read('bloodchaos-ban/app/src/main/assets/www/app.js');
 const game=read('bloodchaos-ban/app/src/main/assets/www/hikari-snowball.js');
 const css=read('bloodchaos-ban/app/src/main/assets/www/style.css');
 const gradle=read('bloodchaos-ban/app/build.gradle');
 const native=read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/MainActivity.java');
 const vrm=read('bloodchaos-ban/app/src/main/assets/www/hikari-vrm.js');
 assert.match(html,/id="hikariSnowballCanvas"/);assert.match(html,/id="hsStart"/);assert.match(html,/id="hsClaim"/);assert.match(html,/hikari-snowball\.js/);
 assert.match(game,/ROUND_SECONDS\s*=\s*60/);assert.match(game,/function dodgeSanta\(/);assert.match(game,/function spawnSanta\(/);assert.match(game,/requestAnimationFrame\(/);assert.match(game,/visibilitychange/);assert.match(game,/rewardClaimed/);assert.match(game,/BloodChaosSnowballReward/);assert.match(game,/x\.rewardBC/);assert.doesNotMatch(game,/xpGain|bondGain|happinessGain|XP/);
 assert.match(app,/client\.rpc\('bc_snowball_reward_action'\)/);assert.doesNotMatch(app,/BloodChaosSnowballReward=async\(\)=>\{const data=await petAction\('play'\)/);assert.match(css,/\.hs-hud/);assert.match(css,/#hikariSnowballCanvas/);assertAppVersion(gradle);
 assert.match(game,/setGameFullscreen\(true\)/);assert.match(game,/BloodChaosExitFullscreen/);assert.match(game,/typeof ctx\.roundRect==='function'/);
 assert.match(native,/setGameFullscreen\(boolean enabled\)/);assert.match(native,/SCREEN_ORIENTATION_LANDSCAPE/);assert.match(native,/SYSTEM_UI_FLAG_IMMERSIVE_STICKY/);
 assert.match(vrm,/import\('three\/addons\/loaders\/GLTFLoader\.js'\)/);assert.match(vrm,/showClassicHikari\(\)/);assert.match(vrm,/35000, 'Загрузка VRM-модели'/);
});

test('Hikari keeps the original snow-goddess portrait and supports optional full-body VRM',()=>{
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 const vrm=read('bloodchaos-ban/app/src/main/assets/www/hikari-vrm.js');
 const css=read('bloodchaos-ban/app/src/main/assets/www/style.css');
 const voice=read('bloodchaos-ban/app/src/main/assets/www/hikari-voice.js');
 const gradle=read('bloodchaos-ban/app/build.gradle');
 const pet=html.slice(html.indexOf('<section id="pet"'),html.indexOf('<section id="music"'));
 assert.match(pet,/id="hikariVrmCanvas"/);
 assert.match(pet,/aria-label="Хикари — взрослая аниме-девушка/);
 assert.doesNotMatch(pet,/<svg|<g id="hkFace"|<g id="hkTank"/);
 assert.match(html,/type="importmap"/);
 assert.match(html,/\.\/vendor\/three\.module\.min\.js/);
 assert.match(vrm,/setPointerCapture/);
 assert.match(vrm,/baseYaw = vrm\.scene\.rotation\.y/);
 assert.match(vrm,/function fitCamera/);
 assert.match(vrm,/function applySkin/);
 assert.match(vrm,/function applyAccessory/);
 assert.match(voice,/window\.HikariVRM&&window\.HikariVRM\.speak/);
 assert.match(html,/src="hikari-vrm\.js"/);
 assert.match(vrm,/VRMLoaderPlugin/);
 assert.match(vrm,/GLTFLoader/);
 assert.match(vrm,/showClassicHikari\(\)/);
 assert.match(vrm,/setExpression\('blink'/);
 assert.match(vrm,/setExpression\('aa'/);
 assert.match(vrm,/getNormalizedBoneNode\(name\)/);
 assert.match(vrm,/requestAnimationFrame\(frame\)/);assert.match(vrm,/perform\(action='happy'\)/);assert.match(vrm,/wheel/);
 assert.match(css,/\.hikari-vrm-stage/);
 assert.match(css,/\.hikari-vrm-canvas/);
 assert.match(pet,/ГАРДЕРОБ ХИКАРИ/);
 assertAppVersion(gradle);
});


test('Hikari supports importing and persisting a user-provided VRM model with a safe fallback',()=>{
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 const vrm=read('bloodchaos-ban/app/src/main/assets/www/hikari-vrm.js');
 const gradle=read('bloodchaos-ban/app/build.gradle');
 assert.match(html,/id="hikariVrmPicker"[^>]+accept="\.vrm/);
 assert.match(html,/id="hikariVrmImport"/);
 assert.match(html,/id="hikariVrmReset"/);
 assert.match(vrm,/indexedDB\.open\(MODEL_DB, 1\)/);
 assert.match(vrm,/writeCustomModel\(file\)/);
 assert.match(vrm,/localStorage\.getItem\(MODEL_ENABLED_KEY\) === '1'/,'a user-imported model is only used when explicitly enabled');
 assert.match(vrm,/localStorage\.removeItem\(MODEL_ENABLED_KEY\)/,'reset must clear the user override and return to the packaged Ice Goddess model');
 assert.match(vrm,/file\.size > 100 \* 1024 \* 1024/);
 assert.match(vrm,/restoring the classic portrait fallback/);
 assert.match(vrm,/\.\/hikari\/hikari-default\.vrm/,'the packaged Ice Goddess model is the default when no user override is enabled');
 assert.match(vrm,/loadedCustomModel \? 'ТВОЯ VRM-МОДЕЛЬ/);
 assertAppVersion(gradle);
});

test('BLOODCHAOS updater is manual-only, reports the installed version and jumps directly to latest', () => {
  const app = read('bloodchaos-ban/app/src/main/assets/www/app.js');
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  const native = read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/MainActivity.java');
  assert.match(app, /УСТАНОВЛЕНА ПРЕДЫДУЩАЯ ВЕРСИЯ/);
  assert.match(app, /Доступна последняя версия/);
  assert.match(app, /Пропущенные версии устанавливать по очереди не нужно/);
  assert.doesNotMatch(app, /autoDownloadStarted|runStartupUpdateCheck|window\.setTimeout\(runStartupUpdateCheck/);
  assert.match(app, /if\(!updateUrl\)[\s\S]*?Сначала нажми «ПРОВЕРИТЬ ОБНОВЛЕНИЯ»/);
  assert.match(app, /downloadButton\.addEventListener\('click',\(\)=>startDownload\(true\)\)/);
  assert.match(app, /checkButton\.addEventListener\('click',checkUpdates\)/);
  assert.match(html, /APK не скачивается без твоего нажатия/);
  assert.match(native, /getBoolean\("update_download_manual", false\)/, 'legacy downloads without an explicit user action are not resumed');
  assert.match(native, /savedManualDownload[\s\S]*?downloadManager\.remove\(pendingDownloadId\)/, 'unfinished automatic downloads from older builds must be cancelled on startup');
  assert.match(native, /putBoolean\("update_download_manual", pendingDownloadId != -1L\)/, 'a current user-started download is marked so it can resume safely');
  assert.match(native, /appVersionName\(\)/);
  assert.match(native, /appVersionCode\(\)/);
  assert.match(native, /getUriForDownloadedFile\(pendingDownloadId\)/,
    'a completed APK remains available to open the Android installer');
});


test('cluster filter starts with all servers open and uses per-cluster switches', () => {
  const app = read('bloodchaos-ban/app/src/main/assets/www/app.js');
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  const native = read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/MainActivity.java');
  const service = read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/FilterVpnService.java');
  assert.match(app, /localStorage\.removeItem\('bc_cluster_blocked_v1'\)/, 'old blocked selections are cleared on fresh launch');
  assert.match(app, /let blocked=new Set\(\)/, 'all clusters start open after app launch');
  assert.doesNotMatch(app, /localStorage\.getItem\('bc_cluster_blocked_v1'\)/, 'cluster blocking is session-only and is never restored');
  assert.doesNotMatch(html, /unlockAllClusters|data-mode=/);
  assert.match(app, /function toggleCluster\(i\)[\s\S]*?saveBlockedClusters\(\);render\(\);applyCurrentFilter\(\)/);
  assert.match(app, /Все 6 кластеров доступны · фильтр выключен/);
  assert.match(native, /private String pendingMode = "CUSTOM";\s*private String pendingBlocked = "";/);
  assert.match(native, /stopService\(new Intent\(this, FilterVpnService\.class\)\)/,
    'opening the app must clean up an orphaned filter service');
  assert.match(service, /ACTION_STOP/);
  assert.match(service, /return START_NOT_STICKY/);
});

test('cluster VPN shutdown is explicit and DNS forwarding has multiple failover resolvers', () => {
  const app = read('bloodchaos-ban/app/src/main/assets/www/app.js');
  const native = read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/MainActivity.java');
  const service = read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/FilterVpnService.java');
  assert.match(app, /function stopCurrentFilter\(\)[\s\S]*?BloodChaos\.stop\(\)/,
    'turning off the final cluster switch must stop the VPN service');
  assert.match(native, /stopService\(new Intent\(MainActivity\.this, FilterVpnService\.class\)\)/,
    'disabling the filter must stop the service without restarting it');
  assert.match(service, /ACTION_STOP\.equals\(intent\.getAction\(\)\)/);
  assert.match(service, /String\[\] resolvers = \{"1\.1\.1\.1", "8\.8\.8\.8", "9\.9\.9\.9"\}/);
  assert.match(service, /Return SERVFAIL instead of silently dropping the DNS packet/);
  assert.match(service, /failed\[3\] = \(byte\) \(\(failed\[3\] & 0xF0\) \| 0x02\)/);
});


test('BLOODCHAOS 1.4.1 accepts ordinary VRM filenames and shows Hikari fallback art on failure',()=>{
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 const vrm=read('bloodchaos-ban/app/src/main/assets/www/hikari-vrm.js');
 assert.match(html,/id="hikariVrmFallback"[^>]+hikari-snow-goddess\.webp/);
 assert.match(vrm,/!\/\\.vrm\$\/i\.test\(file\.name\)/);
 assert.match(vrm,/fallbackNode\.classList\.remove\('is-hidden'\)/);
 assert.match(vrm,/fallbackNode\.classList\.add\('is-hidden'\)/);
});

test('BLOODCHAOS 1.4.1 visualizes offline music without replacing the audio output path',()=>{
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 const app=read('bloodchaos-ban/app/src/main/assets/www/app.js');
 const css=read('bloodchaos-ban/app/src/main/assets/www/style.css');
 assert.match(html,/id="bcMusicVisualizer"/);
 assert.match(app,/createMediaElementSource\(audio\)/);
 assert.match(app,/visualizerAnalyser\.connect\(visualizerContext\.destination\)/);
 assert.match(app,/audio\.addEventListener\('pause',[\s\S]*?stopVisualizer\(\)/);
 assert.match(css,/\.bc-player-art canvas/);
});

test('cluster controls use the APK-style native VPN, per-server switches, ping checks and saved selection restore',()=>{
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 const app=read('bloodchaos-ban/app/src/main/assets/www/app.js');
 const activity=read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/MainActivity.java');
 assert.match(html,/id="clusterPingCheck"/);
 assert.match(html,/id="clusterRefresh"/);
 assert.doesNotMatch(html,/data-mode=|unlockAllClusters|ПЕРЕДАТЬ ПРОФИЛЬ В HAPP/);
 assert.match(app,/BloodChaos\.start\('CUSTOM',csv\)/);
 assert.match(app,/BloodChaos\.stop\(\)/);
 assert.match(app,/window\.BloodChaosClusterPings/);
 assert.match(app,/БЛОКИРОВКА ВКЛ/);
 assert.match(app,/БЛОКИРОВКА ВЫКЛ/);
 const clusterLogic=app.slice(0,app.indexOf('const treeLooks=['));
 assert.doesNotMatch(clusterLogic,/happ:\/\/routing\/onadd|BloodChaos\.openUrl/);
 assert.match(activity,/@JavascriptInterface public void checkClusterPings\(\)/);
 assert.match(activity,/new InetSocketAddress\(address, Integer\.parseInt\(hosts\[index\]\[1\]\)\)/);
});

test('diagnostics checks WebGL, IndexedDB, native cluster VPN bridge and packaged offline music',()=>{
 const app=read('bloodchaos-ban/app/src/main/assets/www/app.js');
 assert.match(app,/getContext\('webgl2'\)/);
 assert.match(app,/window\.indexedDB/);
 assert.match(app,/Кластерный VPN-фильтр/);
 assert.match(app,/music\/tracks\/manifest\.json/);
 assert.match(app,/finally\{btn\.disabled=false/);
});

 
test('classic snow-goddess Hikari is the default and optional VRM imports stay local', () => {
  const gradle = read('bloodchaos-ban/app/build.gradle');
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  const vrm = read('bloodchaos-ban/app/src/main/assets/www/hikari-vrm.js');
  assert.match(gradle, /downloadHikari3dRuntime/);
  assert.doesNotMatch(gradle, /vtubeme\.com\/media\/free\/sky/);
  assert.match(html, /src="\.\/hikari-snow-goddess\.webp"/);
  assert.match(html, /"three":"\.\/vendor\/three\.module\.min\.js"/);
  assert.match(html, /"three\/addons\/":"\.\/vendor\/three-addons\/"/);
  assert.match(html, /"@pixiv\/three-vrm":"\.\/vendor\/three-vrm\.bundle\.js"/);
  assert.match(vrm, /showClassicHikari\(\)/);
  assert.match(vrm, /readCustomModel\(\)/);
  assert.doesNotMatch(vrm, /https:\/\/(?:cdn\.jsdelivr\.net|esm\.sh|vtubeme\.com)/);
});

test('BLOODCHAOS keeps the 17-second boot screen and local entry artwork', () => {
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  const app = read('bloodchaos-ban/app/src/main/assets/www/app.js');
  const css = read('bloodchaos-ban/app/src/main/assets/www/style.css');
  const intro = read('bloodchaos-ban/app/src/main/assets/www/rapper-intro.js');
  assert.ok(html.includes('id="bootScreen"'));
  assert.ok(html.includes('<script src="rapper-intro.js"></script>'));
  assert.ok(html.includes('class="boot-tanks"'));
  assert.ok(html.includes('id="bootMemeText"'));
  assert.ok(html.includes('17000'));
  assert.ok(intro.includes('BLOODCHAOS'));
  assert.ok(intro.includes('4 LEGENDS'));
  assert.ok(intro.includes('2100'));
  assert.ok(!app.includes('main.inert = true'));
  assert.ok(!app.includes('stopImmediatePropagation()'));
  assert.ok(!css.includes('@import') && !css.includes('fonts.googleapis.com'));
});

test('Hikari actions have bounded cloud requests, durable offline progress and gesture-safe audio', () => {
  const app = read('bloodchaos-ban/app/src/main/assets/www/app.js');
  assert.match(app, /withPetTimeout\(window\.BloodChaosPetAPI\.action\(action,payload\|\|\{\},requestId\),12000\)/);
  assert.match(app, /OFFLINE_PET_QUEUE/);
  assert.match(app, /withPetTimeout\(window\.BloodChaosPetAPI\.importLegacy\(legacy\),12000\)/, 'legacy import must not hold the pet controls indefinitely');
  assert.match(app, /saveOfflinePetSnapshot\(userId\)/);
  assert.match(app, /offlinePetAction\(action,payload,uid,requestId\)/);
  assert.match(app, /businessRejected=!!e\.code/, 'real gameplay limits must still be enforced by the server');
  const dance = app.slice(app.indexOf('async function dance()'), app.indexOf('function fly()', app.indexOf('async function dance()')));
  assert.ok(dance.indexOf('BloodChaosPlayDanceTrack') < dance.indexOf('await petAction'), 'dance music must start inside the original tap gesture');
  const sing = app.slice(app.indexOf('async function sing()'), app.indexOf('async function gift()', app.indexOf('async function sing()')));
  assert.ok(sing.indexOf('new AC()') < sing.indexOf('await petAction'), 'sing melody must start before the network request');
});

test('Hikari microphone routes recognized speech to the Hikari persona of BLOOD AI', () => {
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  const ai = read('bloodchaos-ban/app/src/main/assets/www/hikari-ai.js');
  const online = read('bloodchaos-ban/app/src/main/assets/www/online.js');
  const backend = read('bloodchaos-ban/railway-backend/server.js');
  const java = read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/MainActivity.java');
  const manifest = read('bloodchaos-ban/app/src/main/AndroidManifest.xml');
  assert.match(html, /id="hikariListenButton"/);
  assert.match(ai, /startVoiceRecognition/);
  assert.match(ai, /askBloodAI\(requestHistory\.slice\(-12\),context\+/);
  assert.match(ai, /teachingRules/);
  assert.match(ai, /liveContext,'hikari'\)/);
  assert.match(ai, /onNativeResult/);
  assert.match(online, /askBloodAI\(messages,context,persona='blood-ai'\)/);
  assert.ok(online.includes('body:JSON.stringify({messages,context,persona})'));
  assert.match(online, /async function railwayRequest\(path,options=\{\},retryAuth=true\)/);
  assert.ok(online.includes("headers.Authorization='Bearer '+railwaySession.access_token"));
  assert.ok(online.includes('signal:controller.signal'));
  assert.match(online, /railwayRequest\('\/api\/hikari\/ai'/);
  assert.match(backend, /body\.persona==="hikari"/);
  assert.match(backend, /Ты — Хикари/);
  assert.match(java, /SpeechRecognizer\.createSpeechRecognizer/);
  assert.match(java, /RecognizerIntent\.EXTRA_LANGUAGE, "ru-RU"/);
  assert.match(java, /AUDIO_PERMISSION_REQUEST/);
  assert.match(java, /startVoiceRecognition\(\)/);
  assert.match(manifest, /android\.permission\.RECORD_AUDIO/);
  assert.match(manifest, /android\.speech\.RecognitionService/);
});

test('Hikari AI response uses the selected Speechify TTS voice and remains large beside the character', () => {
  const app = read('bloodchaos-ban/app/src/main/assets/www/app.js');
  const ai = read('bloodchaos-ban/app/src/main/assets/www/hikari-ai.js');
  const css = read('bloodchaos-ban/app/src/main/assets/www/style.css');
  assert.match(app, /pet\.voiceEnabled=pet\.voiceEnabled!==false;/);
  assert.match(ai, /setReply\(answer\)/);
  assert.match(ai, /озвучивай тем же постоянным голосом Хикари/);
  assert.match(ai, /speakHikariAnswer\(answer,bubble,emotion,setSpeaking\)/);
  assert.match(css, /\.pet-speech\.hikari-ai-reply[^{]*\{[^}]*font-size:clamp\(15px,3\.8vw,19px\)/);
});


test('BLOODCHAOS keeps the original lightweight Three.js Christmas tree and excludes Godot from the app', () => {
  const bridge = read('bloodchaos-ban/app/src/main/assets/www/tree-3d.js');
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  assert.ok(bridge.includes('THREE.WebGLRenderer'));
  assert.ok(!bridge.includes('godot-sanctuary') && !bridge.includes('Godot') && !bridge.includes('iframe'));
  assert.ok(!html.includes('godot-sanctuary'));
});

test('BLOODCHAOS New Year event creates only one falling gift at a time', () => {
  const events = read('bloodchaos-ban/app/src/main/assets/www/new-year-events.js');
  const css = read('bloodchaos-ban/app/src/main/assets/www/style.css');
  assert.match(events, /let visitorActive=false/);
  assert.match(events, /function makeGift\(visitor\)\{if\(visitorActive\)return/);
  assert.match(events, /bc-ny-santa-falling/);
  assert.match(events, /bc-ny-gift-landed/);
  assert.doesNotMatch(events, /while\(root\.querySelectorAll\('\.bc-ny-gift'\)\.length>4\)/);
  assert.match(css, /\.bc-ny-gift\.bc-ny-gift-falling/);
});


test('Hikari hides pet stage and XP labels and unlocks all wardrobe cosmetics immediately', () => {
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  const app = read('bloodchaos-ban/app/src/main/assets/www/app.js');
  const css = read('bloodchaos-ban/app/src/main/assets/www/style.css');
  assert.match(app, /skinUnlocks=\{standard:1,carbon:1,frost:1,inferno:1,royal:1\}/);
  assert.match(app, /accessoryUnlocks=\{none:1,crown:1,glasses:1,armor:1,santa:1\}/);
  assert.doesNotMatch(app, /if\(level\(\)<req\)/);
  assert.match(css, /\.pet-stage-caption,\.pet-xp-line,\.pet-xp-track,\.pet-home-level,#profilePetLevel,#profilePetStage\{display:none!important\}/);
  assert.doesNotMatch(html, /id="petStageName"|id="petXpLabel"|id="petXpBar"|id="profilePetLevel"|id="profilePetStage"/, "retired pet level and XP UI must be absent");
  assert.match(css, /pet-stage-caption,.*display:none!important/);
  const pet = html.slice(html.indexOf('<section id="pet"'), html.indexOf('<section id="music"'));
  assert.doesNotMatch(pet, /УРОВЕНЬ (5|6|11|12|20|21|30)/);
  assert.doesNotMatch(pet, /class="pet-skin locked"/);
});


test('Hikari Red Glass reply panel preserves text size and exposes a real voice stop control', () => {
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  const css = read('bloodchaos-ban/app/src/main/assets/www/style.css');
  const ai = read('bloodchaos-ban/app/src/main/assets/www/hikari-ai.js');
  const voice = read('bloodchaos-ban/app/src/main/assets/www/hikari-voice.js');
  assert.match(html, /id="hikariReplyShell"/);
  assert.match(html, /id="petSpeech"/);
  assert.match(html, /id="hikariStopSpeaking"/);
  assert.match(css, /\.hikari-reply-shell[^{]*\{/);
  assert.match(css, /\.hikari-stop-speaking[^{]*\{/);
  assert.match(css, /font-size:clamp\(15px,3\.8vw,19px\)/, 'existing Hikari reply font size remains unchanged');
  assert.match(ai, /window\.HikariVoice\?\.stop\(\)/, 'stop button calls the voice module stop function');
  assert.match(ai, /speakHikariAnswer\(answer,bubble,emotion,setSpeaking\)/);
  assert.match(voice, /notifyPlaybackState\(true\)/);
  assert.match(voice, /notifyPlaybackState\(false\)/);
});


test('COMMAND CENTER room equipment opens the real department systems instead of granting fake local rewards', () => {
  const rooms = read('bloodchaos-ban/app/src/main/assets/www/bc-command-center-interiors.js');
  for (const [id, target] of [['intel','#bcCcDepartmentOps'],['laboratory','#bcCcResearch'],['arsenal','#bcCcArmory'],['logistics','#bcCcMissions'],['security','#bcCcDefense']]) {
    assert.match(rooms, new RegExp(id+":'"+target.replace('#','\\#')+"'"), 'room '+id+' must route to its existing live module');
  }
  assert.match(rooms, /function openSystem\(id,/);
  assert.match(rooms, /target=selector&&document\.querySelector\(selector\)/);
  assert.match(rooms, /document\.querySelector\('\.tab\[data-tab="bcoin-central"\]'\)\?\.click\(\)/);
  assert.match(rooms, /Дальнейшие действия подтверждаются сервером/);
  assert.doesNotMatch(rooms, /Проверка завершена · система в норме/);
  assert.match(rooms, /deviceTargets=\{intel:\[\['#bcUndergroundRoomExplorer'/);
  assert.match(rooms, /'#bcUndergroundSecretCodex'/);
  assert.match(rooms, /'#bcCcDepartmentOps'/);
  assert.match(rooms, /laboratory:\[\['#bcCcResearch \[data-cc-project-card="lab_optimization"\]'/);
  assert.match(rooms, /data-cc-project-card="recycling_matrix"/);
  const cc = read('bloodchaos-ban/app/src/main/assets/www/bc-command-center.js');
  assert.match(cc, /data-cc-project-card="'\+esc\(p\.id\)\+'"/);
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  for (const id of ['bcUndergroundRoomExplorer','bcUndergroundSecretCodex','bcCcDepartmentOps']) assert.match(html, new RegExp('id="'+id+'"'));
});


test('COMMAND CENTER Arsenal room devices route to the live blueprint archive, vault summary and equipment kits', () => {
  const rooms = read('bloodchaos-ban/app/src/main/assets/www/bc-command-center-interiors.js');
  const cc = read('bloodchaos-ban/app/src/main/assets/www/bc-command-center.js');
  assert.match(rooms, /arsenal:\[\['#bcCcArmory \.bc-cc-blueprints'/);
  assert.match(rooms, /'#bcCcArmory \.bc-cc-armory-summary'/);
  assert.match(rooms, /'#bcCcArmory \.bc-cc-kits'/);
  assert.match(rooms, /12 схем, получаемых за операции UNDERGROUND/);
  assert.match(rooms, /экипировать через серверную операцию/);
  assert.match(cc, /class="bc-cc-blueprints"/);
  assert.match(cc, /class="bc-cc-armory-summary"/);
  assert.match(cc, /class="bc-cc-kits"/);
  assert.match(cc, /data-cc-kit=/);
  assert.match(cc, /data-cc-unequip=/);
});


test('guest Hikari state is restored after leaving an authenticated session', () => {
  const app = read('bloodchaos-ban/app/src/main/assets/www/app.js');
  const handler = app.slice(app.indexOf("window.addEventListener('bc:auth-state',e=>{if(e.detail&&e.detail.authenticated)"), app.indexOf("const stage=()=>stageNames[stageIndex()]"));
  assert.match(handler, /restoreOfflineSnapshot\('guest'\)/);
  assert.match(handler, /resetHikariAppearanceState\(\)/);
  assert.match(app, /const resetHikariAppearanceState=\(\)=>\{const reset=defaults\(\);for\(const key of Object\.keys\(reset\)\)/);
  assert.match(handler, /petServerUserId=null;petServerError=null/);
  assert.match(app, /window\.BloodChaosPetState=\{skin:pet\.skin,accessory:pet\.accessory\}/);
  assert.doesNotMatch(handler, /BloodChaosPetState=\{[^}]*xp/);
});

test('Hikari no longer loads the retired autonomous pet brain or unsolicited voice loops',()=>{
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 const app=read('bloodchaos-ban/app/src/main/assets/www/app.js');
 assert.doesNotMatch(html,/pet-brain\.js|pet-companion-os\.js/);
 assert.doesNotMatch(app,/BloodPetBrainActive|lastAutonomousVoiceAt|lastAutonomousAt|say\(pick\(voiceLines\.idle\)/);
 assert.doesNotMatch(app,/},32000\);|},165000\);/,'unsolicited pet voice timers must not run in the background');
 assert.match(app,/pet-idle-breathe/,'the Hikari character may keep lightweight idle animation');
});

test('Hikari Stop aborts TTS requests, retry waits and pending audio playback immediately', () => {
  const voice = read('bloodchaos-ban/app/src/main/assets/www/hikari-voice.js');
  assert.match(voice, /dynamicRequestController\.abort\(\)/);
  assert.match(voice, /dynamicWaitCancel/);
  assert.match(voice, /dynamicPlaybackCancel/);
  assert.match(voice, /signal:requestController\.signal/);
  assert.match(voice, /if\(token!==dynamicToken\)return false/);
  assert.match(voice, /cancelPlayback=\(\)=>finish\(null,true\)/);
});


test('Hikari keeps the original snow-goddess WebP portrait in the app UI', () => {
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  const artPath = path.join(root, 'bloodchaos-ban/app/src/main/assets/www/hikari-snow-goddess.webp');
  assert.ok(html.split('hikari-snow-goddess.webp').length - 1 >= 2);
  assert.ok(fs.existsSync(artPath));
  assert.ok(fs.statSync(artPath).size > 0);
  assert.ok(!html.includes('hikari-snow-goddess-v2.svg'));
});


test('Hikari falls back to native Android Russian TTS when the Speechify key or network is unavailable', () => {
  const voice = read('bloodchaos-ban/app/src/main/assets/www/hikari-voice.js');
  const java = read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/MainActivity.java');
  assert.match(voice, /window\.BloodChaos\.speak\(String\(line\|\|''\)\.trim\(\)\.slice\(0,2500\)\)/);
  assert.match(voice, /hikari\.tts\.native_fallback/);
  assert.match(java, /text\.length\(\) > 2500/);
  assert.match(java, /@JavascriptInterface public void speak\(String text\)/);
});
