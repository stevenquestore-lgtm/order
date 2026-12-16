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
  let videos = [], index = 0, busy = false, pointerStart = null;
  let soundEnabled = false;
  try { soundEnabled = localStorage.getItem(SOUND_KEY) === "1"; } catch (_) {}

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

  function syncSoundUI() {
    if (soundButton) soundButton.textContent = soundEnabled ? "ВЫКЛЮЧИТЬ ЗВУК" : "ВКЛЮЧИТЬ ЗВУК";
    video.muted = !soundEnabled;
    video.defaultMuted = !soundEnabled;
    video.volume = 1;
  }

  function saveSoundPreference() {
    try { localStorage.setItem(SOUND_KEY, soundEnabled ? "1" : "0"); } catch (_) {}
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
      const response = await fetch(FEED_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: CONFIG.key },
        body: JSON.stringify({})
      });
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

  function preloadNext() {
    if (videos.length < 2) return;
    const next = videos[(index + 1) % videos.length];
    if (!next || !next.url) return;
    const link = document.createElement("link");
    link.rel = "preload";
    link.as = "video";
    link.href = next.url;
    link.crossOrigin = "anonymous";
    link.dataset.tbPreload = "1";
    document.head.querySelectorAll('link[data-tb-preload="1"]').forEach(node => node.remove());
    document.head.appendChild(link);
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
    video.pause();
    video.src = item.url;
    video.poster = item.thumbnail || "";
    video.loop = true;
    video.playsInline = true;
    video.setAttribute("playsinline", "");
    syncSoundUI();
    video.load();
    const play = video.play();
    if (play && play.catch) play.catch(() => {
      if (soundEnabled) {
        soundEnabled = false;
        saveSoundPreference();
        syncSoundUI();
        setStatus("Автозапуск со звуком заблокирован. Нажми «ВКЛЮЧИТЬ ЗВУК».");
      } else setStatus("Нажми ▶ на видео, чтобы начать воспроизведение.");
    });
    counter.textContent = "РОЛИК " + (index + 1) + " / " + videos.length;
    setStatus((item.portrait ? "ВЕРТИКАЛЬНОЕ ВИДЕО" : "ВИДЕО · АДАПТИРОВАНО ПОД ЭКРАН") + " · " + (item.tags || "PIXABAY"));
    const attribution = $("tbAttribution");
    if (attribution) attribution.textContent = "PIXABAY · " + (item.author || "CREATOR");
    preloadNext();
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
      try {
        await video.play();
        setStatus("ЗВУК ВКЛЮЧЁН · ГРОМКОСТЬ 100%");
        reportAudioAvailability();
      } catch (_) {
        soundEnabled = false;
        saveSoundPreference();
        syncSoundUI();
        setStatus("БРАУЗЕР НЕ РАЗРЕШИЛ ЗВУК. НАЖМИ ЕЩЁ РАЗ ИЛИ ▶ НА ВИДЕО.");
      }
    } else {
      setStatus("ЗВУК ВЫКЛЮЧЕН");
    }
  });

  video.addEventListener("click", async () => {
    if (!soundEnabled) {
      soundEnabled = true;
      saveSoundPreference();
      syncSoundUI();
      try {
        await video.play();
        setStatus("ЗВУК ВКЛЮЧЁН · ГРОМКОСТЬ 100%");
        reportAudioAvailability();
      } catch (_) {
        soundEnabled = false;
        saveSoundPreference();
        syncSoundUI();
        setStatus("НЕ УДАЛОСЬ ВКЛЮЧИТЬ ЗВУК · НАЖМИ КНОПКУ ЕЩЁ РАЗ");
      }
      return;
    }
    if (video.paused) video.play().catch(() => {});
    else video.pause();
  });

  video.addEventListener("loadedmetadata", reportAudioAvailability);
  video.addEventListener("canplay", reportAudioAvailability);
  video.addEventListener("playing", reportAudioAvailability);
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

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) video.pause();
    else if (videos.length) video.play().catch(() => {});
  });

  syncSoundUI();
  fetchFeed(false);
})();
