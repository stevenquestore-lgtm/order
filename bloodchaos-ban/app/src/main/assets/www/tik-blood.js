/* TIK BLOOD · smooth dual-buffer feed · build 1.7.67 */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  let video = $("tbPlayer"), status = $("tbStatus"), counter = $("tbCounter");
  const viewer = $("tbViewer"), page = $("tikblood");
  if (!video || !status || !counter || !viewer || !page) return;

  const CONFIG = window.BC_SUPABASE_CONFIG || {};
  const FEED_URL = String(CONFIG.url || "").replace(/\/$/, "") + "/functions/v1/tik-blood-feed";
  const CACHE_KEY = "bc_tikblood_pixabay_cache_v3";
  const SOUND_KEY = "bc_tikblood_sound_enabled_v1";
  const CACHE_TTL = 6 * 60 * 60 * 1000;
  const REFRESH_GAP = 20000;
  let videos = [], index = 0, active = false, feedStarted = false;
  let feedController = null, feedPromise = null, lastFeedAt = 0;
  let pointerStart = null, lastErrorUrl = "", soundEnabled = false, forcedExclusions = [];
  let bufferRecoveryTimer = 0, bufferRecoveryAttempts = 0, feedRetryTimer = 0;
  let standby = document.createElement("video");
  let currentSoundtrack = "";
  const soundtrackFiles = [
    "In Da Club - 50 Cent.mp3","Candy Shop - 50 Cent Feat. Olivia.mp3",
    "Just A Lil Bit - 50 Cent.mp3","Window Shopper - 50 Cent.mp3",
    "Marlboro - MiyaGi.mp3","Baby mama - Скриптонит, Райда.mp3",
    "Малиновый рассвет - MiyaGi & Эндшпиль.mp3","Не виновен - ICEGERGERT, A-THIS 52.mp3",
    "Патрон (TikTok Remix) - Miyagi & Andy Panda.mp3","Положение - Скриптонит.mp3",
    "Привычка - Скриптонит feat. Andy Panda, 104.mp3","Темно - Скриптонит.mp3",
    "Цепи - Скриптонит feat. 104.mp3","не расслабляйся - Скриптонит.mp3"
  ];
  const soundtrack = new Audio();
  soundtrack.preload = "none";
  soundtrack.loop = true;
  soundtrack.volume = 0.85;

  function setStatus(message) { if (status) status.textContent = message; }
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
  function chooseSoundtrack() {
    const pool = soundtrackFiles.filter(name => name !== currentSoundtrack);
    return pool[Math.floor(Math.random() * pool.length)] || soundtrackFiles[0];
  }
  async function startSoundtrack(forceNext = false) {
    if (!soundEnabled || !isPageActive()) return;
    if (!currentSoundtrack || forceNext) {
      currentSoundtrack = chooseSoundtrack();
      soundtrack.src = new URL("music/tracks/" + encodeURIComponent(currentSoundtrack), document.baseURI).href;
    }
    await soundtrack.play();
    setStatus("ЗВУК ВКЛЮЧЁН · " + currentSoundtrack.replace(/\.mp3$/i, ""));
  }
  const soundButton = $("tbSound");
  function syncSoundUI() {
    if (soundButton) soundButton.textContent = soundEnabled ? "ВЫКЛЮЧИТЬ ЗВУК" : "ВКЛЮЧИТЬ ЗВУК";
    video.muted = true;
    video.defaultMuted = true;
    video.volume = 0;
    standby.muted = true;
    standby.defaultMuted = true;
    standby.volume = 0;
  }
  try { localStorage.setItem(SOUND_KEY, "0"); } catch (_) {}
  soundEnabled = false;

  function prepareVideoElement(element, isStandby) {
    element.preload = "auto";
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
    if (!nextItem || !nextItem.url || mediaUrl(standby) === nextItem.url) return;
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
      " · " + (item.tags || "PIXABAY") + (soundEnabled ? " · МУЗЫКА ИГРАЕТ ОТДЕЛЬНО" : " · ЗВУК ВЫКЛЮЧЕН"));
    const attribution = $("tbAttribution");
    if (attribution) attribution.textContent = "PIXABAY · " + (item.author || "CREATOR");
    preloadNext();
    if (index >= Math.max(0, videos.length - 6)) fetchFeed(false);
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
    if (direction === 1 && swapToStandby(target)) return;
    index = target;
    showCurrent();
    if (direction > 0 && index >= Math.max(0, videos.length - 6)) fetchFeed(false);
  }

  async function fetchFeed(force = false) {
    if (!isPageActive() || feedPromise) return feedPromise;
    if (!CONFIG.url || !CONFIG.key) {
      setStatus("НЕТ ПОДКЛЮЧЕНИЯ К СЕРВЕРУ ЛЕНТЫ.");
      return null;
    }
    feedController = new AbortController();
    const controller = feedController;
    const timeout = window.setTimeout(() => controller.abort(), 25000);
    const excluded = Array.from(new Set(forcedExclusions.concat(videos.slice(-45).map(item => String(item.id || "")).filter(Boolean)))).slice(0, 100);
    forcedExclusions = [];
    const task = (async () => {
      if (!videos.length) setStatus("ПОЛУЧАЮ НОВЫЕ ВИДЕО…");
      try {
        const response = await fetch(FEED_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json", apikey: CONFIG.key },
          body: JSON.stringify({ excludeIds: excluded, refresh: !!force }),
          signal: controller.signal,
          cache: "no-store",
          credentials: "omit"
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "Не удалось получить видео.");
        const incoming = Array.isArray(data.videos) ? data.videos.filter(item => item && item.url) : [];
        if (!incoming.length) throw new Error("Сервер пока не вернул новые ролики.");
        if (!isPageActive()) return null;
        const seen = new Set(videos.map(item => String(item.id || item.url)));
        const fresh = incoming.filter(item => !seen.has(String(item.id || item.url)));
        if (force || !videos.length) {
          videos = shuffle(incoming);
          index = Math.min(index, Math.max(0, videos.length - 1));
        } else if (fresh.length) {
          videos = videos.concat(shuffle(fresh));
        } else if (videos.length < 3) {
          videos = shuffle(incoming);
          index = 0;
        }
        lastFeedAt = Date.now();
        saveCache();
        if (videos.length && mediaUrl(video) === "") showCurrent();
        else {
          counter.textContent = "РОЛИК " + (index + 1) + " / " + videos.length;
          preloadNext();
        }
        if (isPageActive()) setStatus("ЛЕНТА ОБНОВЛЕНА · " + videos.length + " ВИДЕО · АВТОПОДГРУЗКА ВКЛЮЧЕНА");
        return incoming;
      } catch (error) {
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
    active = true;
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
      if (soundEnabled) startSoundtrack(false).catch(() => {});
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
    bufferRecoveryTimer = 0;
    bufferRecoveryAttempts = 0;
    clearMedia(video);
    clearMedia(standby);
    soundtrack.pause();
    try { soundtrack.currentTime = 0; } catch (_) {}
    pointerStart = null;
    setStatus("ЛЕНТА ОСТАНОВЛЕНА · ЗАГРУЗКИ ЗАКРЫТЫ");
  }
  window.BCTikBloodCleanup = deactivateFeed;

  function attachMediaEvents(element) {
    element.addEventListener("ratechange", () => {
      if (element.playbackRate !== 1) element.playbackRate = 1;
    });
    element.addEventListener("loadedmetadata", () => {
      if (element !== video) return;
      element.playbackRate = 1;
      element.defaultPlaybackRate = 1;
    });
    element.addEventListener("canplay", () => {
      if (element !== video) return;
      if (bufferRecoveryTimer) window.clearTimeout(bufferRecoveryTimer);
      bufferRecoveryTimer = 0;
      if (isPageActive() && element.paused) playActive();
      preloadNext();
    });
    element.addEventListener("waiting", () => {
      if (element !== video || !isPageActive()) return;
      setStatus("БУФЕРИЗАЦИЯ · ПОДТЯГИВАЮ ДАННЫЕ…");
      if (bufferRecoveryTimer) window.clearTimeout(bufferRecoveryTimer);
      bufferRecoveryTimer = window.setTimeout(() => {
        bufferRecoveryTimer = 0;
        if (!isPageActive() || element !== video || element.readyState >= 2) return;
        // Never leave the viewer stuck on a spinner: retire the stalled clip and move on.
        skipStalledVideo(element, "ДОЛГАЯ БУФЕРИЗАЦИЯ · ПРОПУСКАЮ РОЛИК…");
      }, 12000);
    });
    element.addEventListener("stalled", () => {
      if (element === video && isPageActive()) setStatus("СЕТЬ ЗАДЕРЖАЛА ПОТОК · ПРОВЕРЯЮ РЕЗЕРВНЫЙ РОЛИК…");
    });
    element.addEventListener("playing", () => {
      if (element !== video || !isPageActive()) return;
      if (bufferRecoveryTimer) window.clearTimeout(bufferRecoveryTimer);
      bufferRecoveryTimer = 0;
      bufferRecoveryAttempts = 0;
      setStatus("ВОСПРОИЗВЕДЕНИЕ · 1× · СЛЕДУЮЩИЙ РОЛИК ГОТОВИТСЯ");
    });
    element.addEventListener("ended", () => {
      if (element === video && isPageActive()) next(1);
    });
    element.addEventListener("error", () => {
      if (element !== video || !isPageActive()) return;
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
    forcedExclusions = videos.slice(-80).map(item => String(item.id || "")).filter(Boolean);
    videos = [];
    index = 0;
    clearMedia(video);
    clearMedia(standby);
    fetchFeed(true);
  });
  soundButton?.addEventListener("click", async () => {
    soundEnabled = !soundEnabled;
    if (soundButton) soundButton.textContent = soundEnabled ? "ВЫКЛЮЧИТЬ ЗВУК" : "ВКЛЮЧИТЬ ЗВУК";
    if (soundEnabled) {
      try { await startSoundtrack(true); }
      catch (_) { soundEnabled = false; if (soundButton) soundButton.textContent = "ВКЛЮЧИТЬ ЗВУК"; setStatus("НЕ УДАЛОСЬ ЗАПУСТИТЬ ЛОКАЛЬНУЮ МУЗЫКУ"); }
    } else {
      soundtrack.pause();
      try { soundtrack.currentTime = 0; } catch (_) {}
      setStatus("ЗВУК ВЫКЛЮЧЕН");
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
    if (event.target.closest("button")) return;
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
  const tikTab = document.querySelector('.tab[data-tab="tikblood"]');
  if (tikTab) tikTab.addEventListener("click", () => window.setTimeout(activateFeed, 420));
})();