/* BLOODCHAOS · HIKARI VRM RUNTIME
 * Packaged Ice Goddess VRM renderer with a user-imported model override.
 * The original snow-goddess portrait remains the failure-safe fallback.
 */
let THREE, GLTFLoader, VRMLoaderPlugin, VRMUtils;

const statusNode = document.getElementById('hikariVrmStatus');
const retryButton = document.getElementById('hikariVrmRetry');
const fallbackNode = document.getElementById('hikariVrmFallback');
const canvas = document.getElementById('hikariVrmCanvas');
const stage = canvas && canvas.closest('.hikari-vrm-stage');
const stageCard = document.getElementById('petStageCard');
const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const SKINS = {
  standard: 0x8c263d, // cranberry velvet
  carbon: 0x30313d, // midnight and champagne
  frost: 0x9bd9ec, // ice crystal
  inferno: 0xb52f49, // ruby evening
  royal: 0x7955a8 // starry violet
};
let renderer, scene, camera, vrm, frameId = 0, blinkAt = 0, blinkUntil = 0, speakingUntil = 0, lastFrame = 0;
let booting = false, loaded = false, modelYaw = 0, baseYaw = 0, dragPointer = null, lastPointerX = 0;
let resizeObserver = null, stageObserver = null, moodTimer = null;
let gestureName = 'idle', gestureUntil = 0, gestureStarted = 0;
let rig = {};
const pointer = { x: 0, y: 0 };

