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

  const experience = document.getElementById('treeExperience');
  const inspector = document.createElement('aside');
  inspector.className = 'tree-tank-inspector';
  inspector.hidden = true;
  inspector.setAttribute('aria-live', 'polite');
  const inspectorCopy = document.createElement('div');
  inspectorCopy.className = 'tree-tank-inspector-copy';
  const inspectorEyebrow = document.createElement('small');
  inspectorEyebrow.textContent = 'TANK DIVISION · ВЫБРАННАЯ МАШИНА';
  const inspectorTitle = document.createElement('b');
  inspectorTitle.className = 'tree-tank-inspector-title';
  const inspectorRole = document.createElement('span');
  inspectorRole.className = 'tree-tank-inspector-role';
  inspectorRole.textContent = 'БОЕВАЯ ЕДИНИЦА · GODOT 4';
  const inspectorDescription = document.createElement('p');
  inspectorDescription.className = 'tree-tank-inspector-description';
  inspectorDescription.textContent = 'Выбери танк на сцене, чтобы открыть управление.';
  inspectorCopy.append(inspectorEyebrow, inspectorTitle, inspectorRole, inspectorDescription);
  const fireButton = document.createElement('button');
  fireButton.type = 'button';
  fireButton.className = 'tree-tank-fire';
  fireButton.textContent = 'ОГОНЬ';
  fireButton.addEventListener('click', () => {
    if (selectedTank >= 0) post({ type: 'tank.fire', index: selectedTank });
  });
  inspector.append(inspectorCopy, fireButton);
  if (experience) experience.appendChild(inspector);

  let active = false;
  let ready = false;
  let autoRotate = false;
  let currentTheme = 'emerald';
  let currentScene = 'warm';
  let fallbackTimer = 0;
  let selectedTank = -1;

  const setStatus = message => { if (status) status.textContent = message; };
  const post = payload => {
    if (!ready || !frame.contentWindow) return false;
    frame.contentWindow.postMessage(JSON.stringify(payload), '*');
    return true;
  };
  const readTreeView = () => {
    try { const value = JSON.parse(localStorage.getItem('bc_tree_view_v1') || '{}'); return value && typeof value === 'object' ? value : {}; }
    catch (_) { return {}; }
  };
  const saveTreeView = patch => {
    try { localStorage.setItem('bc_tree_view_v1', JSON.stringify({ ...readTreeView(), ...patch })); } catch (_) {}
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
    const view = readTreeView();
    const sceneTheme = view.scene === 'aurora' ? 'neon' : view.scene === 'night' ? 'frost' : 'emerald';
    post({ type: 'tree.reset' });
    try { currentTheme = localStorage.getItem('bc_tree_look') || sceneTheme; } catch (_) { currentTheme = sceneTheme; }
    post({ type: 'tree.theme', theme: currentTheme });
    const turn = Math.max(-28, Math.min(28, Number(view.turn) || 0));
    const zoom = Math.max(85, Math.min(125, Number(view.zoom) || 100));
    post({ type: 'tree.rotate', delta: turn * Math.PI / 180 });
    post({ type: 'tree.zoom', distance: 25 - ((zoom - 85) / 40) * 17 });
    post({ type: 'tree.auto', enabled: !!view.auto });
    autoRotate = !!view.auto;
    post({ type: 'tree.ornaments', equipped: getGarage().equipped || [] });
  };
  const pause = paused => post({ type: 'tree.pause', paused: !!paused });

  function start() {
    if (active) return;
    selectedTank = -1;
    inspector.hidden = true;
    autoRotate = !!readTreeView().auto;
    active = true;
    window.dispatchEvent(new Event('bc-godot-tree-active'));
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
        inspector.hidden = true;
        selectedTank = -1;
        window.dispatchEvent(new Event('bc-godot-tree-inactive'));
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
    inspector.hidden = true;
    selectedTank = -1;
    active = false;
    window.dispatchEvent(new Event('bc-godot-tree-inactive'));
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
    if (event.source !== frame.contentWindow) return;
    if (event.data === 'godot-tree-ready') {
      ready = true;
      window.clearTimeout(fallbackTimer);
      setStatus('GODOT 4 · МОБИЛЬНАЯ 3D-СЦЕНА');
      if (active) {
        pause(false);
        syncTheme();
      }
      return;
    }
    let message;
    try { message = typeof event.data === 'string' ? JSON.parse(event.data) : event.data; } catch (_) { return; }
    if (!message || typeof message !== 'object') return;
    if (message.type === 'tree.view') {
      const turn = Math.max(-28, Math.min(28, Number(message.turn) || 0));
      const distance = Math.max(8, Math.min(25, Number(message.distance) || 21));
      const zoom = Math.round(85 + ((25 - distance) / 17) * 40);
      saveTreeView({ turn, zoom });
    } else if (message.type === 'tank.selected') {
      selectedTank = Number(message.index);
      inspectorTitle.textContent = String(message.name || 'ТАНК');
      inspectorDescription.textContent = 'Башня управляется отдельно. Нажми «ОГОНЬ», чтобы проверить орудие.';
      inspector.hidden = false;
    } else if (message.type === 'tank.fired') {
      setStatus('ОГОНЬ · ' + String(message.name || 'ТАНК'));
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

  bind('treeRotateLeft', () => { const turn = Math.max(-28, (Number(readTreeView().turn) || 0) - 8); saveTreeView({ turn }); post({ type: 'tree.rotate', delta: -8 * Math.PI / 180 }); });
  bind('treeRotateRight', () => { const turn = Math.min(28, (Number(readTreeView().turn) || 0) + 8); saveTreeView({ turn }); post({ type: 'tree.rotate', delta: 8 * Math.PI / 180 }); });
  bind('treeResetView', element => {
    autoRotate = false;
    saveTreeView({ turn: 0, zoom: 100, scene: 'warm', auto: false });
    element.setAttribute('aria-pressed', 'false');
    post({ type: 'tree.reset' });
    setStatus('GODOT 4 · РАКУРС СБРОШЕН');
  });
  bind('treeAutoRotate', element => {
    autoRotate = !autoRotate;
    saveTreeView({ auto: autoRotate });
    element.setAttribute('aria-pressed', String(autoRotate));
    element.textContent = 'АВТОПОВОРОТ: ' + (autoRotate ? 'ВКЛ' : 'ВЫКЛ');
    post({ type: 'tree.auto', enabled: autoRotate });
  });

  const zoom = document.getElementById('treeZoom');
  if (zoom) zoom.addEventListener('input', event => {
    if (!active) return;
    event.stopImmediatePropagation();
    const value = Number(event.target.value);
    saveTreeView({ zoom: value });
    const distance = 25 - ((value - 85) / 40) * 17;
    post({ type: 'tree.zoom', distance });
  }, true);

  document.querySelectorAll('[data-tree-scene]').forEach(button => {
    button.addEventListener('click', () => {
      if (!active) return;
      currentScene = button.dataset.treeScene || 'warm';
      saveTreeView({ scene: currentScene });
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
