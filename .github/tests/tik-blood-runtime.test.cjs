const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('Tik Blood uses normal-speed playback and a preloaded second player', () => {
  const js = read('bloodchaos-ban/app/src/main/assets/www/tik-blood.js');
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  const compactCss = read('bloodchaos-ban/app/src/main/assets/www/style.css');
  assert.match(js, /playbackRate\s*=\s*1/);
  assert.match(js, /defaultPlaybackRate\s*=\s*1/);
  assert.match(js, /function preloadNext\(/);
  assert.match(compactCss, /tb-controls button[^}]*min-height:36px/);
  assert.match(compactCss, /tb-track-button[^}]*min-height:48px/);
  assert.match(js, /function swapToStandby\(/);
  assert.match(js, /element\.preload = isStandby \? "metadata" : "auto"/);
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
  assert.match(edge, /shuffle\(CONTENT_GROUPS\)\.slice\(0, 5\)/);
  assert.match(edge, /excludeIds/);
  assert.match(edge, /Cache-Control.*no-store/);
  assert.doesNotMatch(edge, /let cached:\s*\{/);
  assert.match(edge, /PIXABAY_API_KEY/);
  assert.ok(edge.includes("720p/1080p") || edge.includes("MIN_VIDEO_SHORT_SIDE = 720"));
  assert.ok(edge.includes("const hdCandidates = variants.filter(v =>"));
  assert.ok(edge.includes("candidates[candidates.length - 1]"));
  assert.ok(edge.includes("Number(a.width) * Number(a.height) - Number(b.width) * Number(b.height)"));
  assert.match(edge, /serving stale bucket/);
  assert.match(edge, /search bucket failed/);
  assert.ok(edge.includes('Promise.allSettled'));
  assert.match(edge, /refresh === true/);
  assert.ok(edge.includes('const CACHE_TTL = 24 * 60 * 60 * 1000;'));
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

test('BLOODCHAOS restores the 17-second boot splash and rapper intro', () => {
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  const intro = read('bloodchaos-ban/app/src/main/assets/www/rapper-intro.js');
  assert.ok(html.includes('id="bootScreen"'));
  assert.ok(html.includes('id="bootSnoopFinale"'));
  assert.ok(html.includes('class="boot-tanks"'));
  assert.ok(html.includes('class="boot-meme-card"'));
  assert.ok(html.includes('id="bootMemeText"'));
  assert.ok(html.includes('class="boot-countdown-row"'));
  assert.ok(html.includes('id="snow"'));
  assert.ok(html.includes('class="aurora"'));
  assert.ok(html.includes('<script src="rapper-intro.js"></script>'));
  assert.ok(html.includes('17000'));
  assert.ok(intro.includes('BLOODCHAOS'));
  assert.ok(intro.includes('4 LEGENDS'));
  assert.ok(intro.includes('2100'));
  assert.ok(intro.includes('Wikimedia Commons'));
});

test('Tik Blood recovers from prolonged buffering and removes broken clips from its cache', () => {
  const js = read('bloodchaos-ban/app/src/main/assets/www/tik-blood.js');
  assert.match(js, /bufferRecoveryTimer/);
  assert.match(js, /bufferRecoveryAttempts/);
  assert.match(js, /18000/); assert.match(js, /const progressed = \(Number\(element\.currentTime\)/);
  assert.match(js, /function skipStalledVideo\(/);
  assert.match(js, /ПОВТОРЯЮ ПОПЫТКУ/);
  assert.match(js, /videos = videos\.filter\(item => item && item\.url !== failedUrl\)/);
  assert.ok(js.includes('const CACHE_TTL = 24 * 60 * 60 * 1000;'));
  assert.ok(js.includes('videos.length - 8'));
});


test('Tik Blood routes Pixabay MP4 streams through Railway with byte-range support', () => {
  const js = read('bloodchaos-ban/app/src/main/assets/www/tik-blood.js');
  const server = read('bloodchaos-ban/railway-backend/server.js');
  assert.match(js, /function playbackUrl\(/);
  assert.match(js, /\/api\/tik-blood\/video/);
  assert.match(js, /proxy\.searchParams\.set\("url", parsed\.href\)/);
  assert.match(js, /video\.src = playbackUrl\(item\.url\)/);
  assert.match(js, /standby\.src = playbackUrl\(nextItem\.url\)/);
  assert.match(server, /u\.pathname==="\/api\/tik-blood\/video"/);
  assert.match(server, /target\.hostname!=="cdn\.pixabay\.com"/);
  assert.match(server, /req\.headers\.range/);
  assert.match(server, /Readable\.fromWeb\(upstream\.body\)/);
  assert.match(server, /Cache-Control.*max-age=86400/);
});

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
test('Tik Blood feed uses a valid first Pixabay page and excludes failed clips on recovery', () => { const edge = read('bloodchaos-ban/supabase/functions/tik-blood-feed/index.ts'); const js = read('bloodchaos-ban/app/src/main/assets/www/tik-blood.js'); assert.ok(edge.includes('const page = 1 + Math.floor(Math.random() * 3);'));
  assert.ok(edge.includes('url.searchParams.set("per_page", "200")'));
  assert.ok(edge.includes('const CACHE_TTL = 24 * 60 * 60 * 1000;')); assert.doesNotMatch(edge, /Math\.floor\(Math\.random\(\) \* 10\)/); assert.match(js, /forcedExclusions\.concat/); assert.match(js, /18000/); });
test('BLOODCHAOS boot overlay keeps the original countdown and 17-second fallback', () => {
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  const intro = read('bloodchaos-ban/app/src/main/assets/www/rapper-intro.js');
  assert.ok(html.includes('id="bootScreen"'));
  assert.ok(html.includes('class="boot-countdown-row"'));
  assert.ok(html.includes('id="bootMemeText"'));
  assert.ok(html.includes('boot-screen-out'));
  assert.ok(html.includes('17000'));
  assert.ok(intro.includes('setTimeout(show,2100)'));
});

test('Tik Blood manual refresh preserves the current clip until a replacement feed is ready', () => {
  const js = read('bloodchaos-ban/app/src/main/assets/www/tik-blood.js');
  const refresh = js.slice(js.indexOf('$("tbRefresh")'), js.indexOf('const categoryButtons'));
  assert.match(js, /refreshQueued/);
  assert.match(refresh, /forcedExclusions/);
  assert.match(refresh, /fetchFeed\\(true\\)/);
  assert.doesNotMatch(refresh, /videos = \\[\\]/);
  assert.doesNotMatch(refresh, /clearMedia\\(video\\)/);
  assert.match(js, /if \\(force && !fresh\\.length\\)/);
  assert.match(js, /tik\\.feed\\.recycled/);
  assert.match(js, /function retireStandby/);
  assert.match(js, /addEventListener\\("loadstart"/);
  assert.match(js, /videos\\.length - 8/);
});

test('Tik Blood retires a stalled active player even when it is paused at HAVE_CURRENT_DATA', () => {
  const js = read('bloodchaos-ban/app/src/main/assets/www/tik-blood.js');
  const recovery = js.slice(js.indexOf('const armRecovery'), js.indexOf('element.addEventListener("loadstart"'));
  assert.match(recovery, /progressed && element\\.readyState >= 2/);
  assert.doesNotMatch(recovery, /element\\.paused && element\\.readyState >= 2/);
  assert.match(js, /skipStalledVideo\\(element, "ВИДЕО НЕ ЗАПУСТИЛОСЬ · ПРОБУЮ СЛЕДУЮЩЕЕ…"/);
});


test('Tik Blood rotates unique background tracks from the complete MP3/M4A library', () => {
  const js = read('bloodchaos-ban/app/src/main/assets/www/tik-blood.js');
  const app = read('bloodchaos-ban/app/src/main/assets/www/app.js');
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  const gradle = read('bloodchaos-ban/app/build.gradle');
  assert.match(js, /music\/tracks\/manifest\.json/);
  assert.ok(js.includes('/\\.(mp3|m4a)$/i'));
  assert.match(js, /soundtrackBag = shuffle\(soundtrackFiles\.filter\(name => name !== currentSoundtrack\)\)/);
  const showCurrent = js.slice(js.indexOf('function showCurrent()'), js.indexOf('function swapToStandby'));
  assert.match(showCurrent, /selectedVideoKey !== soundtrackVideoKey/);
  assert.match(showCurrent, /startSoundtrack\(true\)/, 'Each newly displayed clip must select a fresh shuffled track.');
  const next = js.slice(js.indexOf('function next(direction'), js.indexOf('async function fetchFeed'));
  assert.doesNotMatch(next, /startSoundtrack\(true\)/, 'Track assignment belongs to the actual clip transition, not swipe intent.');
  const category = js.slice(js.indexOf('function setFeedCategory'), js.indexOf('window.BCTikBloodSetCategory'));
  assert.doesNotMatch(category, /startSoundtrack\(true\)/, 'Changing categories waits for the next clip before changing music.');
  assert.match(js, /soundtrack\.loop = true/);
  assert.match(js, /SOUNDTRACK_LAST_KEY/);
  assert.match(app, /BloodChaosMusicPack\.loadManifest\(\)/);
  assert.match(html, /tbMusicVolume/);
  assert.match(gradle, /requiredTikBloodTracks/);
});


test('Both music players use the complete manifest and advance without immediate repeats', () => {
  const tik = read('bloodchaos-ban/app/src/main/assets/www/tik-blood.js');
  const app = read('bloodchaos-ban/app/src/main/assets/www/app.js');
  const gradle = read('bloodchaos-ban/app/build.gradle');
  const manifest = JSON.parse(read('bloodchaos-ban/app/src/main/assets/www/music/manifest.json'));
  assert.ok(manifest.length >= 100, 'the source music library should include all uploaded tracks');
  for (const name of manifest) {
    assert.ok(fs.existsSync(path.join(root, 'bloodchaos-ban/app/src/main/assets/www/music', name)), 'missing source track: ' + name);
  }
  assert.match(gradle, /sourceManifest = new File\(musicDir, 'manifest\.json'\)/);
  const versionCode = Number(gradle.match(/versionCode (\d+)/)?.[1]);
  const versionName = gradle.match(/versionName '([^']+)'/)?.[1] || '';
  assert.ok(Number.isInteger(versionCode) && versionCode >= 394, 'versionCode must remain above the Tik Blood release baseline');
  assert.match(versionName, /^\d+\.\d+\.\d+$/, 'versionName must remain semantic x.y.z');
  assert.match(gradle, /sourceTrackNames\.collect/);
  assert.match(gradle, /sourceTrackNames = \(sourceTrackNames \+ requiredNewTracks \+ requiredTikBloodTracks\)\.unique\(\)/);
  assert.match(gradle, /sourceTrackNames\.toSet\(\)\.size\(\)/);
  assert.match(tik, /soundtrack\.loop = true/);
  assert.doesNotMatch(tik, /soundtrack\.addEventListener\("ended"/,
    'A soundtrack must stay paired with its current video instead of rotating mid-clip.');
  assert.match(tik, /startSoundtrack\(true\)/);
  assert.match(tik, /SOUNDTRACK_LAST_KEY/);
  assert.match(app, /function randomInitialIndex\(\)/);
  assert.match(app, /persist\('lastTrackName',t\.name\)/);
  assert.match(app, /function refillBag\(exclude\)/);
  assert.match(app, /filter\(i=>i!==exclude\)/);
  assert.match(app, /audio\.addEventListener\('ended'/);
  assert.match(app, /audio\.addEventListener\('error'/);
});

test('Tik Blood navigation and sound controls remain in the page markup', () => {
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  const css = read('bloodchaos-ban/app/src/main/assets/www/style.css');
  for (const id of ['tbPrev', 'tbNext', 'tbSound', 'tbRefresh']) assert.match(html, new RegExp('id=\"' + id + '\"'));
  assert.match(css, /\.tb-controls\s*\{/);
  assert.match(css, /\.tb-action-row\s*\{/);
});

test('Tik Blood ignores stale feed responses and queued refreshes after leaving the page', () => {
  const js = read('bloodchaos-ban/app/src/main/assets/www/tik-blood.js');
  assert.match(js, /let feedGeneration = 0/);
  assert.match(js, /const queuedGeneration = feedGeneration/);
  assert.match(js, /queuedGeneration === feedGeneration && refreshQueued && isPageActive\(\)/);
  assert.match(js, /const generation = feedGeneration/);
  assert.match(js, /generation !== feedGeneration \|\| !isPageActive\(\)/);
  assert.match(js, /generation !== feedGeneration \|\| \(error && error\.name === "AbortError"\)/);
  const deactivate = js.slice(js.indexOf('function deactivateFeed()'), js.indexOf('window.BCTikBloodCleanup'));
  assert.match(deactivate, /feedGeneration\+\+/);
  assert.match(deactivate, /refreshQueued = false/);
  assert.match(deactivate, /clearTimeout\(feedRetryTimer\)/);
});

test('Tik Blood proxy aborts the Pixabay upstream stream when the player cancels playback', () => {
  const proxy = read('bloodchaos-ban/supabase/functions/tik-blood-video/index.ts');
  assert.match(proxy, /signal: req\.signal/);
  assert.match(proxy, /if \(req\.signal\.aborted\) return new Response\(null, \{ status: 499/);
  assert.match(proxy, /upstream\.body, \{ status: upstream\.status/);
});

test('Tik Blood remembers viewed videos across restarts and never replays seen items on refresh', () => {
  const js = read('bloodchaos-ban/app/src/main/assets/www/tik-blood.js');
  assert.ok(js.includes('const SEEN_KEY = "bc_tikblood_seen_v1"'));
  assert.ok(js.includes('const SEEN_LIMIT = 10000'));
  assert.ok(js.includes('function readSeenHistory()'));
  assert.ok(js.includes('function markVideoSeen(item)'));
  assert.ok(js.includes('markVideoSeen(item)'));
  assert.ok(js.includes('const seen = new Set(readSeenHistory())'));
  assert.ok(js.includes('videos = shuffle(fresh)'));
  assert.ok(!js.includes('videos = shuffle(uniqueIncoming)'));
  assert.ok(js.includes('persistentSeen.slice(-100)'));
  assert.ok(js.includes('if (direction > 0 && index >= videos.length - 1)'));
  assert.ok(js.includes('fetchFeed(true)'));
});

test('Tik Blood samples fresh rotating Pixabay pages', () => {
  const edge = read('bloodchaos-ban/supabase/functions/tik-blood-feed/index.ts');
  assert.ok(edge.includes('const page = 1 + Math.floor(Math.random() * 3);'));
  assert.ok(edge.includes('const key = "curated-v11-mobile720-genre3|" + group.id + "|" + term + "|" + page + "|" + order'));
});

test('Tik Blood retires the previous feed cache and remembers its IDs as seen', () => {
  const js = read('bloodchaos-ban/app/src/main/assets/www/tik-blood.js');
  assert.ok(js.includes('const CACHE_KEY = "bc_tikblood_pixabay_cache_v11:"'));
  assert.ok(js.includes('const LEGACY_CACHE_KEY = "bc_tikblood_pixabay_cache_v10"'));
  assert.ok(js.includes('localStorage.setItem(CACHE_KEY + activeCategory'));
  assert.ok(js.includes('const LEGACY_CACHE_KEYS = ["bc_tikblood_pixabay_cache_v4", "bc_tikblood_pixabay_cache_v5", "bc_tikblood_pixabay_cache_v6", "bc_tikblood_pixabay_cache_v7", "bc_tikblood_pixabay_cache_v8", "bc_tikblood_pixabay_cache_v9", "bc_tikblood_pixabay_cache_v10"]'));
  assert.ok(js.includes('localStorage.getItem(legacyKey)'));
  assert.ok(js.includes('localStorage.removeItem(legacyKey)'));
  assert.ok(js.includes('const SEEN_LIMIT = 10000'));
});

test('Tik Blood switches genres from a per-category cache and refreshes without blocking the player', () => {
  const js = read('bloodchaos-ban/app/src/main/assets/www/tik-blood.js');
  const cache = js.slice(js.indexOf('function saveCache()'), js.indexOf('// Loading the manifest'));
  assert.match(cache, /CACHE_KEY \+ activeCategory/);
  assert.match(cache, /function readCache\(category = activeCategory\)/);
  assert.match(cache, /CACHE_KEY \+ "all"/);
  assert.match(cache, /String\(item\.category \|\| ""\) === category/);
  const category = js.slice(js.indexOf('function setFeedCategory'), js.indexOf('window.BCTikBloodSetCategory'));
  assert.match(category, /const cached = readCache\(activeCategory\)/);
  assert.match(category, /videos = cached && cached\.length \? shuffle\(cached\) : \[\]/);
  assert.match(category, /feedPromise = null/);
  assert.match(category, /fetchFeed\(false\)/);
  assert.doesNotMatch(category, /fetchFeed\(true\)/);
});

test('Tik Blood controls use the refreshed responsive visual treatment', () => {
  const compactCss = read('bloodchaos-ban/app/src/main/assets/www/style.css');
  const css = read('bloodchaos-ban/app/src/main/assets/www/style.css');
  assert.match(css, /\.tb-viewer\{position:relative;[^}]*border-radius:22px/);
  assert.match(css, /\.tb-controls button:focus-visible/);
  assert.match(css, /\.tb-action-row \.tb-refresh-button/);
  assert.match(css, /@media\(max-width:520px\)/);
});

test('Tik Blood protects the active stream before warming one upcoming clip', () => {
  const js = read('bloodchaos-ban/app/src/main/assets/www/tik-blood.js');
  assert.match(js, /bufferedAheadSeconds\(video\) >= 8/);
  assert.match(js, /standby\.preload = desiredPreload/);
  assert.match(js, /desiredPreload === "auto"/);
  assert.match(js, /timeupdate/);
  assert.match(js, /feedRetryDelay = Math\.max\(8000, Math\.min\(60000, retryAfter \* 1000\)\)/);
  assert.match(js, /\}, feedRetryDelay\)/);
});

test('Tik Blood starts on fresh Pixabay pages and does not reuse the previous page-one catalog', () => {
  const edge = read('bloodchaos-ban/supabase/functions/tik-blood-feed/index.ts');
  assert.ok(edge.includes('const page = 1 + Math.floor(Math.random() * 3);'));
  assert.ok(edge.includes('const key = "curated-v11-mobile720-genre3|" + group.id + "|" + term + "|" + page + "|" + order;'));
  assert.ok(edge.includes('url.searchParams.set("per_page", "200")'));
});


test('Tik Blood feed excludes clips shorter than 30 seconds and uses a curated cache namespace', () => {
  const edge = read('bloodchaos-ban/supabase/functions/tik-blood-feed/index.ts');
  assert.ok(edge.includes('const MIN_VIDEO_DURATION_SECONDS = 30'));
  assert.ok(edge.includes('video.duration >= MIN_VIDEO_DURATION_SECONDS'));
  assert.ok(edge.includes('curated-v11-mobile720-genre3|'));
});

test('Tik Blood keeps all separately uploaded music filenames in the shuffled library', () => {
  const js = read('bloodchaos-ban/app/src/main/assets/www/tik-blood.js');
  const gradle = read('bloodchaos-ban/app/build.gradle');
  const manifest = JSON.parse(read('bloodchaos-ban/app/src/main/assets/www/music/manifest.json'));
  assert.ok(manifest.some(name => /^Remix_-_Ej_Dora_gotova.*\.m4a$/i.test(name)));
  assert.ok(!gradle.includes('Remix_-_Ej_Dora_gotova_Tik_Tok_Remix_(Zvyki.com) (1).m4a'));
  assert.match(js, /function soundtrackTrackKey\(name\)/);
  assert.match(js, /function uniqueSoundtrackNames\(names\)/);
  assert.ok(js.includes('soundtrackFiles = uniqueSoundtrackNames('));
  assert.ok(js.includes('return String(name || "").trim().toLowerCase();'));
  assert.ok(!js.includes('(?=\\.(?:mp3|m4a)$)'));
  assert.ok(js.includes('soundtrackBag = shuffle(soundtrackFiles.filter(name => name !== currentSoundtrack))'));
});


test('Tik Blood discovery rotates balanced interest groups and rejects short clips', () => {
  const edge = read('bloodchaos-ban/supabase/functions/tik-blood-feed/index.ts');
  assert.match(edge, /const CONTENT_GROUPS = \[/);
  for (const id of ['learning', 'nature', 'engineering', 'travel', 'craft', 'sport', 'automotive', 'design']) {
    assert.ok(edge.includes('id: "' + id + '"'), 'missing curated group: ' + id);
  }
  assert.match(edge, /const MIN_VIDEO_DURATION_SECONDS = 30/);
  assert.match(edge, /const MAX_VIDEOS_PER_GROUP = 24/);
  assert.match(edge, /category: group\.id, categoryLabel: group\.label/);
  assert.match(edge, /const groups = chosenGroup \? \[chosenGroup\] : shuffle\(CONTENT_GROUPS\)\.slice\(0, 5\)/);
  assert.match(edge, /if \(!forceFresh && saved && saved\.until > Date\.now\(\)\)/);
  assert.match(edge, /group, refresh\)/);
  assert.match(edge, /categories: CONTENT_GROUPS\.map\(group =>/);
  assert.doesNotMatch(edge, /const TERMS = \[/);
});

test('Tik Blood assigns a new shuffled soundtrack only when a different clip is actually displayed', () => {
  const js = read('bloodchaos-ban/app/src/main/assets/www/tik-blood.js');
  const showCurrent = js.slice(js.indexOf('function showCurrent()'), js.indexOf('function swapToStandby'));
  assert.match(showCurrent, /selectedVideoKey !== soundtrackVideoKey/);
  assert.match(showCurrent, /startSoundtrack\(true\)/);
  assert.match(js, /soundtrackBag = shuffle\(soundtrackFiles\.filter\(name => name !== currentSoundtrack\)\)/);
  const next = js.slice(js.indexOf('function next('), js.indexOf('async function fetchFeed'));
  assert.doesNotMatch(next, /startSoundtrack\(true\)/);
  const category = js.slice(js.indexOf('function setFeedCategory'), js.indexOf('window.BCTikBloodSetCategory'));
  assert.doesNotMatch(category, /startSoundtrack\(true\)/);
});

test('Tik Blood shows curated category and clip duration instead of generic Pixabay tags', () => {
  const js = read('bloodchaos-ban/app/src/main/assets/www/tik-blood.js');
  assert.match(js, /item\.categoryLabel \|\| "ПОДБОРКА"/);
  assert.match(js, /Math\.round\(item\.duration\) \+ " СЕК"/);
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  assert.match(html, /CURATED VIDEO DISCOVERY/);
  assert.match(html, /НОВАЯ ПОДБОРКА/);
});


test('Tik Blood soundtrack manifest includes all 171 packaged source audio files', () => {
  const musicRoot = path.join(root, 'bloodchaos-ban/app/src/main/assets/www/music');
  const manifest = JSON.parse(read('bloodchaos-ban/app/src/main/assets/www/music/manifest.json'));
  const sourceAudio = fs.readdirSync(musicRoot).filter(name => /\.(mp3|m4a)$/i.test(name)).sort();
  assert.equal(sourceAudio.length, 171);
  assert.equal(manifest.length, 171);
  assert.ok(manifest.includes('Da_budet_sneg (1).mp3'));
  assert.equal(manifest.includes('Da_budet_sneg.mp3'), false);
  assert.equal(new Set(manifest).size, 171);
  assert.deepEqual([...manifest].sort(), sourceAudio);
  for (const name of manifest) assert.ok(fs.statSync(path.join(musicRoot, name)).isFile(), 'missing audio: ' + name);
  const gradle = read('bloodchaos-ban/app/build.gradle');
  assert.match(gradle, /sourceTrackNames = \(sourceTrackNames \+ requiredNewTracks \+ requiredTikBloodTracks\)\.unique\(\)/);
  assert.match(gradle, /manifestNames\.size\(\) != packaged\.size\(\)/);
});


test('Tik Blood uses an educational and skill-focused safe-search feed instead of low-value meme categories', () => {
  const edge = read('bloodchaos-ban/supabase/functions/tik-blood-feed/index.ts');
  assert.match(edge, /id: "learning", label: "ЗНАНИЯ"/);
  assert.match(edge, /id: "nature", label: "ПРИРОДА"/);
  assert.match(edge, /id: "engineering", label: "ИНЖЕНЕРИЯ"/);
  assert.match(edge, /id: "craft", label: "МАСТЕРСТВО"/);
  assert.match(edge, /id: "sport", label: "СПОРТ И НАВЫКИ"/);
  assert.match(edge, /safesearch", "true"/);
  assert.match(edge, /MIN_VIDEO_DURATION_SECONDS = 30/);
  assert.doesNotMatch(edge, /funny people|concert crowd|magic trick/);
});

test('Tik Blood removes seasonal greeting overlays and uses a blurred thumbnail backdrop', () => {
  const js = read('bloodchaos-ban/app/src/main/assets/www/tik-blood.js');
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  const css = read('bloodchaos-ban/app/src/main/assets/www/style.css');
  assert.doesNotMatch(js, /holidayMilestones|showHolidayGreeting|С НОВЫМ ГОДОМ|Доброе утро/);
  assert.doesNotMatch(html, /tbHolidayOverlay|tbHolidayText|tbHolidayKicker/);
  assert.doesNotMatch(css, /tb-holiday-overlay|tb-holiday-snow/);
  assert.ok(js.includes("function updateVideoBackdrop(item)"));
  assert.ok(js.includes("tbVideoBackdrop"));
  assert.ok(css.includes(".tb-video-backdrop"));
  assert.ok(css.includes("object-fit:contain!important"));
});

test('Tik Blood keeps archive downloads out of the active video feed and preserves local soundtrack playback', () => {
  const js = read('bloodchaos-ban/app/src/main/assets/www/tik-blood.js');
  const pack = read('bloodchaos-ban/app/src/main/assets/www/music-pack.js');
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  const gradle = read('bloodchaos-ban/app/build.gradle');
  assert.ok(!html.includes('id="tbDownloadMusicPack"'));
  assert.doesNotMatch(js, /\.download\?\.\(['"]tikblood['"]\)/, 'Tik Blood must not start a large archive download while streaming video.');
  assert.match(pack, /function paintTikBlood\(\)/);
  assert.match(pack, /owner==='tikblood'/);
  assert.match(js, /soundtrack\.loop = true/);
  assert.ok(js.includes('await loadSoundtrackLibrary()'));
  assert.ok(js.includes('Do not compete with active video playback for bandwidth.'));
  assert.ok(js.includes("soundtrackBag = shuffle(soundtrackFiles.filter(name => name !== previousTrack))"));
  assert.ok(js.includes("if (!soundtrackBag.length) soundtrackBag = shuffle(soundtrackFiles.filter(name => name !== currentSoundtrack))"));
  assert.match(js, /startSoundtrack\(true\)/);
  assert.match(gradle, /musicBaseTrackNames\.each \{ name ->/);
  assert.doesNotMatch(gradle, /fullNames\.each \{ name ->/);
  assert.match(gradle, /createBloodChaosMusicPack/);
  assert.match(gradle, /BLOODCHAOS-music-pack\.zip/);
  assert.match(pack, /СКАЧАТЬ ПОЛНУЮ БИБЛИОТЕКУ/);
  assert.doesNotMatch(pack, /scheduleAutoDownload\(/);
});
test('Boot soundtrack is included in the offline APK starter set', () => {
  const gradle = read('bloodchaos-ban/app/build.gradle');
  const audio = read('bloodchaos-ban/app/src/main/assets/www/boot-audio.js');
  assert.ok(gradle.includes("'Da_budet_sneg (1).mp3'"));
  assert.ok(audio.includes("Da_budet_sneg (1).mp3"));
  assert.ok(audio.includes("17000"));
});

test('Tik Blood 2.0 exposes server-filtered categories without a pause overlay', () => {
  const edge = read('bloodchaos-ban/supabase/functions/tik-blood-feed/index.ts');
  const js = read('bloodchaos-ban/app/src/main/assets/www/tik-blood.js');
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  const css = read('bloodchaos-ban/app/src/main/assets/www/style.css');
  assert.match(edge, /searchParams\.get\("category"\)/);
  assert.match(edge, /shuffle\(group\.terms\)\.slice\(0, 3\)/);
  assert.match(edge, /activeCategory: chosenGroup\?\.id \|\| "all"/);
  assert.match(js, /searchParams\.set\("category", activeCategory\)/);
  assert.match(js, /window\.BCTikBloodSetCategory = setFeedCategory/);
  assert.match(js, /event\.key === "ArrowRight"/);
  assert.match(html, /data-tb-category="automotive"/);
  assert.match(html, /data-tb-category="nature"/);
  assert.doesNotMatch(html, /id="tbPlayPause"/);
  assert.match(css, /\.tb-category-strip button\.is-active/);
  assert.doesNotMatch(css, /\.tb-play-toggle/);
  assert.doesNotMatch(js, /tbPlayPause/);
});


test('Tik Blood pauses its own archive on exit and keeps soundtrack refresh safe', () => {
  const js = read('bloodchaos-ban/app/src/main/assets/www/tik-blood.js');
  const deactivate = js.slice(js.indexOf('function deactivateFeed()'), js.indexOf('window.BCTikBloodCleanup'));
  const update = js.slice(js.indexOf('bc:music-pack-updated'), js.indexOf('const soundButton'));
  assert.match(deactivate, /cancelDownload\?\.\("tikblood"\)/, "Exit pauses the Tik Blood-owned download and keeps the partial archive for resume.");
  assert.doesNotMatch(update, /download\(|cancelDownload/);
  assert.match(update, /const wasPlaying = !soundtrack\.paused && !soundtrack\.ended/);
  assert.match(update, /soundtrackBag = shuffle\(soundtrackFiles\.filter\(name => name !== previousTrack\)\)/);
  assert.doesNotMatch(update, /startSoundtrack\(false\)/);
});

test('Tik Blood video surface crops embedded letterbox bars on mobile and desktop', () => {
  const css = read('bloodchaos-ban/app/src/main/assets/www/style.css');
  const tail = css.slice(css.lastIndexOf('/* TIK BLOOD · final full-bleed video surface'));
  assert.match(tail, /object-fit:cover!important/);
  assert.match(tail, /transform:scale\(1\.09\)!important/);
  assert.match(tail, /width:100%!important/);
  assert.match(tail, /height:min\(72svh,780px\)/);
});


test('Tik Blood tap on a paused player resumes the video instead of leaving the WebView play glyph stuck', () => {
  const js = read('bloodchaos-ban/app/src/main/assets/www/tik-blood.js');
  const pointer = js.slice(js.indexOf('viewer.addEventListener("pointerup"'), js.indexOf('viewer.addEventListener("pointercancel"'));
  assert.match(pointer, /if \(video\.paused && isPageActive\(\)\)[\s\S]*playActive\(\)/);
  assert.match(js, /function playActive\(\)/);
});


test('Tik Blood selects HD renditions and invalidates the previous low-resolution feed cache',()=>{
 const edge=read('bloodchaos-ban/supabase/functions/tik-blood-feed/index.ts');
 assert.ok(edge.includes('const hdCandidates = variants.filter(v =>'));
 assert.ok(edge.includes('MAX_VIDEO_LONG_SIDE = 1280'));
 assert.ok(edge.includes('MIN_VIDEO_SHORT_SIDE = 720'));
 assert.ok(edge.includes('candidates[candidates.length - 1]'));
 assert.ok(edge.includes('curated-v11-mobile720-genre3|'));
 assert.ok(!edge.includes('curated-v5-mobile-lite-min30|'));
});


test('Tik Blood retries transient network failures and refreshes immediately after connectivity returns',()=>{
 const js=read('bloodchaos-ban/app/src/main/assets/www/tik-blood.js');
 assert.match(js,/for \(let attempt = 1; attempt <= 2; attempt\+\+\)/);
 assert.match(js,/response\.status === 408 \|\| response\.status === 429 \|\| response\.status >= 500/);
 assert.match(js,/window\.addEventListener\("online"/);
 assert.match(js,/window\.addEventListener\("offline"/);
 assert.match(js,/fetchFeed\(true\)/);
});


test('Tik Blood stops before route changes and starts its soundtrack automatically on re-entry', () => {
  const js = read('bloodchaos-ban/app/src/main/assets/www/tik-blood.js');
  const app = read('bloodchaos-ban/app/src/main/assets/www/app.js');
  assert.match(js, /bc-view-will-change/);
  assert.match(js, /if\(event\.detail&&event\.detail\.to!=="tikblood"\)deactivateFeed\(\)/);
  assert.match(js, /startSoundtrack\(!currentSoundtrack\)\.then\(started/);
  assert.match(app, /new CustomEvent\('bc-view-will-change'/);
  assert.match(app, /tikBloodPage&&!tikBloodPage\.classList\.contains\('hidden'\)/);
});


test('Tik Blood can lock one soundtrack across clips and resume shuffled tracks on demand', () => {
  const js = read('bloodchaos-ban/app/src/main/assets/www/tik-blood.js');
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  const showCurrent = js.slice(js.indexOf('function showCurrent()'), js.indexOf('function swapToStandby'));
  assert.match(js, /const KEEP_SOUNDTRACK_KEY = "bc_tikblood_keep_track_v1"/);
  assert.match(js, /keepTrackButton\?\.addEventListener\("click"/);
  assert.match(js, /continueTrackButton\?\.addEventListener\("click"/);
  assert.match(showCurrent, /!keepSoundtrack && soundEnabled && soundtrackFiles\.length/);
  assert.match(js, /startSoundtrack\(true\)/);
  assert.match(js, /localStorage\.setItem\(KEEP_SOUNDTRACK_KEY, "1"\)/);
  assert.match(js, /localStorage\.setItem\(KEEP_SOUNDTRACK_KEY, "0"\)/);
  assert.match(html, /id="tbKeepTrack"/);
  assert.match(html, /id="tbContinueTrack"/);
  assert.match(html, /ОСТАВИТЬ/);
  assert.match(html, /ПРОДОЛЖИТЬ/);
  assert.match(js, /aria-pressed/);
});


test('Tik Blood forces a genuinely fresh server collection and avoids duplicate reconnect refreshes', () => {
  const js = read('bloodchaos-ban/app/src/main/assets/www/tik-blood.js');
  const server = read('bloodchaos-ban/railway-backend/server.js');
  assert.doesNotMatch(js, /feedRequestUrl\.searchParams\.set\("refresh", "1"\)/, "New collections must reuse cached unseen clips instead of forcing cold upstream searches.");
  assert.match(server, /force=u\.searchParams\.get\("refresh"\)==="1"/);
  assert.match(server, /async function feed\(category,exclude,force=false\)/);
  assert.match(server, /if\(!force&&saved&&saved\.until>Date\.now\(\)\)/);
  assert.match(server, /cacheHeaders=force\?\{"Cache-Control":"no-store"\}/);
  const onlineHandlers = js.match(/window\.addEventListener\("online"/g) || [];
  assert.equal(onlineHandlers.length, 1, 'Only one online handler should refresh the feed.');
});

test('Tik Blood keeps archive downloads out of playback and preserves fallback video renditions', () => {
  const js = read('bloodchaos-ban/app/src/main/assets/www/tik-blood.js');
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  const server = read('bloodchaos-ban/railway-backend/server.js');
  const edge = read('bloodchaos-ban/supabase/functions/tik-blood-feed/index.ts');
  const css = read('bloodchaos-ban/app/src/main/assets/www/style.css');
  assert.doesNotMatch(js, /BloodChaosMusicPack\?\.download\?\.\(['\"]tikblood['\"]\)/);
  assert.match(js, /Do not compete with active video playback for bandwidth/);
  assert.match(html, /ЗАГРУЖАЕТСЯ В РАЗДЕЛЕ «МУЗЫКА»/);
  assert.match(server, /MAX_VIDEO_LONG_SIDE = 1280/);
  assert.match(server, /const usable=hd.length\?hd:\(capped.length\?capped:variants\)/);
  assert.match(edge, /MAX_VIDEO_LONG_SIDE = 1280/);
  assert.match(edge, /const usable = hdCandidates\.length \? hdCandidates : \(cappedCandidates\.length \? cappedCandidates : variants\)/);
  assert.match(edge, /curated-v11-mobile720-genre3/);
  assert.match(css, /tb-category-strip\{display:none!important\}/);
});
