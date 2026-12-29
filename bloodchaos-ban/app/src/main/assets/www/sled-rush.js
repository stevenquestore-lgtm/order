import * as THREE from 'three';

(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const overlay = $('bcSledRushOverlay');
  const launch = $('bcSledRushLaunch');
  if (!overlay || !launch) return;
  const viewport = $('bcSledRushViewport');
  const status = $('bcSledRushStatus');
  const scoreNode = $('bcSledRushScore');
  const coinsNode = $('bcSledRushCoins');
  const speedNode = $('bcSledRushSpeed');
  const endPanel = $('bcSledRushEnd');
  const endTitle = $('bcSledRushEndTitle');
  const endCopy = $('bcSledRushEndCopy');
  const endAction = $('bcSledRushEndAction');
  const exit = $('bcSledRushExit');
  let game = null;
  let launchToken = 0;

  const showEnd = (title, copy, actionText) => {
    endTitle.textContent = title;
    endCopy.textContent = copy;
    endAction.textContent = actionText;
    endPanel.classList.remove('hidden');
  };
  const hideEnd = () => endPanel.classList.add('hidden');

  async function launchGame() {
    if (game) return;
    const token = ++launchToken;
    overlay.classList.remove('hidden');
    hideEnd();
    status.textContent = 'ГОТОВИМ СПУСК…';
    try {
      game = new SledRush();
      game.start();
      status.textContent = 'ГОСТЕВОЙ РЕЖИМ · ЗАПУСК СЕССИИ…';
    } catch (error) {
      status.textContent = '3D-ГРАФИКА НЕ ЗАПУСТИЛАСЬ';
      showEnd('НЕ УДАЛОСЬ ЗАПУСТИТЬ', 'На этом устройстве WebGL недоступен или браузер не смог выделить видеопамять. Закрой другие тяжёлые приложения и попробуй снова.', 'ЗАКРЫТЬ');
      return;
    }
    let result = null;
    try { result = await window.BloodChaosArcadeBridge?.start?.('sled'); } catch (_) {}
    if (token !== launchToken || !game) {
      if (result?.sessionId) void window.BloodChaosArcadeBridge?.abandon?.('sled');
      return;
    }
    game.setSession(!!result?.sessionId);
    status.textContent = result?.sessionId ? 'BCOIN · СЕССИЯ ПОДТВЕРЖДЕНА' : 'ГОСТЕВОЙ РЕЖИМ · БЕЗ НАГРАДЫ';
  }

  async function closeGame() {
    launchToken++;
    if (game) {
      const current = game;
      game = null;
      await current.dispose();
    }
    overlay.classList.add('hidden');
    hideEnd();
  }

  launch.addEventListener('click', launchGame);
  exit.addEventListener('click', closeGame);
  endAction.addEventListener('click', () => {
    if (!game) { void closeGame(); return; }
    if (game.completed || game.failedToStart) { void closeGame(); return; }
    game.retry();
  });

  class SledRush {
    constructor() {
      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(0x9fc6e5);
      this.scene.fog = new THREE.Fog(0xa8cce5, 38, 190);
      this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 260);
      this.camera.position.set(0, 5.2, 10.5);
      this.camera.lookAt(0, 1.1, -14);
      this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.45));
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.renderer.setClearColor(0xa8cce5, 1);
      viewport.appendChild(this.renderer.domElement);
      this.clock = new THREE.Clock();
      this.running = false;
      this.paused = false;
      this.over = false;
      this.completed = false;
      this.failedToStart = false;
      this.session = false;
      this.startedAt = Date.now();
      this.distance = 0;
      this.coins = 0;
      this.score = 0;
      this.speed = 22;
      this.baseSpeed = 22;
      this.lane = 1;
      this.targetX = 0;
      this.playerY = 0;
      this.jumpVelocity = 0;
      this.boostLeft = 0;
      this.boostCooldown = 0;
      this.elapsed = 0;
      this.lastFrame = 0;
      this.raf = 0;
      this.chunks = [];
      this.hazards = [];
      this.pickups = [];
      this.npcs = [];
      this.snow = null;
      this.touchStart = null;
      this.materials = {};
      this.geometries = {};
      this.makeMaterials();
      this.makeLights();
      this.makeCity();
      this.makePlayer();
      this.makeSnow();
      this.bindControls();
      this.initAudio();
      this.resize = this.resize.bind(this);
      this.frame = this.frame.bind(this);
      this.onVisibility = this.onVisibility.bind(this);
      window.addEventListener('resize', this.resize);
      document.addEventListener('visibilitychange', this.onVisibility);
      this.resize();
    }

    makeSurfaceTexture(base, accent, repeatX, repeatY, density = 4200, tireMarks = false) {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 256;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, 256, 256);
      for (let i = 0; i < density; i++) {
        const size = Math.random() > 0.94 ? 2 : 1;
        ctx.globalAlpha = 0.04 + Math.random() * 0.2;
        ctx.fillStyle = Math.random() > 0.5 ? accent : '#ffffff';
        ctx.fillRect(Math.random() * 256, Math.random() * 256, size, size);
      }
      if (tireMarks) {
        ctx.globalAlpha = 0.18;
        ctx.strokeStyle = '#172b3b';
        ctx.lineWidth = 5;
        for (const x of [72, 184]) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x + 5, 256);
          ctx.stroke();
        }
        ctx.globalAlpha = 0.1;
        ctx.strokeStyle = '#c9d9e7';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(12, 0);
        ctx.lineTo(22, 256);
        ctx.moveTo(235, 0);
        ctx.lineTo(224, 256);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      const texture = new THREE.CanvasTexture(canvas);
      texture.wrapS = THREE.RepeatWrapping;
      texture.wrapT = THREE.RepeatWrapping;
      texture.repeat.set(repeatX, repeatY);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
      return texture;
    }

    makeMaterials() {
      const mat = (color, roughness = 0.85, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
      const snowTexture = this.makeSurfaceTexture('#eaf5ff', '#a9c5d9', 18, 180, 5200);
      const roadTexture = this.makeSurfaceTexture('#394b60', '#8ca0b2', 1.5, 10, 6200, true);
      this.materials.snow = new THREE.MeshStandardMaterial({ color: 0xffffff, map: snowTexture || undefined, roughness: 0.96 });
      this.materials.snowShadow = new THREE.MeshStandardMaterial({ color: 0xc5d9e8, map: snowTexture || undefined, roughness: 0.98 });
      this.materials.road = new THREE.MeshStandardMaterial({ color: 0xffffff, map: roadTexture || undefined, roughness: 0.95 });
      this.materials.roadEdge = mat(0x8298aa);
      this.materials.ice = mat(0x9bd5ed, 0.25, 0.18);
      this.materials.building = [mat(0x9aa9b8), mat(0xb9a58f), mat(0x788da3), mat(0xd0c8b7), mat(0x8a98a6)];
      this.materials.window = new THREE.MeshStandardMaterial({ color: 0xffe6a8, emissive: 0x7d5725, emissiveIntensity: 0.32, roughness: 0.35 });
      this.materials.darkWindow = mat(0x334b62, 0.32, 0.1);
      this.materials.metal = mat(0x526779, 0.38, 0.7);
      this.materials.red = mat(0xc83e46, 0.52, 0.1);
      this.materials.blue = mat(0x246ca6, 0.48, 0.12);
      this.materials.gold = new THREE.MeshStandardMaterial({ color: 0xffd36b, emissive: 0x8e5a10, emissiveIntensity: 0.55, metalness: 0.72, roughness: 0.25 });
      this.materials.rubber = mat(0x1d2630, 0.95);
      this.materials.barrier = mat(0xe8a04a, 0.62);
      this.materials.white = mat(0xf4f8fc, 0.55);
      this.materials.tree = mat(0x2d675d);
      this.materials.treeLight = mat(0x5c9b8b);
      this.materials.skin = mat(0xd5a47f);
      this.materials.jacket = mat(0x174c83, 0.62);
      this.materials.helmet = mat(0xd93e45, 0.38, 0.18);
    }

    makeLights() {
      const hemi = new THREE.HemisphereLight(0xe8f5ff, 0x617487, 2.0);
      this.scene.add(hemi);
      const sun = new THREE.DirectionalLight(0xfff0d7, 2.4);
      sun.position.set(-24, 35, 18);
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.left = -34;
      sun.shadow.camera.right = 34;
      sun.shadow.camera.top = 38;
      sun.shadow.camera.bottom = -38;
      sun.shadow.bias = -0.00035;
      this.scene.add(sun);
      const fill = new THREE.DirectionalLight(0x8bc9ef, 0.7);
      fill.position.set(18, 12, -30);
      this.scene.add(fill);
    }

    box(w, h, d, material, x = 0, y = 0, z = 0, parent = this.scene) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      mesh.position.set(x, y, z);
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      parent.add(mesh);
      return mesh;
    }

    makeBuilding(parent, side, z, seed) {
      const width = 7 + (seed % 4) * 1.1;
      const height = 17 + (seed % 6) * 3.2;
      const depth = 14 + (seed % 3) * 4;
      const x = side * (11.4 + (seed % 3) * 1.4);
      const shell = new THREE.Group();
      shell.position.set(x, height / 2 - 0.2 + z * 0.035, z);
      parent.add(shell);
      const body = this.box(width, height, depth, this.materials.building[seed % this.materials.building.length], 0, 0, 0, shell);
      body.castShadow = true;
      this.box(width + 0.35, 0.55, depth + 0.35, this.materials.snow, 0, height / 2 + 0.18, 0, shell);
      const facadeX = side < 0 ? width / 2 + 0.025 : -width / 2 - 0.025;
      const floors = Math.floor(height / 3.1);
      const windows = new THREE.InstancedMesh(new THREE.BoxGeometry(0.08, 1.15, 1.45), this.materials.darkWindow, floors * 2);
      const windowTransform = new THREE.Object3D();
      let windowIndex = 0;
      for (let floor = 0; floor < floors; floor++) {
        for (let col = 0; col < 2; col++) {
          const wy = -height / 2 + 2.2 + floor * 3.0;
          const wz = (col - 0.5) * (depth * 0.34);
          windowTransform.position.set(facadeX, wy, wz);
          windowTransform.updateMatrix();
          windows.setMatrixAt(windowIndex, windowTransform.matrix);
          windows.setColorAt(windowIndex, new THREE.Color((floor + col + seed) % 4 === 0 ? 0xffd99b : 0x344d66));
          windowIndex++;
        }
      }
      windows.castShadow = false;
      windows.receiveShadow = false;
      shell.add(windows);
      this.box(width * 0.42, 1.2, 0.18, this.materials.roadEdge, 0, -height / 2 + 0.7, side < 0 ? depth / 2 + 0.1 : -depth / 2 - 0.1, shell);
      return shell;
    }

    makeLamp(parent, x, z) {
      const g = new THREE.Group();
      g.position.set(x, z * 0.035, z);
      parent.add(g);
      this.box(0.16, 5.2, 0.16, this.materials.metal, 0, 2.6, 0, g);
      const arm = this.box(1.25, 0.14, 0.14, this.materials.metal, x < 0 ? 0.55 : -0.55, 5.12, 0, g);
      arm.castShadow = false;
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), this.materials.window);
      lamp.position.set(x < 0 ? 1.05 : -1.05, 5.02, 0);
      g.add(lamp);
    }

    makeTree(parent, x, z, scale = 1) {
      const tree = new THREE.Group();
      tree.position.set(x, z * 0.035, z);
      tree.scale.setScalar(scale);
      parent.add(tree);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 1.25, 7), this.materials.metal);
      trunk.position.y = 0.62;
      tree.add(trunk);
      for (let i = 0; i < 3; i++) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(1.05 - i * 0.19, 2.05 - i * 0.24, 8), i === 0 ? this.materials.tree : this.materials.treeLight);
        cone.position.y = 1.6 + i * 0.82;
        cone.castShadow = true;
        tree.add(cone);
      }
      const snowCap = new THREE.Mesh(new THREE.ConeGeometry(0.78, 0.8, 8), this.materials.snow);
      snowCap.position.y = 3.75;
      tree.add(snowCap);
    }

    makeCity() {
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(260, 10000), this.materials.snow);
      ground.rotation.x = -Math.PI / 2 - 0.035;
      ground.position.set(0, -175.42, -5000);
      ground.receiveShadow = true;
      this.scene.add(ground);
      for (let i = 0; i < 7; i++) {
        const chunk = new THREE.Group();
        chunk.position.z = -i * 48;
        chunk.position.y = chunk.position.z * 0.035;
        this.scene.add(chunk);
        const roadway = this.box(14.8, 0.42, 49, this.materials.road, 0, -0.81, -22, chunk);
        roadway.rotation.x = -0.035;
        roadway.receiveShadow = true;
        const leftWalk = this.box(1.3, 0.3, 49, this.materials.roadEdge, -8.0, -0.85, -22, chunk);
        const rightWalk = this.box(1.3, 0.3, 49, this.materials.roadEdge, 8.0, -0.85, -22, chunk);
        leftWalk.rotation.x = -0.035;
        rightWalk.rotation.x = -0.035;
        leftWalk.receiveShadow = true;
        rightWalk.receiveShadow = true;
        for (const x of [-2.25, 2.25]) {
          const line = this.box(0.055, 0.015, 3.8, this.materials.white, x, -0.62, -22, chunk);
          line.rotation.x = -0.035;
          line.castShadow = false;
          line.receiveShadow = false;
        }
        this.makeBuilding(chunk, -1, -20, i + 2);
        this.makeBuilding(chunk, 1, -22, i + 5);
        this.makeLamp(chunk, -7.3, -9);
        this.makeLamp(chunk, 7.3, -35);
        if (i % 2 === 0) {
          this.makeTree(chunk, -9.2, -37, 0.9);
          this.makeTree(chunk, 9.2, -7, 0.85);
        }
        this.chunks.push(chunk);
      }
      const far = new THREE.Group();
      for (let i = 0; i < 18; i++) {
        const h = 16 + (i % 6) * 5;
        this.box(8, h, 9, this.materials.building[i % this.materials.building.length], (i - 9) * 10, h / 2 - 1 + (-170 - (i % 3) * 16) * 0.035, -170 - (i % 3) * 16, far);
      }
      this.scene.add(far);
    }

    makePlayer() {
      this.player = new THREE.Group();
      this.player.position.set(0, 0.08, 2.2);
      this.scene.add(this.player);
      const sled = new THREE.Group();
      this.player.add(sled);
      this.sled = sled;
      this.box(1.28, 0.16, 2.25, this.materials.red, 0, 0.18, 0, sled);
      this.box(1.08, 0.08, 1.65, this.materials.ice, 0, 0.29, -0.12, sled);
      for (const x of [-0.48, 0.48]) {
        const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.45, 8), this.materials.metal);
        rail.rotation.x = Math.PI / 2;
        rail.position.set(x, 0.08, 0);
        rail.castShadow = true;
        sled.add(rail);
        const tip = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.045, 6, 12, Math.PI), this.materials.metal);
        tip.rotation.set(Math.PI / 2, 0, Math.PI);
        tip.position.set(x, 0.12, -1.05);
        sled.add(tip);
      }
      const rider = new THREE.Group();
      rider.position.set(0, 0.35, 0.05);
      sled.add(rider);
      this.rider = rider;
      const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.65, 4, 8), this.materials.jacket);
      torso.rotation.x = -0.68;
      torso.position.set(0, 0.8, -0.18);
      torso.castShadow = true;
      rider.add(torso);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.29, 16, 12), this.materials.skin);
      head.position.set(0, 1.42, -0.42);
      head.castShadow = true;
      rider.add(head);
      const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.57), this.materials.helmet);
      helmet.position.set(0, 1.52, -0.43);
      helmet.castShadow = true;
      rider.add(helmet);
      const visor = this.box(0.48, 0.08, 0.16, this.materials.darkWindow, 0, 1.47, -0.69, rider);
      visor.castShadow = false;
      for (const side of [-1, 1]) {
        const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.48, 3, 6), this.materials.jacket);
        arm.position.set(side * 0.42, 0.86, -0.18);
        arm.rotation.z = side * -0.62;
        arm.rotation.x = -0.75;
        arm.castShadow = true;
        rider.add(arm);
      }
      this.player.traverse(object => { if (object.isMesh) object.castShadow = true; });
    }

    makeSnow() {
      const count = 420;
      const positions = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        positions[i * 3] = (Math.random() - 0.5) * 32;
        positions[i * 3 + 1] = Math.random() * 18 + 1;
        positions[i * 3 + 2] = -Math.random() * 160 + 15;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const points = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xf6fbff, size: 0.075, transparent: true, opacity: 0.82, sizeAttenuation: true }));
      this.scene.add(points);
      this.snow = points;
    }

    makeCar(parent, color) {
      const car = new THREE.Group();
      parent.add(car);
      this.box(1.65, 0.78, 3.0, color, 0, 0.63, 0, car);
      this.box(1.38, 0.64, 1.45, this.materials.darkWindow, 0, 1.25, -0.12, car);
      this.box(1.68, 0.12, 2.6, this.materials.snow, 0, 1.06, 0, car);
      for (const x of [-0.88, 0.88]) {
        for (const z of [-0.9, 0.9]) {
          const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.18, 12), this.materials.rubber);
          wheel.rotation.z = Math.PI / 2;
          wheel.position.set(x, 0.36, z);
          car.add(wheel);
        }
      }
      return car;
    }

    makeHazard(kind, lane, z) {
      const group = new THREE.Group();
      group.position.set((lane - 1) * 2.5, z * 0.035, z);
      group.userData.kind = kind;
      if (kind === 'car') {
        this.makeCar(group, lane === 0 ? this.materials.blue : this.materials.red);
      } else if (kind === 'barrier') {
        this.box(2.15, 0.65, 0.42, this.materials.barrier, 0, 0.48, 0, group);
        this.box(2.28, 0.14, 0.5, this.materials.white, 0, 0.7, 0, group);
        for (let i = -1; i <= 1; i++) {
          const stripe = this.box(0.22, 0.7, 0.03, this.materials.white, i * 0.68, 0.48, 0.24, group);
          stripe.rotation.z = -0.38;
        }
      } else {
        const mound = new THREE.Mesh(new THREE.IcosahedronGeometry(0.95, 1), this.materials.snowShadow);
        mound.position.y = 0.48;
        mound.scale.set(1.35, 0.68, 0.9);
        mound.castShadow = true;
        group.add(mound);
      }
      return group;
    }

    makeNpc(lane, z, variant) {
      const rider = new THREE.Group();
      rider.position.set((lane - 1) * 2.5, 0.1 + z * 0.035, z);
      rider.userData.phase = variant * 1.7;
      const boardMaterial = variant % 2 ? this.materials.blue : this.materials.red;
      this.box(0.95, 0.13, 1.85, boardMaterial, 0, 0.18, 0, rider);
      for (const x of [-0.36, 0.36]) {
        const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.95, 6), this.materials.metal);
        rail.rotation.x = Math.PI / 2;
        rail.position.set(x, 0.08, 0);
        rider.add(rail);
      }
      const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.25, 0.5, 3, 7), variant % 2 ? this.materials.jacket : this.materials.red);
      torso.position.set(0, 0.75, -0.12);
      torso.rotation.x = -0.72;
      rider.add(torso);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), this.materials.skin);
      head.position.set(0, 1.23, -0.34);
      rider.add(head);
      const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.27, 12, 9), variant % 2 ? this.materials.helmet : this.materials.gold);
      helmet.position.set(0, 1.31, -0.35);
      rider.add(helmet);
      rider.traverse(object => { if (object.isMesh) object.castShadow = true; });
      this.scene.add(rider);
      this.npcs.push(rider);
    }

    makeCoin(lane, z) {
      const group = new THREE.Group();
      group.position.set((lane - 1) * 2.5, 1.15 + z * 0.035, z);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.105, 10, 20), this.materials.gold);
      ring.rotation.y = Math.PI / 2;
      ring.castShadow = true;
      group.add(ring);
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), this.materials.gold);
      group.add(core);
      this.scene.add(group);
      this.pickups.push(group);
    }

    seedTraffic() {
      for (let i = 0; i < 18; i++) {
        const lane = Math.floor(Math.random() * 3);
        const kind = Math.random() < 0.38 ? 'car' : (Math.random() < 0.5 ? 'barrier' : 'snowbank');
        const hazard = this.makeHazard(kind, lane, -24 - i * 12 - Math.random() * 7);
        this.scene.add(hazard);
        this.hazards.push(hazard);
      }
      for (let i = 0; i < 42; i++) {
        const lane = Math.floor(Math.random() * 3);
        this.makeCoin(lane, -18 - i * 5.2);
      }
    }

    bindControls() {
      const move = direction => this.changeLane(direction);
      const jump = () => this.jump();
      const boost = () => this.boost();
      const left = $('bcSledRushLeft'), right = $('bcSledRushRight'), up = $('bcSledRushJump'), turbo = $('bcSledRushBoost'), mute = $('bcSledRushMute');
      this.controlHandlers = [];
      const bindControl = (element, action) => {
        if (!element) return;
        const handler = event => { event.preventDefault(); action(); };
        element.addEventListener('pointerdown', handler);
        this.controlHandlers.push([element, handler]);
      };
      bindControl(left, () => move(-1));
      bindControl(right, () => move(1));
      bindControl(up, jump);
      bindControl(turbo, boost);
      bindControl(mute, () => this.toggleMute());
      this.pointerDown = e => { this.touchStart = { x: e.clientX, y: e.clientY }; };
      this.pointerUp = e => {
        if (!this.touchStart) return;
        const dx = e.clientX - this.touchStart.x;
        const dy = e.clientY - this.touchStart.y;
        this.touchStart = null;
        if (Math.abs(dx) > 24 && Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 1 : -1);
        else if (dy < -25) jump();
        else if (dy > 34) boost();
      };
      this.keyDown = e => {
        if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') { e.preventDefault(); move(-1); }
        if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') { e.preventDefault(); move(1); }
        if (e.key === 'ArrowUp' || e.key === ' ' || e.key.toLowerCase() === 'w') { e.preventDefault(); jump(); }
        if (e.key === 'Shift') { e.preventDefault(); boost(); }
        if (e.key === 'Escape') { e.preventDefault(); void closeGame(); }
      };
      this.renderer.domElement.addEventListener('pointerdown', this.pointerDown);
      this.renderer.domElement.addEventListener('pointerup', this.pointerUp);
      this.renderer.domElement.addEventListener('pointercancel', this.pointerUp);
      window.addEventListener('keydown', this.keyDown);
    }

    initAudio() {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      try {
        this.audioCtx = new AudioContextClass();
        this.masterGain = this.audioCtx.createGain();
        this.masterGain.gain.value = 0.28;
        this.masterGain.connect(this.audioCtx.destination);
        const length = Math.floor(this.audioCtx.sampleRate * 2);
        const buffer = this.audioCtx.createBuffer(1, length, this.audioCtx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * 0.55;
        const noise = this.audioCtx.createBufferSource();
        noise.buffer = buffer;
        noise.loop = true;
        this.windFilter = this.audioCtx.createBiquadFilter();
        this.windFilter.type = 'lowpass';
        this.windFilter.frequency.value = 900;
        this.windGain = this.audioCtx.createGain();
        this.windGain.gain.value = 0.035;
        noise.connect(this.windFilter);
        this.windFilter.connect(this.windGain);
        this.windGain.connect(this.masterGain);
        noise.start();
        this.windSource = noise;
        this.audioCtx.resume().catch(() => {});
      } catch (_) {
        this.audioCtx = null;
      }
    }

    playTone(startFrequency, endFrequency, duration, volume = 0.16, type = 'sine') {
      if (!this.audioCtx || !this.masterGain || this.muted) return;
      try {
        const now = this.audioCtx.currentTime;
        const oscillator = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        oscillator.type = type;
        oscillator.frequency.setValueAtTime(startFrequency, now);
        oscillator.frequency.exponentialRampToValueAtTime(Math.max(30, endFrequency), now + duration);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(volume, now + 0.018);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
        oscillator.connect(gain);
        gain.connect(this.masterGain);
        oscillator.start(now);
        oscillator.stop(now + duration + 0.025);
      } catch (_) {}
    }

    playNoise(duration = 0.22, volume = 0.18) {
      if (!this.audioCtx || !this.masterGain || this.muted) return;
      try {
        const now = this.audioCtx.currentTime;
        const length = Math.max(1, Math.floor(this.audioCtx.sampleRate * duration));
        const buffer = this.audioCtx.createBuffer(1, length, this.audioCtx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
        const source = this.audioCtx.createBufferSource();
        const filter = this.audioCtx.createBiquadFilter();
        const gain = this.audioCtx.createGain();
        source.buffer = buffer;
        filter.type = 'lowpass';
        filter.frequency.value = 1100;
        gain.gain.setValueAtTime(volume, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
        source.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);
        source.start(now);
      } catch (_) {}
    }

    toggleMute() {
      this.muted = !this.muted;
      if (this.masterGain && this.audioCtx) this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.28, this.audioCtx.currentTime, 0.035);
      const button = $('bcSledRushMute');
      if (button) {
        button.textContent = this.muted ? '♫̸' : '♫';
        button.setAttribute('aria-label', this.muted ? 'Включить звук' : 'Выключить звук');
      }
    }

    setSession(value) { this.session = value; this.startedAt = Date.now(); }

    changeLane(direction) {
      if (this.over || this.paused) return;
      this.lane = Math.max(0, Math.min(2, this.lane + direction));
      this.targetX = (this.lane - 1) * 2.5;
    }

    jump() {
      if (this.over || this.paused || this.playerY > 0.04) return;
      this.jumpVelocity = 9.2;
      this.playTone(430, 760, 0.18, 0.12, 'triangle');
    }

    boost() {
      if (this.over || this.paused || this.boostCooldown > 0) return;
      this.boostLeft = 2.7;
      this.boostCooldown = 11;
      this.playNoise(0.55, 0.12);
      this.playTone(180, 520, 0.42, 0.12, 'sawtooth');
      status.textContent = 'ТУРБО · МАКСИМАЛЬНЫЙ РАЗГОН!';
    }

    resize() {
      if (!this.renderer) return;
      const w = Math.max(1, viewport.clientWidth);
      const h = Math.max(1, viewport.clientHeight);
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }

    onVisibility() {
      if (document.hidden) {
        this.paused = true;
        if (this.raf) cancelAnimationFrame(this.raf);
        this.raf = 0;
      } else if (!this.over && this.running) {
        this.paused = false;
        this.lastFrame = performance.now();
        this.raf = requestAnimationFrame(this.frame);
      }
    }

    start() {
      this.running = true;
      this.seedTraffic();
      this.makeNpc(0, -42, 0);
      this.makeNpc(2, -78, 1);
      this.makeNpc(1, -122, 2);
      this.lastFrame = performance.now();
      this.raf = requestAnimationFrame(this.frame);
    }

    update(dt) {
      this.elapsed += dt;
      this.distance += this.speed * dt;
      this.speed = Math.min(42, this.baseSpeed + this.distance * 0.012 + (this.boostLeft > 0 ? 12 : 0));
      if (this.windFilter && this.audioCtx) this.windFilter.frequency.value = 650 + this.speed * 45;
      if (this.boostLeft > 0) this.boostLeft = Math.max(0, this.boostLeft - dt);
      if (this.boostCooldown > 0) this.boostCooldown = Math.max(0, this.boostCooldown - dt);
      this.targetX = (this.lane - 1) * 2.5;
      this.player.position.x += (this.targetX - this.player.position.x) * Math.min(1, dt * 9.5);
      this.jumpVelocity -= 22 * dt;
      this.playerY = Math.max(0, this.playerY + this.jumpVelocity * dt);
      if (this.playerY === 0) this.jumpVelocity = 0;
      this.player.position.y = 0.08 + this.playerY;
      this.player.rotation.z = (this.targetX - this.player.position.x) * -0.09;
      this.sled.rotation.x = this.playerY > 0.1 ? -0.1 : Math.sin(this.elapsed * 8) * 0.018;
      this.rider.rotation.z = (this.targetX - this.player.position.x) * -0.08;
      this.rider.rotation.x = Math.sin(this.elapsed * 9) * 0.025;
      for (const chunk of this.chunks) {
        chunk.position.z += this.speed * dt;
        chunk.position.y = chunk.position.z * 0.035;
        if (chunk.position.z > 48) {
          const minZ = Math.min(...this.chunks.map(c => c.position.z));
          chunk.position.z = minZ - 48;
          chunk.position.y = chunk.position.z * 0.035;
        }
      }
      for (const hazard of this.hazards) {
        hazard.position.z += this.speed * dt;
        hazard.position.y = hazard.position.z * 0.035;
        if (hazard.position.z > 8) {
          const lane = Math.floor(Math.random() * 3);
          hazard.position.x = (lane - 1) * 2.5;
          hazard.position.z = -155 - Math.random() * 55;
          hazard.position.y = hazard.position.z * 0.035;
          const kind = Math.random() < 0.36 ? 'car' : (Math.random() < 0.55 ? 'barrier' : 'snowbank');
          if (hazard.userData.kind !== kind) {
            this.scene.remove(hazard);
            const idx = this.hazards.indexOf(hazard);
            const replacement = this.makeHazard(kind, lane, hazard.position.z);
            this.scene.add(replacement);
            this.hazards[idx] = replacement;
            continue;
          }
        }
        const sameLane = Math.abs(hazard.position.x - this.player.position.x) < 1.15;
        if (sameLane && hazard.position.z > 0.2 && hazard.position.z < 2.8) {
          const cleared = hazard.userData.kind === 'barrier' && this.playerY > 0.8;
          if (!cleared) { this.crash(); return; }
        }
      }
      for (const npc of this.npcs) {
        npc.position.z += this.speed * dt * 0.82;
        npc.position.y = 0.1 + npc.position.z * 0.035;
        npc.rotation.z = Math.sin(this.elapsed * 2.7 + npc.userData.phase) * 0.08;
        if (npc.position.z > 14) {
          npc.position.z = -145 - Math.random() * 75;
          npc.position.y = 0.1 + npc.position.z * 0.035;
          npc.position.x = (Math.floor(Math.random() * 3) - 1) * 2.5;
        }
      }
      for (const coin of this.pickups) {
        coin.position.z += this.speed * dt;
        coin.position.y = 1.15 + coin.position.z * 0.035;
        coin.rotation.y += dt * 3.2;
        coin.rotation.z = Math.sin(this.elapsed * 3 + coin.position.z) * 0.12;
        if (coin.position.z > 5) {
          coin.position.z = -180 - Math.random() * 50;
          coin.position.y = 1.15 + coin.position.z * 0.035;
          coin.position.x = (Math.floor(Math.random() * 3) - 1) * 2.5;
        }
        if (Math.abs(coin.position.x - this.player.position.x) < 1.05 && Math.abs(coin.position.z - 1.7) < 1.35 && this.playerY < 2.6) {
          this.coins++;
          this.playTone(900, 1450, 0.12, 0.11, 'sine');
          try { navigator.vibrate?.(8); } catch (_) {}
          coin.position.z = -210 - Math.random() * 70;
          coin.position.x = (Math.floor(Math.random() * 3) - 1) * 2.5;
          coinsNode.textContent = String(this.coins);
        }
      }
      if (this.snow) {
        const a = this.snow.geometry.attributes.position;
        for (let i = 0; i < a.count; i++) {
          let z = a.getZ(i) + this.speed * dt * 0.55;
          let y = a.getY(i) - dt * (1.2 + this.speed * 0.035);
          if (z > 14) z = -155 - Math.random() * 25;
          if (y < 0.3) y = 15 + Math.random() * 5;
          a.setZ(i, z); a.setY(i, y);
        }
        a.needsUpdate = true;
      }
      this.score = Math.floor(this.distance * 2 + this.coins * 25);
      scoreNode.textContent = String(this.score);
      speedNode.textContent = Math.round(this.speed * 3.6) + ' KM/H';
      this.camera.position.x += (this.player.position.x * 0.32 - this.camera.position.x) * dt * 2.5;
      this.camera.position.y = 5.2 + this.playerY * 0.15;
      this.camera.lookAt(this.player.position.x * 0.2, 1.0 + this.playerY * 0.15, -14);
      if (this.boostCooldown > 0) status.textContent = 'ТУРБО ЧЕРЕЗ ' + Math.ceil(this.boostCooldown) + ' С';
      else status.textContent = this.session ? 'BCOIN · СЕССИЯ АКТИВНА' : 'ГОСТЕВОЙ ЗАЕЗД';
    }

    frame(now) {
      if (!this.running || this.paused || this.over) return;
      const dt = Math.min(0.045, Math.max(0, (now - this.lastFrame) / 1000));
      this.lastFrame = now;
      this.update(dt);
      this.renderer.render(this.scene, this.camera);
      if (!this.over) this.raf = requestAnimationFrame(this.frame);
    }

    async crash() {
      if (this.over) return;
      this.over = true;
      this.playNoise(0.38, 0.28);
      this.playTone(180, 55, 0.34, 0.22, 'triangle');
      try { navigator.vibrate?.(65); } catch (_) {}
      this.running = false;
      if (this.raf) cancelAnimationFrame(this.raf);
      this.raf = 0;
      const survived = Math.floor((Date.now() - this.startedAt) / 1000);
      if (survived >= 30 && this.session) {
        this.completed = true;
        status.textContent = 'ПРОВЕРЯЮ РЕЗУЛЬТАТ…';
        let result = null;
        try { result = await window.BloodChaosArcadeBridge?.finish?.('sled'); } catch (_) {}
        const confirmed = !!result?.confirmed;
        showEnd(confirmed ? 'СПУСК ЗАВЕРШЁН!' : 'ЗАЕЗД ЗАВЕРШЁН', confirmed
          ? 'Дистанция: ' + Math.floor(this.distance) + ' м · монеты: ' + this.coins + '. Сервер подтвердил сессию и начислил ' + (Number(result.reward_bc) || 0) + ' BC в общий кошелёк.'
          : 'Дистанция: ' + Math.floor(this.distance) + ' м · монеты: ' + this.coins + '. Сервер не подтвердил BCoin: ' + (result?.reason || 'нет ответа') + '.', 'ЗАКРЫТЬ');
        status.textContent = confirmed ? 'BCOIN · +' + (Number(result.reward_bc) || 0) + ' ПОДТВЕРЖДЕНО' : 'ЗАЕЗД СОХРАНЁН · БЕЗ НАГРАДЫ';
      } else if (survived >= 30) {
        this.completed = true;
        showEnd('КРУТОЙ СПУСК!', 'Дистанция: ' + Math.floor(this.distance) + ' м · монеты: ' + this.coins + '. Гостевой режим: рекорд локальный, BCoin не начисляется.', 'ЗАКРЫТЬ');
      } else {
        showEnd('СТОЛКНОВЕНИЕ!', 'Дистанция: ' + Math.floor(this.distance) + ' м · монеты: ' + this.coins + '. Продержись не менее 30 секунд заезда, чтобы получить шанс на серверную награду BCoin.', 'ЕЩЁ ЗАЕЗД');
      }
    }

    retry() {
      hideEnd();
      this.over = false;
      this.running = true;
      this.distance = 0;
      this.coins = 0;
      this.score = 0;
      this.speed = this.baseSpeed;
      this.lane = 1;
      this.targetX = 0;
      this.player.position.set(0, 0.08, 2.2);
      this.playerY = 0;
      this.jumpVelocity = 0;
      this.hazards.forEach((hazard, i) => {
        hazard.position.x = (Math.floor(Math.random() * 3) - 1) * 2.5;
        hazard.position.z = -25 - i * 12;
      });
      this.pickups.forEach((coin, i) => {
        coin.position.x = (Math.floor(Math.random() * 3) - 1) * 2.5;
        coin.position.z = -18 - i * 5.2;
      });
      scoreNode.textContent = '0';
      coinsNode.textContent = '0';
      this.lastFrame = performance.now();
      this.raf = requestAnimationFrame(this.frame);
    }

    async dispose() {
      this.running = false;
      if (this.raf) cancelAnimationFrame(this.raf);
      if (this.session && !this.completed) {
        try { void window.BloodChaosArcadeBridge?.abandon?.('sled'); } catch (_) {}
      }
      window.removeEventListener('resize', this.resize);
      document.removeEventListener('visibilitychange', this.onVisibility);
      window.removeEventListener('keydown', this.keyDown);
      for (const [element, handler] of this.controlHandlers || []) element.removeEventListener('pointerdown', handler);
      this.controlHandlers = [];
      this.renderer.domElement.removeEventListener('pointerdown', this.pointerDown);
      this.renderer.domElement.removeEventListener('pointerup', this.pointerUp);
      this.renderer.domElement.removeEventListener('pointercancel', this.pointerUp);
      const disposedGeometries = new Set(), disposedMaterials = new Set(), disposedTextures = new Set();
      this.scene.traverse(obj => {
        if (obj.geometry && !disposedGeometries.has(obj.geometry)) {
          disposedGeometries.add(obj.geometry);
          obj.geometry.dispose();
        }
        if (obj.material) {
          const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
          materials.forEach(material => {
            if (material.map && !disposedTextures.has(material.map)) {
              disposedTextures.add(material.map);
              material.map.dispose();
            }
            if (!disposedMaterials.has(material)) {
              disposedMaterials.add(material);
              material.dispose();
            }
          });
        }
      });
      this.renderer.dispose();
      this.renderer.domElement.remove();
      try { this.audioCtx?.close(); } catch (_) {}
      this.renderer = null;
    }
  }
})();
