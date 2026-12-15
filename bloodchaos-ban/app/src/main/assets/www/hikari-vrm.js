/* BLOODCHAOS · HIKARI VRM RUNTIME
 * VRM 0.x loader, face expressions, idle motion and mobile-safe rendering.
 * Initial rigged base: Sky by VTubeMe, CC BY 4.0. Attribution is bundled in VTubeMe-ATTRIBUTION.txt.
 * Replace HIKARI_VRM_URL with the final custom Hikari export when ready.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';

const HIKARI_VRM_URL = 'https://vtubeme.com/media/free/sky/model.vrm';
const statusNode = document.getElementById('hikariVrmStatus');
const canvas = document.getElementById('hikariVrmCanvas');
const stage = canvas && canvas.closest('.hikari-vrm-stage');
const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let renderer, scene, camera, vrm, clock, frameId = 0, blinkAt = 0, blinkUntil = 0, speakingUntil = 0, lastFrame = 0;
const pointer = { x: 0, y: 0 };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
function status(title, detail, failed=false) {
  if (!statusNode) return;
  statusNode.classList.toggle('is-error', !!failed);
  statusNode.innerHTML = '<b></b><small></small>';
  statusNode.querySelector('b').textContent = title;
  statusNode.querySelector('small').textContent = detail;
  statusNode.classList.remove('is-hidden');
}
function hideStatus(){ if(statusNode) statusNode.classList.add('is-hidden'); }
function setExpression(name, value) {
  try { if(vrm && vrm.expressionManager) vrm.expressionManager.setValue(name, value); } catch (_) {}
}
function resize() {
  if (!renderer || !stage) return;
  const w = Math.max(1, stage.clientWidth), h = Math.max(1, stage.clientHeight);
  renderer.setSize(w, h, false);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
function frame(now) {
  frameId = requestAnimationFrame(frame);
  if (!renderer || !vrm) return;
  const delta = Math.min(0.05, Math.max(0.001, (now - (lastFrame || now)) / 1000));
  lastFrame = now;
  const t = now / 1000;
  if (!reducedMotion) {
    const head = vrm.humanoid && vrm.humanoid.getNormalizedBoneNode('head');
    const neck = vrm.humanoid && vrm.humanoid.getNormalizedBoneNode('neck');
    if (head) { head.rotation.y = Math.sin(t * 0.42) * 0.045 + pointer.x * 0.13; head.rotation.x = Math.sin(t * 0.31) * 0.025 - pointer.y * 0.08; }
    if (neck) neck.rotation.z = Math.sin(t * 0.55) * 0.018;
    const chest = vrm.humanoid && vrm.humanoid.getNormalizedBoneNode('chest');
    if (chest) chest.rotation.x = Math.sin(t * 1.2) * 0.012;
  }
  if (now > blinkAt && now < blinkUntil) setExpression('blink', 1);
  else {
    setExpression('blink', 0);
    if (now >= blinkAt) { blinkAt = now + 2400 + Math.random() * 3300; blinkUntil = blinkAt + 135; }
  }
  if (now < speakingUntil) {
    const mouth = 0.35 + Math.abs(Math.sin(t * 13)) * 0.5;
    setExpression('aa', mouth);
    setExpression('oh', Math.max(0, Math.sin(t * 8)) * 0.2);
  } else { setExpression('aa', 0); setExpression('oh', 0); }
  vrm.update(delta);
  renderer.render(scene, camera);
}
async function boot() {
  if (!canvas || !stage) return;
  try {
    status('ЗАГРУЗКА 3D ХИКАРИ', 'Подключаем VRM-движок…');
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x10131b);
    camera = new THREE.PerspectiveCamera(29, 1, 0.1, 30);
    camera.position.set(0, 1.35, 4.15);
    camera.lookAt(0, 1.08, 0);
    renderer = new THREE.WebGLRenderer({ canvas, alpha: false, antialias: true, powerPreference: 'low-power' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    scene.add(new THREE.HemisphereLight(0xe7edff, 0x30232a, 1.75));
    const key = new THREE.DirectionalLight(0xffe2cf, 2.35); key.position.set(-2.4, 4.2, 3.4); scene.add(key);
    const fill = new THREE.DirectionalLight(0x8bb9ff, 1.05); fill.position.set(2.8, 2.2, -2); scene.add(fill);
    const rim = new THREE.PointLight(0xd64b72, 18, 8); rim.position.set(0.4, 2.4, -1.8); scene.add(rim);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(1.05, 48), new THREE.MeshBasicMaterial({color:0x1c2631, transparent:true, opacity:.6}));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -0.015; scene.add(floor);
    const loader = new GLTFLoader();
    loader.crossOrigin = 'anonymous';
    loader.register(parser => new VRMLoaderPlugin(parser));
    const gltf = await loader.loadAsync(HIKARI_VRM_URL);
    vrm = gltf.userData.vrm;
    if (!vrm) throw new Error('В файле не найдена VRM-модель.');
    VRMUtils.removeUnnecessaryVertices(vrm.scene);
    VRMUtils.combineSkeletons(vrm.scene);
    if (VRMUtils.combineMorphs) VRMUtils.combineMorphs(vrm);
    VRMUtils.rotateVRM0(vrm);
    vrm.scene.traverse(object => { object.frustumCulled = false; });
    vrm.scene.position.y = -0.03;
    scene.add(vrm.scene);
    if (vrm.lookAt) vrm.lookAt.autoUpdate = true;
    clock = new THREE.Clock();
    resize();
    hideStatus();
    if (window.ResizeObserver) new ResizeObserver(resize).observe(stage);
    window.addEventListener('resize', resize, {passive:true});
    canvas.addEventListener('pointermove', e => {
      const r = canvas.getBoundingClientRect();
      pointer.x = clamp(((e.clientX-r.left)/r.width-.5)*2, -1, 1);
      pointer.y = clamp(((e.clientY-r.top)/r.height-.5)*2, -1, 1);
    }, {passive:true});
    canvas.addEventListener('pointerleave', () => {pointer.x=0;pointer.y=0;}, {passive:true});
    frameId = requestAnimationFrame(frame);
    window.HikariVRM = {
      setMood(mood) {
        ['joy','angry','sorrow','fun'].forEach(k=>setExpression(k,0));
        if (mood==='happy') setExpression('joy',.8);
        else if (mood==='sad') setExpression('sorrow',.7);
        else if (mood==='angry') setExpression('angry',.55);
        else setExpression('fun',.25);
      },
      speak(ms=1800) { speakingUntil = performance.now() + clamp(Number(ms)||1800, 250, 12000); },
      setOutfit(name) { const filters={standard:'none',carbon:'contrast(1.12) saturate(.72)',frost:'hue-rotate(185deg) saturate(.82)',inferno:'hue-rotate(320deg) saturate(1.22)',royal:'hue-rotate(35deg) saturate(1.14)'}; if(canvas) canvas.style.filter=filters[name]||'none'; if(vrm&&vrm.scene) vrm.scene.traverse(o=>{if(o.isMesh)o.userData.hikariOutfit=name;}); },
      dispose() { cancelAnimationFrame(frameId); renderer && renderer.dispose(); }
    };
    const speech = document.getElementById('petSpeech');
    if (speech && window.MutationObserver) new MutationObserver(()=>window.HikariVRM && window.HikariVRM.speak(2100)).observe(speech,{childList:true,subtree:true,characterData:true});
    document.querySelectorAll('[data-skin]').forEach(button=>button.addEventListener('click',()=>window.HikariVRM&&window.HikariVRM.setOutfit(button.dataset.skin)));
    const actionButtons = ['petFeed','petPlay','petDance','petTrick','petFly'];
    actionButtons.forEach(id=>{const b=document.getElementById(id);if(b)b.addEventListener('click',()=>window.HikariVRM&&window.HikariVRM.setMood('happy'));});
    status('ХИКАРИ ГОТОВА', '3D-модель загружена · мимика и idle-анимации активны');
    if (statusNode) { statusNode.classList.add('is-ready'); window.setTimeout(hideStatus, 1700); }
  } catch (error) {
    console.error('[Hikari VRM]', error);
    status('НЕ УДАЛОСЬ ЗАГРУЗИТЬ 3D-МОДЕЛЬ', 'Проверь интернет-соединение. VRM-файл загружается отдельно от APK.', true);
  }
}
boot();
