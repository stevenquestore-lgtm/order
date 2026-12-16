/* TIK BLOOD · automatic Pixabay video feed */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const video = $("tbPlayer"), status = $("tbStatus"), counter = $("tbCounter");
  if (!video || !status || !counter) return;

  const CONFIG = window.BC_SUPABASE_CONFIG || {};
  const FEED_URL = String(CONFIG.url || "").replace(/\/$/, "") + "/functions/v1/tik-blood-feed";
  const CACHE_KEY = "bc_tikblood_pixabay_cache_v1";
  const SOUND_KEY = "bc_tikblood_sound_enabled_v1";
  const CACHE_TTL = 24 * 60 * 60 * 1000;
  let videos = [], index = 0, busy = false, pointerStart = null, feedStarted = false, nextMetadataVideo = null;
  let soundEnabled = false;
  const soundtrackFiles = ["In Da Club - 50 Cent.mp3","Candy Shop - 50 Cent Feat. Olivia.mp3","Just A Lil Bit - 50 Cent.mp3","Window Shopper - 50 Cent.mp3","Marlboro - MiyaGi.mp3","Baby mama - Скриптонит, Райда.mp3","Малиновый рассвет - MiyaGi & Эндшпиль.mp3","Не виновен - ICEGERGERT, A-THIS 52.mp3","Патрон (TikTok Remix) - Miyagi & Andy Panda.mp3","Положение - Скриптонит.mp3","Привычка - Скриптонит feat. Andy Panda, 104.mp3","Темно - Скриптонит.mp3","Цепи - Скриптонит feat. 104.mp3","не расслабляйся - Скриптонит.mp3"];
  const soundtrack = new Audio(); soundtrack.preload = "auto"; soundtrack.loop = true; soundtrack.volume = 0.85;
  let currentSoundtrack = "";
  try { localStorage.setItem(SOUND_KEY, "0"); } catch (_) {}

  const shuffle = list => {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  function setStatus(message) { status.textContent = message; }
  const soundButton = $("tbSound");
  video.preload = "none";

  function syncSoundUI() {
    if (soundButton) soundButton.textContent = soundEnabled ? "ВЫКЛЮЧИТЬ ЗВУК" : "ВКЛЮЧИТЬ ЗВУК";
    video.muted = true;
    video.defaultMuted = true;
    video.volume = 0;
  }

  function saveSoundPreference() {
    try { localStorage.setItem(SOUND_KEY, soundEnabled ? "1" : "0"); } catch (_) {}
  }
  function chooseSoundtrack() {
    const pool = soundtrackFiles.filter(name => name !== currentSoundtrack);
    return pool[Math.floor(Math.random() * pool.length)] || soundtrackFiles[0];
  }
  async function startSoundtrack(forceNext = false) {
    if (!soundEnabled) return;
    if (!currentSoundtrack || forceNext) {
      currentSoundtrack = chooseSoundtrack();
      soundtrack.src = new URL("music/tracks/" + encodeURIComponent(currentSoundtrack), document.baseURI).href;
    }
    await soundtrack.play();
    setStatus("ЗВУК ВКЛЮЧЁН · " + currentSoundtrack.replace(/\.mp3$/i, ""));
  }

  function readCache() {
    try {
      const data = JSON.parse(localStorage.getItem(CACHE_KEY) || "null");
      if (data && data.savedAt && Date.now() - data.savedAt < CACHE_TTL && Array.isArray(data.videos) && data.videos.length) return data.videos;
    } catch (_) {}
    return null;
  }

  async function fetchFeed(force = false) {
    if (busy) return;
    busy = true;
    setStatus("Загружаю случайные видео…");
    try {
      if (!force) {
        const cached = readCache();
        if (cached) {
          videos = shuffle(cached);
          index = 0;
          showCurrent();
          busy = false;
          return;
        }
      }
      if (!CONFIG.url || !CONFIG.key) throw new Error("Не настроено подключение к серверу.");
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 20000);
      let response;
      try {
        response = await fetch(FEED_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json", apikey: CONFIG.key },
          body: JSON.stringify({}),
          signal: controller.signal,
          cache: "no-store"
        });
      } finally {
        window.clearTimeout(timeout);
      }
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Не удалось получить видео.");
      const incoming = Array.isArray(data.videos) ? data.videos : [];
      if (!incoming.length) throw new Error("Пока нет доступных роликов. Попробуй обновить ленту.");
      videos = shuffle(incoming);
      index = 0;
      try { localStorage.setItem(CACHE_KEY, JSON.stringify({ savedAt: Date.now(), videos: incoming })); } catch (_) {}
      showCurrent();
    } catch (error) {
      setStatus(error.message || "Ошибка загрузки видео.");
      counter.textContent = "TIK BLOOD · ОШИБКА";
    } finally {
      busy = false;
    }
  }

  function preloadNextMetadata() {
    if (videos.length < 2 || (navigator.connection && (navigator.connection.saveData || /2g/.test(navigator.connection.effectiveType || "")))) return;
    const next = videos[(index + 1) % videos.length];
    if (!next || !next.url || (nextMetadataVideo && nextMetadataVideo.src === next.url)) return;
    if (!nextMetadataVideo) {
      nextMetadataVideo = document.createElement("video");
      nextMetadataVideo.preload = "metadata";
      nextMetadataVideo.muted = true;
      nextMetadataVideo.playsInline = true;
      nextMetadataVideo.style.cssText = "position:absolute;width:1px;height:1px;opacity:0;pointer-events:none";
      document.body.appendChild(nextMetadataVideo);
    }
    nextMetadataVideo.src = next.url;
    nextMetadataVideo.load();
  }

  function reportAudioAvailability() {
    if (!soundEnabled) return;
    const tracks = video.audioTracks;
    if (tracks && tracks.length === 0) {
      setStatus("У ЭТОГО РОЛИКА НЕТ АУДИОДОРОЖКИ · ПЕРЕКЛЮЧИ ВИДЕО");
      return;
    }
    if (typeof video.webkitAudioDecodedByteCount === "number" && video.readyState >= 2 && video.webkitAudioDecodedByteCount === 0) {
      setStatus("ПОКА НЕ ОБНАРУЖЕН ЗВУК · ЕСЛИ ТИШИНА НЕ ПРОЙДЁТ, ПЕРЕКЛЮЧИ РОЛИК");
    }
  }

  function showCurrent() {
    if (!videos.length) return;
    const item = videos[index];
    const page = $("tikblood");
    const shouldPlay = !!(page && !page.classList.contains("hidden") && !document.hidden);
    video.pause();
    video.preload = shouldPlay ? "auto" : "none";
    video.src = item.url;
    video.poster = item.thumbnail || "";
    video.loop = true;
    video.playsInline = true;
    video.setAttribute("playsinline", "");
    syncSoundUI();
    video.load();
    const play = shouldPlay ? video.play() : Promise.resolve();
    if (play && play.catch) play.catch(() => {
      if (soundEnabled) {
        soundEnabled = false;
        saveSoundPreference();
        syncSoundUI();
        setStatus("Автозапуск со звуком заблокирован. Нажми «ВКЛЮЧИТЬ ЗВУК».");
      } else setStatus("Нажми ▶ на видео, чтобы начать воспроизведение.");
    });
    counter.textContent = "РОЛИК " + (index + 1) + " / " + videos.length;
    setStatus((item.portrait ? "ВЕРТИКАЛЬНОЕ ВИДЕО" : "ВИДЕО · АДАПТИРОВАНО ПОД ЭКРАН") + " · " + (item.tags || "PIXABAY") + (soundEnabled ? " · МУЗЫКА ИГРАЕТ ОТДЕЛЬНО" : " · НАЖМИ «ВКЛЮЧИТЬ ЗВУК»"));
    const attribution = $("tbAttribution");
    if (attribution) attribution.textContent = "PIXABAY · " + (item.author || "CREATOR");
  }

  function next(direction = 1) {
    if (!videos.length) return fetchFeed();
    if (index + direction >= videos.length && direction > 0) {
      index = 0;
      videos = shuffle(videos);
    } else index = (index + direction + videos.length) % videos.length;
    showCurrent();
  }

  $("tbPrev")?.addEventListener("click", () => next(-1));
  $("tbNext")?.addEventListener("click", () => next(1));
  $("tbRefresh")?.addEventListener("click", () => {
    try { localStorage.removeItem(CACHE_KEY); } catch (_) {}
    videos = [];
    fetchFeed(true);
  });

  soundButton?.addEventListener("click", async () => {
    soundEnabled = !soundEnabled;
    saveSoundPreference();
    syncSoundUI();
    if (soundEnabled) {
      try { await startSoundtrack(true); }
      catch (_) { soundEnabled = false; saveSoundPreference(); syncSoundUI(); setStatus("НЕ УДАЛОСЬ ЗАПУСТИТЬ ЛОКАЛЬНУЮ МУЗЫКУ"); }
    } else {
      soundtrack.pause();
      setStatus("ЗВУК ВЫКЛЮЧЕН");
    }
  });

  video.addEventListener("click", () => {
    if (video.paused) video.play().catch(() => {});
    else video.pause();
  });

  video.addEventListener("loadedmetadata", reportAudioAvailability);
  video.addEventListener("canplay", () => {
    reportAudioAvailability();
    if (!video.paused) preloadNextMetadata();
  });
  video.addEventListener("playing", reportAudioAvailability);
  video.addEventListener("waiting", () => setStatus("БУФЕРИЗАЦИЯ ВИДЕО…"));
  video.addEventListener("stalled", () => setStatus("СЕТЬ ПРИОСТАНОВИЛА ЗАГРУЗКУ · ЖДУ ДАННЫЕ"));
  video.addEventListener("ended", () => next(1));
  video.addEventListener("error", () => {
    if (videos.length > 1) next(1);
    else setStatus("Не удалось воспроизвести ролик. Обнови ленту.");
  });

  const viewer = $("tbViewer");
  viewer?.addEventListener("pointerdown", event => {
    if (event.target.closest("button")) return;
    pointerStart = { x: event.clientX, y: event.clientY };
  });
  viewer?.addEventListener("pointerup", event => {
    if (!pointerStart) return;
    const dx = event.clientX - pointerStart.x, dy = event.clientY - pointerStart.y;
    pointerStart = null;
    if (Math.abs(dy) > 55 && Math.abs(dy) > Math.abs(dx) * 1.2) next(dy < 0 ? 1 : -1);
  });
  viewer?.addEventListener("pointercancel", () => { pointerStart = null; });
  viewer?.addEventListener("wheel", event => {
    if (Math.abs(event.deltaY) > 35) next(event.deltaY > 0 ? 1 : -1);
  }, { passive: true });

  function activateFeed() {
    if (!feedStarted) {
      feedStarted = true;
      fetchFeed(false);
      return;
    }
    if (videos.length) {
      const currentUrl = new URL(videos[index].url, document.baseURI).href;
      if (video.src !== currentUrl) showCurrent();
      else video.play().catch(() => {});
    }
  }

  window.addEventListener("bc-view-changed", () => {
    const page = $("tikblood");
    if (!page || page.classList.contains("hidden")) {
      video.pause();
      soundtrack.pause();
      return;
    }
    activateFeed();
  });

  document.addEventListener("visibilitychange", () => {
    const page = $("tikblood");
    if (document.hidden || !page || page.classList.contains("hidden")) {
      video.pause();
      soundtrack.pause();
    } else if (videos.length) {
      video.play().catch(() => {});
      if (soundEnabled) soundtrack.play().catch(() => {});
    }
  });

  syncSoundUI();
  video.muted = true;
  video.defaultMuted = true;
  const tikTab = document.querySelector('.tab[data-tab="tikblood"]');
  if (tikTab) tikTab.addEventListener("click", () => window.setTimeout(activateFeed, 320));
})();
