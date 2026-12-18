/* TIK BLOOD · smooth dual-buffer feed · build 1.7.67 */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  let video = $("tbPlayer"), status = $("tbStatus"), counter = $("tbCounter");
  const viewer = $("tbViewer"), page = $("tikblood");
  if (!video || !status || !counter || !viewer || !page) return;

  const CONFIG = window.BC_SUPABASE_CONFIG || {};
  const FEED_URL = String(CONFIG.url || "").replace(/\/$/, "") + "/functions/v1/tik-blood-feed";
  const CACHE_KEY = "bc_tikblood_pixabay_cache_v4";
  const SOUND_KEY = "bc_tikblood_sound_enabled_v1";
  const CACHE_TTL = 72 * 60 * 60 * 1000;
  const REFRESH_GAP = 12000;
  let videos = [], index = 0, active = false, feedStarted = false;
  let feedController = null, feedPromise = null, lastFeedAt = 0;
  let pointerStart = null, lastErrorUrl = "", soundEnabled = false, forcedExclusions = [];
  let bufferRecoveryTimer = 0, standbyRecoveryTimer = 0, bufferRecoveryAttempts = 0, feedRetryTimer = 0, refreshQueued = false;
  let standby = document.createElement("video");
  let currentSoundtrack = "", soundtrackFiles = [], soundtrackBag = [], soundtrackLoadPromise = null;
  const SOUND_VOLUME_KEY = "bc_tikblood_music_volume_v1";
  const soundtrack = new Audio();
  soundtrack.preload = "auto";
  soundtrack.loop = true;
  let soundtrackVolume = 0.68;
  try {
    const savedVolume = Number(localStorage.getItem(SOUND_VOLUME_KEY));
    if (Number.isFinite(savedVolume) && savedVolume >= 0 && savedVolume <= 1) soundtrackVolume = savedVolume;
  } catch (_) {}
  soundtrack.volume = soundtrackVolume;
  soundtrack.addEventListener("playing", () => {
    if (soundEnabled && isPageActive()) setStatus("♫ МУЗЫКА ИГРАЕТ");
  });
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
  function diag(event, details = {}) { try { window.dispatchEvent(new CustomEvent("bc:diagnostic", { detail: { event, details } })); } catch (_) {} }
  function mediaDiagnostic(element, eventName) {
    const source = mediaUrl(element); let host = "", path = "";
    try { const parsed = new URL(source); host = parsed.hostname; path = parsed.pathname.slice(0, 180); } catch (_) {}
    const number = value => Number.isFinite(Number(value)) ? Number(value) : 0;
    diag("tik.media." + eventName, { slot: element === video ? "active" : "standby", index: index + 1, host, path, ready_state: number(element.readyState), network_state: number(element.networkState), current_time: number(element.currentTime), duration: number(element.duration), media_error: number(element.error && element.error.code) });
  }
  function isPageActive() { return active && !document.hidden && !page.classList.contains("hidden"); }
  function shuffle(list) {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }
  function saveCache() {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ savedAt: Date.now(), videos })); } catch (_) {}
  }
  function readCache() {
    try {
      const data = JSON.parse(localStorage.getItem(CACHE_KEY) || "null");
      if (data && data.savedAt && Date.now() - data.savedAt < CACHE_TTL &&
          Array.isArray(data.videos) && data.videos.length) return data.videos;
    } catch (_) {}
    return null;
  }
  async function loadSoundtrackLibrary() {
    if (soundtrackFiles.length) return soundtrackFiles;
    if (!soundtrackLoadPromise) {
      soundtrackLoadPromise = (async () => {
        const response = await fetch(new URL("music/tracks/manifest.json", document.baseURI).href, { cache: "no-store" });
        if (!response.ok) throw new Error("HTTP " + response.status);
        const names = await response.json();
        if (!Array.isArray(names)) throw new Error("Некорректный музыкальный manifest");
        soundtrackFiles = Array.from(new Set(names.filter(name => typeof name === "string" && /\.(mp3|m4a)$/i.test(name)).map(name => name.trim()).filter(Boolean)));
        if (!soundtrackFiles.length) throw new Error("В музыкальной библиотеке нет MP3/M4A");
        soundtrackBag = shuffle(soundtrackFiles);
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
    return soundtrackBag.pop() || soundtrackFiles.find(name => name !== currentSoundtrack) || soundtrackFiles[0] || "";
  }
  function prepareSoundtrack(forceNext = false) {
    if (!soundtrackFiles.length) throw new Error("МУЗЫКАЛЬНАЯ БИБЛИОТЕКА ЕЩЁ ЗАГРУЖАЕТСЯ");
    if (!currentSoundtrack || forceNext) {
      currentSoundtrack = chooseSoundtrack();
      if (!currentSoundtrack) throw new Error("НЕТ ДОСТУПНЫХ МУЗЫКАЛЬНЫХ ТРЕКОВ");
      soundtrack.pause();
      const trackUrl = new URL("music/tracks/" + currentSoundtrack, document.baseURI);
      soundtrack.src = trackUrl.href;
      soundtrack.load();
    }
    return currentSoundtrack;
  }
  function startSoundtrack(forceNext = false) {
    if (!soundEnabled || !isPageActive()) return Promise.resolve(false);
    try {
      prepareSoundtrack(forceNext);
      // Keep play() in the same user-gesture task when the sound button is pressed.
      return soundtrack.play();
    } catch (error) {
      return Promise.reject(error);
    }
  }
  // Fetch the playlist as soon as the app loads, before the user opens Tik Blood.
  // This leaves the sound-button tap free to call audio.play() without waiting for network I/O.
  loadSoundtrackLibrary().then(() => {
    if (!currentSoundtrack) prepareSoundtrack(false);
  }).catch(() => {});
  const soundButton = $("tbSound");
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
    if (soundButton) { soundButton.textContent = soundEnabled ? "ВЫКЛЮЧИТЬ ЗВУК" : "ВКЛЮЧИТЬ ЗВУК"; soundButton.setAttribute("aria-pressed", soundEnabled ? "true" : "false"); }
    video.muted = true;
    video.defaultMuted = true;
    video.volume = 0;
    standby.muted = true;
    standby.defaultMuted = true;
    standby.volume = 0;
  }
  soundEnabled = false;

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
    try {
      const parsed = new URL(source);
      if (parsed.protocol !== "https:" || parsed.hostname !== "cdn.pixabay.com") return source;
      const proxy = new URL(FEED_URL.replace("/tik-blood-feed", "/tik-blood-video"));
      proxy.searchParams.set("src", parsed.href);
      return proxy.href;
    } catch (_) { return source; }
  }
  function clearMedia(element) {
    if (element === video && bufferRecoveryTimer) { window.clearTimeout(bufferRecoveryTimer); bufferRecoveryTimer = 0; }
    if (element === standby && standbyRecoveryTimer) { window.clearTimeout(standbyRecoveryTimer); standbyRecoveryTimer = 0; }
    try { element.pause(); } catch (_) {}
    element.removeAttribute("src");
    element.removeAttribute("poster");
    element.dataset.tbUrl = "";
    try { element.load(); } catch (_) {}
  }
  function setActiveElement(element) {
    video = element;
    prepareVideoElement(video, false);
    prepareVideoElement(standby, true);
    syncSoundUI();
  }
  function preloadNext() {
    if (!isPageActive() || videos.length < 2) return;
    const nextItem = videos[(index + 1) % videos.length];
    if (!nextItem || !nextItem.url) return;
    if (mediaUrl(standby) === nextItem.url && !standby.error) return;
    if (mediaUrl(video) === nextItem.url) return;
    clearMedia(standby);
    standby.dataset.tbUrl = nextItem.url;
    standby.poster = nextItem.thumbnail || "";
    standby.src = playbackUrl(nextItem.url);
    standby.load();
  }
  function skipStalledVideo(element, reason) {
    if (element !== video || !isPageActive()) return;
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
    const result = video.play();
    if (result && result.catch) result.catch(error => { if (error && (error.name === "NotAllowedError" || error.name === "AbortError")) { setStatus("НАЖМИ НА ВИДЕО, ЧТОБЫ НАЧАТЬ ВОСПРОИЗВЕДЕНИЕ"); return; } setStatus("НЕ УДАЛОСЬ ЗАПУСТИТЬ ВИДЕО · ПРОВЕРЯЮ ПОТОК…"); });
  }
  function showCurrent() {
    if (!videos.length || !isPageActive()) return;
    const item = videos[index];
    if (!item || !item.url) return;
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
    setStatus((item.portrait ? "ВЕРТИКАЛЬНОЕ ВИДЕО" : "ВИДЕО · АДАПТИРОВАНО ПОД ЭКРАН") +
      " · " + (item.tags || "PIXABAY") + (soundEnabled ? " · ЗВУК ВКЛЮЧЁН" : " · ЗВУК ВЫКЛЮЧЕН"));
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
    const target = (index + direction + videos.length) % videos.length;
    if (direction === 1 && swapToStandby(target)) {
      if (soundEnabled) startSoundtrack(true).catch(error => setStatus("МУЗЫКА НЕ ЗАГРУЗИЛАСЬ · " + (error.message || "ПОВТОРИ НАЖАТИЕ ЗВУКА")));
      return;
    }
    index = target;
    showCurrent();
    if (soundEnabled) startSoundtrack(true).catch(error => setStatus("МУЗЫКА НЕ ЗАГРУЗИЛАСЬ · " + (error.message || "ПОВТОРИ НАЖАТИЕ ЗВУКА")));
    if (direction > 0 && index >= Math.max(0, videos.length - 8) && (!lastFeedAt || Date.now() - lastFeedAt >= REFRESH_GAP)) fetchFeed(false);
  }

  async function fetchFeed(force = false) {
    if (!isPageActive()) return null;
    if (feedPromise) {
      if (force) {
        refreshQueued = true;
        try { feedController?.abort(); } catch (_) {}
      }
      return feedPromise.then(() => {
        if (refreshQueued && isPageActive()) {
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
    const timeout = window.setTimeout(() => controller.abort(), 18000);
    const excluded = Array.from(new Set(forcedExclusions.concat(videos.slice(-45).map(item => String(item.id || "")).filter(Boolean)))).slice(0, 100);
    forcedExclusions = [];
    const task = (async () => {
      const requestStartedAt = Date.now();
      diag("tik.feed_request.started", { force: !!force, excluded_count: excluded.length });
      if (!videos.length) setStatus("ПОЛУЧАЮ НОВЫЕ ВИДЕО…");
      try {
        const feedRequestUrl = new URL(FEED_URL);
        if (excluded.length) feedRequestUrl.searchParams.set("exclude", excluded.join(","));
        if (force) feedRequestUrl.searchParams.set("refresh", "1");
        // Use a header-free GET: Android WebView was sending OPTIONS but never following it with POST.
        // The public Edge Function keeps Pixabay credentials server-side.
        const response = await fetch(feedRequestUrl.href, {
          method: "GET",
          signal: controller.signal,
          cache: "no-store",
          credentials: "omit"
        });
        diag("tik.feed_request.response", { status: response.status, duration_ms: Date.now() - requestStartedAt });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "Не удалось получить видео.");
        const incoming = Array.isArray(data.videos) ? data.videos.filter(item => item && item.url) : [];
        diag("tik.feed_request.succeeded", { status: response.status, duration_ms: Date.now() - requestStartedAt, received_count: incoming.length });
        const uniqueIncoming = Array.from(new Map(incoming.map(item => [String(item.id || item.url), item])).values());
        if (!uniqueIncoming.length) throw new Error("Сервер пока не вернул новые ролики.");
        if (!isPageActive()) return null;
        const seen = new Set(videos.map(item => String(item.id || item.url)));
        const fresh = uniqueIncoming.filter(item => !seen.has(String(item.id || item.url)));
        if (force) {
          videos = shuffle(uniqueIncoming);
          index = 0;
        } else if (!videos.length) {
          videos = shuffle(uniqueIncoming);
          index = 0;
        } else if (fresh.length) {
          videos = videos.concat(shuffle(fresh));
          if (videos.length > 160) {
            const drop = videos.length - 160;
            videos = videos.slice(drop);
            index = Math.max(0, index - drop);
          }
        } else if (videos.length < 3) {
          videos = shuffle(uniqueIncoming);
          index = 0;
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
        diag(error && error.name === "AbortError" ? "tik.feed_request.aborted" : "tik.feed_request.failed", { duration_ms: Date.now() - requestStartedAt, name: error && error.name || "Error" });
        if (error && error.name === "AbortError") return null;
        if (isPageActive()) {
          setStatus((error.message || "ОШИБКА ЗАГРУЗКИ ЛЕНТЫ") + " · ПОВТОРЯЮ ПОПЫТКУ…");
          if (feedRetryTimer) window.clearTimeout(feedRetryTimer);
          feedRetryTimer = window.setTimeout(() => {
            feedRetryTimer = 0;
            if (isPageActive() && !feedPromise) fetchFeed(false);
          }, 8000);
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
      // Browsers block audio started after asynchronous page/feed loading.
      // Prime the track silently; actual playback begins on the sound-button tap.
      soundEnabled = false;
      try { localStorage.setItem(SOUND_KEY, "0"); } catch (_) {}
      syncSoundUI();
      loadSoundtrackLibrary().then(() => {
        if (!currentSoundtrack) prepareSoundtrack(false);
      }).catch(() => {
        if (isPageActive()) setStatus("НЕ УДАЛОСЬ ЗАГРУЗИТЬ МУЗЫКУ · ПРОВЕРЯЮ БИБЛИОТЕКУ");
      });
    }
    if (!feedStarted) {
      feedStarted = true;
      const cached = readCache();
      if (cached) {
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
    if (!document.hidden && !page.classList.contains("hidden")) activateFeed();
  };

  function deactivateFeed() {
    active = false;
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
    pointerStart = null;
    setStatus("ЛЕНТА ОСТАНОВЛЕНА · ЗАГРУЗКИ ЗАКРЫТЫ");
  }
  window.BCTikBloodCleanup = deactivateFeed;

  function retireStandby(element) {
    if (element !== standby) return;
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
    element.addEventListener("ratechange", () => {
      if (element.playbackRate !== 1) element.playbackRate = 1;
    });
    element.addEventListener("loadedmetadata", () => {
      if (element !== video) return;
      element.playbackRate = 1;
      element.defaultPlaybackRate = 1;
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
      mediaDiagnostic(element, "loadstart");
      if (isPageActive()) armRecovery();
    });
    element.addEventListener("canplay", () => {
      mediaDiagnostic(element, "canplay");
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
      mediaDiagnostic(element, "waiting");
      if (!isPageActive()) return;
      if (element === video) setStatus("БУФЕРИЗАЦИЯ · ПОДТЯГИВАЮ ДАННЫЕ…");
      armRecovery();
    });
    element.addEventListener("stalled", () => {
      mediaDiagnostic(element, "stalled");
      if (!isPageActive()) return;
      if (element === video) setStatus("СЕТЬ ЗАДЕРЖАЛА ПОТОК · ПРОВЕРЯЮ РЕЗЕРВНЫЙ РОЛИК…");
      armRecovery();
    });
    element.addEventListener("playing", () => {
      mediaDiagnostic(element, "playing");
      if (element !== video || !isPageActive()) return;
      if (bufferRecoveryTimer) window.clearTimeout(bufferRecoveryTimer);
      bufferRecoveryTimer = 0;
      bufferRecoveryAttempts = 0;
      setStatus("ВОСПРОИЗВЕДЕНИЕ · 1× · СЛЕДУЮЩИЙ РОЛИК ГОТОВИТСЯ");
    });
    element.addEventListener("ended", () => {
      mediaDiagnostic(element, "ended");
      if (element === video && isPageActive()) next(1);
    });
    element.addEventListener("error", () => {
      mediaDiagnostic(element, "error");
      if (!isPageActive()) return;
      if (element !== video) {
        if (element === standby) retireStandby(element);
        return;
      }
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
    setStatus("ЗАГРУЖАЮ НОВУЮ ЛЕНТУ…");
    fetchFeed(true);
  });
  soundButton?.addEventListener("click", () => {
    if (soundEnabled) {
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

    // Do not await fetch() before play(): that loses the browser's click permission.
    if (!soundtrackFiles.length) {
      setStatus("ЗАГРУЖАЮ МУЗЫКУ · НАЖМИ «ВКЛЮЧИТЬ ЗВУК» ЕЩЁ РАЗ ЧЕРЕЗ СЕКУНДУ");
      loadSoundtrackLibrary().then(() => {
        if (soundEnabled && isPageActive()) {
          prepareSoundtrack(false);
          setStatus("МУЗЫКА ГОТОВА · НАЖМИ «ВКЛЮЧИТЬ ЗВУК»");
          soundEnabled = false;
          syncSoundUI();
          try { localStorage.setItem(SOUND_KEY, "0"); } catch (_) {}
        }
      }).catch(error => {
        soundEnabled = false;
        syncSoundUI();
        setStatus("ОШИБКА БИБЛИОТЕКИ МУЗЫКИ · " + (error.message || "ПРОВЕРЬ ФАЙЛЫ"));
      });
      return;
    }

    try {
      if (soundtrackVolume <= 0) {
        soundtrackVolume = 0.68;
        soundtrack.volume = soundtrackVolume;
        if (volumeControl) volumeControl.value = "68";
        if (volumeValue) volumeValue.textContent = "68%";
        try { localStorage.setItem(SOUND_VOLUME_KEY, String(soundtrackVolume)); } catch (_) {}
      }
      const playback = startSoundtrack(true);
      if (playback && typeof playback.catch === "function") playback.catch(error => {
        soundEnabled = false;
        syncSoundUI();
        setStatus("НЕ УДАЛОСЬ ЗАПУСТИТЬ МУЗЫКУ · " + (error.message || "НАЖМИ ЕЩЁ РАЗ"));
      });
    } catch (error) {
      soundEnabled = false;
      syncSoundUI();
      setStatus("НЕ УДАЛОСЬ ВКЛЮЧИТЬ ЗВУК · " + (error.message || "ПОВТОРИ НАЖАТИЕ"));
    }
  });
  function bindPlayerTap(element) {
    element.addEventListener("click", () => {
      if (element !== video) return;
      if (video.paused) playActive();
      else video.pause();
    });
  }
  bindPlayerTap(video);
  bindPlayerTap(standby);

  viewer.addEventListener("pointerdown", event => {
    if (event.target.closest("button,input,label")) return;
    pointerStart = { x: event.clientX, y: event.clientY };
  });
  viewer.addEventListener("pointerup", event => {
    if (!pointerStart) return;
    const dx = event.clientX - pointerStart.x, dy = event.clientY - pointerStart.y;
    pointerStart = null;
    if (Math.abs(dy) > 48 && Math.abs(dy) > Math.abs(dx) * 1.15) next(dy < 0 ? 1 : -1);
  });
  viewer.addEventListener("pointercancel", () => { pointerStart = null; });
  viewer.addEventListener("wheel", event => {
    if (Math.abs(event.deltaY) > 35) next(event.deltaY > 0 ? 1 : -1);
  }, { passive: true });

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
  syncSoundUI();
  // Warm the tiny local manifest before the user presses the music button (mobile autoplay gesture).
  loadSoundtrackLibrary().catch(error => console.warn("[Tik Blood] soundtrack manifest will retry on demand:", error));
  const tikTab = document.querySelector('.tab[data-tab="tikblood"]');
  if (tikTab) tikTab.addEventListener("click", () => window.setTimeout(activateFeed, 420));
})();