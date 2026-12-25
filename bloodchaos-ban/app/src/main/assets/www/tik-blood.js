/* TIK BLOOD · smooth dual-buffer feed · build 1.7.67 */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  let video = $("tbPlayer"), status = $("tbStatus"), counter = $("tbCounter");
  const viewer = $("tbViewer"), page = $("tikblood");
  if (!video || !status || !counter || !viewer || !page) return;

  const CONFIG = window.BC_SUPABASE_CONFIG || {};
  const FEED_URL = String(CONFIG.url || "").replace(/\/$/, "") + "/functions/v1/tik-blood-feed";
  // Keep a small independent feed cache for every genre so switching tabs is instant.
  const CACHE_KEY = "bc_tikblood_pixabay_cache_v9:";
  const LEGACY_CACHE_KEY = "bc_tikblood_pixabay_cache_v8";
  const LEGACY_CACHE_KEYS = ["bc_tikblood_pixabay_cache_v4", "bc_tikblood_pixabay_cache_v5", "bc_tikblood_pixabay_cache_v6", "bc_tikblood_pixabay_cache_v7"];
  const SEEN_KEY = "bc_tikblood_seen_v1";
  const SEEN_LIMIT = 10000;
  const SOUND_KEY = "bc_tikblood_sound_enabled_v2";
  const CACHE_TTL = 24 * 60 * 60 * 1000;
  const REFRESH_GAP = 12000;
  let videos = [], index = 0, active = false, feedStarted = false;
  let activeCategory = "all";
  let feedController = null, feedPromise = null, lastFeedAt = 0, feedRetryDelay = 8000;
  let pointerStart = null, lastErrorUrl = "", soundEnabled = (() => { try { const saved = localStorage.getItem(SOUND_KEY); return saved === null ? true : saved === "1"; } catch (_) { return true; } })(), forcedExclusions = [];
  let bufferRecoveryTimer = 0, standbyRecoveryTimer = 0, bufferRecoveryAttempts = 0, feedRetryTimer = 0, refreshQueued = false;
  let feedGeneration = 0, lifecycleGeneration = 0;
  let standby = document.createElement("video");
  let currentSoundtrack = "", soundtrackVideoKey = "", soundtrackFiles = [], soundtrackBag = [], soundtrackLoadPromise = null;
  const KEEP_SOUNDTRACK_KEY = "bc_tikblood_keep_track_v1";
  let keepSoundtrack = (() => { try { return localStorage.getItem(KEEP_SOUNDTRACK_KEY) === "1"; } catch (_) { return false; } })();
  const SOUND_VOLUME_KEY = "bc_tikblood_music_volume_v1";
  const SOUNDTRACK_LAST_KEY = "bc_tikblood_last_track_v1";
  const soundtrack = new Audio();
  // Audio remains unloaded until the player explicitly requests it.
  soundtrack.preload = "none";
  // One shuffled soundtrack belongs to one video. Keep it looping if the clip
  // is shorter than the song; the next clip selects the next track from the bag.
  soundtrack.loop = true;
  let soundtrackVolume = 0.68;
  try {
    const savedVolume = Number(localStorage.getItem(SOUND_VOLUME_KEY));
    if (Number.isFinite(savedVolume) && savedVolume >= 0 && savedVolume <= 1) soundtrackVolume = savedVolume;
  } catch (_) {}
  soundtrack.volume = soundtrackVolume;
  soundtrack.addEventListener("playing", () => {
    syncSoundUI();
    if (soundEnabled && isPageActive()) setStatus("♫ МУЗЫКА ИГРАЕТ");
  });
  soundtrack.addEventListener("pause", syncSoundUI);
  soundtrack.addEventListener("error", () => {
    if (soundEnabled && isPageActive()) {
      soundEnabled = false;
      syncSoundUI();
      setStatus("ОШИБКА АУДИОФАЙЛА · ПРОБУЮ ДРУГОЙ ТРЕК");
      if (soundtrackFiles.length > 1) {
        try {
          prepareSoundtrack(true);
          soundEnabled = true;
          syncSoundUI();
          const retry = soundtrack.play();
          if (retry && retry.catch) retry.catch(() => {
            soundEnabled = false;
            syncSoundUI();
            setStatus("НЕ УДАЛОСЬ ВОСПРОИЗВЕСТИ ТРЕК · НАЖМИ ЗВУК ЕЩЁ РАЗ");
          });
        } catch (_) {}
      }
    }
  });

  function setStatus(message) { if (status) status.textContent = String(message || ""); }
  const diag = (event, details = {}) => { try { window.BloodChaosDiagnostics?.log(event, details); } catch (_) {} };
  function isPageActive() { return active && !document.hidden && !page.classList.contains("hidden"); }
  function shuffle(list) {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }
  function videoKey(item) { return String(item && (item.id || item.url) || ""); }
  function soundtrackTrackKey(name) {
    return String(name || "").trim().toLowerCase();
  }
  function uniqueSoundtrackNames(names) {
    const seen = new Set();
    return names.filter(name => {
      const key = soundtrackTrackKey(name);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
  let legacyCacheMigrated = false;
  function readSeenHistory() {
    try {
      const value = JSON.parse(localStorage.getItem(SEEN_KEY) || "[]");
      const history = Array.isArray(value) ? value.filter(item => typeof item === "string" && item).slice(-SEEN_LIMIT) : [];
      if (!legacyCacheMigrated) {
        legacyCacheMigrated = true;
        try {
          for (const legacyKey of LEGACY_CACHE_KEYS) {
            const legacy = JSON.parse(localStorage.getItem(legacyKey) || "null");
            if (legacy && Array.isArray(legacy.videos)) {
              for (const item of legacy.videos) {
                const key = videoKey(item);
                if (key && !history.includes(key)) history.push(key);
              }
            }
            localStorage.removeItem(legacyKey);
          }
        } catch (_) {}
        const compact = history.slice(-SEEN_LIMIT);
        try { localStorage.setItem(SEEN_KEY, JSON.stringify(compact)); } catch (_) {}
        return compact;
      }
      return history;
    } catch (_) { return []; }
  }
  function markVideoSeen(item) {
    const key = videoKey(item);
    if (!key) return;
    const history = readSeenHistory();
    if (history.includes(key)) return;
    history.push(key);
    try { localStorage.setItem(SEEN_KEY, JSON.stringify(history.slice(-SEEN_LIMIT))); } catch (_) {}
  }
  function saveCache() {
    try {
      localStorage.setItem(CACHE_KEY + activeCategory,
        JSON.stringify({ savedAt: Date.now(), category: activeCategory, videos }));
    } catch (_) {}
  }
  function readCache(category = activeCategory) {
    try {
      const now = Date.now();
      const valid = data => data && data.savedAt && now - data.savedAt < CACHE_TTL &&
        Array.isArray(data.videos) && data.videos.length;
      let data = JSON.parse(localStorage.getItem(CACHE_KEY + category) || "null");
      if (!valid(data)) data = null;

      // Migrate the previous single-category cache without discarding it.
      if (!data) {
        const legacy = JSON.parse(localStorage.getItem(LEGACY_CACHE_KEY) || "null");
        if (valid(legacy) && legacy.category === category) {
          data = legacy;
          try { localStorage.setItem(CACHE_KEY + category, JSON.stringify(data)); } catch (_) {}
        }
      }

      // The mixed "all" feed can provide an instant first view for genres
      // already represented there; the dedicated genre cache is saved for later.
      if (!data && category !== "all") {
        const allFeed = JSON.parse(localStorage.getItem(CACHE_KEY + "all") || "null");
        if (valid(allFeed) && allFeed.category === "all") {
          const matching = allFeed.videos.filter(item => item && String(item.category || "") === category);
          if (matching.length) {
            data = { savedAt: allFeed.savedAt, category, videos: matching };
            try { localStorage.setItem(CACHE_KEY + category, JSON.stringify(data)); } catch (_) {}
          }
        }
      }

      if (valid(data) && data.category === category) {
        const seen = new Set(readSeenHistory());
        return data.videos.filter(item =>
          item && (category === "all" || String(item.category || "") === category) &&
          !seen.has(videoKey(item))
        );
      }
    } catch (_) {}
    return null;
  }
  // The full offline ZIP starts when Tik Blood is opened; the native downloader
  // keeps a resumable partial file and reports progress without blocking video playback.
  async function loadSoundtrackLibrary() {
    if (soundtrackFiles.length) return soundtrackFiles;
    if (!soundtrackLoadPromise) {
      soundtrackLoadPromise = (async () => {
        const names = window.BloodChaosMusicPack
          ? await window.BloodChaosMusicPack.loadManifest()
          : await (async()=>{const response=await fetch(new URL("music/tracks/manifest.json",document.baseURI).href,{cache:"no-store"});if(!response.ok)throw new Error("HTTP "+response.status);return response.json()})();
        if (!Array.isArray(names)) throw new Error("Некорректный музыкальный manifest");
        soundtrackFiles = uniqueSoundtrackNames(names.filter(name => typeof name === "string" && /\.(mp3|m4a)$/i.test(name)).map(name => name.trim()).filter(Boolean));
        if (!soundtrackFiles.length) throw new Error("В музыкальной библиотеке нет MP3/M4A");
        let previousTrack = "";
        try { previousTrack = localStorage.getItem(SOUNDTRACK_LAST_KEY) || ""; } catch (_) {}
        soundtrackBag = shuffle(soundtrackFiles.filter(name => name !== previousTrack));
        return soundtrackFiles;
      })().catch(error => {
        soundtrackLoadPromise = null;
        throw error;
      });
    }
    return soundtrackLoadPromise;
  }
  function chooseSoundtrack() {
    if (!soundtrackBag.length) soundtrackBag = shuffle(soundtrackFiles.filter(name => name !== currentSoundtrack));
    const picked = soundtrackBag.pop() || soundtrackFiles.find(name => name !== currentSoundtrack) || soundtrackFiles[0] || "";
    if (picked) { try { localStorage.setItem(SOUNDTRACK_LAST_KEY, picked); } catch (_) {} }
    return picked;
  }
  function prepareSoundtrack(forceNext = false) {
    if (!soundtrackFiles.length) throw new Error("МУЗЫКАЛЬНАЯ БИБЛИОТЕКА ЕЩЁ ЗАГРУЖАЕТСЯ");
    if (!currentSoundtrack || forceNext) {
      currentSoundtrack = chooseSoundtrack();
      if (!currentSoundtrack) throw new Error("НЕТ ДОСТУПНЫХ МУЗЫКАЛЬНЫХ ТРЕКОВ");
      soundtrack.pause();
      soundtrack.src = window.BloodChaosMusicPack
        ? window.BloodChaosMusicPack.trackUrl(currentSoundtrack)
        : new URL("music/tracks/" + encodeURIComponent(currentSoundtrack), document.baseURI).href;
      soundtrack.load();
    }
    return currentSoundtrack;
  }
  function startSoundtrack(forceNext = false) {
    if (!soundEnabled || !isPageActive()) return Promise.resolve(false);
    try {
      prepareSoundtrack(forceNext);
      // Keep play() in the same user-gesture task when the sound button is pressed.
      // If navigation/backgrounding happens while play() is pending, never let it
      // resolve later and resurrect Tik Blood audio behind another screen.
      const generation = lifecycleGeneration;
      const playback = soundtrack.play();
      if (playback && typeof playback.then === "function") {
        return playback.then(() => {
          if (generation !== lifecycleGeneration || !isPageActive()) {
            soundtrack.pause();
            try { soundtrack.currentTime = 0; } catch (_) {}
            return false;
          }
          return true;
        });
      }
      return playback;
    } catch (error) {
      return Promise.reject(error);
    }
  }
  window.addEventListener("bc:music-pack-updated", async () => {
    // Refresh the available catalog without replacing a track that is already playing.
    // Replacing its source here loses the original user gesture on Android WebView and
    // can leave Tik Blood silent immediately after the archive finishes installing.
    const wasPlaying = !soundtrack.paused && !soundtrack.ended;
    const previousTrack = currentSoundtrack;
    try {
      const names = window.BloodChaosMusicPack
        ? await window.BloodChaosMusicPack.loadManifest()
        : await loadSoundtrackLibrary();
      const refreshed = uniqueSoundtrackNames(names.filter(name => typeof name === "string" && /\.(mp3|m4a)$/i.test(name)).map(name => name.trim()).filter(Boolean));
      if (!refreshed.length) throw new Error("В музыкальной библиотеке нет MP3/M4A");
      soundtrackFiles = refreshed;
      soundtrackBag = shuffle(soundtrackFiles.filter(name => name !== previousTrack));
      soundtrackLoadPromise = Promise.resolve(soundtrackFiles);
      currentSoundtrack = wasPlaying ? previousTrack : "";
      if (isPageActive()) setStatus(wasPlaying
        ? "ПОЛНАЯ БИБЛИОТЕКА ГОТОВА · ТЕКУЩИЙ ТРЕК ИГРАЕТ"
        : "ПОЛНАЯ БИБЛИОТЕКА ГОТОВА · СЛУЧАЙНЫЙ ТРЕК ВЫБРАН");
      // Do not call play() here: Android may reject playback outside a user gesture.
      // A fresh shuffled track starts at the next video transition.
    } catch (error) {
      console.warn("[Tik Blood] Full soundtrack library refresh failed", error);
    }
  });
  const soundButton = $("tbSound");
  const keepTrackButton = $("tbKeepTrack");
  const continueTrackButton = $("tbContinueTrack");
  const volumeControl = $("tbMusicVolume");
  const volumeValue = $("tbMusicVolumeValue");
  if (volumeControl) volumeControl.value = String(Math.round(soundtrackVolume * 100));
  if (volumeValue) volumeValue.textContent = Math.round(soundtrackVolume * 100) + "%";
  if (volumeControl) volumeControl.addEventListener("input", () => {
    soundtrackVolume = Math.max(0, Math.min(1, Number(volumeControl.value) / 100));
    soundtrack.volume = soundtrackVolume;
    if (volumeValue) volumeValue.textContent = Math.round(soundtrackVolume * 100) + "%";
    try { localStorage.setItem(SOUND_VOLUME_KEY, String(soundtrackVolume)); } catch (_) {}
  });
  function syncSoundUI() {
    const soundtrackPlaying = soundEnabled && !soundtrack.paused;
    if (soundButton) { soundButton.innerHTML = soundtrackPlaying ? '<span aria-hidden="true">♫</span> ВЫКЛЮЧИТЬ ЗВУК' : '<span aria-hidden="true">♫</span> ВКЛЮЧИТЬ ЗВУК'; soundButton.setAttribute("aria-pressed", soundtrackPlaying ? "true" : "false"); }
    if (keepTrackButton) { keepTrackButton.setAttribute("aria-pressed", keepSoundtrack ? "true" : "false"); keepTrackButton.classList.toggle("is-selected", keepSoundtrack); keepTrackButton.disabled = keepSoundtrack; }
    if (continueTrackButton) { continueTrackButton.setAttribute("aria-pressed", keepSoundtrack ? "false" : "true"); continueTrackButton.classList.toggle("is-selected", !keepSoundtrack); continueTrackButton.disabled = !keepSoundtrack; }
    video.muted = true;
    video.defaultMuted = true;
    video.volume = 0;
    standby.muted = true;
    standby.defaultMuted = true;
    standby.volume = 0;
  }

  function prepareVideoElement(element, isStandby) {
    element.preload = isStandby ? "metadata" : "auto";
    element.autoplay = false;
    element.loop = false;
    element.playsInline = true;
    element.setAttribute("playsinline", "");
    element.setAttribute("webkit-playsinline", "");
    element.setAttribute("disablepictureinpicture", "");
    element.muted = true;
    element.defaultMuted = true;
    element.volume = 0;
    element.playbackRate = 1;
    element.defaultPlaybackRate = 1;
    element.classList.toggle("tb-video-active", !isStandby);
    element.classList.toggle("tb-video-preload", !!isStandby);
    element.style.cssText = "position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:#000;transition:opacity .16s ease;opacity:" + (isStandby ? "0" : "1") + ";pointer-events:" + (isStandby ? "none" : "auto") + ";";
    if (isStandby) element.setAttribute("aria-hidden", "true");
    else element.removeAttribute("aria-hidden");
  }
  prepareVideoElement(video, false);
  prepareVideoElement(standby, true);
  const playerWrap = $("tbPlayerWrap");
  if (playerWrap) playerWrap.appendChild(standby);

  function mediaUrl(element) { return element.dataset.tbUrl || ""; }
  function playbackUrl(source) {
    // A media element can play a cross-origin MP4 without CORS. Prefer Pixabay's
    // CDN directly to avoid adding a Supabase Edge hop to every byte of every clip.
    try {
      const parsed = new URL(source);
      if (parsed.protocol === "https:" && parsed.hostname === "cdn.pixabay.com") return parsed.href;
    } catch (_) {}
    return source;
  }
  function proxyPlaybackUrl(source) {
    try {
      const parsed = new URL(source);
      if (parsed.protocol !== "https:" || parsed.hostname !== "cdn.pixabay.com") return "";
      const proxy = new URL(FEED_URL.replace("/tik-blood-feed", "/tik-blood-video"));
      proxy.searchParams.set("src", parsed.href);
      return proxy.href;
    } catch (_) { return ""; }
  }
  function tryProxyFallback(element, reason) {
    if (!element || element.dataset.tbProxyTried === "1") return false;
    const fallback = proxyPlaybackUrl(mediaUrl(element));
    if (!fallback) return false;
    element.dataset.tbProxyTried = "1";
    if (element === video && bufferRecoveryTimer) {
      window.clearTimeout(bufferRecoveryTimer);
      bufferRecoveryTimer = 0;
    }
    if (element === standby && standbyRecoveryTimer) {
      window.clearTimeout(standbyRecoveryTimer);
      standbyRecoveryTimer = 0;
    }
    diag("tik.media.proxy_fallback", {
      slot: element === video ? "active" : "standby",
      reason: String(reason || "network"),
      fallback: "supabase-edge"
    });
    try { element.pause(); } catch (_) {}
    element.src = fallback;
    element.load();
    if (element === video) playActive();
    return true;
  }
  function clearMedia(element) {
    if (element === video && bufferRecoveryTimer) { window.clearTimeout(bufferRecoveryTimer); bufferRecoveryTimer = 0; }
    if (element === standby && standbyRecoveryTimer) { window.clearTimeout(standbyRecoveryTimer); standbyRecoveryTimer = 0; }
    try { element.pause(); } catch (_) {}
    element.removeAttribute("src");
    element.removeAttribute("poster");
    element.dataset.tbUrl = "";
    element.dataset.tbProxyTried = "";
    if (element === standby) element.preload = "metadata";
    try { element.load(); } catch (_) {}
  }
  function setActiveElement(element) {
    video = element;
    prepareVideoElement(video, false);
    prepareVideoElement(standby, true);
    syncSoundUI();
  }
  function bufferedAheadSeconds(element) {
    try {
      const ranges = element.buffered;
      const current = Number(element.currentTime) || 0;
      for (let i = 0; i < ranges.length; i++) {
        const start = ranges.start(i), end = ranges.end(i);
        if (current >= start - 0.25 && current <= end) return Math.max(0, end - current);
      }
    } catch (_) {}
    return 0;
  }
  function preloadNext() {
    if (!isPageActive() || videos.length < 2) return;
    const nextItem = videos[(index + 1) % videos.length];
    if (!nextItem || !nextItem.url) return;
    if (mediaUrl(video) === nextItem.url) return;
    // Start warming the next clip as soon as the active stream has a short
    // safety buffer. Waiting for 12 seconds made ordinary swipes miss the preload.
    const desiredPreload = bufferedAheadSeconds(video) >= 4 ? "auto" : "metadata";
    if (mediaUrl(standby) === nextItem.url && !standby.error) {
      if (desiredPreload === "auto" && standby.preload !== "auto") {
        standby.preload = "auto";
        standby.load();
      }
      return;
    }
    clearMedia(standby);
    standby.preload = desiredPreload;
    standby.dataset.tbUrl = nextItem.url;
    standby.poster = nextItem.thumbnail || "";
    standby.src = playbackUrl(nextItem.url);
    standby.load();
  }
  function skipStalledVideo(element, reason) {
    if (element !== video || !isPageActive()) return;
    if (tryProxyFallback(element, "buffer_timeout")) return;
    if (bufferRecoveryTimer) window.clearTimeout(bufferRecoveryTimer);
    bufferRecoveryTimer = 0;
    const failed = videos[index];
    const failedUrl = mediaUrl(element);
    if (failed) {
      forcedExclusions = [String(failed.id || "")].filter(Boolean);
      videos = videos.filter(item => item && item.url !== failedUrl);
      saveCache();
    }
    clearMedia(element);
    bufferRecoveryAttempts = 0;
    if (videos.length) {
      index = index % videos.length;
      setStatus(reason || "РОЛИК ЗАВИС · ПЕРЕКЛЮЧАЮСЬ НА СЛЕДУЮЩИЙ…");
      showCurrent();
      fetchFeed(false);
    } else {
      index = 0;
      counter.textContent = "ПОЛУЧАЮ НОВЫЕ РОЛИКИ…";
      setStatus("РОЛИК НЕ ЗАГРУЗИЛСЯ · ИЩУ ЗАМЕНУ…");
      fetchFeed(true);
    }
  }

  function playActive() {
    if (!isPageActive() || !videos.length) return;
    video.playbackRate = 1;
    video.defaultPlaybackRate = 1;
    video.muted = true;
    const generation = lifecycleGeneration;
    const result = video.play();
    if (result && result.then) result.then(() => {
      if (generation !== lifecycleGeneration || !isPageActive()) {
        try { video.pause(); } catch (_) {}
      }
    }).catch(error => { if (error && (error.name === "NotAllowedError" || error.name === "AbortError")) { setStatus("НАЖМИ НА ВИДЕО, ЧТОБЫ НАЧАТЬ ВОСПРОИЗВЕДЕНИЕ"); return; } setStatus("НЕ УДАЛОСЬ ЗАПУСТИТЬ ВИДЕО · ПРОВЕРЯЮ ПОТОК…"); });
  }

  function updateVideoBackdrop(item) {
    const backdrop = $("tbVideoBackdrop");
    if (!backdrop) return;
    try {
      const thumbnail = new URL(String(item && item.thumbnail || ""));
      backdrop.style.backgroundImage = thumbnail.protocol === "https:"
        ? 'url("' + thumbnail.href.replace(/["\\\\]/g, "") + '")'
        : "";
    } catch (_) {
      backdrop.style.backgroundImage = "";
    }
  }

  function showCurrent() {
    if (!videos.length || !isPageActive()) return;
    const item = videos[index];
    if (!item || !item.url) return;
    markVideoSeen(item);
    const selectedVideoKey = videoKey(item);
    if (selectedVideoKey && selectedVideoKey !== soundtrackVideoKey) {
      soundtrackVideoKey = selectedVideoKey;
      if (!keepSoundtrack && soundEnabled && soundtrackFiles.length) {
        startSoundtrack(true).catch(error => setStatus("МУЗЫКА НЕ ЗАГРУЗИЛАСЬ · " + (error.message || "ПОВТОРИ НАЖАТИЕ ЗВУКА")));
      }
    }
    updateVideoBackdrop(item);
    if (mediaUrl(video) !== item.url) {
      clearMedia(video);
      video.dataset.tbUrl = item.url;
      video.poster = item.thumbnail || "";
      video.src = playbackUrl(item.url);
      video.load();
    }
    video.loop = false;
    video.playbackRate = 1;
    video.defaultPlaybackRate = 1;
    syncSoundUI();
    playActive();
    counter.textContent = "РОЛИК " + (index + 1) + " / " + videos.length;
    setStatus((item.categoryLabel || "ПОДБОРКА") +
      " · " + (item.duration ? Math.round(item.duration) + " СЕК" : "PIXABAY") +
      (soundEnabled ? " · МУЗЫКА ВКЛЮЧЕНА" : " · МУЗЫКА ВЫКЛЮЧЕНА"));
    const attribution = $("tbAttribution");
    if (attribution) attribution.textContent = "PIXABAY · " + (item.author || "CREATOR");
    preloadNext();
    if (index >= Math.max(0, videos.length - 8) && (!lastFeedAt || Date.now() - lastFeedAt >= REFRESH_GAP)) fetchFeed(false);
  }
  function swapToStandby(nextIndex) {
    const nextItem = videos[nextIndex];
    if (!nextItem || mediaUrl(standby) !== nextItem.url || standby.readyState < 2) return false;
    const previous = video;
    const prepared = standby;
    standby = previous;
    setActiveElement(prepared);
    index = nextIndex;
    clearMedia(standby);
    showCurrent();
    return true;
  }
  function next(direction = 1) {
    if (!videos.length) { fetchFeed(false); return; }
    if (direction > 0 && index >= videos.length - 1) {
      setStatus("ПОДБОРКА ЗАКОНЧИЛАСЬ · ИЩУ СВЕЖИЕ ВИДЕО…");
      fetchFeed(true);
      return;
    }
    const target = direction < 0 ? Math.max(0, index - 1) : Math.min(videos.length - 1, index + 1);
    if (direction === 1 && swapToStandby(target)) return;
    index = target;
    showCurrent();
    if (direction > 0 && index >= Math.max(0, videos.length - 8) && (!lastFeedAt || Date.now() - lastFeedAt >= REFRESH_GAP)) fetchFeed(false);
  }

  async function fetchFeed(force = false) {
    if (!isPageActive()) return null;
    if (feedPromise) {
      const queuedGeneration = feedGeneration;
      if (force) {
        refreshQueued = true;
        try { feedController?.abort(); } catch (_) {}
      }
      return feedPromise.then(() => {
        if (queuedGeneration === feedGeneration && refreshQueued && isPageActive()) {
          refreshQueued = false;
          return fetchFeed(true);
        }
        return null;
      });
    }
    if (!CONFIG.url) {
      setStatus("НЕТ ПОДКЛЮЧЕНИЯ К СЕРВЕРУ ЛЕНТЫ.");
      return null;
    }
    feedController = new AbortController();
    const controller = feedController;
    const generation = feedGeneration;
    const timeout = window.setTimeout(() => controller.abort(), 18000);
    const persistentSeen = readSeenHistory();
    const excluded = Array.from(new Set(forcedExclusions.concat(
      persistentSeen.slice(-100),
      videos.slice(-45).map(videoKey).filter(Boolean)
    ))).slice(-100);
    forcedExclusions = [];
    const task = (async () => {
      const requestStartedAt = Date.now();
      if (!videos.length) setStatus("ПОЛУЧАЮ НОВЫЕ ВИДЕО…");
      try {
        const feedRequestUrl = new URL(FEED_URL);
        if (excluded.length) feedRequestUrl.searchParams.set("exclude", excluded.join(","));
        if (force) feedRequestUrl.searchParams.set("refresh", "1");
        if (activeCategory !== "all") feedRequestUrl.searchParams.set("category", activeCategory);
        // Use a header-free GET: Android WebView was sending OPTIONS but never following it with POST.
        // The public Edge Function keeps Pixabay credentials server-side.
        let response = null, data = {};
        let lastNetworkError = null;
        for (let attempt = 1; attempt <= 2; attempt++) {
          try {
            response = await fetch(feedRequestUrl.href, {
              method: "GET",
              signal: controller.signal,
              cache: "no-store",
              credentials: "omit"
            });
            data = await response.json().catch(() => ({}));
            const retryableStatus = response.status === 408 || response.status === 429 || response.status >= 500;
            if (retryableStatus && attempt < 2) {
              const retryAfter = Number(response.headers.get("Retry-After") || 0);
              const delay = retryAfter > 0 ? Math.min(5000, retryAfter * 1000) : attempt * 900;
              diag("tik.feed.retry", { attempt, status: response.status, delay_ms: delay });
              await new Promise(resolve => window.setTimeout(resolve, delay));
              continue;
            }
            break;
          } catch (networkError) {
            lastNetworkError = networkError;
            if (controller.signal.aborted || attempt >= 2) throw networkError;
            const delay = 650;
            diag("tik.feed.retry", {
              attempt,
              error_name: ["AbortError", "TimeoutError", "TypeError"].includes(networkError?.name) ? networkError.name : "Error",
              delay_ms: delay
            });
            await new Promise(resolve => window.setTimeout(resolve, delay));
          }
        }
        if (!response && lastNetworkError) throw lastNetworkError;
        if (generation !== feedGeneration || !isPageActive()) return null;
        if (!response.ok) {
          const retryAfter = Number(response.headers.get("Retry-After") || 0);
          if (retryAfter > 0) feedRetryDelay = Math.max(8000, Math.min(60000, retryAfter * 1000));
          throw new Error(data.error || "Не удалось получить видео.");
        }
        feedRetryDelay = 8000;
        const responseCategory = String(data.activeCategory || "all");
        if (responseCategory !== activeCategory) throw new Error("СЕРВЕР ВЕРНУЛ ДРУГОЙ ЖАНР · ПОВТОРЯЮ ПОИСК");
        const incoming = Array.isArray(data.videos) ? data.videos.filter(item =>
          item && item.url && (activeCategory === "all" || String(item.category || "") === activeCategory)
        ) : [];
        diag('tik.feed.response', { status: response.status, duration_ms: Date.now() - requestStartedAt, count: incoming.length });
        const uniqueIncoming = Array.from(new Map(incoming.map(item => [String(item.id || item.url), item])).values());
        if (!uniqueIncoming.length) throw new Error("Сервер пока не вернул новые ролики.");
        if (!isPageActive()) return null;
        const seen = new Set(readSeenHistory());
        const currentKeys = new Set(videos.map(videoKey));
        const fresh = uniqueIncoming.filter(item => {
          const key = videoKey(item);
          return key && !seen.has(key) && !currentKeys.has(key);
        });
        if ((force || !videos.length) && !fresh.length) {
          throw new Error("ПОКА НЕТ НОВЫХ НЕПРОСМОТРЕННЫХ РОЛИКОВ · ПОВТОРЯЮ ПОИСК…");
        }
        if (force) {
          videos = shuffle(fresh);
          index = 0;
        } else if (!videos.length) {
          videos = shuffle(fresh);
          index = 0;
        } else if (fresh.length) {
          videos = videos.concat(shuffle(fresh));
          if (videos.length > 160) {
            const drop = videos.length - 160;
            videos = videos.slice(drop);
            index = Math.max(0, index - drop);
          }
        }
        lastFeedAt = Date.now();
        saveCache();
        if (videos.length && (mediaUrl(video) === "" || (force && mediaUrl(video) !== (videos[index] || {}).url))) showCurrent();
        else {
          counter.textContent = "РОЛИК " + (index + 1) + " / " + videos.length;
          preloadNext();
        }
        if (isPageActive()) setStatus("ЛЕНТА ОБНОВЛЕНА · " + videos.length + " ВИДЕО · АВТОПОДГРУЗКА ВКЛЮЧЕНА");
        return incoming;
      } catch (error) {
        diag('tik.feed.failure', { duration_ms: Date.now() - requestStartedAt, error_name: ['AbortError','TimeoutError','TypeError'].includes(error?.name) ? error.name : 'Error' });
        if (generation !== feedGeneration || (error && error.name === "AbortError")) return null;
        if (isPageActive()) {
          setStatus((error.message || "ОШИБКА ЗАГРУЗКИ ЛЕНТЫ") + " · ПОВТОРЯЮ ПОПЫТКУ…");
          if (feedRetryTimer) window.clearTimeout(feedRetryTimer);
          feedRetryTimer = window.setTimeout(() => {
            feedRetryTimer = 0;
            feedRetryDelay = 8000;
            if (isPageActive() && !feedPromise) fetchFeed(false);
          }, feedRetryDelay);
        }
        return null;
      } finally {
        window.clearTimeout(timeout);
        if (feedController === controller) feedController = null;
        if (feedPromise === task) feedPromise = null;
      }
    })();
    feedPromise = task;
    return task;
  }

  function activateFeed() {
    if (page.classList.contains("hidden") || document.hidden) return;
    const entering = !active;
    active = true;
    if (entering) {
      // Start/resume the complete offline library on entry. Video feed and playback
      // continue independently while the native downloader works in the background.
      syncSoundUI();
      window.BloodChaosMusicPack?.download?.('tikblood');
      loadSoundtrackLibrary().then(() => {
        if (soundEnabled && isPageActive() && videos.length) {
          try {
            const key = videoKey(videos[index]);
            if (key && key !== soundtrackVideoKey) soundtrackVideoKey = key;
            startSoundtrack(!currentSoundtrack).then(started=>{
              if(started&&isPageActive())setStatus("♫ МУЗЫКА АВТОМАТИЧЕСКИ ЗАПУЩЕНА");
            }).catch(error=>{
              if(isPageActive())setStatus("НЕ УДАЛОСЬ ЗАПУСТИТЬ МУЗЫКУ · НАЖМИ КНОПКУ ЗВУКА");
            });
          } catch (error) {
            setStatus("МУЗЫКА НЕ ГОТОВА · " + (error.message || "ПОВТОРИ ПОЗЖЕ"));
          }
        }
      }).catch(() => {
        if (isPageActive()) setStatus("НЕ УДАЛОСЬ ЗАГРУЗИТЬ МУЗЫКУ · ПРОВЕРЯЮ БИБЛИОТЕКУ");
      });
    }
    if (!feedStarted) {
      feedStarted = true;
      const cached = readCache();
      if (cached && cached.length) {
        videos = shuffle(cached);
        index = 0;
        showCurrent();
        setStatus("ЗАПУСК ИЗ КЭША · ОБНОВЛЯЮ ЛЕНТУ В ФОНЕ…");
      }
    }
    if (videos.length) {
      if (!mediaUrl(video)) showCurrent();
      else playActive();
      preloadNext();
    }
    if (!videos.length || Date.now() - lastFeedAt > REFRESH_GAP) fetchFeed(false);
  }
  window.BCTikBloodResume = () => {
    if (!document.hidden && !page.classList.contains("hidden")) {
      window.BloodChaosMusicPack?.download?.("tikblood");
      activateFeed();
    }
  };
  window.addEventListener("online", () => {
    if (!isPageActive()) return;
    diag("tik.network.online", { source: "browser-online-event" });
    if (feedRetryTimer) { window.clearTimeout(feedRetryTimer); feedRetryTimer = 0; }
    feedRetryDelay = 8000;
    fetchFeed(true);
    if (video && video.error && videos[index]) {
      video.load();
      playActive();
    }
  });
  window.addEventListener("offline", () => {
    if (!isPageActive()) return;
    diag("tik.network.offline", { source: "browser-offline-event" });
    setStatus("СЕТЬ ПРЕРВАЛАСЬ · СОХРАНЯЮ ТЕКУЩЕЕ ВИДЕО И ПОВТОРЮ ПОДКЛЮЧЕНИЕ");
  });

  function deactivateFeed() {
    lifecycleGeneration++;
    active = false;
    hideHolidayGreeting();
    // Pause the Tik Blood-owned archive transfer on exit; the native layer keeps
    // the partial ZIP and resumes it automatically on the next entry.
    window.BloodChaosMusicPack?.cancelDownload?.("tikblood");
    // Video/feed requests and playback are stopped immediately as before.
    feedGeneration++;
    refreshQueued = false;
    if (feedRetryTimer) window.clearTimeout(feedRetryTimer);
    feedRetryTimer = 0;
    if (feedController) {
      try { feedController.abort(); } catch (_) {}
      feedController = null;
    }
    feedPromise = null;
    if (bufferRecoveryTimer) window.clearTimeout(bufferRecoveryTimer);
    if (standbyRecoveryTimer) window.clearTimeout(standbyRecoveryTimer);
    bufferRecoveryTimer = standbyRecoveryTimer = 0;
    bufferRecoveryAttempts = 0;
    clearMedia(video);
    clearMedia(standby);
    soundtrack.pause();
    try { soundtrack.currentTime = 0; } catch (_) {}
    // Release the media resource/decoder when leaving Tik Blood.
    try { soundtrack.removeAttribute("src"); soundtrack.load(); } catch (_) {}
    currentSoundtrack = "";
    pointerStart = null;
    // Leaving Tik Blood always starts a fresh feed on the next entry.
    // Keep the persistent cache for fast first paint, but force a new server fetch.
    videos = [];
    index = 0;
    feedStarted = false;
    lastFeedAt = 0;
    setStatus("TIK BLOOD ЗАКРЫТ · ВИДЕО И МУЗЫКА ОСТАНОВЛЕНЫ");
  }
  window.BCTikBloodCleanup = deactivateFeed;

  function retireStandby(element) {
    if (element !== standby) return;
    if (tryProxyFallback(element, "standby_buffer_timeout")) return;
    if (standbyRecoveryTimer) window.clearTimeout(standbyRecoveryTimer);
    standbyRecoveryTimer = 0;
    const failedUrl = mediaUrl(element);
    const failedIndex = videos.findIndex(item => item && item.url === failedUrl);
    if (failedIndex >= 0) {
      const failed = videos[failedIndex];
      if (failed && failed.id) forcedExclusions = Array.from(new Set(forcedExclusions.concat(String(failed.id)))).slice(-100);
      videos = videos.filter(item => item && item.url !== failedUrl);
      if (failedIndex <= index) index = Math.max(0, index - 1);
      saveCache();
    }
    clearMedia(element);
    if (isPageActive()) {
      counter.textContent = videos.length ? "РОЛИК " + (index + 1) + " / " + videos.length : "ИЩУ НОВЫЕ РОЛИКИ…";
      preloadNext();
      if (!feedPromise && videos.length < 4) fetchFeed(false);
    }
  }

  function attachMediaEvents(element) {
    element.addEventListener("playing", syncSoundUI);
    element.addEventListener("pause", syncSoundUI);
    element.addEventListener("ratechange", () => {
      if (element.playbackRate !== 1) element.playbackRate = 1;
    });
    element.addEventListener("loadedmetadata", () => {
      if (element !== video) return;
      element.playbackRate = 1;
      element.defaultPlaybackRate = 1;
    });
    element.addEventListener("timeupdate", () => {
      if (element === video && isPageActive()) preloadNext();
    });
    const armRecovery = (delay = 9500) => {
      if (element === video) {
        if (bufferRecoveryTimer) window.clearTimeout(bufferRecoveryTimer);
        const startTime = Number(element.currentTime) || 0;
        bufferRecoveryTimer = window.setTimeout(() => {
          bufferRecoveryTimer = 0;
          if (!isPageActive() || element !== video) return;
          const progressed = (Number(element.currentTime) || 0) > startTime + 0.15;
          // HAVE_CURRENT_DATA (readyState 2) is not proof that playback is advancing.
          // A waiting/stalled player can sit at state 2 forever; retire it unless it
          // is intentionally paused or its playback clock actually moved.
          if (element.paused && element.readyState >= 2) return;
          if (progressed && element.readyState >= 2) return;
          skipStalledVideo(element, "РОЛИК НЕ ЗАГРУЗИЛСЯ ЗА 10 СЕКУНД · ПЕРЕКЛЮЧАЮ…");
        }, delay);
      } else {
        if (standbyRecoveryTimer) window.clearTimeout(standbyRecoveryTimer);
        standbyRecoveryTimer = window.setTimeout(() => {
          standbyRecoveryTimer = 0;
          if (!isPageActive() || element !== standby || element.readyState >= 3) return;
          retireStandby(element);
        }, delay);
      }
    };
    element.addEventListener("loadstart", () => {
      diag('tik.media.state', { slot: element === video ? 'active' : 'standby', state: 'loadstart', ready_state: Number(element.readyState) || 0, network_state: Number(element.networkState) || 0, error_code: Number(element.error && element.error.code) || 0 });
      if (isPageActive()) armRecovery();
    });
    element.addEventListener("canplay", () => {
      diag('tik.media.state', { slot: element === video ? 'active' : 'standby', state: 'canplay', ready_state: Number(element.readyState) || 0, network_state: Number(element.networkState) || 0, error_code: Number(element.error && element.error.code) || 0 });
      if (element === video) {
        if (bufferRecoveryTimer) window.clearTimeout(bufferRecoveryTimer);
        bufferRecoveryTimer = 0;
        if (isPageActive() && element.paused) playActive();
        preloadNext();
      } else if (element === standby) {
        if (standbyRecoveryTimer) window.clearTimeout(standbyRecoveryTimer);
        standbyRecoveryTimer = 0;
      }
    });
    element.addEventListener("waiting", () => {
      diag('tik.media.state', { slot: element === video ? 'active' : 'standby', state: 'waiting', ready_state: Number(element.readyState) || 0, network_state: Number(element.networkState) || 0, buffered_ahead_s: Math.round(bufferedAheadSeconds(element) * 10) / 10, error_code: Number(element.error && element.error.code) || 0 });
      if (!isPageActive()) return;
      if (element === video) {
        setStatus("БУФЕРИЗАЦИЯ · ПОДТЯГИВАЮ ДАННЫЕ…");
      }
      armRecovery();
    });
    element.addEventListener("stalled", () => {
      diag('tik.media.state', { slot: element === video ? 'active' : 'standby', state: 'stalled', ready_state: Number(element.readyState) || 0, network_state: Number(element.networkState) || 0, buffered_ahead_s: Math.round(bufferedAheadSeconds(element) * 10) / 10, error_code: Number(element.error && element.error.code) || 0 });
      if (!isPageActive()) return;
      if (element === video) {
        setStatus("СЕТЬ ЗАДЕРЖАЛА ПОТОК · ПРОВЕРЯЮ РЕЗЕРВНЫЙ РОЛИК…");
      }
      armRecovery();
    });
    element.addEventListener("playing", () => {
      diag('tik.media.state', { slot: element === video ? 'active' : 'standby', state: 'playing', ready_state: Number(element.readyState) || 0, network_state: Number(element.networkState) || 0, error_code: Number(element.error && element.error.code) || 0 });
      if (element !== video || !isPageActive()) return;
      if (bufferRecoveryTimer) window.clearTimeout(bufferRecoveryTimer);
      bufferRecoveryTimer = 0;
      bufferRecoveryAttempts = 0;
      setStatus("ВОСПРОИЗВЕДЕНИЕ · 1× · СЛЕДУЮЩИЙ РОЛИК ГОТОВИТСЯ");
    });
    element.addEventListener("ended", () => {
      diag('tik.media.state', { slot: element === video ? 'active' : 'standby', state: 'ended', ready_state: Number(element.readyState) || 0, network_state: Number(element.networkState) || 0, error_code: Number(element.error && element.error.code) || 0 });
      if (element === video && isPageActive()) next(1);
    });
    element.addEventListener("error", () => {
      diag('tik.media.state', { slot: element === video ? 'active' : 'standby', state: 'error', ready_state: Number(element.readyState) || 0, network_state: Number(element.networkState) || 0, error_code: Number(element.error && element.error.code) || 0 });
      if (!isPageActive()) return;
      if (element !== video) {
        if (element === standby) retireStandby(element);
        return;
      }
      if (tryProxyFallback(element, "media_error")) return;
      if (bufferRecoveryTimer) window.clearTimeout(bufferRecoveryTimer);
      bufferRecoveryTimer = 0;
      lastErrorUrl = mediaUrl(element);
      skipStalledVideo(element, "РОЛИК НЕ ОТВЕТИЛ · УБРАЛ ЕГО И ПЕРЕКЛЮЧАЮСЬ");
    });
  }
  attachMediaEvents(video);
  attachMediaEvents(standby);

  $("tbPrev")?.addEventListener("click", () => next(-1));
  $("tbNext")?.addEventListener("click", () => next(1));
  $("tbRefresh")?.addEventListener("click", () => {
    forcedExclusions = Array.from(new Set(forcedExclusions.concat(
      videos.map(item => String(item.id || "")).filter(Boolean)
    ))).slice(-100);
    videos = [];
    index = 0;
    clearMedia(video);
    clearMedia(standby);
    counter.textContent = "ПОЛУЧАЮ НОВЫЕ РОЛИКИ…";
    setStatus("СОБИРАЮ НОВУЮ ПОДБОРКУ…");
    fetchFeed(true);
  });
  const categoryButtons = Array.from(page.querySelectorAll("[data-tb-category]"));
  function setFeedCategory(category) {
    const allowed = new Set(["all", "automotive", "nature", "sport", "travel", "learning", "engineering", "craft", "design"]);
    const nextCategory = allowed.has(String(category)) ? String(category) : "all";
    if (nextCategory === activeCategory) return;
    // Preserve the genre we are leaving before changing the active cache namespace.
    saveCache();
    activeCategory = nextCategory;
    categoryButtons.forEach(button => {
      const selected = button.dataset.tbCategory === activeCategory;
      button.classList.toggle("is-active", selected);
      button.setAttribute("aria-pressed", selected ? "true" : "false");
    });
    feedGeneration++;
    refreshQueued = false;
    if (feedController) { try { feedController.abort(); } catch (_) {} }
    // Detach the aborted request immediately so it cannot block this genre's
    // fresh request while its finally-handler is still unwinding.
    feedController = null;
    feedPromise = null;

    const cached = readCache(activeCategory);
    videos = cached && cached.length ? shuffle(cached) : [];
    index = 0;
    clearMedia(video);
    clearMedia(standby);
    if (videos.length) {
      counter.textContent = "РОЛИК 1 / " + videos.length;
      showCurrent();
      setStatus("ЖАНР ОТКРЫТ ИЗ КЭША · ОБНОВЛЯЮ В ФОНЕ…");
    } else {
      counter.textContent = "ЗАГРУЖАЮ ПОДБОРКУ…";
      setStatus("СОБИРАЮ ЛЕНТУ: " + (categoryButtons.find(button => button.dataset.tbCategory === activeCategory)?.textContent || "ВСЁ") + "…");
    }
    // Do not force a cold Pixabay refresh on every category tap. The Edge cache
    // can answer immediately, and fresh results are merged in the background.
    fetchFeed(false);
    diag("tik.feed.category", { category: activeCategory, cache_hit: !!(cached && cached.length) });
  }
  categoryButtons.forEach(button => button.addEventListener("click", () => setFeedCategory(button.dataset.tbCategory)));
  window.BCTikBloodSetCategory = setFeedCategory;

  keepTrackButton?.addEventListener("click", () => {
    keepSoundtrack = true;
    try { localStorage.setItem(KEEP_SOUNDTRACK_KEY, "1"); } catch (_) {}
    syncSoundUI();
    setStatus(currentSoundtrack
      ? "♫ ТРЕК ЗАКРЕПЛЁН · ЛИСТАЙ ВИДЕО, МУЗЫКА НЕ ИЗМЕНИТСЯ"
      : "ТРЕК БУДЕТ ЗАКРЕПЛЁН ПОСЛЕ ЗАПУСКА МУЗЫКИ");
    diag("tik.soundtrack.lock", { locked: true, track: currentSoundtrack || null });
  });
  continueTrackButton?.addEventListener("click", () => {
    keepSoundtrack = false;
    try { localStorage.setItem(KEEP_SOUNDTRACK_KEY, "0"); } catch (_) {}
    const currentItem = videos[index];
    soundtrackVideoKey = currentItem ? videoKey(currentItem) : "";
    syncSoundUI();
    if (soundEnabled && soundtrackFiles.length) {
      startSoundtrack(true).then(started => {
        if (started && isPageActive()) setStatus("♫ НОВЫЙ СЛУЧАЙНЫЙ ТРЕК · ДАЛЬШЕ БУДЕТ НОВАЯ ПЕРЕМЕШКА");
      }).catch(error => {
        if (isPageActive()) setStatus("НЕ УДАЛОСЬ СМЕНИТЬ ТРЕК · " + (error.message || "ПОВТОРИ НАЖАТИЕ"));
      });
    } else if (soundtrackFiles.length) {
      try { prepareSoundtrack(true); setStatus("НОВЫЙ ТРЕК ВЫБРАН · ВКЛЮЧИ ЗВУК ДЛЯ ПРОСЛУШИВАНИЯ"); }
      catch (error) { setStatus("МУЗЫКА НЕ ГОТОВА · " + (error.message || "ПОВТОРИ ПОЗЖЕ")); }
    } else {
      loadSoundtrackLibrary().then(() => {
        if (!isPageActive()) return;
        try { prepareSoundtrack(true); setStatus("НОВЫЙ ТРЕК ВЫБРАН · ВКЛЮЧИ ЗВУК ДЛЯ ПРОСЛУШИВАНИЯ"); }
        catch (error) { setStatus("МУЗЫКА НЕ ГОТОВА · " + (error.message || "ПОВТОРИ ПОЗЖЕ")); }
      }).catch(error => setStatus("ОШИБКА БИБЛИОТЕКИ · " + (error.message || "ПОВТОРИ ПОЗЖЕ")));
    }
    diag("tik.soundtrack.unlock", { locked: false });
  });
  soundButton?.addEventListener("click", () => {
    if (soundEnabled && !soundtrack.paused) {
      soundEnabled = false;
      try { localStorage.setItem(SOUND_KEY, "0"); } catch (_) {}
      soundtrack.pause();
      try { soundtrack.currentTime = 0; } catch (_) {}
      syncSoundUI();
      setStatus("ЗВУК ВЫКЛЮЧЕН");
      return;
    }

    soundEnabled = true;
    try { localStorage.setItem(SOUND_KEY, "1"); } catch (_) {}
    syncSoundUI();

    // Keep play() synchronous with this tap whenever the manifest is ready.
    if (!soundtrackFiles.length) {
      setStatus("ЗАГРУЖАЮ МУЗЫКУ · НАЖМИ ЕЩЁ РАЗ ПОСЛЕ ЗАГРУЗКИ");
      loadSoundtrackLibrary().then(() => {
        if (soundEnabled && isPageActive()) {
          try {
            prepareSoundtrack(false);
            setStatus("МУЗЫКА ГОТОВА · НАЖМИ «ВЫКЛЮЧИТЬ ЗВУК», ЧТОБЫ ОТКЛЮЧИТЬ");
          } catch (error) {
            setStatus("ОШИБКА БИБЛИОТЕКИ МУЗЫКИ · " + (error.message || "ПРОВЕРЬ ФАЙЛЫ"));
          }
        }
      }).catch(error => setStatus("ОШИБКА БИБЛИОТЕКИ МУЗЫКИ · " + (error.message || "ПРОВЕРЬ ФАЙЛЫ")));
      return;
    }

    if (soundtrackVolume <= 0) {
      soundtrackVolume = 0.68;
      soundtrack.volume = soundtrackVolume;
      if (volumeControl) volumeControl.value = "68";
      if (volumeValue) volumeValue.textContent = "68%";
      try { localStorage.setItem(SOUND_VOLUME_KEY, String(soundtrackVolume)); } catch (_) {}
    }
    const playback = startSoundtrack(false);
    if (playback && typeof playback.catch === "function") playback.catch(error => {
      soundEnabled = false;
      try { localStorage.setItem(SOUND_KEY, "0"); } catch (_) {}
      syncSoundUI();
      setStatus("НЕ УДАЛОСЬ ЗАПУСТИТЬ МУЗЫКУ · " + (error.message || "НАЖМИ ЕЩЁ РАЗ"));
    });
  });
  document.addEventListener("keydown", event => {
    if (!isPageActive() || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.target && (event.target.closest("button,a,input,textarea,select,[contenteditable=\"true\"]"))) return;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") { event.preventDefault(); next(1); }
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") { event.preventDefault(); next(-1); }
  });

  viewer.addEventListener("pointerdown", event => {
    if (event.target.closest("button,input,label")) return;
    if (soundEnabled && soundtrack.paused && soundtrackFiles.length && isPageActive()) {
      startSoundtrack(false).catch(error => setStatus("МУЗЫКА НЕ ЗАГРУЗИЛАСЬ · " + (error.message || "ПОВТОРИ НАЖАТИЕ")));
    }
    pointerStart = { x: event.clientX, y: event.clientY };
  });
  viewer.addEventListener("pointerup", event => {
    if (!pointerStart) return;
    const dx = event.clientX - pointerStart.x, dy = event.clientY - pointerStart.y;
    pointerStart = null;
    if (Math.abs(dy) > 48 && Math.abs(dy) > Math.abs(dx) * 1.15) {
      next(dy < 0 ? 1 : -1);
    } else if (video.paused && isPageActive()) {
      // A paused WebView video shows its native play glyph. A tap must resume
      // the actual clip as well as (when available) the background soundtrack.
      playActive();
    }
  });
  viewer.addEventListener("pointercancel", () => { pointerStart = null; });
  viewer.addEventListener("wheel", event => {
    if (Math.abs(event.deltaY) > 35) next(event.deltaY > 0 ? 1 : -1);
  }, { passive: true });

  window.addEventListener("bc-view-will-change", event => {
    if(event.detail&&event.detail.to!=="tikblood")deactivateFeed();
  });
  window.addEventListener("bc-view-changed", () => {
    if (page.classList.contains("hidden")) deactivateFeed();
    else activateFeed();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) deactivateFeed();
    else if (!page.classList.contains("hidden")) activateFeed();
  });
  window.addEventListener("online", () => {
    if (isPageActive()) fetchFeed(true);
  });
  window.addEventListener("pagehide", deactivateFeed);
  window.addEventListener("beforeunload", deactivateFeed);
  // Native Android Activity lifecycle is more reliable than visibilitychange in WebView.
  window.addEventListener("bc:app-background", deactivateFeed);
  syncSoundUI();
  const tikTab = document.querySelector('.tab[data-tab="tikblood"]');
  if (tikTab) tikTab.addEventListener("click", () => window.setTimeout(activateFeed, 420));
})();