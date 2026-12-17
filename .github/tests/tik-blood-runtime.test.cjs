const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('Tik Blood uses normal-speed playback and a preloaded second player', () => {
  const js = read('bloodchaos-ban/app/src/main/assets/www/tik-blood.js');
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  assert.match(js, /playbackRate\s*=\s*1/);
  assert.match(js, /defaultPlaybackRate\s*=\s*1/);
  assert.match(js, /function preloadNext\(/);
  assert.match(js, /function swapToStandby\(/);
  assert.match(js, /preload\s*=\s*isStandby\s*\?\s*"metadata"\s*:\s*"auto"/);
  assert.match(js, /addEventListener\("ended"/);
  assert.doesNotMatch(html, /id="tbPlayer"[^>]*\bloop\b/);
});

test('Tik Blood refreshes the feed, deduplicates items and cancels requests on exit', () => {
  const js = read('bloodchaos-ban/app/src/main/assets/www/tik-blood.js');
  assert.ok(js.includes('feedRequestUrl.searchParams.set("exclude", excluded.join(","))'));
  assert.match(js, /AbortController/);
  assert.match(js, /cache:\s*"no-store"/);
  assert.match(js, /window\.BCTikBloodCleanup\s*=\s*deactivateFeed/);
  assert.match(js, /window\.BCTikBloodResume\s*=/);
  assert.match(js, /forcedExclusions/);
  assert.match(js, /removeAttribute\("src"\)/);
  assert.match(js, /bc-view-changed/);
  assert.match(js, /lastFeedAt/);
});

test('Tik Blood server rotates cached query buckets instead of one 24-hour feed', () => {
  const edge = read('bloodchaos-ban/supabase/functions/tik-blood-feed/index.ts');
  assert.match(edge, /const cache = new Map/);
  assert.match(edge, /shuffle\(TERMS\)\.slice\(0, 5\)/);
  assert.match(edge, /excludeIds/);
  assert.match(edge, /Cache-Control.*no-store/);
  assert.doesNotMatch(edge, /let cached:\s*\{/);
  assert.match(edge, /PIXABAY_API_KEY/);
  assert.ok(edge.includes("Prefer a compact portrait/landscape variant"));
  assert.ok(edge.includes("Number(a.width) * Number(a.height) - Number(b.width) * Number(b.height)"));
  assert.match(edge, /serving stale bucket/);
  assert.match(edge, /search bucket failed/);
  assert.ok(edge.includes('Promise.allSettled'));
  assert.match(edge, /refresh === true/);
  assert.ok(edge.includes('const CACHE_TTL = 3 * 60 * 1000'));
  assert.match(edge, /const QUERY_TIMEOUT = 9000/);
});

test('Android WebView keeps network enabled and stops Tik Blood on app background', () => {
  const java = read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/MainActivity.java');
  assert.match(java, /setBlockNetworkLoads\(false\)/);
  assert.match(java, /setLayerType\(View\.LAYER_TYPE_HARDWARE/);
  assert.match(java, /window\.BCTikBloodCleanup/);
  assert.match(java, /web\.pauseTimers\(\)/);
  assert.match(java, /web\.resumeTimers\(\)/);
});

test('boot meme sits in a centered full-width block beside the tank intro without a countdown numeral', () => {
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  const css = read('bloodchaos-ban/app/src/main/assets/www/style.css');
  assert.match(html, /boot-countdown-row[\s\S]*bootMemeText/);
  assert.doesNotMatch(html, /id="bootCountdown"/);
  assert.match(css, /\.boot-countdown-row\s*\{[^}]*display:flex/);
  assert.match(css, /\.boot-countdown-row\{[^}]*justify-content:center/);
  assert.match(css, /\.boot-countdown-row .boot-meme-card\{[^}]*text-align:center/);
});


test('Tik Blood recovers from prolonged buffering and removes broken clips from its cache', () => {
  const js = read('bloodchaos-ban/app/src/main/assets/www/tik-blood.js');
  assert.match(js, /bufferRecoveryTimer/);
  assert.match(js, /bufferRecoveryAttempts/);
  assert.match(js, /9500/);
  assert.match(js, /function skipStalledVideo\(/);
  assert.match(js, /ПОВТОРЯЮ ПОПЫТКУ/);
  assert.match(js, /videos = videos\.filter\(item => item && item\.url !== failedUrl\)/);
  assert.ok(js.includes('const CACHE_TTL = 72 * 60 * 60 * 1000'));
  assert.ok(js.includes('videos.length - 8'));
});


test('Tik Blood routes Pixabay MP4 streams through the Range-capable proxy and ignores autoplay denial', () => { const js = read('bloodchaos-ban/app/src/main/assets/www/tik-blood.js'); const proxy = read('bloodchaos-ban/supabase/functions/tik-blood-video/index.ts'); assert.match(js, /function playbackUrl/); assert.match(js, /tik-blood-video/); assert.match(js, /НАЖМИ НА ВИДЕО/); assert.match(js, /bc_tikblood_pixabay_cache_v3/); assert.match(proxy, /headers\.get\("range"\)/i); assert.match(proxy, /Content-Range/); assert.match(proxy, /cdn\.pixabay\.com/); });

test('Tik Blood feed uses a header-free GET to avoid Android WebView CORS preflight and hides soundtrack filenames', () => {
  const js = read('bloodchaos-ban/app/src/main/assets/www/tik-blood.js');
  const feed = js.slice(js.indexOf('async function fetchFeed'), js.indexOf('function activateFeed'));
  const edge = read('bloodchaos-ban/supabase/functions/tik-blood-feed/index.ts');
  assert.match(feed, /method: "GET"/);
  assert.match(feed, /searchParams\.set\("exclude"/);
  assert.doesNotMatch(feed, /headers\s*:/);
  assert.doesNotMatch(feed, /Content-Type/);
  assert.match(edge, /req\.method === "GET"/);
  assert.match(edge, /searchParams\.get\("exclude"\)/);
  assert.match(js, /setStatus\("♫ МУЗЫКА ИГРАЕТ"\)/);
  assert.doesNotMatch(js, /МУЗЫКА ИГРАЕТ · "\s*\+\s*currentSoundtrack/);
});
test('Tik Blood feed uses a valid first Pixabay page and excludes failed clips on recovery', () => { const edge = read('bloodchaos-ban/supabase/functions/tik-blood-feed/index.ts'); const js = read('bloodchaos-ban/app/src/main/assets/www/tik-blood.js'); assert.match(edge, /page = 1/); assert.doesNotMatch(edge, /Math\.floor\(Math\.random\(\) \* 10\)/); assert.match(js, /forcedExclusions\.concat/); assert.match(js, /9500/); });
test('BLOODCHAOS boot crew message is centered inside the tank loading screen', () => { const css = read('bloodchaos-ban/app/src/main/assets/www/style.css'); assert.match(css, /\.boot-countdown-row \.boot-meme-card\{[^}]*text-align:center/); });


test('Tik Blood manual refresh keeps the current clip alive and retires a failed standby clip', () => {
  const js = read('bloodchaos-ban/app/src/main/assets/www/tik-blood.js');
  assert.match(js, /refreshQueued/);
  assert.match(js, /ТЕКУЩЕЕ ВИДЕО НЕ ОСТАНАВЛИВАЮ/);
  assert.match(js, /function retireStandby/);
  assert.match(js, /addEventListener\("loadstart"/);
  assert.match(js, /videos\.length - 8/);
});


test('Tik Blood rotates unique background tracks from the complete MP3/M4A library', () => {
  const js = read('bloodchaos-ban/app/src/main/assets/www/tik-blood.js');
  const app = read('bloodchaos-ban/app/src/main/assets/www/app.js');
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  const gradle = read('bloodchaos-ban/app/build.gradle');
  assert.match(js, /music\/tracks\/manifest\.json/);
  assert.ok(js.includes('/\\.(mp3|m4a)$/i'));
  assert.match(js, /soundtrackBag = shuffle\(soundtrackFiles\.filter\(name => name !== currentSoundtrack\)\)/);
  assert.match(js, /startSoundtrack\(true\)/);
  assert.match(js, /SOUND_VOLUME_KEY/);
  assert.match(html, /id="tbMusicVolume"/);
  assert.match(app, /audioFiles=files\.filter/);
  assert.match(gradle, /endsWith\('\.m4a'\)/);
});