function status(title, detail, failed=false) {
  if (!statusNode) return;
  statusNode.querySelector('b').textContent = title;
  statusNode.querySelector('small').textContent = detail;
  statusNode.classList.toggle('is-error', !!failed);
  statusNode.classList.remove('is-hidden');
  if (retryButton) retryButton.hidden = !failed;
  if (failed && fallbackNode) fallbackNode.classList.remove('is-hidden');
}
function hideStatus() {
  if (statusNode) statusNode.classList.add('is-hidden');
  if (fallbackNode) fallbackNode.classList.add('is-hidden');
}
function setExpression(name, value) {
  try { if (vrm && vrm.expressionManager) vrm.expressionManager.setValue(name, value); } catch (_) {}
}
function clearMouth() {
  ['aa','ih','ou','ee','oh'].forEach(name => setExpression(name, 0));
}
let resizeRaf = 0, resizeTimer = 0;
function isStageVisible() {
  const petPage = document.getElementById('pet');
  return !document.hidden && !!stage && stage.clientWidth >= 2 && !!stage.offsetParent && !!petPage && !petPage.classList.contains('hidden');
}
function startFrameLoop() {
  if (frameId || !loaded || !isStageVisible()) return;
  frameId = requestAnimationFrame(frame);
}
function stopFrameLoop() {
  if (frameId) cancelAnimationFrame(frameId);
  frameId = 0;
}
function syncFrameLoop() {
  if (isStageVisible()) { scheduleResize(); startFrameLoop(); }
  else stopFrameLoop();
}
function resize() {
  if (!renderer || !stage || !camera || !isStageVisible()) return;
  const rect = stage.getBoundingClientRect();
  const w = Math.max(1, Math.round(rect.width || window.innerWidth));
  const h = Math.max(1, Math.round(rect.height || window.innerHeight));
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
function scheduleResize() {
  if (!isStageVisible()) return;
  if (resizeRaf) cancelAnimationFrame(resizeRaf);
  if (resizeTimer) clearTimeout(resizeTimer);
  resizeRaf = requestAnimationFrame(() => { resizeRaf = 0; resize(); if (loaded) fitCamera(); });
  // BlueStacks 5 sometimes reports the pre-fullscreen dimensions for one frame.
  resizeTimer = window.setTimeout(() => { resizeTimer = 0; resize(); if (loaded) fitCamera(); }, 160);
}
function fitCamera() {
  if (!vrm || !camera || !stage) return;
  vrm.scene.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(vrm.scene);
  if (bounds.isEmpty()) return;
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  const vfov = THREE.MathUtils.degToRad(camera.fov);
  const hfov = 2 * Math.atan(Math.tan(vfov / 2) * Math.max(.35, camera.aspect));
  const distance = Math.max(size.y * .5 / Math.tan(vfov / 2), size.x * .5 / Math.tan(hfov / 2)) * 1.18;
  camera.position.set(center.x, center.y + size.y * .025, center.z + Math.max(2.65, distance));
  camera.lookAt(center.x, center.y + size.y * .015, center.z);
}
function applySkin(name) {
  const skin = SKINS[name] ? name : 'standard';
  if (stageCard && stageCard.dataset.skin !== skin) stageCard.dataset.skin = skin;
  if (!vrm) return;
  const target = new THREE.Color(SKINS[skin]);
  const excluded = /skin|face|eye|hair|lash|brow|mouth|teeth|tongue|nail|eyelash/i;
  vrm.scene.traverse(object => {
    if (!object.isMesh) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    materials.forEach(material => {
      if (!material || !material.color) return;
      const label = (String(object.name || '') + ' ' + String(material.name || '')).toLowerCase();
      if (excluded.test(label)) return;
      if (!material.userData.hikariBaseColor) material.userData.hikariBaseColor = material.color.clone();
      const base = material.userData.hikariBaseColor;
      const hsl = {};
      base.getHSL(hsl);
      // Avoid accidentally recolouring generic, unlabelled skin-tone or near-black materials.
      const warmSkin = hsl.h > .015 && hsl.h < .14 && hsl.s > .16 && hsl.l > .34;
      if (warmSkin || hsl.l < .075) {
        material.color.copy(base);
      } else {
        material.color.copy(base).lerp(target, .58);
      }
      material.needsUpdate = true;
    });
  });
}
function applyAccessory(name) {
  const icons = { none:'', crown:'👑', glasses:'🥂', armor:'🎀', santa:'❄️' };
  const overlay = document.getElementById('petAccessoryOverlay');
  const accessory = icons[name] === undefined ? 'none' : name;
  if (stageCard && stageCard.dataset.accessory !== accessory) stageCard.dataset.accessory = accessory;
  if (overlay) overlay.textContent = icons[name] || '';
}
function frame(now) {
  frameId = 0;
  if (!renderer || !vrm || !isStageVisible()) return;
  frameId = requestAnimationFrame(frame);
  const delta = Math.min(.05, Math.max(.001, (now - (lastFrame || now)) / 1000));
  lastFrame = now;
  const t = now / 1000;
  if (!reducedMotion) {
    const activeGesture = now < gestureUntil ? gestureName : 'idle';
    const phase = Math.max(0, Math.min(1, (now - gestureStarted) / 420));
    const wave = Math.sin(t * 7.2) * (activeGesture === 'wave' ? .22 : 0);
    const nod = Math.sin(t * 5.4) * (activeGesture === 'nod' ? .13 : 0);
    const head = rig.head, neck = rig.neck, chest = rig.chest;
    if (head) {
      head.rotation.y = rig.headBase.y + Math.sin(t * .34) * .022 + pointer.x * .10;
      head.rotation.x = rig.headBase.x + Math.sin(t * .27) * .012 - pointer.y * .05 - nod;
      head.rotation.z = rig.headBase.z + Math.sin(t * .22) * .009;
    }
    if (neck) neck.rotation.z = rig.neckBase.z + Math.sin(t * .48) * .009;
    if (chest) chest.rotation.x = rig.chestBase.x + Math.sin(t * 1.05) * .006 + (activeGesture === 'happy' ? Math.sin(t * 4) * .018 : 0);
    if (rig.leftUpperArm) {
      rig.leftUpperArm.rotation.z = rig.leftUpperArmBase.z + (activeGesture === 'wave' ? -.72 + wave : activeGesture === 'cheer' ? -.42 + Math.sin(t * 5) * .06 : Math.sin(t * .62) * .012);
      rig.leftUpperArm.rotation.x = rig.leftUpperArmBase.x + (activeGesture === 'wave' ? -.12 : 0);
    }
    if (rig.rightUpperArm) {
      rig.rightUpperArm.rotation.z = rig.rightUpperArmBase.z + (activeGesture === 'cheer' ? .42 + Math.sin(t * 5 + 1) * .06 : Math.sin(t * .62 + 1.2) * .012);
    }
    if (rig.leftLowerArm) rig.leftLowerArm.rotation.z = rig.leftLowerArmBase.z + (activeGesture === 'wave' ? Math.sin(t * 7.2) * .24 : 0);
    vrm.scene.rotation.y = baseYaw + modelYaw;
  }
  if (now >= blinkAt) {
    blinkAt = now + 2500 + Math.random() * 3300;
    blinkUntil = now + 115;
  }
  setExpression('blink', now < blinkUntil ? 1 : 0);
  if (now < speakingUntil) {
    const phase = Math.abs(Math.sin(t * 10.5));
    setExpression('aa', .18 + phase * .55);
    setExpression('ih', Math.max(0, Math.sin(t * 7.2)) * .16);
    setExpression('ou', Math.max(0, Math.cos(t * 6.3)) * .12);
    setExpression('oh', Math.max(0, Math.sin(t * 4.7)) * .18);
  } else {
    clearMouth();
  }
  vrm.update(delta);
  renderer.render(scene, camera);
}
function setupGestures() {
  if (!canvas) return;
  canvas.addEventListener('pointerdown', event => {
    dragPointer = event.pointerId;
    lastPointerX = event.clientX;
    try { canvas.setPointerCapture(event.pointerId); } catch (_) {}
  });
  canvas.addEventListener('pointermove', event => {
    const rect = canvas.getBoundingClientRect();
    pointer.x = clamp(((event.clientX - rect.left) / rect.width - .5) * 2, -1, 1);
    pointer.y = clamp(((event.clientY - rect.top) / rect.height - .5) * 2, -1, 1);
    if (dragPointer === event.pointerId) {
      modelYaw += (event.clientX - lastPointerX) * .009;
      lastPointerX = event.clientX;
    }
  }, { passive: true });
  const endDrag = event => {
    if (dragPointer !== event.pointerId) return;
    dragPointer = null;
    try { canvas.releasePointerCapture(event.pointerId); } catch (_) {}
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('pointerleave', () => { if (dragPointer === null) { pointer.x = 0; pointer.y = 0; } }, { passive: true });
  canvas.addEventListener('dblclick', () => { modelYaw = 0; if (camera) fitCamera(); }, { passive: true });
  canvas.addEventListener('wheel', event => {
    if (!camera) return;
    event.preventDefault();
    const factor = event.deltaY > 0 ? 1.08 : .92;
    camera.position.z = clamp(camera.position.z * factor, 1.4, 12);
  }, { passive: false });
}
function disposeRenderer() {
  if (frameId) cancelAnimationFrame(frameId);
  frameId = 0;
  if (modelObjectUrl) { try { URL.revokeObjectURL(modelObjectUrl); } catch (_) {} modelObjectUrl = null; }
  if (resizeObserver) resizeObserver.disconnect();
  if (stageObserver) stageObserver.disconnect();
  resizeObserver = stageObserver = null;
  if (renderer) {
    try { renderer.dispose(); } catch (_) {}
    renderer = null;
  }
  if (vrm && vrm.scene) {
    vrm.scene.traverse(object => {
      if (object.geometry) object.geometry.dispose();
      if (object.material) (Array.isArray(object.material) ? object.material : [object.material]).forEach(m => m && m.dispose && m.dispose());
    });
  }
  vrm = null;
  loaded = false;
}
const MODEL_DB = 'bloodchaos-hikari-models';
const MODEL_ENABLED_KEY = 'bc_hikari_vrm_enabled_v1';
const MODEL_STORE = 'models';
let modelObjectUrl = null;
let loadedCustomModel = false;
function openModelDb() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) return reject(new Error('Локальное хранилище моделей недоступно.'));
    const request = indexedDB.open(MODEL_DB, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(MODEL_STORE)) request.result.createObjectStore(MODEL_STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Не удалось открыть хранилище модели.'));
  });
}
async function readCustomModel() {
  const db = await openModelDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction(MODEL_STORE, 'readonly').objectStore(MODEL_STORE).get('active');
    request.onsuccess = () => { db.close(); resolve(request.result || null); };
    request.onerror = () => { db.close(); reject(request.error); };
  });
}
async function writeCustomModel(blob) {
  const db = await openModelDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(MODEL_STORE, 'readwrite');
    tx.objectStore(MODEL_STORE).put(blob, 'active');
    tx.oncomplete = () => { db.close(); try { localStorage.setItem(MODEL_ENABLED_KEY, '1'); } catch (_) {} resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error || new Error('Не удалось сохранить VRM.')); };
    tx.onabort = () => { db.close(); reject(tx.error || new Error('Сохранение VRM отменено.')); };
  });
}
async function clearCustomModel() {
  const db = await openModelDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(MODEL_STORE, 'readwrite');
    tx.objectStore(MODEL_STORE).delete('active');
    tx.oncomplete = () => { db.close(); try { localStorage.removeItem(MODEL_ENABLED_KEY); } catch (_) {} resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}
function showClassicHikari() {
  if (renderer) disposeRenderer();
  if (canvas) { canvas.style.display = 'none'; canvas.setAttribute('aria-hidden', 'true'); }
  if (stage) { stage.classList.remove('is-loaded'); stage.classList.add('is-classic'); }
  if (fallbackNode) {
    fallbackNode.classList.remove('is-hidden');
    fallbackNode.style.opacity = '1';
    fallbackNode.style.visibility = 'visible';
  }
  if (statusNode) statusNode.classList.add('is-hidden');
  window.HikariVRM = {
    setMood() {},
    perform() {},
    speak() {},
    stopSpeaking() {},
    setOutfit(name) { if (stageCard && name) stageCard.dataset.skin = name; },
    setAccessory(name) { if (stageCard && typeof name === 'string') stageCard.dataset.accessory = name; },
    resetView() {},
    dispose() {}
  };
  loaded = true;
}
function withTimeout(promise, ms, label) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => { timer = window.setTimeout(() => reject(new Error(label + ': превышено время ожидания')), ms); })
  ]).finally(() => window.clearTimeout(timer));
}
function loadGltf(loader, url) {
  return withTimeout(new Promise((resolve, reject) => loader.load(url, resolve, progress => {
    if (progress && progress.total) {
      const percent = Math.round(progress.loaded / progress.total * 100);
      status('ЗАГРУЗКА 3D ХИКАРИ · ' + percent + '%', 'Загружаем модель и встроенные текстуры…');
    } else {
      status('ЗАГРУЗКА 3D ХИКАРИ', 'Получаем модель и встроенные текстуры…');
    }
  }, reject)), 35000, 'Загрузка VRM-модели');
}
async function boot() {
  if (!canvas || !stage || booting || loaded) return;
  booting = true;
  if (retryButton) retryButton.hidden = true;
  let customBlob = null;
  try { if (localStorage.getItem(MODEL_ENABLED_KEY) === '1') customBlob = await readCustomModel(); } catch (storageError) { console.warn('[Hikari VRM] Local model storage unavailable', storageError); }
  loadedCustomModel = !!customBlob;
  const modelUrl = customBlob ? (modelObjectUrl = URL.createObjectURL(customBlob)) : './hikari/hikari-default.vrm';
  if (canvas) { canvas.style.display = 'block'; canvas.removeAttribute('aria-hidden'); }
  if (stage) stage.classList.remove('is-classic');
  if (fallbackNode) { fallbackNode.classList.remove('is-hidden'); fallbackNode.style.opacity = ''; fallbackNode.style.visibility = ''; }
  status('ЗАГРУЗКА 3D ХИКАРИ', customBlob ? 'Подготавливаем сохранённую VRM-модель…' : 'Загружаем базовую 3D-модель Ледяной богини…');
  try {
    // Three.js and VRM support are bundled locally for user-imported models.
    status('ПОДКЛЮЧАЕМ ЛОКАЛЬНЫЙ 3D-ДВИЖОК', 'Открываем встроенные Three.js и VRM-модули…');
    const modules = await Promise.all([
      import('three'),
      import('three/addons/loaders/GLTFLoader.js'),
      import('@pixiv/three-vrm')
    ]);
    THREE = modules[0];
    GLTFLoader = modules[1].GLTFLoader;
    VRMLoaderPlugin = modules[2].VRMLoaderPlugin;
    VRMUtils = modules[2].VRMUtils;
    if (!THREE || !GLTFLoader || !VRMLoaderPlugin || !VRMUtils) {
      throw new Error('Не удалось получить все компоненты 3D-движка.');
    }
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x10131b);
    camera = new THREE.PerspectiveCamera(29, 1, .1, 40);
    renderer = new THREE.WebGLRenderer({ canvas, alpha: false, antialias: true, powerPreference: 'low-power' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    scene.add(new THREE.HemisphereLight(0xe7edff, 0x30232a, 1.65));
    const key = new THREE.DirectionalLight(0xffe2cf, 2.15); key.position.set(-2.4, 4.2, 3.4); scene.add(key);
    const fill = new THREE.DirectionalLight(0x8bb9ff, .9); fill.position.set(2.8, 2.2, -2); scene.add(fill);
    const rim = new THREE.PointLight(0xd64b72, 13, 8); rim.position.set(.4, 2.4, -1.8); scene.add(rim);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(1.05, 64), new THREE.MeshBasicMaterial({ color:0x1c2631, transparent:true, opacity:.55 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -.018; scene.add(floor);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(.82, .009, 8, 96), new THREE.MeshBasicMaterial({ color:0x9a759f, transparent:true, opacity:.72 }));
    halo.rotation.x = Math.PI / 2; halo.position.y = -.006; scene.add(halo);
    const loader = new GLTFLoader();
    loader.register(parser => new VRMLoaderPlugin(parser));
    let gltf;
    try {
      gltf = await loadGltf(loader, modelUrl);
    } catch (modelError) {
      if (modelObjectUrl) { URL.revokeObjectURL(modelObjectUrl); modelObjectUrl = null; }
      loadedCustomModel = false;
      if (customBlob) {
        console.warn('[Hikari VRM] Saved custom model failed; restoring the packaged Ice Goddess model', modelError);
        try { await clearCustomModel(); } catch (_) {}
      } else {
        console.warn('[Hikari VRM] Packaged Ice Goddess model failed; restoring the classic portrait fallback', modelError);
      }
      showClassicHikari();
      return;
    }
    if (modelObjectUrl) { URL.revokeObjectURL(modelObjectUrl); modelObjectUrl = null; }
    vrm = gltf.userData.vrm;
    if (!vrm) throw new Error('В файле не найдена VRM-модель.');
    const bone = name => vrm.humanoid && vrm.humanoid.getNormalizedBoneNode(name);
    rig = { head:bone('head'), neck:bone('neck'), chest:bone('chest'), leftUpperArm:bone('leftUpperArm'), rightUpperArm:bone('rightUpperArm'), leftLowerArm:bone('leftLowerArm') };
    ['head','neck','chest','leftUpperArm','rightUpperArm','leftLowerArm'].forEach(name => { const node=rig[name]; rig[name+'Base']=node ? {x:node.rotation.x,y:node.rotation.y,z:node.rotation.z} : {x:0,y:0,z:0}; });
    // Skeletons are already usable after VRM parsing; combineSkeletons is not part of this VRMUtils build.
    // Keep optional optimizations version-safe so a missing helper never prevents model loading.
    if (typeof VRMUtils.removeUnnecessaryVertices === 'function') VRMUtils.removeUnnecessaryVertices(vrm.scene);
    if (typeof VRMUtils.combineMorphs === 'function') VRMUtils.combineMorphs(vrm);
    if (typeof VRMUtils.rotateVRM0 === 'function') VRMUtils.rotateVRM0(vrm);
    baseYaw = vrm.scene.rotation.y;
    vrm.scene.traverse(object => { object.frustumCulled = false; });
    scene.add(vrm.scene);
    if (vrm.lookAt) {
      vrm.lookAt.target = camera;
      vrm.lookAt.autoUpdate = true;
    }
    resize();
    fitCamera();
    hideStatus();
    stage.classList.add('is-loaded');
    if (window.ResizeObserver) {
      resizeObserver = new ResizeObserver(() => { if (isStageVisible()) { resize(); fitCamera(); } });
      resizeObserver.observe(stage);
    }
    stageObserver = window.IntersectionObserver ? new IntersectionObserver(entries => {
      if (entries[0] && entries[0].isIntersecting) { resize(); fitCamera(); startFrameLoop(); } else stopFrameLoop();
    }) : null;
    if (stageObserver) stageObserver.observe(stage);
    window.addEventListener('resize', scheduleResize, { passive:true });
    window.addEventListener('orientationchange', scheduleResize, { passive:true });
    document.addEventListener('fullscreenchange', scheduleResize);
    document.addEventListener('visibilitychange', syncFrameLoop);
    window.addEventListener('bc-view-changed', syncFrameLoop);
    setupGestures();
    const cardObserver = window.MutationObserver && stageCard ? new MutationObserver(() => {
      applySkin(stageCard.dataset.skin || 'standard');
      applyAccessory(stageCard.dataset.accessory || 'none');
    }) : null;
    if (cardObserver) cardObserver.observe(stageCard, { attributes:true, attributeFilter:['data-skin','data-accessory'] });
    applySkin(stageCard && stageCard.dataset.skin || (loadedCustomModel ? 'standard' : 'frost'));
    applyAccessory(stageCard && stageCard.dataset.accessory || 'none');
    // Start rendering only after the model is ready and the HIKARI page is visible.
    window.HikariVRM = {
      setMood(mood) {
        ['joy','angry','sorrow','fun'].forEach(k => setExpression(k, 0));
        if (mood === 'happy') setExpression('joy', .8);
        else if (mood === 'sad') setExpression('sorrow', .7);
        else if (mood === 'angry') setExpression('angry', .55);
        else setExpression('fun', .25);
        if (moodTimer) clearTimeout(moodTimer);
        moodTimer = window.setTimeout(() => ['joy','angry','sorrow','fun'].forEach(k => setExpression(k, 0)), 2400);
      },
      perform(action='happy') {
        const map={feed:'happy',play:'cheer',dance:'cheer',sing:'happy',trick:'wave',patrol:'nod',gift:'happy',greet:'wave',happy:'happy'};
        gestureName=map[action]||'nod'; gestureStarted=performance.now(); gestureUntil=gestureStarted+(gestureName==='wave'?2600:1900);
        this.setMood(action==='patrol'?'fun':'happy');
      },
      speak(ms=1800) { speakingUntil = performance.now() + clamp(Number(ms) || 1800, 250, 12000); },
      stopSpeaking() { speakingUntil = 0; clearMouth(); },
      setOutfit(name) { applySkin(name); },
      setAccessory(name) { applyAccessory(name); },
      resetView() { modelYaw = 0; pointer.x = 0; pointer.y = 0; },
      dispose() { disposeRenderer(); }
    };
    const speech = document.getElementById('petSpeech');
    if (speech && window.MutationObserver) new MutationObserver(() => {
      if (window.HikariVRM && !window.HikariVoice) window.HikariVRM.speak(3600);
    }).observe(speech, { childList:true, subtree:true, characterData:true });
    const actionButtons = ['petFeed','petPlay','petDance','petTrick','petFly','petSing','petDailyGift','petPatrol'];
    const actionMap={petFeed:'feed',petPlay:'play',petDance:'dance',petTrick:'trick',petFly:'cheer',petSing:'sing',petDailyGift:'gift',petPatrol:'patrol'};
    actionButtons.forEach(id => {
      const button = document.getElementById(id);
      if (button) button.addEventListener('click', () => window.HikariVRM && window.HikariVRM.perform(actionMap[id]||'happy'));
    });
    canvas.addEventListener('click', () => { if (window.HikariVRM && dragPointer === null) window.HikariVRM.perform('greet'); });
    status('ХИКАРИ ГОТОВА', (loadedCustomModel ? 'ТВОЯ VRM-МОДЕЛЬ · ' : 'ЛИЦЕНЗИОННАЯ VRM-БАЗА · ') + 'поворот, мимика и гардероб активны');
    if (statusNode) { statusNode.classList.add('is-ready'); window.setTimeout(hideStatus, 1700); }
    loaded = true;
    startFrameLoop();
  } catch (error) {
    console.error('[Hikari VRM]', error);
    disposeRenderer();
    if (canvas) canvas.style.display = 'none';
    if (stage) stage.classList.add('is-classic');
    const reason = error && error.message ? String(error.message).slice(0, 150) : 'Неизвестная ошибка';
    const networkHint = /fetch|network|cors|load|timeout|ожидания|cdn|http/i.test(reason) ? 'Проверь целостность встроенных 3D-файлов приложения и повтори загрузку.' : 'Проверь файл модели и повтори загрузку.';
    status('НЕ УДАЛОСЬ ЗАГРУЗИТЬ 3D-МОДЕЛЬ', 'Ошибка: ' + reason + '. ' + networkHint, true);
  } finally {
    booting = false;
  }
}
const modelPicker = document.getElementById('hikariVrmPicker');
const modelImportButton = document.getElementById('hikariVrmImport');
const modelResetButton = document.getElementById('hikariVrmReset');
if (modelImportButton && modelPicker) modelImportButton.addEventListener('click', () => modelPicker.click());
if (modelPicker) modelPicker.addEventListener('change', async () => {
  const file = modelPicker.files && modelPicker.files[0];
  modelPicker.value = '';
  if (!file) return;
  if (!/\.vrm$/i.test(file.name) || file.size < 1024 || file.size > 100 * 1024 * 1024) {
    status('НЕ ПОДХОДИТ ФАЙЛ', 'Выбери VRM-файл размером до 100 МБ.', true);
    return;
  }
  try {
    status('СОХРАНЯЕМ ТВОЮ ХИКАРИ', 'Проверяем и сохраняем VRM-модель на этом устройстве…');
    await writeCustomModel(file);
    disposeRenderer();
    status('ЗАПУСКАЕМ НОВУЮ МОДЕЛЬ', 'Твоя VRM-модель сохранена. Подготавливаем 3D-сцену…');
    await boot();
  } catch (error) {
    console.error('[Hikari VRM import]', error);
    status('НЕ УДАЛОСЬ ИМПОРТИРОВАТЬ VRM', error && error.message ? error.message : 'Проверь свободное место и повтори попытку.', true);
  }
});
if (modelResetButton) modelResetButton.addEventListener('click', async () => {
  try {
    await clearCustomModel();
    disposeRenderer();
    loadedCustomModel = false;
    status('ВОЗВРАЩАЕМ БАЗОВУЮ ХИКАРИ', 'Локальная модель удалена с этого устройства…');
    await boot();
  } catch (error) {
    status('НЕ УДАЛОСЬ СБРОСИТЬ МОДЕЛЬ', 'Хранилище недоступно. Попробуй перезапустить приложение.', true);
  }
});
if (retryButton) retryButton.addEventListener('click', () => { disposeRenderer(); boot(); });
window.addEventListener('bc-view-changed', () => { if (isStageVisible() && !loaded && !booting) boot(); });
document.addEventListener('visibilitychange', () => { if (isStageVisible() && !loaded && !booting) boot(); });
if (isStageVisible()) boot();
