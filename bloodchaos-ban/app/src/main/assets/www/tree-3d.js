/* BLOODCHAOS · Godot 4 mobile sanctuary bridge.
 * The Godot Web build is loaded only when the player opens 3D mode.
 * The original lightweight SVG tree remains visible as a fallback.
 */
(() => {
  'use strict';
  const stage = document.querySelector('.tree-stage');
  const tree = document.getElementById('tree');
  const toggle = document.getElementById('tree3dToggle');
  if (!stage || !tree || !toggle) return;

  const status = document.getElementById('tree3dStatus');
  const frame = document.createElement('iframe');
  frame.className = 'godot-tree-frame';
  frame.title = 'BLOODCHAOS Godot Christmas Sanctuary';
  frame.allow = 'fullscreen; gamepad';
  frame.setAttribute('allowfullscreen', '');
  frame.setAttribute('loading', 'lazy');
  frame.hidden = true;
  stage.appendChild(frame);

  let active = false;
  let ready = false;
  let autoRotate = false;
  let currentTheme = 'emerald';
  let currentScene = 'warm';
  let fallbackTimer = 0;

  const setStatus = message => { if (status) status.textContent = message; };
  const post = payload => {
    if (!ready || !frame.contentWindow) return false;
    frame.contentWindow.postMessage(JSON.stringify(payload), '*');
    return true;
  };
  const getGarage = () => {
    try {
      const value = JSON.parse(localStorage.getItem('bc_tree_garage') || '{}');
      return value && typeof value === 'object' ? value : {};
    } catch (_) { return {}; }
  };
  const syncOrnaments = () => {
    const garage = getGarage();
    const equipped = Array.isArray(garage.equipped) ? garage.equipped.slice(0, 12) : [];
    post({ type: 'tree.ornaments', equipped });
  };
  const syncTheme = () => {
    try { currentTheme = localStorage.getItem('bc_tree_look') || currentTheme; } catch (_) {}
    post({ type: 'tree.theme', theme: currentTheme });
    post({ type: 'tree.ornaments', equipped: getGarage().equipped || [] });
  };
  const pause = paused => post({ type: 'tree.pause', paused: !!paused });

  function start() {
    if (active) return;
    active = true;
    stage.classList.add('tree-stage-3d', 'godot-tree-active');
    tree.classList.add('tree-3d-hidden');
    frame.hidden = false;
    frame.style.display = 'block';
    toggle.textContent = 'СКРЫТЬ 3D ЁЛКУ';
    toggle.setAttribute('aria-pressed', 'true');
    setStatus(ready ? 'GODOT 4 · МОБИЛЬНАЯ 3D-СЦЕНА' : 'ЗАГРУЗКА GODOT 4 · ЁЛКА ГОТОВИТСЯ…');
    if (!frame.src || frame.src === 'about:blank') frame.src = './godot-sanctuary/index.html';
    if (!ready) {
      window.clearTimeout(fallbackTimer);
      fallbackTimer = window.setTimeout(() => {
        if (!active || ready) return;
        active = false;
        frame.hidden = true;
        frame.style.display = 'none';
        stage.classList.remove('tree-stage-3d', 'godot-tree-active');
        tree.classList.remove('tree-3d-hidden');
        toggle.textContent = 'ПОКАЗАТЬ 3D ЁЛКУ';
        toggle.setAttribute('aria-pressed', 'false');
        setStatus('GODOT 3D НЕ ЗАГРУЗИЛАСЬ · ПОКАЗАНА ОБЫЧНАЯ ЁЛКА');
      }, 20000);
    }
    if (ready) {
      pause(false);
      syncTheme();
    }
  }

  function stop() {
    if (!active) return;
    pause(true);
    window.clearTimeout(fallbackTimer);
    active = false;
    frame.hidden = true;
    frame.style.display = 'none';
    stage.classList.remove('tree-stage-3d', 'godot-tree-active');
    tree.classList.remove('tree-3d-hidden');
    toggle.textContent = 'ПОКАЗАТЬ 3D ЁЛКУ';
    toggle.setAttribute('aria-pressed', 'false');
    setStatus('GODOT 4 · 3D-СЦЕНА ГОТОВА');
  }

  toggle.addEventListener('click', () => active ? stop() : start());

  window.addEventListener('message', event => {
    if (event.source !== frame.contentWindow || event.data !== 'godot-tree-ready') return;
    ready = true;
    window.clearTimeout(fallbackTimer);
    setStatus('GODOT 4 · МОБИЛЬНАЯ 3D-СЦЕНА');
    if (active) {
      pause(false);
      syncTheme();
    }
  });

  window.BloodChaosTreeSetColor = id => {
    currentTheme = String(id || 'emerald');
    post({ type: 'tree.theme', theme: currentTheme });
  };

  const bind = (id, handler) => {
    const element = document.getElementById(id);
    if (!element) return;
    element.addEventListener('click', event => {
      if (!active) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      handler(element, event);
    }, true);
  };

  bind('treeRotateLeft', () => post({ type: 'tree.rotate', delta: -0.32 }));
  bind('treeRotateRight', () => post({ type: 'tree.rotate', delta: 0.32 }));
  bind('treeResetView', element => {
    autoRotate = false;
    element.setAttribute('aria-pressed', 'false');
    post({ type: 'tree.reset' });
    setStatus('GODOT 4 · РАКУРС СБРОШЕН');
  });
  bind('treeAutoRotate', element => {
    autoRotate = !autoRotate;
    element.setAttribute('aria-pressed', String(autoRotate));
    element.textContent = 'АВТОПОВОРОТ: ' + (autoRotate ? 'ВКЛ' : 'ВЫКЛ');
    post({ type: 'tree.auto', enabled: autoRotate });
  });

  const zoom = document.getElementById('treeZoom');
  if (zoom) zoom.addEventListener('input', event => {
    if (!active) return;
    event.stopImmediatePropagation();
    const value = Number(event.target.value);
    const distance = 25 - ((value - 85) / 40) * 17;
    post({ type: 'tree.zoom', distance });
  }, true);

  document.querySelectorAll('[data-tree-scene]').forEach(button => {
    button.addEventListener('click', () => {
      if (!active) return;
      currentScene = button.dataset.treeScene || 'warm';
      const theme = currentScene === 'aurora' ? 'neon' : currentScene === 'night' ? 'frost' : 'emerald';
      post({ type: 'tree.theme', theme });
    }, true);
  });

  document.querySelectorAll('[data-tree-set]').forEach(button => {
    button.addEventListener('click', () => {
      if (!active) return;
      const map = { classic: 'gold', arctic: 'frost', ruby: 'crimson' };
      post({ type: 'tree.theme', theme: map[button.dataset.treeSet] || 'emerald' });
    }, true);
  });

  window.addEventListener('bc-tree-3d-change', syncOrnaments);
  window.addEventListener('storage', syncOrnaments);
  window.addEventListener('bc-view-changed', () => {
    const home = document.getElementById('homeDashboard');
    if (active) pause(!!home && home.classList.contains('hidden'));
  });
  document.addEventListener('visibilitychange', () => pause(document.hidden || !active));
  window.addEventListener('resize', () => { if (active) post({ type: 'tree.resize' }); });

  window.BloodChaosGodotTree = {
    start,
    stop,
    isActive: () => active,
    isReady: () => ready,
    sync: syncTheme
  };
})();
