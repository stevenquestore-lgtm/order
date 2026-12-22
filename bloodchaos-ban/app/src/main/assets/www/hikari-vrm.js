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
  frost: 0xdff6ff, // ice crystal
  inferno: 0xb52f49, // ruby evening
  royal: 0x7955a8 // starry violet
};
let renderer, scene, camera, vrm, frameId = 0, blinkAt = 0, blinkUntil = 0, speakingUntil = 0, lastFrame = 0;
let booting = false, loaded = false, modelYaw = 0, baseYaw = 0, dragPointer = null, lastPointerX = 0;
let resizeObserver = null, stageObserver = null, moodTimer = null;
let gestureName = 'idle', gestureUntil = 0, gestureStarted = 0;
let danceName = '', danceStarted = 0, danceUntil = 0, danceLoop = false;
let danceAudioLevel = 0, danceBeatPulse = 0, danceBeatUntil = 0;
let activeMood = 'neutral', moodUntil = 0, nextIdleAt = 0;
let rig = {}, accessoryRig = {}, outfitRig = null;
let snowPoints = null, snowGeometry = null;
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
  if (outfitRig) {
    Object.entries(outfitRig.variants).forEach(([key,variant]) => { variant.visible = key === skin; });
    const garmentMaterial = outfitRig.materials[skin];
    if (garmentMaterial) garmentMaterial.color.copy(target);
  }
  const excluded = /skin|face|eye|hair|lash|brow|mouth|teeth|tongue|nail|eyelash/i;
  vrm.scene.traverse(object => {
    if (!object.isMesh) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    materials.forEach(material => {
      if (!material || !material.color) return;
      const label = (String(object.name || '') + ' ' + String(material.name || '')).toLowerCase();
      if (excluded.test(label)) {
        if (/iris|eyeball/.test(label)) {
          if (!material.userData.hikariBaseColor) material.userData.hikariBaseColor = material.color.clone();
          material.color.copy(material.userData.hikariBaseColor).lerp(new THREE.Color(0x9feaff), .34);
          material.needsUpdate = true;
        }
        return;
      }
      if (!material.userData.hikariBaseColor) material.userData.hikariBaseColor = material.color.clone();
      const base = material.userData.hikariBaseColor;
      const hsl = {};
      base.getHSL(hsl);
      // Avoid accidentally recolouring generic, unlabelled skin-tone or near-black materials.
      const warmSkin = hsl.h > .015 && hsl.h < .14 && hsl.s > .16 && hsl.l > .34;
      if (warmSkin || hsl.l < .075) {
        material.color.copy(base);
      } else {
        material.color.copy(base).lerp(target, skin === 'frost' ? .82 : .58);
      }
      material.needsUpdate = true;
    });
  });
}
function createIceWardrobe() {
  const anchor = rig.chest || rig.spine || rig.upperChest;
  if (!anchor) return;
  const group = new THREE.Group();
  const variants = {}, materials = {};
  const styles = {
    standard:{height:.46,top:.12,bottom:.205,trim:0xf1d8a1,accent:0xb52f49,fold:.9},
    carbon:{height:.42,top:.115,bottom:.185,trim:0xd9c7a2,accent:0x8c7c62,fold:.82},
    frost:{height:.58,top:.13,bottom:.255,trim:0xf4ffff,accent:0x8feaff,fold:1.12},
    inferno:{height:.52,top:.14,bottom:.23,trim:0xffd0a6,accent:0xf28a55,fold:1.04},
    royal:{height:.67,top:.15,bottom:.31,trim:0xf5dfaa,accent:0xc2a2ff,fold:1.2}
  };
  const makeGem = (size,color) => new THREE.Mesh(
    new THREE.OctahedronGeometry(size,0),
    new THREE.MeshPhysicalMaterial({color,metalness:.68,roughness:.13,clearcoat:1,clearcoatRoughness:.08})
  );
  Object.entries(styles).forEach(([name,shape]) => {
    const variant = new THREE.Group();
    const material = new THREE.MeshPhysicalMaterial({
      color:SKINS[name], metalness:.2, roughness:.3, clearcoat:1, clearcoatRoughness:.18,
      transparent:true, opacity:.94, side:THREE.DoubleSide, depthWrite:false
    });
    const trimMaterial = new THREE.MeshPhysicalMaterial({
      color:shape.trim, metalness:.78, roughness:.2, clearcoat:1
    });
    const accentMaterial = new THREE.MeshPhysicalMaterial({
      color:shape.accent, metalness:.38, roughness:.24, clearcoat:1
    });
    // Main layered mantle and a fitted inner bodice preserve the original silhouette.
    const mantle = new THREE.Mesh(
      new THREE.CylinderGeometry(shape.top,shape.bottom,shape.height,48,3,true,Math.PI*.18,Math.PI*1.64),
      material
    );
    mantle.position.set(0,-shape.height*.38,-.045);
    mantle.rotation.y = Math.PI;
    variant.add(mantle);
    const inner = new THREE.Mesh(
      new THREE.CylinderGeometry(shape.top*.94,shape.bottom*.76,shape.height*.78,40,2,true,Math.PI*.28,Math.PI*1.44),
      accentMaterial
    );
    inner.position.set(0,-shape.height*.38,.012);
    inner.rotation.y = Math.PI;
    variant.add(inner);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(.14,.024,10,56),trimMaterial);
    collar.rotation.x = Math.PI/2;
    collar.position.set(0,.105,.018);
    variant.add(collar);
    const waist = new THREE.Mesh(new THREE.TorusGeometry(shape.bottom*.7,.012,8,56),trimMaterial);
    waist.rotation.x = Math.PI/2;
    waist.position.set(0,-.16,.025);
    variant.add(waist);
    const hem = new THREE.Mesh(new THREE.TorusGeometry(shape.bottom*.94,.008,8,56),trimMaterial);
    hem.rotation.x = Math.PI/2;
    hem.position.set(0,-shape.height*.88,-.045);
    variant.add(hem);
    // Shoulder pieces, front clasps and fine vertical trim make each look read as a distinct outfit.
    [-1,1].forEach(side => {
      const shoulder = new THREE.Mesh(new THREE.SphereGeometry(.105,18,12),material);
      shoulder.scale.set(1.05,.48,.72);
      shoulder.position.set(side*.135,.065,-.012);
      variant.add(shoulder);
      const shoulderGem = makeGem(.025,shape.trim);
      shoulderGem.position.set(side*.145,.085,.075);
      variant.add(shoulderGem);
      const piping = new THREE.Mesh(new THREE.CylinderGeometry(.004,.006,shape.height*.68,8),trimMaterial);
      piping.position.set(side*.095,-shape.height*.34,.105);
      piping.rotation.z=side*.035;
      variant.add(piping);
    });
    const clasp = new THREE.Mesh(new THREE.OctahedronGeometry(name==='royal'?.045:.032,1),trimMaterial);
    clasp.position.set(0,.045,.13);
    variant.add(clasp);
    const centerGem=makeGem(name==='royal'?.04:.03,shape.accent);
    centerGem.position.set(0,.045,.16);
    variant.add(centerGem);
    if (name === 'royal' || name === 'frost') {
      const lowerGem=makeGem(.025,shape.trim);
      lowerGem.position.set(0,-.22,.12);
      variant.add(lowerGem);
    }
    group.add(variant);
    variants[name] = variant;
    materials[name] = material;
    variant.visible = name === 'frost';
  });
  anchor.add(group);
  outfitRig = { group, variants, materials };
}
function createIceAccessories() {
  const makeCrystal = (size, color=0xc9f7ff) => new THREE.Mesh(
    new THREE.OctahedronGeometry(size, 0),
    new THREE.MeshPhysicalMaterial({ color, metalness:.62, roughness:.16, transmission:.12, thickness:.35, clearcoat:1, clearcoatRoughness:.12 })
  );
  const head = rig.head, neck = rig.neck, chest = rig.chest;
  accessoryRig = {};
  if (head) {
    const crown = new THREE.Group();
    const band = new THREE.Mesh(new THREE.TorusGeometry(.105,.009,8,48), new THREE.MeshStandardMaterial({color:0xbcefff,metalness:.88,roughness:.2}));
    band.rotation.x = Math.PI / 2; band.position.y = .105; crown.add(band);
    const center = makeCrystal(.045,0xe8fbff); center.position.set(0,.16,.012); crown.add(center);
    [-1,1].forEach(side => { const gem=makeCrystal(.027,0x83dcff); gem.position.set(side*.078,.135,.006); crown.add(gem); });
    crown.position.set(0,.025,0); head.add(crown); accessoryRig.crown = crown;

    const earrings = new THREE.Group();
    [-1,1].forEach(side => {
      const loop = new THREE.Mesh(new THREE.TorusGeometry(.022,.004,6,24), new THREE.MeshStandardMaterial({color:0xd9f8ff,metalness:.9,roughness:.18}));
      loop.position.set(side*.105,-.075,.045); earrings.add(loop);
      const drop = makeCrystal(.025,0x91e7ff); drop.position.set(side*.105,-.12,.048); earrings.add(drop);
    });
    head.add(earrings); accessoryRig.earrings = earrings;
  }
  if (neck) {
    const necklace = new THREE.Group();
    const chain = new THREE.Mesh(new THREE.TorusGeometry(.105,.006,6,48), new THREE.MeshStandardMaterial({color:0xdffaff,metalness:.92,roughness:.16}));
    chain.rotation.x = Math.PI/2; chain.position.y = -.055; necklace.add(chain);
    const pendant = makeCrystal(.035,0x8feaff); pendant.position.set(0,-.145,.105); necklace.add(pendant);
    neck.add(necklace); accessoryRig.necklace = necklace;
  }
  if (chest) {
    const wings = new THREE.Group();
    const shape = new THREE.Shape();
    shape.moveTo(0,0); shape.bezierCurveTo(.12,.06,.22,.2,.29,.34);
    shape.bezierCurveTo(.18,.31,.12,.27,.08,.2);
    shape.bezierCurveTo(.04,.13,.015,.07,0,0);
    const geometry = new THREE.ExtrudeGeometry(shape,{depth:.012,bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:.008,bevelThickness:.006});
    [-1,1].forEach(side => {
      const wing = new THREE.Mesh(geometry, new THREE.MeshPhysicalMaterial({color:0x9beaff,metalness:.35,roughness:.22,transparent:true,opacity:.76,side:THREE.DoubleSide,clearcoat:1}));
      wing.scale.x = side; wing.position.set(side*.09,.02,-.13); wing.rotation.y = side*.12; wings.add(wing);
      const tip = makeCrystal(.035,0xdafaff); tip.position.set(side*.29,.35,-.12); wings.add(tip);
    });
    chest.add(wings); accessoryRig.wings = wings;
  }
  Object.values(accessoryRig).forEach(group => { group.visible = false; });
}
function applyAccessory(name) {
  // Keep the existing account-state keys stable; only their 3D presentation changes.
  const attachment = { none:'none', crown:'crown', glasses:'earrings', armor:'necklace', santa:'wings' };
  const accessory = Object.prototype.hasOwnProperty.call(attachment,name) ? name : 'none';
  if (stageCard && stageCard.dataset.accessory !== accessory) stageCard.dataset.accessory = accessory;
  const overlay = document.getElementById('petAccessoryOverlay');
  if (overlay) overlay.textContent = '';
  Object.entries(accessoryRig).forEach(([key, group]) => { group.visible = key === attachment[accessory]; });
}
function createSnowField() {
  const count = 150;
  const positions = new Float32Array(count * 3);
  for (let i=0;i<count;i++) {
    positions[i*3] = (Math.random()-.5)*2.1;
    positions[i*3+1] = Math.random()*2.5;
    positions[i*3+2] = (Math.random()-.5)*1.2;
  }
  snowGeometry = new THREE.BufferGeometry();
  snowGeometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
  const material = new THREE.PointsMaterial({color:0xdaf8ff,size:.018,transparent:true,opacity:.78,depthWrite:false});
  snowPoints = new THREE.Points(snowGeometry,material);
  scene.add(snowPoints);
}
function frame(now) {
  frameId = 0;
  if (!renderer || !vrm || !isStageVisible()) return;
  frameId = requestAnimationFrame(frame);
  const delta = Math.min(.05, Math.max(.001, (now - (lastFrame || now)) / 1000));
  lastFrame = now;
  const t = now / 1000;
  if (!reducedMotion) {
    if (snowGeometry) {
      const positions = snowGeometry.attributes.position;
      for (let i=0;i<positions.count;i++) {
        let y = positions.getY(i) - delta*.12;
        if (y < -.08) { y = 2.45 + Math.random()*.25; positions.setX(i,(Math.random()-.5)*2.1); }
        positions.setY(i,y);
      }
      positions.needsUpdate = true;
    }
    if (!nextIdleAt) nextIdleAt = now + 4200;
    if (!danceName && now >= nextIdleAt && now >= gestureUntil) {
      const idleGestures = ['curious','glance','shy','smile'];
      gestureName = idleGestures[Math.floor(Math.random() * idleGestures.length)];
      gestureStarted = now;
      gestureUntil = now + 900 + Math.random() * 850;
      nextIdleAt = now + 6200 + Math.random() * 5600;
    }
    const activeGesture = now < gestureUntil ? gestureName : 'idle';
    if (danceName && !danceLoop && now >= danceUntil) danceName = '';
    if (moodUntil && now >= moodUntil) { activeMood = 'neutral'; moodUntil = 0; }
    const moodExpressions = ['joy','angry','sorrow','fun','relaxed','surprised'];
    const moodValues = {
      happy:{joy:.78,fun:.18}, sad:{sorrow:.68}, angry:{angry:.55},
      curious:{surprised:.38,fun:.2}, shy:{relaxed:.28,joy:.22},
      love:{joy:.72,fun:.42}, calm:{relaxed:.4}, thinking:{fun:.12}
    }[activeMood] || {};
    moodExpressions.forEach(name => setExpression(name, moodValues[name] || 0));
    const phase = Math.max(0, Math.min(1, (now - gestureStarted) / 420));
    const wave = Math.sin(t * 7.2) * (activeGesture === 'wave' ? .22 : 0);
    const nod = Math.sin(t * 5.4) * (activeGesture === 'nod' ? .13 : 0);
    const head = rig.head, neck = rig.neck, chest = rig.chest;
    if (head) {
      head.rotation.y = rig.headBase.y + Math.sin(t * .34) * .022 + pointer.x * .10;
      head.rotation.x = rig.headBase.x + Math.sin(t * .27) * .012 - pointer.y * .05 - nod;
      const idleTilt = activeGesture === 'curious' ? .105 : activeGesture === 'shy' ? .14 : activeGesture === 'glance' ? -.055 : 0;
      head.rotation.z = rig.headBase.z + Math.sin(t * .22) * .009 + idleTilt;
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
    if (rig.rightLowerArm) rig.rightLowerArm.rotation.z = rig.rightLowerArmBase.z + (activeGesture === 'wave' ? -Math.sin(t * 7.2) * .18 : 0);
    if (activeGesture === 'heart') {
      if (rig.leftUpperArm) rig.leftUpperArm.rotation.z = rig.leftUpperArmBase.z - .48;
      if (rig.rightUpperArm) rig.rightUpperArm.rotation.z = rig.rightUpperArmBase.z + .48;
      if (rig.leftLowerArm) rig.leftLowerArm.rotation.z = rig.leftLowerArmBase.z - .35;
      if (rig.rightLowerArm) rig.rightLowerArm.rotation.z = rig.rightLowerArmBase.z + .35;
    }
    if (activeGesture === 'shy' && rig.chest) rig.chest.rotation.z = rig.chestBase.z + .035;
    ['hips','spine','leftUpperLeg','rightUpperLeg','leftLowerLeg','rightLowerLeg','leftFoot','rightFoot'].forEach(name => {
      const node = rig[name], base = rig[name + 'Base'];
      if (node && base) node.rotation.set(base.x, base.y, base.z);
    });
    if (activeGesture === 'bow' && rig.spine) rig.spine.rotation.x = rig.spineBase.x - .2 * Math.max(0, 1 - (now - gestureStarted) / 650);
    if (danceName) {
      const elapsed = Math.max(0, (now - danceStarted) / 1000);
      const danceStyle = danceName === 'auto' ? ['sixseven','shuffle','wave','step','twirl','pop','ballet','victory'][Math.floor(elapsed / 5) % 8] : danceName;
      const rate = danceStyle === 'ballet' || danceStyle === 'twirl' ? 1.45 : danceStyle === 'shuffle' ? 3.1 : danceStyle === 'step' ? 2.8 : danceStyle === 'sixseven' ? 2.2 : danceStyle === 'pop' ? 2.45 : danceStyle === 'victory' ? 1.9 : 1.7;
      const beat = elapsed * Math.PI * 2 * rate;
      const sway = Math.sin(beat);
      const beatPulse = now < danceBeatUntil ? danceBeatPulse : 0;
      const bounce = Math.min(1, Math.abs(Math.sin(beat * .5)) + beatPulse * .16);
      const fadeIn = Math.min(1, elapsed / .55);
      const fadeOut = danceLoop ? 1 : Math.min(1, Math.max(0, (danceUntil - now) / .7));
      const strength = fadeIn * fadeOut * (1 + Math.min(.18, danceAudioLevel * .18) + beatPulse * .2);
      const pose = (name, x=0, y=0, z=0) => {
        const node = rig[name], base = rig[name + 'Base'];
        if (!node || !base) return;
        node.rotation.x = base.x + x * strength;
        node.rotation.y = base.y + y * strength;
        node.rotation.z = base.z + z * strength;
      };
      if (danceStyle === 'sixseven') {
        const accent = Math.sin(beat * 1.5), switchStep = Math.sin(beat * .5);
        pose('hips', .07 * switchStep, .2 * sway, .11 * sway);
        pose('spine', -.045 + .06 * bounce, .04 * accent, .035 * sway);
        pose('leftUpperArm', -.38 + .22 * accent, 0, -.95 + .2 * sway);
        pose('rightUpperArm', -.18 - .2 * accent, 0, .78 - .28 * sway);
        pose('leftLowerArm', -.22 + .18 * sway, 0, -.32);
        pose('rightLowerArm', -.12 - .2 * accent, 0, .28);
        pose('leftUpperLeg', .28 * switchStep, 0, -.07);
        pose('rightUpperLeg', -.28 * switchStep, 0, .07);
        pose('leftLowerLeg', .3 * bounce + .16 * Math.max(0, switchStep), 0, 0);
        pose('rightLowerLeg', .3 * bounce + .16 * Math.max(0, -switchStep), 0, 0);
        pose('leftFoot', .12 * Math.max(0, switchStep), 0, 0);
        pose('rightFoot', .12 * Math.max(0, -switchStep), 0, 0);
      } else if (danceStyle === 'shuffle') {
        const fast = Math.sin(beat * 1.7), alternate = Math.cos(beat * 1.7);
        pose('hips', .04 * fast, .13 * fast, .06 * fast);
        pose('spine', -.025 + .04 * bounce, .035 * alternate, .025 * fast);
        pose('leftUpperArm', -.32 + .12 * fast, 0, -.82 + .18 * alternate);
        pose('rightUpperArm', -.32 - .12 * fast, 0, .82 - .18 * alternate);
        pose('leftLowerArm', -.28 * alternate, 0, -.2);
        pose('rightLowerArm', .28 * alternate, 0, .2);
        pose('leftUpperLeg', .24 * fast, 0, -.04);
        pose('rightUpperLeg', -.24 * fast, 0, .04);
        pose('leftLowerLeg', .34 * Math.max(0, alternate), 0, 0);
        pose('rightLowerLeg', .34 * Math.max(0, -alternate), 0, 0);
        pose('leftFoot', .16 * fast, 0, -.08 * fast);
        pose('rightFoot', -.16 * fast, 0, .08 * fast);
      } else if (danceStyle === 'wave') {
        const wave = Math.sin(beat * .7);
        pose('hips', .025 * sway, .09 * sway, .035 * sway);
        pose('spine', .08 * wave, .05 * sway, -.04 * wave);
        pose('leftUpperArm', -.2 + .12 * wave, 0, -.9 + .55 * Math.sin(beat * .55));
        pose('rightUpperArm', -.24 - .12 * wave, 0, .72 - .24 * sway);
        pose('leftLowerArm', -.35 * Math.sin(beat * .8), 0, -.2);
        pose('rightLowerArm', .18 * sway, 0, .2);
        pose('leftUpperLeg', .08 * sway, 0, -.04);
        pose('rightUpperLeg', -.08 * sway, 0, .04);
        pose('leftLowerLeg', .12 * bounce, 0, 0);
        pose('rightLowerLeg', .1 * (1 - bounce), 0, 0);
      } else if (danceStyle === 'step') {
        const foot = Math.sin(beat * 1.35), arm = Math.cos(beat * .7);
        pose('hips', .035 * foot, .12 * foot, .055 * foot);
        pose('spine', -.04 + .035 * bounce, 0, .025 * foot);
        pose('leftUpperArm', -.42 + .12 * arm, 0, -.68);
        pose('rightUpperArm', -.42 - .12 * arm, 0, .68);
        pose('leftLowerArm', -.2 * arm, 0, -.18);
        pose('rightLowerArm', .2 * arm, 0, .18);
        pose('leftUpperLeg', .26 * foot, 0, -.05);
        pose('rightUpperLeg', -.26 * foot, 0, .05);
        pose('leftLowerLeg', .28 * Math.max(0, foot), 0, 0);
        pose('rightLowerLeg', .28 * Math.max(0, -foot), 0, 0);
        pose('leftFoot', .12 * Math.max(0, foot), 0, 0);
        pose('rightFoot', .12 * Math.max(0, -foot), 0, 0);
      } else if (danceStyle === 'twirl') {
        pose('hips', .035 * sway, elapsed * .32 % (Math.PI * 2), .045 * sway);
        pose('spine', .025 * sway, .08 * sway, .025 * sway);
        pose('leftUpperArm', -.3 + .08 * sway, 0, -1.05);
        pose('rightUpperArm', -.3 - .08 * sway, 0, 1.05);
        pose('leftLowerArm', -.2, 0, -.25);
        pose('rightLowerArm', -.2, 0, .25);
        pose('leftUpperLeg', .1 * sway, 0, -.06);
        pose('rightUpperLeg', -.1 * sway, 0, .06);
        pose('leftLowerLeg', .16 * bounce, 0, 0);
        pose('rightLowerLeg', .16 * (1 - bounce), 0, 0);
      } else if (danceStyle === 'ballet') {
        pose('hips', .025 * sway, .08 * sway, .045 * sway);
        pose('spine', .035 * sway, 0, -.035 * sway);
        pose('leftUpperArm', -.18 + .12 * sway, 0, -.92 + .12 * sway);
        pose('rightUpperArm', -.18 - .12 * sway, 0, .92 + .12 * sway);
        pose('leftLowerArm', -.16, 0, -.28);
        pose('rightLowerArm', -.16, 0, .28);
        pose('leftUpperLeg', .08 * sway, 0, -.055);
        pose('rightUpperLeg', -.08 * sway, 0, .055);
        pose('leftLowerLeg', .12 + .08 * bounce, 0, 0);
        pose('rightLowerLeg', .08 + .08 * (1 - bounce), 0, 0);
      } else if (danceStyle === 'pop') {
        pose('hips', .045 * sway, .16 * sway, .075 * sway);
        pose('spine', -.035 + .07 * bounce, .04 * sway, .045 * sway);
        pose('leftUpperArm', -.28 + .2 * sway, 0, -.72 + .28 * Math.sin(beat * 2));
        pose('rightUpperArm', -.28 - .2 * sway, 0, .72 - .28 * Math.sin(beat * 2));
        pose('leftLowerArm', -.18 * Math.cos(beat * 2), 0, -.28);
        pose('rightLowerArm', .18 * Math.cos(beat * 2), 0, .28);
        pose('leftUpperLeg', .16 * sway, 0, -.06);
        pose('rightUpperLeg', -.16 * sway, 0, .06);
        pose('leftLowerLeg', .22 * bounce, 0, 0);
        pose('rightLowerLeg', .22 * (1 - bounce), 0, 0);
      } else if (danceStyle === 'victory') {
        pose('hips', .035 * sway, .12 * sway, .04 * sway);
        pose('spine', -.08 * bounce, 0, 0);
        pose('leftUpperArm', -.52, 0, -1.18 + .12 * sway);
        pose('rightUpperArm', -.52, 0, 1.18 - .12 * sway);
        pose('leftLowerArm', -.25 + .18 * sway, 0, -.12);
        pose('rightLowerArm', -.25 - .18 * sway, 0, .12);
        pose('leftUpperLeg', .12 * sway, 0, -.04);
        pose('rightUpperLeg', -.12 * sway, 0, .04);
        pose('leftLowerLeg', .14 * bounce, 0, 0);
        pose('rightLowerLeg', .14 * (1 - bounce), 0, 0);
      } else {
        pose('hips', .025 * sway, .11 * sway, .035 * sway);
        pose('spine', .025 * Math.sin(beat * .5), 0, .025 * sway);
        pose('leftUpperArm', -.22 + .08 * sway, 0, -.62 + .18 * sway);
        pose('rightUpperArm', -.22 - .08 * sway, 0, .62 - .18 * sway);
        pose('leftLowerArm', -.12 * sway, 0, -.18);
        pose('rightLowerArm', .12 * sway, 0, .18);
        pose('leftUpperLeg', .055 * sway, 0, -.025);
        pose('rightUpperLeg', -.055 * sway, 0, .025);
        pose('leftLowerLeg', .07 * bounce, 0, 0);
        pose('rightLowerLeg', .07 * (1 - bounce), 0, 0);
      }
      if (rig.head) rig.head.rotation.z += Math.sin(beat * .5) * .025 * strength;
      if (rig.chest) rig.chest.rotation.z += sway * .045 * strength;
    }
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
  if (snowPoints && scene) scene.remove(snowPoints);
  if (snowGeometry) snowGeometry.dispose();
  if (snowPoints && snowPoints.material) snowPoints.material.dispose();
  snowPoints = null; snowGeometry = null; accessoryRig = {}; outfitRig = null;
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
  status('3D-МОДЕЛЬ НЕДОСТУПНА', 'Хикари показывает портрет. Можно повторить загрузку 3D-модели.', true);
  window.HikariVRM = {
    setMood() { return 'neutral'; },
    setDanceAudio() { return 0; },
    perform() {},
    react() { return false; },
    getMood() { return 'neutral'; },
    playDance() { return false; },
    stopDance() { return false; },
    speak() {},
    stopSpeaking() {},
    setOutfit(name) { if (stageCard && name) stageCard.dataset.skin = name; },
    setAccessory(name) { if (stageCard && typeof name === 'string') stageCard.dataset.accessory = name; },
    resetView() {},
    dispose() {}
  };
  loaded = true;
  window.dispatchEvent(new CustomEvent('hikari-vrm-ready'));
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
    scene.background = new THREE.Color(0x091827);
    camera = new THREE.PerspectiveCamera(29, 1, .1, 40);
    renderer = new THREE.WebGLRenderer({ canvas, alpha: false, antialias: true, powerPreference: 'low-power' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    scene.add(new THREE.HemisphereLight(0xe7f8ff, 0x24384a, 1.85));
    const key = new THREE.DirectionalLight(0xe8f7ff, 2.35); key.position.set(-2.4, 4.2, 3.4); scene.add(key);
    const fill = new THREE.DirectionalLight(0x75dfff, 1.05); fill.position.set(2.8, 2.2, -2); scene.add(fill);
    const rim = new THREE.PointLight(0x79eaff, 15, 8); rim.position.set(.4, 2.4, -1.8); scene.add(rim);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(1.05, 64), new THREE.MeshBasicMaterial({ color:0x183a50, transparent:true, opacity:.62 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -.018; scene.add(floor);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(.82, .009, 8, 96), new THREE.MeshBasicMaterial({ color:0x8cecff, transparent:true, opacity:.82 }));
    halo.rotation.x = Math.PI / 2; halo.position.y = -.006; scene.add(halo);
    createSnowField();
    const loader = new GLTFLoader();
    loader.register(parser => new VRMLoaderPlugin(parser));
    let gltf;
    try {
      gltf = await loadGltf(loader, modelUrl);
    } catch (modelError) {
      if (modelObjectUrl) { URL.revokeObjectURL(modelObjectUrl); modelObjectUrl = null; }
      loadedCustomModel = false;
      if (customBlob) {
        console.warn('[Hikari VRM] Saved custom model failed; retrying with the packaged Ice Goddess model', modelError);
        try { await clearCustomModel(); } catch (_) {}
        disposeRenderer();
        booting = false;
        await boot();
        return;
      }
      console.warn('[Hikari VRM] Packaged Ice Goddess model failed; restoring the classic portrait fallback', modelError);
      showClassicHikari();
      return;
    }
    if (modelObjectUrl) { URL.revokeObjectURL(modelObjectUrl); modelObjectUrl = null; }
    vrm = gltf.userData.vrm;
    if (!vrm) throw new Error('В файле не найдена VRM-модель.');
    const bone = name => vrm.humanoid && vrm.humanoid.getNormalizedBoneNode(name);
    rig = { hips:bone('hips'), spine:bone('spine'), head:bone('head'), neck:bone('neck'), chest:bone('chest'), upperChest:bone('upperChest'), leftUpperArm:bone('leftUpperArm'), rightUpperArm:bone('rightUpperArm'), leftLowerArm:bone('leftLowerArm'), rightLowerArm:bone('rightLowerArm'), leftUpperLeg:bone('leftUpperLeg'), rightUpperLeg:bone('rightUpperLeg'), leftLowerLeg:bone('leftLowerLeg'), rightLowerLeg:bone('rightLowerLeg'), leftFoot:bone('leftFoot'), rightFoot:bone('rightFoot') };
    Object.keys(rig).forEach(name => { const node=rig[name]; rig[name+'Base']=node ? {x:node.rotation.x,y:node.rotation.y,z:node.rotation.z} : {x:0,y:0,z:0}; });
    // Skeletons are already usable after VRM parsing; combineSkeletons is not part of this VRMUtils build.
    // Keep optional optimizations version-safe so a missing helper never prevents model loading.
    if (typeof VRMUtils.removeUnnecessaryVertices === 'function') VRMUtils.removeUnnecessaryVertices(vrm.scene);
    if (typeof VRMUtils.combineMorphs === 'function') VRMUtils.combineMorphs(vrm);
    if (typeof VRMUtils.rotateVRM0 === 'function') VRMUtils.rotateVRM0(vrm);
    baseYaw = vrm.scene.rotation.y;
    vrm.scene.traverse(object => { object.frustumCulled = false; });
    scene.add(vrm.scene);
    createIceAccessories();
    if (!loadedCustomModel) createIceWardrobe();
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
      setMood(mood, duration=3200) {
        const allowed = ['neutral','happy','sad','angry','curious','shy','love','calm','thinking'];
        activeMood = allowed.includes(mood) ? mood : 'neutral';
        moodUntil = activeMood === 'neutral' ? 0 : performance.now() + clamp(Number(duration) || 3200, 500, 12000);
        if (activeMood === 'neutral') ['joy','angry','sorrow','fun','relaxed','surprised'].forEach(k => setExpression(k, 0));
        return activeMood;
      },
      perform(action='happy') {
        if (action === 'dance') return this.playDance('aurora');
        const map={feed:'happy',play:'cheer',sing:'happy',trick:'wave',patrol:'nod',gift:'happy',greet:'wave',happy:'happy',bow:'bow',curious:'curious',shy:'shy',smile:'smile',heart:'heart',thinking:'glance',laugh:'cheer'};
        gestureName=map[action]||'nod'; gestureStarted=performance.now(); gestureUntil=gestureStarted+(gestureName==='wave'?2600:gestureName==='bow'?1500:1900);
        const mood = ({curious:'curious',shy:'shy',heart:'love',thinking:'thinking',patrol:'calm',laugh:'happy'})[action] || 'happy';
        this.setMood(mood, 3600);
        return gestureName;
      },
      react(action='smile') { return this.perform(action); },
      getMood() { return activeMood; },
      setDanceAudio(level=0,beat=0) {
        danceAudioLevel=clamp(Number(level)||0,0,1);
        const pulse=clamp(Number(beat)||0,0,1);
        if(pulse){danceBeatPulse=pulse;danceBeatUntil=performance.now()+240;}
        else if(performance.now()>=danceBeatUntil)danceBeatPulse=0;
        return danceAudioLevel;
      },
      playDance(style='aurora', duration=40000) {
        const allowed = ['auto','sixseven','shuffle','wave','step','twirl','aurora','ballet','pop','victory'];
        if (!loaded || !vrm || reducedMotion || !allowed.includes(style)) return false;
        danceName=style;
        danceAudioLevel=0;danceBeatPulse=0;danceBeatUntil=0;
        danceStarted=performance.now();
        danceUntil=danceStarted+clamp(Number(duration)||40000,5000,45000);
        danceLoop=false;
        gestureName='idle';
        gestureUntil=0;
        this.setMood('happy');
        return true;
      },
      stopDance() { danceName=''; danceUntil=0; danceLoop=false; danceAudioLevel=0; danceBeatPulse=0; danceBeatUntil=0; gestureName='idle'; gestureUntil=0; return true; },
      speak(ms=1800) { speakingUntil = performance.now() + clamp(Number(ms) || 1800, 250, 12000); },
      stopSpeaking() { speakingUntil = 0; clearMouth(); },
      setOutfit(name) { applySkin(name); },
      setAccessory(name) { applyAccessory(name); },
      resetView() { modelYaw = 0; pointer.x = 0; pointer.y = 0; },
      dispose() { disposeRenderer(); }
    };
    window.dispatchEvent(new CustomEvent('hikari-vrm-ready'));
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
    document.querySelectorAll('[data-hikari-dance="auto"]').forEach(button => button.addEventListener('click', () => {
      const started = window.HikariVRM?.playDance('auto', 40000);
      const state = document.getElementById('hikariDanceStatus');
      if (state) state.textContent = started ? 'Хикари танцует 40 секунд: Six Seven, Shuffle, Wave, Footwork и ещё четыре связки.' : 'Танец сейчас недоступен. Дождись загрузки 3D-модели.';
    }));
    document.querySelectorAll('[data-hikari-dance-stop]').forEach(button => button.addEventListener('click', () => {
      window.HikariVRM?.stopDance();
      const state = document.getElementById('hikariDanceStatus');
      if (state) state.textContent = 'Танец остановлен.';
    }));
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
