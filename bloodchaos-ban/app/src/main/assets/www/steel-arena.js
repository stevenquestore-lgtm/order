(()=>{'use strict';
const THREE=window.THREE;if(!THREE)throw new Error('Локальный 3D-движок не загружен.');
const $=id=>document.getElementById(id);
const root=$('gameRoot'),viewport=$('gameViewport');
let renderer,scene,camera,clock,shotAudio=null,arenaGroup=null,weatherGroup=null,arenaGroundTexture=null,selectedMap='depot',selectedWeather='snow',selectedMode='survival',waveKills=0,waveSpawned=0,waveTarget=4,waveBreak=0,objectiveProgress=0,objectiveTime=90,operationWon=false,objectiveMarker=null;
let state='menu',raf=0,player=null,enemies=[],allies=[],shells=[],effects=[],obstacles=[],destructibles=[],crateSpawns=[],bossSpawnedWave=0,wave=1,kills=0,bossKills=0,spawnTimer=0,selectedClass='medium',fireHeld=false,keys={},garagePreview=false,garageDragging=false,garageLastX=0,garagePlatform=null,cameraYaw=0,dodgeSide=1,steelOnline=false,activeRunId=null,activeRunUserId=null,finishRequestId=null,finishPromise=null,finishPending=false,runWaveRewards={};
const upgradePool=[{id:'armor',name:'УСИЛЕННАЯ БРОНЯ',desc:'+30 к максимальной прочности и ремонт',icon:'▰'},{id:'gun',name:'ПЕРЕЗАРЯЖАНИЕ',desc:'Орудие перезаряжается на 18% быстрее',icon:'◉'},{id:'caliber',name:'ТЯЖЁЛЫЙ СНАРЯД',desc:'+20% урона основного орудия',icon:'✦'},{id:'engine',name:'ТУРБОДВИГАТЕЛЬ',desc:'+15% скорости и быстрее разгон',icon:'➤'},{id:'field',name:'ПОЛЕВОЙ РЕМКОМПЛЕКТ',desc:'Восстановление 45 единиц прочности',icon:'✚'},{id:'shield',name:'ЭНЕРГОЩИТ',desc:'+45 единиц поглощаемого урона',icon:'⬡'},{id:'drone',name:'РЕМОНТНЫЙ ДРОН',desc:'Постепенно восстанавливает 2.5 HP/сек',icon:'✧'},{id:'critical',name:'КРИТИЧЕСКИЙ ПРИЦЕЛ',desc:'+8% шанс критического выстрела',icon:'◎'},{id:'piercing',name:'БРОНЕБОЙНЫЕ СНАРЯДЫ',desc:'+15% урона по всем противникам',icon:'➤'}];
const eliteUpgradePool=[{id:'overdrive',name:'ЛЕГЕНДАРНЫЙ · ПЕРЕГРУЗКА',desc:'+25% урона и +20% скорости',icon:'⚡'},{id:'fortress',name:'ЛЕГЕНДАРНЫЙ · КРЕПОСТЬ',desc:'+40 HP и +75 единиц щита',icon:'⬡'},{id:'precision',name:'ЛЕГЕНДАРНЫЙ · АБСОЛЮТНЫЙ ПРИЦЕЛ',desc:'+20% критического шанса',icon:'✦'}];
let upgradeLevels={armor:0,gun:0,caliber:0,engine:0,field:0,shield:0,drone:0,critical:0,piercing:0,overdrive:0,fortress:0,precision:0};
const STEEL_PENDING_KEY='bc_steel_pending_run_v1';
const currentSteelUserId=()=>window.parent.BloodChaosAuth?.userId||null;
const stats={medium:{hp:100,speed:9,turn:2.25,damage:34,reload:480,color:0x9e9a72},scout:{hp:75,speed:13,turn:2.8,damage:24,reload:360,color:0x769c82},heavy:{hp:145,speed:6.5,turn:1.55,damage:52,reload:700,color:0xb39a69},assault:{hp:125,speed:8,turn:2.05,damage:42,reload:550,color:0x8c7658},destroyer:{hp:90,speed:7,turn:1.75,damage:58,reload:900,color:0x6f7774},artillery:{hp:70,speed:6,turn:1.2,damage:72,reload:1100,color:0x9b8064}};
const classAbilities={
 medium:{name:'ПОЛЕВОЙ РЕМОНТ',hint:'ВОССТАНОВИТЬ 28% HP',duration:0},
 scout:{name:'РАЗВЕДЫМПУЛЬС',hint:'+45% СКОРОСТИ · 5 СЕК',duration:5,speed:.45},
 heavy:{name:'БРОНЕЩИТ',hint:'+12% ЗАЩИТЫ · 5 СЕК',duration:5,reduction:.12},
 assault:{name:'ШТУРМОВОЙ РЕЖИМ',hint:'+30% УРОНА · 4 СЕК',duration:4,damage:.30},
 destroyer:{name:'БРОНЕБОЙНЫЙ РЕЖИМ',hint:'+45% УРОНА · 4 СЕК',duration:4,damage:.45},
 artillery:{name:'БЫСТРЫЙ ЗАЛП',hint:'+20% УРОНА · +35% ПЕРЕЗАРЯДКА · 5 СЕК',duration:5,damage:.20,reload:.35}
};
const mats={ground:new THREE.MeshStandardMaterial({color:0x38483d,roughness:.96}),dark:new THREE.MeshStandardMaterial({color:0x202a27,roughness:.9}),metal:new THREE.MeshStandardMaterial({color:0x65746a,metalness:.55,roughness:.55}),sand:new THREE.MeshStandardMaterial({color:0x81785f,roughness:1}),red:new THREE.MeshStandardMaterial({color:0x9d4439,roughness:.7}),glass:new THREE.MeshStandardMaterial({color:0x9bc2b1,metalness:.4,roughness:.25}),track:new THREE.MeshStandardMaterial({color:0x171d1c,roughness:1}),gold:new THREE.MeshStandardMaterial({color:0xd9ad62,metalness:.55,roughness:.3})};
function mat(color,metalness=.2,roughness=.7){return new THREE.MeshStandardMaterial({color,metalness,roughness})}
function box(parent,w,h,d,material,x,y,z){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m}
function cylinder(parent,r1,r2,h,material,x,y,z,segments=12){const m=new THREE.Mesh(new THREE.CylinderGeometry(r1,r2,h,segments),material);m.position.set(x,y,z);m.castShadow=true;parent.add(m);return m}

const villainTextures={};
const collectionBadgeTextures={};
function makeVillainTexture(style){
 if(villainTextures[style])return villainTextures[style];
 const palettes={overlord:{bg:'#160e12',main:'#8d2732',light:'#e5b46d',eye:'#ffe4a3',dark:'#25151b'},wraith:{bg:'#0b1118',main:'#a8b7c0',light:'#e7edf0',eye:'#b6f4ff',dark:'#26313c'},abyss:{bg:'#100d20',main:'#59458f',light:'#7ee3e5',eye:'#b5ffff',dark:'#17142b'},toxin:{bg:'#0c1710',main:'#4b8c43',light:'#c5e65e',eye:'#eaff9b',dark:'#1b3020'}};
 const p=palettes[style]||palettes.overlord,c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');
 const g=x.createLinearGradient(0,0,128,128);g.addColorStop(0,p.bg);g.addColorStop(1,p.dark);x.fillStyle=g;x.fillRect(0,0,128,128);
 x.strokeStyle=p.light;x.lineWidth=4;x.beginPath();x.moveTo(64,7);x.lineTo(111,29);x.lineTo(105,83);x.lineTo(64,120);x.lineTo(23,83);x.lineTo(17,29);x.closePath();x.fillStyle=p.main;x.fill();x.stroke();
 x.fillStyle=p.dark;x.beginPath();x.moveTo(64,23);x.lineTo(91,39);x.lineTo(84,84);x.lineTo(64,103);x.lineTo(44,84);x.lineTo(37,39);x.closePath();x.fill();
 x.fillStyle=p.eye;x.shadowColor=p.eye;x.shadowBlur=10;x.beginPath();x.moveTo(34,54);x.lineTo(57,47);x.lineTo(53,61);x.lineTo(36,65);x.closePath();x.fill();x.beginPath();x.moveTo(94,54);x.lineTo(71,47);x.lineTo(75,61);x.lineTo(92,65);x.closePath();x.fill();x.shadowBlur=0;
 x.strokeStyle=p.light;x.lineWidth=5;x.beginPath();x.moveTo(45,78);x.lineTo(83,78);x.moveTo(49,87);x.lineTo(79,87);x.stroke();
 x.strokeStyle=p.light;x.lineWidth=3;x.beginPath();x.moveTo(64,22);x.lineTo(64,42);x.moveTo(27,34);x.lineTo(14,18);x.moveTo(101,34);x.lineTo(114,18);x.stroke();
 if(style==='toxin'){x.fillStyle=p.light;for(let i=0;i<5;i++){x.beginPath();x.arc(24+i*20,112,3,0,Math.PI*2);x.fill()}}
 if(style==='abyss'){x.strokeStyle=p.light;x.lineWidth=2;for(let i=0;i<3;i++){x.beginPath();x.arc(64,64,49+i*8,.2,Math.PI*1.7);x.stroke()}}
 const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;villainTextures[style]=tex;return tex;
}
function addVillainInsignia(turret,style){
 const texture=makeVillainTexture(style),material=new THREE.MeshStandardMaterial({map:texture,metalness:.25,roughness:.48,side:THREE.DoubleSide});
 for(const side of [-1,1]){const badge=new THREE.Mesh(new THREE.PlaneGeometry(.58,.58),material);badge.position.set(side*.704,.31,.06);badge.rotation.y=side*Math.PI/2;turret.add(badge)}
}

function addCollectionCosmetics(group,hull,turret){
 const equipped=window.BCSteelCollection?.getEquipped?.()||{};
 const emblem=equipped.emblem, trophy=equipped.trophy, trim=equipped.trim;
 if(emblem){
  const palette={emblem_wolf:{bg:'#17271f',fg:'#d8bd7d',mark:'狼'},emblem_skull:{bg:'#29191b',fg:'#e2d4c3',mark:'☠'},emblem_frost:{bg:'#172a35',fg:'#b9e8f4',mark:'✦'}};
  const p=palette[emblem];if(p){
   let texture=collectionBadgeTextures[emblem];
   if(!texture){const canvas=document.createElement('canvas');canvas.width=canvas.height=128;const ctx=canvas.getContext('2d');
    ctx.fillStyle=p.bg;ctx.beginPath();ctx.arc(64,64,59,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle=p.fg;ctx.lineWidth=5;ctx.stroke();
    ctx.fillStyle=p.fg;ctx.font='bold 76px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(p.mark,64,68);
    texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;collectionBadgeTextures[emblem]=texture;
   }
   const material=new THREE.MeshStandardMaterial({map:texture,metalness:.25,roughness:.5,side:THREE.DoubleSide});
   for(const side of [-1,1]){const badge=new THREE.Mesh(new THREE.PlaneGeometry(.5,.5),material);badge.position.set(side*1.185,1.02,.52);badge.rotation.y=side*Math.PI/2;hull.add(badge)}
  }
 }
 if(trophy==='trophy_pennant'){
  const pole=cylinder(turret,.025,.025,1.25,mats.gold,-.48,1.03,.22,8);
  const flag=new THREE.Mesh(new THREE.PlaneGeometry(.62,.36),mat(0xb83c36,.15,.55));flag.position.set(-.19,1.42,.22);flag.rotation.y=Math.PI/2;turret.add(flag);
  box(turret,.12,.08,.12,mats.gold,-.48,1.68,.22);
 }else if(trophy==='trophy_snowglobe'){
  cylinder(turret,.28,.32,.13,mats.gold,0,.91,.2,12);
  const globe=new THREE.Mesh(new THREE.SphereGeometry(.28,14,12),new THREE.MeshPhysicalMaterial({color:0xb8dbe5,transparent:true,opacity:.38,roughness:.12,metalness:.05}));
  globe.position.set(0,1.22,.2);turret.add(globe);
  const miniTree=new THREE.Mesh(new THREE.ConeGeometry(.12,.32,7),mat(0x28734c,.05,.8));miniTree.position.set(0,1.2,.2);turret.add(miniTree);
  const glow=new THREE.PointLight(0x9bd9f1,.55,4);glow.position.set(0,1.4,.2);turret.add(glow);
 }else if(trophy==='trophy_crystal'){
  const crystal=new THREE.Mesh(new THREE.OctahedronGeometry(.42,0),new THREE.MeshPhysicalMaterial({color:0x9be5f1,metalness:.35,roughness:.12,emissive:0x1c6577,emissiveIntensity:.45}));
  crystal.position.set(0,1.25,.18);crystal.scale.set(.72,1.35,.72);turret.add(crystal);
  cylinder(turret,.25,.3,.12,mats.gold,0,.91,.18,12);
 }
 if(trim==='trim_gold'||trim==='trim_crimson'){
  const accent=trim==='trim_gold'?mats.gold:mat(0xa73536,.3,.5);
  for(const side of [-1,1]){const stripe=box(hull,.055,.12,2.7,accent,side*1.19,1.05,0);stripe.rotation.z=side*-.025}
  for(const side of [-1,1])box(turret,.9,.045,.06,accent,side*.02,.68,.38);
 }else if(trim==='trim_winter_lights'){
  const colors=[0xd94a42,0xf1c66d,0x78b8a0,0xdbe8ed];
  for(let side of [-1,1])for(let i=0;i<5;i++){
   const bulb=new THREE.Mesh(new THREE.SphereGeometry(.075,7,6),new THREE.MeshStandardMaterial({color:colors[i%colors.length],emissive:colors[i%colors.length],emissiveIntensity:.55}));
   bulb.position.set(side*1.2,1.28,-1.05+i*.52);hull.add(bulb);
  }
  const lamp=new THREE.PointLight(0xffd18a,.35,4);lamp.position.set(0,1.8,.2);turret.add(lamp);
 }
}
function buildTank(color,isPlayer=false,scale=1){
 const group=new THREE.Group(),paint=mat(isPlayer?(garagePaintColors[garageSave.paint]||color):color,.35,.64),trim=mat(0x29332f,.25,.85),steel=mat(0x718078,.7,.42),dark= mats.track,camouflage=mat(isPlayer?(garagePaintAccents[garageSave.paint]||0x59644b):0x59644b,.18,.82);
 const hull=new THREE.Group();group.add(hull);
 box(hull,2.35,.72,3.55,paint,0,.92,0);
 box(hull,2.12,.16,2.8,steel,0,1.31,-.08);
 box(hull,1.65,.18,1.8,paint,0,1.42,.25);
 // Modular field silhouette and painted panels make each owned class visually distinct.
 if(isPlayer&&selectedClass==='heavy'){for(const side of [-1,1]){const plate=box(hull,.18,.48,1.45,steel,side*1.23,1.05,.05);plate.rotation.z=side*-.08;box(hull,.2,.16,.72,camouflage,side*1.34,1.18,-.15)}}
 if(isPlayer&&selectedClass==='scout'){for(const side of [-1,1]){const pod=box(hull,.34,.3,.78,camouflage,side*1.08,1.22,.55);pod.rotation.y=side*.08}const sensor=cylinder(hull,.11,.14,.28,mats.gold,0,1.55,.8,10);sensor.rotation.x=Math.PI/2}
 if(isPlayer&&selectedClass==='medium'){for(const side of [-1,1]){const pack=box(hull,.42,.34,.48,camouflage,side*.82,1.32,.82);pack.rotation.y=side*.12}}
 if(isPlayer&&selectedClass==='assault'){
  const blade=box(hull,2.72,.38,.2,steel,0,.72,-1.84);blade.rotation.x=-.08;
  for(const side of [-1,1]){const plate=box(hull,.24,.68,1.2,paint,side*1.12,1.24,-.58);plate.rotation.z=side*-.12}
 }
 if(isPlayer&&selectedClass==='destroyer'){
  for(const side of [-1,1]){const casemate=box(hull,.36,.38,1.48,steel,side*.82,1.38,-.2);casemate.rotation.z=side*-.08}
 }
 if(isPlayer&&selectedClass==='artillery'){
  for(const side of [-1,1]){const ammo=box(hull,.48,.48,.86,camouflage,side*.82,1.35,.78);ammo.rotation.y=side*.08}
 }
 if(isPlayer){for(let i=0;i<3;i++){const stripe=box(hull,.18,.035,.68,camouflage,-.58+i*.58,1.415,-.22);stripe.rotation.y=-.12}}
 for(const side of [-1,1]){
  box(hull,.42,.9,3.8,dark,side*1.25,.78,0);
  box(hull,.12,.58,3.35,steel,side*1.25,.78,0);
  // Continuous segmented track belt and road-wheel hubs give the vehicle a heavier, more readable silhouette.
  const belt=new THREE.Mesh(new THREE.TorusGeometry(1,.105,8,40),mat(0x171d1b,.12,.94));
  belt.rotation.y=Math.PI/2;belt.scale.set(1.78,.57,1);belt.position.set(side*1.36,.62,0);belt.castShadow=true;hull.add(belt);
  const beltEdge=new THREE.Mesh(new THREE.TorusGeometry(1,.035,6,40),mat(0x64716a,.48,.62));
  beltEdge.rotation.y=Math.PI/2;beltEdge.scale.set(1.78,.57,1);beltEdge.position.set(side*1.405,.62,0);hull.add(beltEdge);
  for(let z=-1.35;z<=1.36;z+=.52){
   cylinder(hull,.27,.27,.12,trim,side*1.25,.55,z,12).rotation.z=Math.PI/2;
   cylinder(hull,.135,.135,.08,steel,side*1.34,.55,z,12).rotation.z=Math.PI/2;
   cylinder(hull,.055,.055,.09,mats.gold,side*1.39,.55,z,10).rotation.z=Math.PI/2;
  }
  for(let z=-1.45;z<=1.45;z+=.48){
   box(hull,.46,.12,.12,steel,side*1.25,.26,z);
   const bolt=new THREE.Mesh(new THREE.SphereGeometry(.055,8,6),mats.metal);bolt.position.set(side*1.49,.34,z);hull.add(bolt);
  }
  // Layered side skirts and recessed rear exhausts.
  for(let z=-1.22;z<=.98;z+=.55){const skirt=box(hull,.16,.3,.48,paint,side*1.43,.98,z);skirt.rotation.y=side*.035}
  const exhaust=box(hull,.28,.22,.42,trim,side*.72,1.35,1.63);exhaust.rotation.x=-.16;
  const exhaustLip=box(hull,.3,.055,.45,steel,side*.72,1.47,1.63);
 }
 const turret=new THREE.Group();turret.position.set(0,1.48,-.12);group.add(turret);if(isPlayer&&['overlord','wraith','abyss','toxin'].includes(garageSave.paint))addVillainInsignia(turret,garageSave.paint);
 cylinder(turret,.72,.72,.28,trim,0,.05,0,24);
 const dome=new THREE.Mesh(new THREE.CylinderGeometry(.68,.76,.45,12),paint);dome.position.y=.35;dome.castShadow=true;turret.add(dome);
 box(turret,.3,.16,.28,steel,0,.66,.28);
 const barrel=new THREE.Group();barrel.position.set(0,.35,-.34);turret.add(barrel);
 cylinder(barrel,.105,.13,1.95,steel,0,0,-.92,12);
 cylinder(barrel,.15,.15,.32,trim,0,0,-1.82,12);
 box(barrel,.22,.07,.48,paint,0,-.05,-.8);
 cylinder(turret,.16,.16,.12,mats.gold,0,.59,.1,12);
 const hatch=box(turret,.38,.12,.4,trim,.4,.59,.1);hatch.rotation.z=-.1;
 const hatchRing=new THREE.Mesh(new THREE.TorusGeometry(.24,.035,7,20),steel);hatchRing.rotation.x=Math.PI/2;hatchRing.position.set(.4,.68,.1);turret.add(hatchRing);
 const antenna=cylinder(turret,.018,.018,.8,steel,-.48,.78,.28,6);antenna.rotation.z=-.12;
 // Commander optics, reinforced gun mantlet and subtle identification lamps.
 const mantlet=box(turret,.58,.48,.28,trim,0,.26,-.62);mantlet.rotation.x=-.08;
 const optic=box(turret,.32,.13,.2,steel,-.42,.58,-.04);optic.rotation.z=-.08;
 for(const side of [-1,1]){
  const lens=new THREE.Mesh(new THREE.SphereGeometry(.085,10,8),new THREE.MeshStandardMaterial({color:0x9bc7c3,metalness:.25,roughness:.18,emissive:0x244d4b,emissiveIntensity:.3}));
  lens.position.set(side*.13,.59,-.15);turret.add(lens);
  const lamp=new THREE.Mesh(new THREE.BoxGeometry(.13,.09,.08),new THREE.MeshBasicMaterial({color:side===1?0xff5948:0x75b9d1}));
  lamp.position.set(side*.92,.17,.48);turret.add(lamp);
 }
 const lamps=box(hull,.35,.14,.12,mats.gold,0,.92,-1.79);
 if(isPlayer)addCollectionCosmetics(group,hull,turret);
 let healthBar=null,healthFill=null;if(isPlayer){const marker=new THREE.PointLight(0x9dd8ae,1.2,5);marker.position.set(0,2.4,0);group.add(marker)}else{healthBar=new THREE.Group();healthBar.position.set(0,3.15,0);const bg=box(healthBar,1.9,.13,.08,mats.dark,0,0,0);healthFill=box(healthBar,1.78,.075,.1,mat(0xc95b48,.1,.6),0,.015,-.015);group.add(healthBar)}
 group.scale.setScalar(scale);group.userData={hull,turret,barrel,healthBar,healthFill,hp:100,maxHp:100,fireCd:0,isPlayer};return group;
}
function makeEnvironment(){
 scene=new THREE.Scene();scene.background=new THREE.Color(0x91a49a);scene.fog=new THREE.Fog(0x91a49a,32,105);
 camera=new THREE.PerspectiveCamera(64,1,.1,220);camera.position.set(0,15,19);
 const hemi=new THREE.HemisphereLight(0xcbded0,0x29352f,2.1);scene.add(hemi);
 const sun=new THREE.DirectionalLight(0xffe3b4,2.3);sun.position.set(-18,32,15);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.camera.left=-62;sun.shadow.camera.right=62;sun.shadow.camera.top=48;sun.shadow.camera.bottom=-48;scene.add(sun);
 const rim=new THREE.DirectionalLight(0x9bbdd0,.72);rim.position.set(24,18,-28);scene.add(rim);const fill=new THREE.DirectionalLight(0xd0b48a,.34);fill.position.set(-26,9,-12);scene.add(fill);
 buildArena();
 garagePlatform=new THREE.Group();garagePlatform.position.set(12,0,0);scene.add(garagePlatform);
 cylinder(garagePlatform,4.35,4.35,.32,mats.dark,0,.16,0,64);
 const plinthRing=new THREE.Mesh(new THREE.TorusGeometry(3.9,.045,8,80),mats.gold);plinthRing.rotation.x=Math.PI/2;plinthRing.position.y=.36;garagePlatform.add(plinthRing);
 const innerRing=new THREE.Mesh(new THREE.TorusGeometry(3.15,.025,6,80),mats.metal);innerRing.rotation.x=Math.PI/2;innerRing.position.y=.34;garagePlatform.add(innerRing);
 for(let i=0;i<4;i++){const a=i*Math.PI/2,light=new THREE.PointLight(0xd8b16c,1.3,9);light.position.set(Math.cos(a)*3.65,2.2,Math.sin(a)*3.65);garagePlatform.add(light);const marker=box(garagePlatform,.18,.08,.5,mats.gold,Math.cos(a)*3.65,.38,Math.sin(a)*3.65);marker.rotation.y=-a;}
 const garageSpot=new THREE.SpotLight(0xffe0ad,3.2,24,Math.PI/4,.45,1.2);garageSpot.position.set(10,12,5);garageSpot.target.position.set(12,0,0);scene.add(garageSpot,garageSpot.target);
}
function disposeArenaBranch(group){
 if(!group)return;
 const sharedMaterials=new Set(Object.values(mats));
 group.traverse(object=>{
  if(object.geometry&&typeof object.geometry.dispose==='function')object.geometry.dispose();
  const materials=Array.isArray(object.material)?object.material:object.material?[object.material]:[];
  for(const material of materials)if(material&&!sharedMaterials.has(material)&&typeof material.dispose==='function')material.dispose();
 });
}
function makeArenaGroundTexture(mapName){
 const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=768;
 const ctx=canvas.getContext('2d');
 const palettes={depot:['#38443d','#526056','#202b27'],canyon:['#74634c','#a18a69','#3b3025'],arctic:['#8c9a9b','#d0d9d8','#53666c']};
 const palette=palettes[mapName]||palettes.depot;
 ctx.fillStyle=palette[0];ctx.fillRect(0,0,canvas.width,canvas.height);
 let seed=mapName==='depot'?17:mapName==='canyon'?41:83;
 const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
 for(let i=0;i<18000;i++){
  const x=rand()*canvas.width,y=rand()*canvas.height,r=.35+rand()*2.2;
  ctx.globalAlpha=.035+rand()*.12;ctx.fillStyle=rand()>.5?palette[1]:palette[2];
  ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
 }
 ctx.globalAlpha=.22;ctx.strokeStyle=palette[2];ctx.lineWidth=3;
 for(let x=0;x<=canvas.width;x+=128){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,canvas.height);ctx.stroke()}
 for(let y=0;y<=canvas.height;y+=128){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(canvas.width,y);ctx.stroke()}
 ctx.globalAlpha=.28;ctx.strokeStyle=mapName==='arctic'?'#e7f2f2':'#d7c18e';ctx.lineWidth=5;
 ctx.setLineDash([26,18]);ctx.strokeRect(54,54,canvas.width-108,canvas.height-108);ctx.setLineDash([]);
 ctx.globalAlpha=.2;ctx.strokeStyle=palette[2];ctx.lineWidth=18;
 for(let i=0;i<7;i++){const y=120+i*88;ctx.beginPath();ctx.moveTo(90,y);ctx.bezierCurveTo(270,y+18,350,y-20,500,y+6);ctx.stroke()}
 if(mapName==='arctic'){
  ctx.globalAlpha=.24;ctx.strokeStyle='#eaf7fa';ctx.lineWidth=8;
  for(let i=0;i<24;i++){const x=rand()*canvas.width,y=rand()*canvas.height;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+rand()*55,y+rand()*24);ctx.stroke()}
 }
 ctx.globalAlpha=1;
 const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
 if(renderer?.capabilities)texture.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
 return texture;
}
function addBattlefieldSurfaceDetails(parent,mapName){
 const lineColor=mapName==='arctic'?0xe2eff0:mapName==='canyon'?0xd8b986:0xd3c18d;
 const lineMaterial=new THREE.MeshBasicMaterial({color:lineColor,transparent:true,opacity:.22,depthWrite:false});
 for(let side of [-1,1]){
  const shoulder=new THREE.Mesh(new THREE.PlaneGeometry(142,.16),lineMaterial);
  shoulder.rotation.x=-Math.PI/2;shoulder.position.set(0,.035,side*48);parent.add(shoulder);
  for(let i=0;i<11;i++){
   const dash=new THREE.Mesh(new THREE.PlaneGeometry(2.2,.22),lineMaterial);
   dash.rotation.x=-Math.PI/2;dash.position.set(-62+i*12,.04,side*43);parent.add(dash);
  }
 }
 const stainMaterial=new THREE.MeshBasicMaterial({color:mapName==='arctic'?0x9bbdc5:0x101915,transparent:true,opacity:.12,depthWrite:false});
 for(let i=0;i<18;i++){
  const stain=new THREE.Mesh(new THREE.CircleGeometry(.55+(i%4)*.22,18),stainMaterial);
  stain.rotation.x=-Math.PI/2;stain.position.set(((i*37)%108)-54,.025,((i*53)%78)-39);stain.scale.y=.48;parent.add(stain);
 }
}
function buildArena(){
 if(arenaGroundTexture){arenaGroundTexture.dispose();arenaGroundTexture=null}
 if(arenaGroup){disposeArenaBranch(arenaGroup);scene.remove(arenaGroup)}if(weatherGroup){disposeArenaBranch(weatherGroup);scene.remove(weatherGroup)}objectiveMarker=null;
 obstacles=[];destructibles=[];crateSpawns=[];
 arenaGroup=new THREE.Group();scene.add(arenaGroup);
 const maps={
 depot:{ground:0x38483d,sky:0x91a49a,fog:0x91a49a,obstacles:[[-13,-11,8,2,3],[11,-13,9,2,3],[-17,10,3,3,8],[16,12,8,2.2,3],[-1,-19,10,2,3],[0,13,7,2,3],[-24,-1,3,2,10],[24,0,3,2,10],[-8,23,10,2,3],[12,24,7,2,3],[-36,-25,7,2.2,3],[36,25,7,2.2,3],[-39,0,3,3,9],[39,0,3,3,9],[-56,-17,6,2.5,10],[56,17,6,2.5,10],[-54,19,10,2.2,3],[54,-19,10,2.2,3],[-25,-47,13,2.5,3],[25,47,13,2.5,3]]},
 canyon:{ground:0x76664e,sky:0xc2a27b,fog:0xb39470,obstacles:[[-17,-15,4,5,15],[17,-15,4,5,15],[-17,14,4,5,15],[17,14,4,5,15],[-5,-8,10,2,3],[6,9,11,2,3],[0,22,18,3,3],[-28,0,3,4,18],[28,0,3,4,18],[-39,-25,7,4,4],[39,25,7,4,4],[-40,0,3,5,14],[40,0,3,5,14],[-57,-22,5,6,16],[57,22,5,6,16],[-55,20,12,4,4],[55,-20,12,4,4],[-25,-47,10,5,5],[25,47,10,5,5]]},
 arctic:{ground:0x87938d,sky:0xaebfc4,fog:0x9eafb4,obstacles:[[-14,-13,8,2.8,4],[13,-13,8,2.8,4],[-20,8,4,3,12],[20,8,4,3,12],[-2,-21,12,2,3],[0,15,12,2,3],[-27,-2,3,3,12],[27,-2,3,3,12],[-9,24,9,2,3],[10,23,9,2,3],[-39,-25,7,3,4],[39,25,7,3,4],[-40,0,3,3.5,13],[40,0,3,3.5,13],[-57,-18,8,3,5],[57,18,8,3,5],[-54,20,5,4,15],[54,-20,5,4,15],[-26,-47,14,3,4],[26,47,14,3,4]]}
 };
 const map=maps[selectedMap]||maps.depot;mats.ground.color.setHex(map.ground);scene.background.setHex(map.sky);scene.fog.color.setHex(map.fog);
 const floorMaterial=mats.ground.clone();arenaGroundTexture=makeArenaGroundTexture(selectedMap);floorMaterial.map=arenaGroundTexture;floorMaterial.color.setHex(0xffffff);floorMaterial.needsUpdate=true;const floor=new THREE.Mesh(new THREE.PlaneGeometry(168,128),floorMaterial);floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;arenaGroup.add(floor);addBattlefieldSurfaceDetails(arenaGroup,selectedMap);
 if(selectedMode==='capture'){objectiveMarker=new THREE.Group();objectiveMarker.position.set(0,.08,0);const zone=new THREE.Mesh(new THREE.CylinderGeometry(7.2,7.2,.08,48),new THREE.MeshBasicMaterial({color:0x9fbd83,transparent:true,opacity:.13}));objectiveMarker.add(zone);const ring=new THREE.Mesh(new THREE.TorusGeometry(7.1,.16,8,64),new THREE.MeshBasicMaterial({color:0xc9d99b,transparent:true,opacity:.9}));ring.rotation.x=Math.PI/2;ring.position.y=.12;objectiveMarker.add(ring);const beacon=new THREE.PointLight(0xb8d98b,1.8,13);beacon.position.y=2.2;objectiveMarker.add(beacon);box(objectiveMarker,.12,3,.12,mats.gold,0,1.5,0);const flag=box(objectiveMarker,.9,.42,.06,mat(0x9fbd83,.1,.4),.48,2.55,0);flag.rotation.y=.08;arenaGroup.add(objectiveMarker)}
 const grid=new THREE.GridHelper(166,83,0x6d806f,0x526653);grid.position.y=.015;grid.material.transparent=true;grid.material.opacity=.16;arenaGroup.add(grid);
 const borderMat=mat(0x27332c,.15,.9);for(let i=-1;i<=1;i+=2){box(arenaGroup,154,2,1,borderMat,0,1,i*53);box(arenaGroup,1,2,106,borderMat,i*77,1,0)}
 for(const [x,z,w,h,d] of map.obstacles){const material=selectedMap==='canyon'?mats.sand:selectedMap==='arctic'?mats.metal:(Math.random()>.5?mats.sand:mats.metal);box(arenaGroup,w,h,d,material,x,h/2,z);obstacles.push({x,z,w,d});for(let n=0;n<3;n++){const side=Math.random()<.5?-1:1,cx=x+(w>=d?side*(w/2+.95):(Math.random()-.5)*w*.55),cz=z+(d>w?side*(d/2+.95):(Math.random()-.5)*d*.55),rot=Math.random()*.5,crate=box(arenaGroup,.82,1.3,.82,mats.dark,cx,.65,cz);crate.rotation.y=rot;destructibles.push({mesh:crate,hp:2});crateSpawns.push({x:cx,z:cz,rotation:rot})}}
 for(let i=0;i<44;i++){const x=(Math.random()-.5)*112,z=(Math.random()-.5)*86;if(Math.abs(x)<7&&Math.abs(z)<7)continue;const color=selectedMap==='arctic'?0x9daead:selectedMap==='canyon'?0x806c51:(i%2?0x626e61:0x4a584e),rock=new THREE.Mesh(new THREE.DodecahedronGeometry(.3+Math.random()*.65,0),mat(color,.1,1));rock.position.set(x,.35,z);rock.scale.y=.5+Math.random();rock.castShadow=true;arenaGroup.add(rock)}
 const beacon=new THREE.Group();beacon.position.set(0,0,-27);arenaGroup.add(beacon);cylinder(beacon,2.2,2.2,.12,mats.dark,0,.08,0,32);cylinder(beacon,.08,.08,5,mats.metal,0,2.5,0,10);const lamp=new THREE.PointLight(0xd7b16d,2,14);lamp.position.set(0,4.7,0);beacon.add(lamp);

 addSeasonalLandmarks(arenaGroup,selectedMap);
 addHolidayDecorations(arenaGroup);
 applyWeather();
}
function addSeasonalLandmarks(parent,mapName){
 const accent=mat(0xd6b36f,.55,.35),steel=mat(0x39463f,.65,.45),ice=mat(0x9fc2cb,.25,.25);
 if(mapName==='depot'){
  const gantry=new THREE.Group();gantry.position.set(0,0,-37);parent.add(gantry);
  for(const x of [-14,14]){box(gantry,.65,6,.65,steel,x,3,0);box(gantry,.9,.35,.9,accent,x,6.1,0)}
  box(gantry,29,.55,.7,steel,0,6.2,0);box(gantry,8,.22,.25,accent,0,5.75,0);
  for(let x=-10;x<=10;x+=5){const lamp=new THREE.PointLight(0xffd98a,.55,8);lamp.position.set(x,5.3,1);gantry.add(lamp)}
 }else if(mapName==='canyon'){
  for(const [x,z,h] of [[-45,-30,8],[45,-30,7],[-45,30,7],[45,30,9]]){
   const spire=new THREE.Mesh(new THREE.DodecahedronGeometry(2.8,1),mat(0x80694d,.05,1));
   spire.position.set(x,h*.38,z);spire.scale.set(.8,h/5,.85);spire.rotation.y=x*.03;spire.castShadow=true;parent.add(spire);
   const cap=new THREE.Mesh(new THREE.DodecahedronGeometry(1.35,0),mat(0xa58a65,.05,1));cap.position.set(x,h*.82,z);cap.scale.set(.8,.65,.8);parent.add(cap);
  }
 }else{
  const mast=new THREE.Group();mast.position.set(0,0,-34);parent.add(mast);
  cylinder(mast,.28,.42,8,steel,0,4,0,10);cylinder(mast,2.1,2.1,.22,ice,0,.2,0,20);
  const dish=new THREE.Mesh(new THREE.SphereGeometry(1.45,16,10,0,Math.PI*2,0,Math.PI*.52),ice);dish.position.set(0,7.7,0);dish.rotation.x=-.3;mast.add(dish);
  const tip=new THREE.PointLight(0x9ed9ef,1.3,15);tip.position.y=8.2;mast.add(tip);
  for(let y=1;y<7;y+=2)box(mast,.12,.12,.12,accent,.45,y,0);
 }
}
function addHolidayDecorations(parent){
 const green=mat(0x164d36,.08,.9),lightGreen=mat(0x26724b,.08,.85),trunk=mat(0x62432e,.05,1),red=mat(0xb83c36,.15,.55),gold=mat(0xe4c078,.55,.3),white=mat(0xe8eef0,.05,.35);
 const trunkGeo=new THREE.CylinderGeometry(.3,.22,1.05,8),layerGeometries=[new THREE.ConeGeometry(1.35,1.55,9),new THREE.ConeGeometry(1.05,1.3,9),new THREE.ConeGeometry(.72,1.05,9)],starGeo=new THREE.OctahedronGeometry(.22),bulbGeo=new THREE.SphereGeometry(.095,7,6);
 const tree=(x,z,scale=1)=>{
  const g=new THREE.Group();g.position.set(x,0,z);g.scale.setScalar(scale);parent.add(g);
  const base=new THREE.Mesh(trunkGeo,trunk);base.position.y=.52;base.castShadow=true;g.add(base);
  const heights=[.775,1.4,1.945];
  for(let i=0;i<layerGeometries.length;i++){const cone=new THREE.Mesh(layerGeometries[i],i%2?lightGreen:green);cone.position.y=heights[i];cone.castShadow=true;g.add(cone)}
  const star=new THREE.Mesh(starGeo,gold);star.position.y=3.05;g.add(star);
  const colors=[red,gold,white];
  for(let i=0;i<9;i++){const a=i*2.4,y=.7+(i%3)*.72,r=.92-(i%3)*.19,b=new THREE.Mesh(bulbGeo,colors[i%3]);b.position.set(Math.cos(a)*r,y,Math.sin(a)*r);g.add(b)}
  return g;
 };
 const treeSpots=[[-54,-27],[-54,0],[-54,27],[54,-27],[54,0],[54,27],[-36,-41],[0,-41],[36,-41],[-36,41],[0,41],[36,41]];
 treeSpots.forEach(([x,z],i)=>{const g=tree(x,z,i%3===0?1.08:.92);if(i%3===0){const glow=new THREE.PointLight(0xffd18a,.75,9);glow.position.set(0,2.4,0);g.add(glow)}});
 const cablePoints=[];
 for(let i=0;i<=24;i++){const x=-57+i*4.75;cablePoints.push(new THREE.Vector3(x,5.6-Math.sin(i/24*Math.PI)*1.25,-42))}
 const cable=new THREE.Line(new THREE.BufferGeometry().setFromPoints(cablePoints),new THREE.LineBasicMaterial({color:0x273b32}));parent.add(cable);
 const bulbColors=[0xd94a42,0xf1c66d,0x78b8a0,0xdbe8ed];
 for(let i=0;i<=24;i+=2){const bulb=new THREE.Mesh(new THREE.SphereGeometry(.16,8,6),new THREE.MeshBasicMaterial({color:bulbColors[(i/2)%4]}));bulb.position.copy(cablePoints[i]);bulb.position.y-=.18;parent.add(bulb)}
 const giftSpots=[[-47,-34],[-47,34],[47,-34],[47,34],[-32,-39],[32,-39],[-32,39],[32,39]];
 const giftBodyGeo=new THREE.BoxGeometry(.9,.72,.82),giftRibbonGeo=new THREE.BoxGeometry(.16,.76,.86),giftTopGeo=new THREE.BoxGeometry(.92,.13,.16),giftBowGeo=new THREE.TorusGeometry(.18,.045,6,12);
 giftSpots.forEach(([x,z],i)=>{const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=i*.72;parent.add(g);const body=new THREE.Mesh(giftBodyGeo,i%2?red:green);body.position.y=.38;body.castShadow=true;g.add(body);const ribbon=new THREE.Mesh(giftRibbonGeo,gold);ribbon.position.y=.38;g.add(ribbon);const lid=new THREE.Mesh(giftTopGeo,gold);lid.position.y=.78;g.add(lid);const bow=new THREE.Mesh(giftBowGeo,gold);bow.position.set(0,.88,0);g.add(bow)});
 const snowman=new THREE.Group();snowman.position.set(45,0,0);parent.add(snowman);
 const lower=new THREE.Mesh(new THREE.SphereGeometry(.72,14,12),white);lower.position.y=.72;snowman.add(lower);
 const head=new THREE.Mesh(new THREE.SphereGeometry(.48,14,12),white);head.position.y=1.72;snowman.add(head);
 cylinder(snowman,.38,.38,.18,red,0,2.16,0,12);cylinder(snowman,.23,.23,.62,mat(0x202a29,.1,.7),0,2.52,0,12);
 const eyes=mat(0x18201e,.05,.4);for(const x of [-.16,.16]){const eye=new THREE.Mesh(new THREE.SphereGeometry(.055,8,6),eyes);eye.position.set(x,1.82,.42);snowman.add(eye)}
 const nose=new THREE.Mesh(new THREE.ConeGeometry(.1,.42,8),mat(0xe58b48,.05,.6));nose.position.set(0,1.68,.64);nose.rotation.x=Math.PI/2;snowman.add(nose);
 for(let y=.62;y<1.2;y+=.25){const button=new THREE.Mesh(new THREE.SphereGeometry(.07,7,6),eyes);button.position.set(0,y,.68);snowman.add(button)}
 const lantern=new THREE.PointLight(0xffd18a,1.1,10);lantern.position.set(0,2.7,0);snowman.add(lantern);
}
function applyWeather(){
 if(weatherGroup){disposeArenaBranch(weatherGroup);scene.remove(weatherGroup)}weatherGroup=new THREE.Group();scene.add(weatherGroup);
 const presets={clear:{count:0,fog:105,hemi:2.1,sun:2.3,color:0xa9c5d0,fogColor:0x9aadb0,size:.08,opacity:.5},rain:{count:190,fog:68,hemi:1.55,sun:.85,color:0xa9c5d0,fogColor:0x647987,size:.075,opacity:.65},snow:{count:145,fog:76,hemi:1.9,sun:1.15,color:0xe5edf0,fogColor:0x9caeb8,size:.14,opacity:.8},dust:{count:110,fog:52,hemi:1.35,sun:1.4,color:0xc9a879,fogColor:0x9a8060,size:.12,opacity:.35}};
 const p=presets[selectedWeather]||presets.clear;scene.fog.near=selectedWeather==='clear'?32:18;scene.fog.far=p.fog;scene.fog.color.setHex(p.fogColor);
 const hemi=scene.children.find(o=>o.isHemisphereLight),sun=scene.children.find(o=>o.isDirectionalLight);if(hemi)hemi.intensity=p.hemi;if(sun)sun.intensity=p.sun;
 if(p.count){const geo=new THREE.BufferGeometry(),positions=new Float32Array(p.count*3);for(let i=0;i<p.count;i++){positions[i*3]=(Math.random()-.5)*110;positions[i*3+1]=Math.random()*22+2;positions[i*3+2]=(Math.random()-.5)*90}geo.setAttribute('position',new THREE.BufferAttribute(positions,3));const points=new THREE.Points(geo,new THREE.PointsMaterial({color:p.color,size:p.size,transparent:true,opacity:p.opacity}));weatherGroup.add(points);weatherGroup.userData.points=points;weatherGroup.userData.kind=selectedWeather}
}
function updateWeather(dt){if(!weatherGroup?.userData.points||state!=='playing')return;const attr=weatherGroup.userData.points.geometry.attributes.position,kind=weatherGroup.userData.kind;for(let i=0;i<attr.count;i++){let y=attr.getY(i)-(kind==='snow'?dt*2.2:kind==='dust'?dt*.55:dt*17),x=attr.getX(i)+(kind==='snow'?Math.sin(clock.elapsedTime+i)*dt*.6:kind==='dust'?dt*1.1:dt*.8);if(y<0){y=22;x=(Math.random()-.5)*110}attr.setY(i,y);attr.setX(i,x)}attr.needsUpdate=true}
function blocked(x,z,r=1.6){if(!Number.isFinite(x)||!Number.isFinite(z)||Math.abs(x)>73-r||Math.abs(z)>49-r)return true;return obstacles.some(o=>Math.abs(x-o.x)<o.w/2+r&&Math.abs(z-o.z)<o.d/2+r)||destructibles.some(d=>Math.abs(x-d.mesh.position.x)<.65+r&&Math.abs(z-d.mesh.position.z)<.65+r)}
function hasLineOfSight(x1,z1,x2,z2){const dx=x2-x1,dz=z2-z1,dist=Math.hypot(dx,dz),steps=Math.ceil(dist/1.1);for(let i=2;i<steps-1;i++){const t=i/steps,x=x1+dx*t,z=z1+dz*t;if(obstacles.some(o=>Math.abs(x-o.x)<o.w/2+.2&&Math.abs(z-o.z)<o.d/2+.2))return false}return true}
function chooseEnemyHeading(e,targetX,targetZ,step){const goal=Math.atan2(-(targetX-e.position.x),-(targetZ-e.position.z)),offsets=[0,.35,-.35,.7,-.7,1.05,-1.05,1.4,-1.4,1.8,-1.8,2.35,-2.35,Math.PI];let best=null,bestScore=Infinity;for(const offset of offsets){const a=goal+offset,look=Math.max(3.2,step*4.5),x=e.position.x-Math.sin(a)*look,z=e.position.z-Math.cos(a)*look;if(blocked(x,z,1.7))continue;const nx=e.position.x-Math.sin(a)*Math.max(.7,step),nz=e.position.z-Math.cos(a)*Math.max(.7,step);if(blocked(nx,nz,1.55))continue;const remaining=Math.hypot(targetX-x,targetZ-z),turn=Math.abs(Math.atan2(Math.sin(a-e.rotation.y),Math.cos(a-e.rotation.y)));const score=remaining+turn*2.8+Math.abs(offset)*.35;if(score<bestScore){bestScore=score;best=a}}if(best!==null)return best;const reverse=goal+Math.PI;for(const offset of [0,.8,-.8,1.55,-1.55]){const a=reverse+offset,x=e.position.x-Math.sin(a)*2.5,z=e.position.z-Math.cos(a)*2.5;if(!blocked(x,z,1.35))return a}return e.rotation.y}
function moveEnemyWithCollision(e,heading,step,targetX,targetZ){
 const radius=e.userData.boss?1.95:1.55;
 const moveAt=angle=>{
  const nx=e.position.x-Math.sin(angle)*step,nz=e.position.z-Math.cos(angle)*step;
  if(!blocked(nx,nz,radius)){e.position.x=nx;e.position.z=nz;return true}
  const xFree=!blocked(nx,e.position.z,radius),zFree=!blocked(e.position.x,nz,radius);
  if(xFree||zFree){
   if(xFree&&zFree){
    const xScore=Math.hypot(targetX-nx,targetZ-e.position.z),zScore=Math.hypot(targetX-e.position.x,targetZ-nz);
    if(xScore<=zScore)e.position.x=nx;else e.position.z=nz;
   }else if(xFree)e.position.x=nx;else e.position.z=nz;
   return true;
  }
  return false;
 };
 if(moveAt(heading))return true;
 const alternate=chooseEnemyHeading(e,targetX,targetZ,step);
 if(Math.abs(Math.atan2(Math.sin(alternate-heading),Math.cos(alternate-heading)))>.08&&moveAt(alternate)){
  e.rotation.y=alternate;return true;
 }
 return false;
}
function keepTanksApart(){for(let i=0;i<enemies.length;i++){const e=enemies[i],dx=e.position.x-player.position.x,dz=e.position.z-player.position.z,d=Math.hypot(dx,dz);if(d<2.8&&d>.01){const push=(2.8-d)*.5,ex=e.position.x+dx/d*push,ez=e.position.z+dz/d*push,px=player.position.x-dx/d*push,pz=player.position.z-dz/d*push;if(!blocked(ex,ez,1.55))e.position.set(ex,0,ez);if(!blocked(px,pz,1.55)){player.position.x=px;player.position.z=pz}}for(let j=i+1;j<enemies.length;j++){const other=enemies[j],ox=e.position.x-other.position.x,oz=e.position.z-other.position.z,od=Math.hypot(ox,oz);if(od<2.8&&od>.01){const push=(2.8-od)*.25,ex=e.position.x+ox/od*push,ez=e.position.z+oz/od*push,ox2=other.position.x-ox/od*push,oz2=other.position.z-oz/od*push;if(!blocked(ex,ez,1.5))e.position.set(ex,0,ez);if(!blocked(ox2,oz2,1.5))other.position.set(ox2,0,oz2)}}}}
function spawnPlayer(preview=false){if(player)scene.remove(player);const s=stats[selectedClass],moduleBonus=window.BCSteelModules?.getBonuses?.()||{},equipmentBonus=window.BCSteelEquipment?.getBonuses?.()||{};player=buildTank(s.color,true);player.position.set(preview?12:0,preview?.32:0,preview?0:17);player.rotation.y=preview?-.55:0;player.userData.maxHp=s.hp+(permanentUpgrades.armor||0)*8+(moduleBonus.hp||0)+(equipmentBonus.hp||0);player.userData.hp=player.userData.maxHp;player.userData.damageBonus=(permanentUpgrades.cannon||0)*.05+(moduleBonus.damage||0)+(equipmentBonus.damage||0);player.userData.reloadBonus=(permanentUpgrades.reload||0)*.035+(moduleBonus.reload||0)+(equipmentBonus.reload||0);player.userData.speedBonus=(permanentUpgrades.engine||0)*.025+(moduleBonus.speed||0)+(equipmentBonus.speed||0);player.userData.aimBonus=(moduleBonus.aim||0)+(equipmentBonus.aim||0);player.userData.critChance=equipmentBonus.critChance||0;player.userData.damageReduction=equipmentBonus.damageReduction||0;player.userData.abilityCooldown=0;player.userData.abilityTime=0;player.userData.abilitySpeedBonus=0;player.userData.abilityDamageBonus=0;player.userData.abilityReloadBonus=0;player.userData.abilityDamageReduction=0;player.userData.specialLevel=permanentUpgrades.special||0;player.userData.fireCd=0;player.userData.driveVelocity=0;player.userData.prevDriveVelocity=0;player.userData.hullAngle=player.rotation.y;player.userData.turretAngle=0;player.userData.aimAngle=0;player.userData.recoil=0;player.userData.dodgeTime=0;scene.add(player);garagePreview=preview;paintHud();if(preview)setGarageCamera()}
function setGarageCamera(){if(!camera)return;const compact=matchMedia('(max-width: 680px)').matches;camera.fov=compact?48:64;camera.position.set(compact?13.1:13.5,compact?4.2:6.6,compact?7.4:10.5);camera.updateProjectionMatrix();camera.lookAt(12,1.05,0)}
function spawnAllies(){
 allies=[];const squad=[{color:0x718f9b,side:-1},{color:0x8e9b79,side:1}];
 for(let i=0;i<squad.length;i++){const spec=squad[i],a=buildTank(spec.color,false,.78);a.position.set(player.position.x+spec.side*5,0,player.position.z+5);a.rotation.y=0;a.userData.ally=true;a.userData.allySide=spec.side;a.userData.hp=105+(permanentUpgrades.special||0)*6;a.userData.maxHp=a.userData.hp;a.userData.damage=17*(1+(permanentUpgrades.special||0)*.03);a.userData.speed=5.1;a.userData.fireCd=.6+i*.45;a.userData.aimRate=2.8;allies.push(a);scene.add(a)}updateAllyCount();
}
function updateAllyCount(){const node=$('alliesValue');if(node)node.textContent=String(allies.length).padStart(2,'0')+' / 02'}

function drawTacticalRadar(){
 const canvas=$('tacticalRadar');if(!canvas||!player)return;const ctx=canvas.getContext('2d');if(!ctx)return;
 const w=canvas.width,h=canvas.height,cx=w/2,cy=h/2,px=player.position.x,pz=player.position.z,scale=Math.min((w-18)/140,(h-18)/96);
 ctx.clearRect(0,0,w,h);ctx.fillStyle='#07100c';ctx.fillRect(0,0,w,h);ctx.strokeStyle='#526c583f';ctx.lineWidth=1;
 for(let r=1;r<=3;r++){ctx.beginPath();ctx.arc(cx,cy,r*22,0,Math.PI*2);ctx.stroke()}
 ctx.beginPath();ctx.moveTo(cx,0);ctx.lineTo(cx,h);ctx.moveTo(0,cy);ctx.lineTo(w,cy);ctx.stroke();
 const point=(x,z)=>({x:THREE.MathUtils.clamp(cx+(x-px)*scale,8,w-8),y:THREE.MathUtils.clamp(cy+(z-pz)*scale,8,h-8)});
 if(selectedMode==='capture'){const o=point(0,0);ctx.strokeStyle='#d7cf8b';ctx.beginPath();ctx.arc(o.x,o.y,7*scale,0,Math.PI*2);ctx.stroke()}
 for(const a of allies){const p=point(a.position.x,a.position.z);ctx.fillStyle='#80c5a1';ctx.beginPath();ctx.arc(p.x,p.y,3.2,0,Math.PI*2);ctx.fill()}
 for(const e of enemies){const p=point(e.position.x,e.position.z);ctx.fillStyle=e.userData.boss?'#ff9b56':'#e36c57';ctx.save();ctx.translate(p.x,p.y);ctx.rotate(e.rotation.y);ctx.beginPath();ctx.moveTo(0,-5);ctx.lineTo(4,4);ctx.lineTo(-4,4);ctx.closePath();ctx.fill();ctx.restore()}
 for(const sh of shells){if(!sh.enemy)continue;const p=point(sh.mesh.position.x,sh.mesh.position.z);ctx.fillStyle='#ffb16b';ctx.fillRect(p.x-1.5,p.y-1.5,3,3)}
 ctx.save();ctx.translate(cx,cy);ctx.rotate(player.rotation.y);ctx.fillStyle='#f0d58f';ctx.beginPath();ctx.moveTo(0,-7);ctx.lineTo(5,6);ctx.lineTo(0,3);ctx.lineTo(-5,6);ctx.closePath();ctx.fill();ctx.restore();
 const near=enemies.reduce((best,e)=>Math.min(best,e.position.distanceTo(player.position)),Infinity),label=$('radarThreat');
 if(label){label.textContent=near<12?'УГРОЗА РЯДОМ':enemies.length?('ЦЕЛЕЙ: '+String(enemies.length).padStart(2,'0')):'СЕКТОР ЧИСТ';label.classList.toggle('alert',near<12)}
}

function updateAllies(dt){
 for(const a of [...allies]){const au=a.userData;if(au.healthBar){au.healthBar.quaternion.copy(camera.quaternion);const ratio=THREE.MathUtils.clamp(au.hp/au.maxHp,0,1);au.healthFill.scale.x=ratio;au.healthFill.position.x=-(1-ratio)*.89;au.healthFill.material.color.set(ratio>.55?0x75b77c:ratio>.25?0xd4a451:0xd45b4b)}
 const fx=player.position.x+au.allySide*5,fz=player.position.z+5,fd=Math.hypot(fx-a.position.x,fz-a.position.z);if(fd>3.1){const heading=Math.atan2(-(fx-a.position.x),-(fz-a.position.z)),delta=Math.atan2(Math.sin(heading-a.rotation.y),Math.cos(heading-a.rotation.y));a.rotation.y+=THREE.MathUtils.clamp(delta,-2.4*dt,2.4*dt);const step=Math.min(fd-2.7,au.speed*dt),nx=a.position.x-Math.sin(a.rotation.y)*step,nz=a.position.z-Math.cos(a.rotation.y)*step;if(!blocked(nx,nz,1.45)){a.position.x=nx;a.position.z=nz}else{const base=Math.atan2(-(fx-a.position.x),-(fz-a.position.z));for(const offset of [.55,-.55,1.05,-1.05,1.6,-1.6,Math.PI]){const angle=base+offset,tx=a.position.x-Math.sin(angle)*step,tz=a.position.z-Math.cos(angle)*step;if(!blocked(tx,tz,1.45)){a.rotation.y=angle;a.position.x=tx;a.position.z=tz;break}}}}
 let target=null,best=Infinity;for(const e of enemies){const d=a.position.distanceTo(e.position);if(d<best){best=d;target=e}}au.fireCd=Math.max(0,au.fireCd-dt);if(target){const dx=target.position.x-a.position.x,dz=target.position.z-a.position.z,dist=Math.hypot(dx,dz),world=Math.atan2(-dx,-dz),local=world-a.rotation.y,delta=Math.atan2(Math.sin(local-au.turret.rotation.y),Math.cos(local-au.turret.rotation.y));au.turret.rotation.y+=THREE.MathUtils.clamp(delta,-au.aimRate*dt,au.aimRate*dt);if(dist<32&&hasLineOfSight(a.position.x,a.position.z,target.position.x,target.position.z)&&Math.abs(delta)<.3&&au.fireCd<=0)fire(a,false)}
 }
}

const garageCosts={medium:0,scout:350,heavy:700,assault:1100,destroyer:1600,artillery:2200};
const garagePaintCosts={olive:0,desert:250,arctic:250,digital:500,overlord:650,wraith:700,abyss:800,toxin:650};
const garagePaintColors={olive:0x9e9a72,desert:0xb39a69,arctic:0xaebfc0,digital:0x65745d,overlord:0x672b32,wraith:0x8c9ca8,abyss:0x493a79,toxin:0x477b3c};
const garagePaintAccents={olive:0x59644b,desert:0x6d6048,arctic:0x687d83,digital:0x303d31,overlord:0x24171d,wraith:0x27343e,abyss:0x17142c,toxin:0x192b1b};
let garageSave={balance:0,unlocked:{medium:true,scout:false,heavy:false,assault:false,destroyer:false,artillery:false},selected:'medium',paint:'olive',unlockedPaints:{olive:true,desert:false,arctic:false,digital:false,overlord:false,wraith:false,abyss:false,toxin:false},bestKills:0};
let permanentUpgrades={armor:0,engine:0,cannon:0,reload:0,special:0};
window.addEventListener('bc-steel-modules-updated',()=>{if(state==='menu'&&player)spawnPlayer(true)});
window.addEventListener('bc-steel-cosmetics-updated',()=>{if(state==='menu'&&player)spawnPlayer(true)});
let garageLegacyImportSkippedUserId=null;
function legacyGarageStateForUser(uid){
 let legacy;try{legacy=JSON.parse(localStorage.getItem('bc_steel_garage_v1')||'null')}catch(e){legacy=null}
 if(!legacy||typeof legacy!=='object'||Array.isArray(legacy))return null;
 if(legacy._bcLegacyOwnerId&&legacy._bcLegacyOwnerId!==uid)return null;
 const meaningful=Number(legacy.credits||0)>0||Number(legacy.bestKills||0)>0||!!legacy.unlocked?.scout||!!legacy.unlocked?.heavy||!!legacy.unlockedPaints?.desert||!!legacy.unlockedPaints?.arctic||!!legacy.unlockedPaints?.digital||!!legacy.unlockedPaints?.overlord||!!legacy.unlockedPaints?.wraith||!!legacy.unlockedPaints?.abyss||!!legacy.unlockedPaints?.toxin||legacy.selected&&legacy.selected!=='medium'||legacy.paint&&legacy.paint!=='olive';
 if(!meaningful)return null;
 if(!legacy._bcLegacyOwnerId){legacy._bcLegacyOwnerId=uid;try{localStorage.setItem('bc_steel_garage_v1',JSON.stringify(legacy))}catch(e){}}
 const state={...legacy};delete state._bcLegacyOwnerId;return state;
}
function resetGarageLocal(){permanentUpgrades={armor:0,engine:0,cannon:0,reload:0,special:0};garageSave.balance=0;garageSave.unlocked={medium:true,scout:false,heavy:false,assault:false,destroyer:false,artillery:false};garageSave.selected='medium';garageSave.paint='olive';garageSave.unlockedPaints={olive:true,desert:false,arctic:false,digital:false,overlord:false,wraith:false,abyss:false,toxin:false};garageSave.bestKills=0;selectedClass='medium';}
function makeSteelRequestId(){if(window.crypto&&window.crypto.randomUUID)return window.crypto.randomUUID();return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=Math.random()*16|0;return(c==='x'?r:(r&3|8)).toString(16)})}
async function steelAction(action,payload={},requestId=null){
 let timer,storageKey=null,effectiveRequestId=requestId;
 try{
  const api=window.parent&&window.parent.BloodChaosSteelAPI;
  if(!api||typeof api.action!=='function')return{data:null,error:{message:'Сервер ангара недоступен.'}};
  const expectedUser=currentSteelUserId();
  if(action!=='load'){
   storageKey='bc_steel_pending_v1:'+String(expectedUser||'unknown')+':'+action+':'+JSON.stringify(payload||{});
   try{effectiveRequestId=localStorage.getItem(storageKey)||null}catch(e){effectiveRequestId=null}
   if(!effectiveRequestId){
    effectiveRequestId=requestId||makeSteelRequestId();
    try{localStorage.setItem(storageKey,effectiveRequestId)}catch(e){}
   }
  }
  const res=await Promise.race([
   Promise.resolve().then(()=>api.action(action,payload,effectiveRequestId)),
   new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Сервер ангара не ответил за 15 секунд. Операция могла завершиться на сервере; проверь состояние ангара перед повтором.')),15000)})
  ]);
  clearTimeout(timer);
  if(expectedUser&&currentSteelUserId()!==expectedUser)return{data:null,error:{message:'Аккаунт изменился во время запроса. Повтори действие в нужном аккаунте.'}};
  if(storageKey&&!res?.error){try{localStorage.removeItem(storageKey)}catch(e){}}
  if(storageKey&&res?.error&&isTerminalSteelFinishError(res.error)){try{localStorage.removeItem(storageKey)}catch(e){}}
  return res;
 }catch(e){clearTimeout(timer);return{data:null,error:{message:e?.message||'Ошибка связи с сервером.'}}}
}
function setGarageStatus(message){const el=$('garageStatus');if(el)el.textContent=message}
function isTerminalSteelFinishError(error){return String(error?.message||'').includes('Операция уже закрыта или не принадлежит аккаунту.')}
function applyGarageState(source){const s=source?.state||source;if(!s||typeof s!=='object')return;garageSave.balance=Math.max(0,Number(s.balance)||0);garageSave.unlocked={medium:true,scout:!!s.unlocked?.scout,heavy:!!s.unlocked?.heavy,assault:!!s.unlocked?.assault,destroyer:!!s.unlocked?.destroyer,artillery:!!s.unlocked?.artillery};garageSave.selected=garageSave.unlocked[s.selected]?s.selected:'medium';garageSave.unlockedPaints={olive:true,desert:!!s.unlockedPaints?.desert,arctic:!!s.unlockedPaints?.arctic,digital:!!s.unlockedPaints?.digital,overlord:!!s.unlockedPaints?.overlord,wraith:!!s.unlockedPaints?.wraith,abyss:!!s.unlockedPaints?.abyss,toxin:!!s.unlockedPaints?.toxin};garageSave.paint=garageSave.unlockedPaints[s.paint]?s.paint:'olive';garageSave.bestKills=Math.max(0,Number(s.bestKills)||0);selectedClass=garageSave.selected;try{window.parent.postMessage({type:'bc-steel-wallet-updated'},'*')}catch(e){}}
async function retryPendingSteelFinish(){
 let pending;try{pending=JSON.parse(localStorage.getItem(STEEL_PENDING_KEY)||'null')}catch(e){localStorage.removeItem(STEEL_PENDING_KEY);return false}
 if(!pending)return false;
 if(!pending.runId||!pending.requestId||!pending.userId){localStorage.removeItem(STEEL_PENDING_KEY);return false}
 if(!currentSteelUserId()||pending.userId!==currentSteelUserId()){setGarageStatus('ВОЙДИ В ТОТ ЖЕ АККАУНТ, ЧТОБЫ ВОССТАНОВИТЬ НАГРАДУ');return false}
 const res=await steelAction('finish',{run_id:pending.runId,kills:pending.kills,wave:pending.wave,bosses:pending.bosses,won:pending.won},pending.requestId);
 if(res.error){if(isTerminalSteelFinishError(res.error)){localStorage.removeItem(STEEL_PENDING_KEY);setGarageStatus('Предыдущая операция уже закрыта сервером.')}else setGarageStatus('Награда ожидает подтверждения сервера. Повтори попытку позже.');return false}
 localStorage.removeItem(STEEL_PENDING_KEY);applyGarageState(res.data?.state);steelOnline=true;setGarageStatus(res.data?.abandoned?'ПРЕДЫДУЩАЯ ОПЕРАЦИЯ ЗАКРЫТА БЕЗ НАГРАДЫ':'НАГРАДА ПОДТВЕРЖДЕНА СЕРВЕРОМ');if(!res.data?.abandoned)try{window.parent.postMessage({type:'bc-steel-reward-confirmed'},'*')}catch(e){}return true
}
async function loadGarage(){
 const uid=currentSteelUserId(),res=await steelAction('load',{});
 if(res.error||!res.data?.state){steelOnline=false;resetGarageLocal();setGarageStatus('ОФФЛАЙН · НАГРАДЫ НЕ СОХРАНЯЮТСЯ')}
 else{
  steelOnline=true;applyGarageState(res.data.state);
  if(uid&&garageLegacyImportSkippedUserId!==uid){
   const legacy=legacyGarageStateForUser(uid),api=window.parent&&window.parent.BloodChaosSteelAPI;
   if(legacy&&api&&typeof api.importLegacy==='function'){
    try{
     const imported=await api.importLegacy(legacy);
     if(imported?.data?.imported===true){
      const refreshed=await steelAction('load',{});
      if(!refreshed.error&&refreshed.data?.state)applyGarageState(refreshed.data.state);
      garageLegacyImportSkippedUserId=uid;setGarageStatus('СТАРЫЙ АНГАР ПЕРЕНЕСЁН · СЕРВЕР');
     }else if(imported?.data?.reason==='server_progress_exists'||imported?.data?.reason==='already_imported'){
      garageLegacyImportSkippedUserId=uid;
      if(imported.data.reason==='server_progress_exists')setGarageStatus('СТАРЫЙ АНГАР ОСТАВЛЕН В РЕЗЕРВЕ · СЕРВЕРНЫЙ ПРОГРЕСС СОХРАНЁН');
     }
    }catch(e){setGarageStatus('СТАРОЕ СОХРАНЕНИЕ АНГАРА СОХРАНЕНО · ПЕРЕНОС ПОВТОРИТСЯ ПОЗЖЕ')}
   }
  }
  await retryPendingSteelFinish()
  await retryPendingWaveRewards()
  await loadPermanentUpgrades()
 }
 refreshGarage();renderWorkshop()
}
function refreshGarage(){
 const balance=$('garageCredits');if(balance)balance.textContent=String(garageSave.balance);
 document.querySelectorAll('[data-paint]').forEach(b=>{const name=b.dataset.paint,open=!!garageSave.unlockedPaints[name];b.classList.toggle('selected',name===garageSave.paint);b.classList.toggle('locked',!open);const small=b.querySelector('small');if(small)small.textContent=open?(name==='olive'?'БАЗОВЫЙ':'ОТКРЫТ'):(garagePaintCosts[name]+' ◆')});
 document.querySelectorAll('[data-class]').forEach(b=>{const name=b.dataset.class,open=!!garageSave.unlocked[name],cost=garageCosts[name]||0;b.classList.toggle('locked',!open);b.classList.toggle('selected',name===selectedClass);const lock=b.querySelector('.garage-lock');if(lock)lock.textContent=open?'ОТКРЫТ':('ЗА '+cost+' ◆');const index=b.querySelector('.class-index');if(index)index.innerHTML=({medium:'01',scout:'02',heavy:'03',assault:'04',destroyer:'05',artillery:'06'}[name]||'--')+' · '+(open?'ДОСТУПЕН':'ЗАКРЫТ')+(open?'':' <span class="garage-lock">ЗА '+cost+' ◆</span>')});
}
const steelUpgradeCatalog=[
 {id:'armor',title:'УСИЛЕНИЕ БРОНИ',description:'+8 к максимальной прочности за уровень',base:140},
 {id:'engine',title:'ТУРБОДВИГАТЕЛЬ',description:'+2.5% к скорости за уровень',base:140},
 {id:'cannon',title:'УСИЛЕНИЕ ОРУДИЯ',description:'+5% к урону за уровень',base:180},
 {id:'reload',title:'СИСТЕМА ПЕРЕЗАРЯДКИ',description:'−3.5% времени перезарядки за уровень',base:180},
 {id:'special',title:'СИСТЕМА ПОДДЕРЖКИ',description:'+6 прочности и +3% урона союзникам за уровень',base:220}
];
function workshopStatus(message){const el=$('workshopStatus');if(el)el.textContent=message}
function applyPermanentUpgradeState(source){const state=source?.state||source;if(!state||typeof state!=='object')return;permanentUpgrades={armor:0,engine:0,cannon:0,reload:0,special:0};for(const item of steelUpgradeCatalog)permanentUpgrades[item.id]=Math.max(0,Math.min(10,Number(state.levels?.[item.id])||0));if(Number.isFinite(Number(state.balance)))garageSave.balance=Math.max(0,Number(state.balance));refreshGarage();window.dispatchEvent(new CustomEvent('bc-steel-effective-stats-updated'))}
async function loadPermanentUpgrades(){
 if(!steelOnline){permanentUpgrades={armor:0,engine:0,cannon:0,reload:0,special:0};workshopStatus('ВОЙДИ В АККАУНТ ДЛЯ ПОСТОЯННОГО РАЗВИТИЯ');renderWorkshop();return}
 const api=window.parent&&window.parent.BloodChaosSteelUpgradeAPI;if(!api||typeof api.action!=='function'){workshopStatus('СЕРВЕР МАСТЕРСКОЙ НЕДОСТУПЕН');return}
 const loaded=await api.action('load',null,null);if(loaded?.error||!loaded?.data?.state){workshopStatus(loaded?.error?.message||'НЕ УДАЛОСЬ ЗАГРУЗИТЬ УЛУЧШЕНИЯ');renderWorkshop();return}
 applyPermanentUpgradeState(loaded.data.state);
 for(const item of steelUpgradeCatalog){
  const key='bc_steel_upgrade_pending:'+String(currentSteelUserId()||'unknown')+':'+item.id;let requestId=null;try{requestId=localStorage.getItem(key)}catch(e){}
  if(!requestId)continue;
  const retried=await api.action('purchase',item.id,requestId);
  if(!retried?.error){try{localStorage.removeItem(key)}catch(e){}if(retried?.data?.state)applyPermanentUpgradeState(retried.data.state)}
 }
 workshopStatus('УЛУЧШЕНИЯ СИНХРОНИЗИРОВАНЫ · СЕРВЕР');renderWorkshop()
}
function renderWorkshop(){
 const wrap=$('workshopUpgrades');if(!wrap)return;wrap.replaceChildren();
 for(const item of steelUpgradeCatalog){const level=permanentUpgrades[item.id]||0,cost=item.base*(level+1),card=document.createElement('article');card.className='workshop-upgrade-card';
  const top=document.createElement('div');top.className='workshop-upgrade-top';const title=document.createElement('b');title.textContent=item.title;const rank=document.createElement('span');rank.textContent='LVL '+level+'/10';top.append(title,rank);
  const desc=document.createElement('p');desc.textContent=item.description;
  const progress=document.createElement('div');progress.className='workshop-progress';const fill=document.createElement('i');fill.style.width=(level*10)+'%';progress.append(fill);
  const buy=document.createElement('button');buy.type='button';buy.className='workshop-buy';buy.textContent=level>=10?'МАКСИМУМ':'УЛУЧШИТЬ · '+cost+' BC';buy.disabled=!steelOnline||level>=10||garageSave.balance<cost;buy.addEventListener('click',()=>purchasePermanentUpgrade(item.id));
  card.append(top,desc,progress,buy);wrap.append(card)
 }
}
async function purchasePermanentUpgrade(id){
 const item=steelUpgradeCatalog.find(x=>x.id===id);if(!item||!steelOnline)return;
 const api=window.parent&&window.parent.BloodChaosSteelUpgradeAPI;if(!api?.action){workshopStatus('СЕРВЕР МАСТЕРСКОЙ НЕДОСТУПЕН');return}
 const key='bc_steel_upgrade_pending:'+String(currentSteelUserId()||'unknown')+':'+id;let requestId=null;try{requestId=localStorage.getItem(key)}catch(e){}
 if(!requestId){requestId=makeSteelRequestId();try{localStorage.setItem(key,requestId)}catch(e){}}
 const result=await api.action('purchase',id,requestId);
 if(result?.error){workshopStatus(result.error.message||'ПОКУПКА НЕ ПОДТВЕРЖДЕНА');return}
 try{localStorage.removeItem(key)}catch(e){}applyPermanentUpgradeState(result?.data?.state);workshopStatus('УЛУЧШЕНИЕ ПРИОБРЕТЕНО · '+String(result?.data?.level||'')+'/10');renderWorkshop();if(state==='menu')spawnPlayer(true)
}
$('workshopOpen')?.addEventListener('click',()=>{const panel=$('workshopPanel');if(panel){panel.hidden=false;loadPermanentUpgrades()}});
$('workshopClose')?.addEventListener('click',()=>{const panel=$('workshopPanel');if(panel)panel.hidden=true});
async function selectGarageClass(name){
 if(!stats[name])return false;
 if(!steelOnline){if(name!=='medium'||!garageSave.unlocked[name]){setGarageStatus('ВОЙДИ В АККАУНТ ДЛЯ ПОКУПКИ ТАНКОВ');return false}selectedClass=name;garageSave.selected=name;refreshGarage();spawnPlayer(true);return true}
 const action=garageSave.unlocked[name]?'select_class':'buy_class';
 const res=await steelAction(action,{class:name},makeSteelRequestId());
 if(res.error){const hint=$('garageCredits');if(hint){hint.classList.remove('garage-pulse');void hint.offsetWidth;hint.classList.add('garage-pulse')}setGarageStatus(res.error.message||'Не удалось обновить ангар.');return false}
 applyGarageState(res.data?.state);refreshGarage();await window.BCSteelModules?.load?.();spawnPlayer(true);setGarageStatus('АНГАР СИНХРОНИЗИРОВАН · СЕРВЕР');return true
}
function spawnEnemy(){
 let x=0,z=0,foundSpawn=false;
 for(let attempt=0;attempt<30;attempt++){
  const side=Math.floor(Math.random()*4);
  x=side===0?-64:side===1?64:(Math.random()-.5)*116;
  z=side===2?-46:side===3?46:(Math.random()-.5)*90;
  if(!blocked(x,z,2.2)&&Math.hypot(x-player.position.x,z-player.position.z)>22){foundSpawn=true;break}
 }
 if(!foundSpawn){
  const candidates=[];
  for(let i=0;i<=16;i++){
   const t=-40+i*5;
   candidates.push({x:-68,z:t},{x:68,z:t},{x:t*1.65,z:-44},{x:t*1.65,z:44});
  }
  const safe=candidates.filter(p=>!blocked(p.x,p.z,2.2)&&Math.hypot(p.x-player.position.x,p.z-player.position.z)>22);
  safe.sort((a,b)=>Math.hypot(b.x-player.position.x,b.z-player.position.z)-Math.hypot(a.x-player.position.x,a.z-player.position.z));
  if(safe.length){x=safe[0].x;z=safe[0].z}
 }
 const boss=wave%5===0&&bossSpawnedWave!==wave;if(boss)bossSpawnedWave=wave;
 let type;
 if(boss){
  const archetypes=[
   {kind:'siege',label:'РАКЕТЧИК',color:0x9d4038,hp:300+wave*40,speed:2.8,damage:28,scale:1.38,rate:2.65,range:23,turn:1.1,aim:1.7},
   {kind:'hunter',label:'ПЕРЕХВАТЧИК',color:0x687d63,hp:235+wave*34,speed:4.7,damage:19,scale:1.2,rate:1.55,range:7,turn:2.2,aim:2.6},
   {kind:'artillery',label:'ЗАЛП',color:0x8c7960,hp:275+wave*38,speed:2.55,damage:15,scale:1.34,rate:3.25,range:25,turn:1.05,aim:1.55}
  ];
  type={role:'boss',...archetypes[(Math.floor(wave/5)-1)%archetypes.length]};
 }
 else{
  const roll=Math.random();
  if(wave>=3&&roll<.20)type={role:'flanker',label:'ФЛАНГЕР',color:0x69a18a,hp:48+wave*7,speed:5.7+Math.min(1.2,wave*.08),damage:7+wave,scale:.78,rate:1.65,range:11,turn:2.65,aim:2.35,flank:(Math.random()<.5?-1:1)};
  else if(wave>=2&&roll<.40)type={role:'scout',label:'РАЗВЕДЧИК',color:0x8eaa78,hp:42+wave*6,speed:6.4+Math.min(1,wave*.06),damage:6+wave,scale:.76,rate:1.35,range:9,turn:2.8,aim:2.5,flank:0};
  else if(wave>=4&&roll<.58)type={role:'artillery',label:'АРТИЛЛЕРИЯ',color:0x9b8064,hp:62+wave*8,speed:2.1,damage:10+wave*1.1,scale:.82,rate:3.2,range:28,turn:.95,aim:1.4,flank:0};
  else if(wave>=2&&roll<.78)type={role:'heavy',label:'ТЯЖЁЛЫЙ',color:0xb39a69,hp:115+wave*15,speed:2.55,damage:15+wave*1.3,scale:1.08,rate:2.65,range:19,turn:1.15,aim:1.55,flank:0};
  else type={role:'assault',label:'ШТУРМОВИК',color:0x97453e,hp:58+wave*9,speed:3.5+Math.min(.8,wave*.05),damage:8+wave,scale:.88,rate:2.05,range:14,turn:1.9,aim:2,flank:0};
 }
 const e=buildTank(type.color,false,type.scale);
 if(boss){
  const armor=mat(0x542e2b,.72,.38),edge=mat(0xc08a53,.65,.38),glow=mat(0xf06a43,.25,.3);
  for(const side of [-1,1]){
   const skirt=box(e.userData.hull,.32,.82,2.55,armor,side*1.35,.86,.05);skirt.rotation.z=side*-.035;
   const shoulder=box(e.userData.hull,.42,.55,.92,edge,side*1.28,1.42,-.9);shoulder.rotation.z=side*-.12;
   box(e.userData.hull,.16,.18,.7,glow,side*1.52,1.45,-.91);
   if(type.kind!=='hunter'){
    const pod=new THREE.Group();pod.position.set(side*1.05,1.58,-.12);e.userData.turret.add(pod);
    cylinder(pod,.22,.28,.8,armor,0,0,-.55,12);
    cylinder(pod,.13,.13,1.1,edge,0,0,-1.25,12);
    cylinder(pod,.18,.18,.2,glow,0,0,-1.82,12);
   }else{
    const ram=box(e.userData.hull,.42,.48,1.05,edge,side*1.12,1.08,-1.72);ram.rotation.x=-.18;
    const sensor=cylinder(e.userData.hull,.13,.13,.55,glow,side*.82,1.72,-.8,10);sensor.rotation.x=.25;
   }
   box(e.userData.hull,.34,.32,.42,armor,side*.88,.65,1.55);
  }
  const commandPlate=box(e.userData.turret,1.15,.18,.72,armor,0,.79,.22);commandPlate.rotation.x=-.08;
  const crest=box(e.userData.turret,.2,.48,.2,edge,0,1.08,-.05);
  for(let n=-1;n<=1;n++){const lamp=new THREE.PointLight(0xff573d,.65,4);lamp.position.set(n*.9,2.35,-.3);e.add(lamp)}
  e.userData.boss=true;e.userData.bossArmor=armor;e.userData.bossKind=type.kind;e.userData.dashTimer=3.5;e.userData.dashTime=0;
 }
 e.position.set(x,0,z);e.userData.hp=type.hp;e.userData.maxHp=type.hp;e.userData.speed=type.speed;e.userData.damage=type.damage;e.userData.fireCd=1+Math.random();e.userData.boss=boss;e.userData.rate=type.rate;e.userData.role=type.role;e.userData.roleLabel=type.label;e.userData.preferredRange=type.range;e.userData.turnRate=type.turn;e.userData.aimRate=type.aim;e.userData.flank=type.flank;e.userData.flankTimer=2+Math.random()*2;e.userData.aimOffset=(Math.random()-.5)*(boss?.13:.22);if(boss){e.userData.hp=type.hp*1.18;e.userData.maxHp=type.hp*1.18;showBossIntro(type.label)}scene.add(e);enemies.push(e);paintHud();
}
function showBossIntro(label){
 const panel=$('bossAlert');if(!panel)return;
 $('bossName').textContent=label||'ОСАДНЫЙ';$('bossHpText').textContent='100%';$('bossHpBar').style.width='100%';
 panel.classList.remove('show');void panel.offsetWidth;panel.classList.add('show');
 const notice=$('waveNotice');if(notice){notice.textContent='БОСС · ВОЛНА '+String(wave).padStart(2,'0');notice.classList.add('boss-notice','show');setTimeout(()=>notice.classList.remove('show','boss-notice'),2400)}
}
function hideBossIntro(){const panel=$('bossAlert');if(panel)panel.classList.remove('show')}
function paintHud(){const hp=$('hpValue'),bar=$('hpBar'),allKills=$('killsValue'),waveValue=$('waveValue'),waveKillsNode=$('waveKillsValue'),enemyValue=$('enemiesValue');if(hp)hp.textContent=Math.max(0,Math.ceil(player?.userData.hp||0));if(bar)bar.style.width=Math.max(0,(player?.userData.hp||0)/(player?.userData.maxHp||100)*100)+'%';if(allKills)allKills.textContent=kills;if(waveValue)waveValue.textContent=wave;if(waveKillsNode)waveKillsNode.textContent=String(waveKills).padStart(2,'0')+' / '+String(waveTarget).padStart(2,'0');if(enemyValue)enemyValue.textContent=enemies.length+' / '+waveTarget}
function updateObjectiveHud(){const labels={survival:['ВЫЖИВАНИЕ','УНИЧТОЖЬ ВСЕХ','7 ВОЛН · 3 BC ЗА ВРАГА · +300 BC ЗА ПОБЕДУ'],capture:['ЗАХВАТ СЕКТОРА','УДЕРЖИВАЙ ТОЧКУ','ЗОНА В ЦЕНТРЕ КАРТЫ'],defense:['ОБОРОНА ПОЗИЦИИ','ПРОДЕРЖИСЬ','НЕ ПОКИДАЙ ПОЛЕ БОЯ']};const v=labels[selectedMode]||labels.survival;$('objectiveLabel').textContent=v[0];$('objectiveValue').textContent=selectedMode==='capture'?'ЗАХВАТ '+Math.floor(objectiveProgress)+'%':selectedMode==='defense'?Math.ceil(objectiveTime)+' СЕКУНД':v[1];$('objectiveHint').textContent=v[2];$('briefMode').textContent=v[0];const bar=$('objectiveBar');if(bar)bar.style.width=(selectedMode==='capture'?objectiveProgress:selectedMode==='defense'?(objectiveTime/90*100):0)+'%'}
function playShotSound(){try{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;if(!shotAudio)shotAudio=new AC();if(shotAudio.state==='suspended')shotAudio.resume();const t=shotAudio.currentTime,master=shotAudio.createGain();master.gain.setValueAtTime(.0001,t);master.gain.exponentialRampToValueAtTime(.22,t+.008);master.gain.exponentialRampToValueAtTime(.0001,t+.34);master.connect(shotAudio.destination);const osc=shotAudio.createOscillator(),filter=shotAudio.createBiquadFilter();osc.type='sawtooth';osc.frequency.setValueAtTime(115,t);osc.frequency.exponentialRampToValueAtTime(42,t+.24);filter.type='lowpass';filter.frequency.setValueAtTime(720,t);filter.frequency.exponentialRampToValueAtTime(130,t+.28);osc.connect(filter);filter.connect(master);osc.start(t);osc.stop(t+.35);const n=Math.floor(shotAudio.sampleRate*.16),buf=shotAudio.createBuffer(1,n,shotAudio.sampleRate),data=buf.getChannelData(0);for(let i=0;i<n;i++)data[i]=(Math.random()*2-1)*(1-i/n);const noise=shotAudio.createBufferSource(),ng=shotAudio.createGain();ng.gain.setValueAtTime(.12,t);ng.gain.exponentialRampToValueAtTime(.0001,t+.16);noise.buffer=buf;noise.connect(ng);ng.connect(master);noise.start(t);noise.stop(t+.17)}catch(e){}}
function makeProjectileVisual(origin,dir,color,radius){
 const group=new THREE.Group();
 const core=new THREE.Mesh(new THREE.SphereGeometry(radius,10,8),new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:2.2,roughness:.28,metalness:.18}));
 group.add(core);
 const streak=new THREE.Mesh(new THREE.CylinderGeometry(radius*.16,radius*.48,1.35,8,1,true),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.62,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));
 streak.rotation.x=Math.PI/2;streak.position.z=.72;streak.scale.set(1,1,1);
 group.add(streak);group.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,-1),dir.clone().normalize());group.position.copy(origin);
 return group;
}
function addMuzzleFlash(origin,dir,color,power=1){
 const group=new THREE.Group();
 const flare=new THREE.Mesh(new THREE.ConeGeometry(.34*power,.95*power,9),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.72,blending:THREE.AdditiveBlending,depthWrite:false}));
 flare.rotation.x=-Math.PI/2;group.add(flare);
 const core=new THREE.Mesh(new THREE.SphereGeometry(.16*power,8,7),new THREE.MeshBasicMaterial({color:0xffe4ad,transparent:true,opacity:.95,blending:THREE.AdditiveBlending,depthWrite:false}));
 core.position.z=-.12;group.add(core);
 const light=new THREE.PointLight(color,3.8*power,7*power);group.add(light);
 group.position.copy(origin);group.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,-1),dir.clone().normalize());scene.add(group);effects.push({object:group,life:.13,muzzle:true});
}
function disposeProjectile(sh){
 if(!sh?.mesh)return;scene.remove(sh.mesh);
 sh.mesh.traverse?.(o=>{if(o.geometry)o.geometry.dispose();if(o.material){if(Array.isArray(o.material))o.material.forEach(m=>m.dispose());else o.material.dispose()}});
}
function fire(from,enemy=false){if(!from||from.userData.fireCd>0)return;if(!enemy&&from.userData.isPlayer)playShotSound();const shotDamage=enemy?from.userData.damage*.78:from.userData.ally?from.userData.damage:stats[selectedClass].damage*(1+(from.userData.damageBonus||0));const critical=!enemy&&from.userData.isPlayer&&Math.random()<(from.userData.critChance||0);const turret=from.userData.turret;const dir=new THREE.Vector3(0,0,-1).applyQuaternion(turret.getWorldQuaternion(new THREE.Quaternion())).normalize();if(enemy)dir.applyAxisAngle(new THREE.Vector3(0,1,0),(Math.random()-.5)*.11);const origin=from.position.clone().add(new THREE.Vector3(0,1.55,0)).addScaledVector(dir,2.1);if(from.userData.barrel)from.userData.recoil=.24;const shellColor=enemy?(from.userData.bossKind==='siege'?0xffa04b:0xff654b):0xffd18a;const mesh=makeProjectileVisual(origin,dir,shellColor,enemy?(from.userData.bossKind==='siege'?.28:.17):.2);scene.add(mesh);shells.push({mesh,dir,enemy,damage:shotDamage*(critical?1.75:1),life:3.4,speed:enemy?(from.userData.bossKind==='siege'?16:19.5):from.userData.ally?33:48});from.userData.fireCd=enemy?from.userData.rate:(stats[selectedClass].reload/1000)*(1-(from.userData.reloadBonus||0));addMuzzleFlash(origin,dir,enemy?0xff573d:0xffc777,enemy?1.08:1);}
function fireBossSalvo(from){
 const turret=from.userData.turret,base=new THREE.Vector3(0,0,-1).applyQuaternion(turret.getWorldQuaternion(new THREE.Quaternion())).normalize();
 const origin=from.position.clone().add(new THREE.Vector3(0,1.55,0)).addScaledVector(base,2.1);
 for(const spread of [-.19,0,.19]){
  const dir=base.clone().applyAxisAngle(new THREE.Vector3(0,1,0),spread);
  const mesh=makeProjectileVisual(origin,dir,0xffa05a,.19);scene.add(mesh);shells.push({mesh,dir,enemy:true,damage:from.userData.damage*.72,life:3.5,speed:27});
 }
 from.userData.fireCd=from.userData.rate;
 addMuzzleFlash(origin,base,0xff7548,1.25);
}
function showHitMarker(killed=false){const m=$('hitMarker');if(!m)return;m.classList.remove('show','kill');void m.offsetWidth;m.classList.add('show');if(killed)m.classList.add('kill')}
function burst(pos,color=0xe4b978,power=1){
 const g=new THREE.Group(),particles=[];
 const ring=new THREE.Mesh(new THREE.TorusGeometry(.42,.055,7,28),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.9}));
 ring.rotation.x=Math.PI/2;ring.position.y=.12;g.add(ring);
 for(let i=0;i<18;i++){
  const spark=i<13,material=new THREE.MeshBasicMaterial({color:spark?color:0x454b47,transparent:true,opacity:spark?1:.42});
  const radius=spark?(.055+Math.random()*.085)*power:(.18+Math.random()*.12)*power;
  const mesh=new THREE.Mesh(new THREE.SphereGeometry(radius,spark?7:9,spark?6:7),material);
  mesh.position.set((Math.random()-.5)*.55,Math.random()*.65,(Math.random()-.5)*.55);g.add(mesh);
  particles.push({mesh,vx:(Math.random()-.5)*(spark?7:1.6)*power,vy:(spark?1.2+Math.random()*5:.5+Math.random()*1.2)*power,vz:(Math.random()-.5)*(spark?7:1.6)*power,smoke:!spark});
 }
 g.position.copy(pos);scene.add(g);effects.push({object:g,life:.9,burst:true,ring,particles});
}
async function claimWaveReward(){
 const node=$('waveRewardNotice');if(!node)return;
 if(!activeRunId||!steelOnline||!activeRunUserId){node.textContent='ОФФЛАЙН · НАГРАДА ЗА ВОЛНУ НЕ СОХРАНЯЕТСЯ';return false}
 if(currentSteelUserId()!==activeRunUserId){node.textContent='ВОЙДИ В ИСХОДНЫЙ АККАУНТ ДЛЯ НАГРАДЫ';return false}
 const api=window.parent&&window.parent.BloodChaosSteelWaveAPI;if(!api||typeof api.action!=='function'){node.textContent='СЕРВЕР НАГРАД НЕДОСТУПЕН';return false}
 const key='bc_steel_wave_pending:'+activeRunUserId+':'+activeRunId+':'+wave;let pending=null;
 try{pending=JSON.parse(localStorage.getItem(key)||'null')}catch(e){}
 if(!pending||!pending.requestId){pending={requestId:makeSteelRequestId(),kills:Math.max(0,Number(waveKills)||0)};try{localStorage.setItem(key,JSON.stringify(pending))}catch(e){}}
 node.textContent='ПОДТВЕРЖДЕНИЕ ВОЛНЫ И УБИЙСТВ НА СЕРВЕРЕ…';
 let result;try{result=await api.action(activeRunId,wave,pending.kills,pending.requestId)}catch(error){node.textContent='НАГРАДА ОЖИДАЕТ СВЯЗИ · ЗАПРОС СОХРАНЁН';return false}
 if(result?.error){
  const message=String(result.error.message||'');
  if(message.includes('Недостаточно подтверждённых уничтожений')){try{localStorage.removeItem(key)}catch(e){}node.textContent='НАГРАДА НЕ ПОЛОЖЕНА · НЕДОСТАТОЧНО УНИЧТОЖЕНИЙ'}
  else node.textContent='НАГРАДА ОЖИДАЕТ СВЯЗИ · ЗАПРОС СОХРАНЁН';
  return false
 }
 try{localStorage.removeItem(key)}catch(e){}
 const data=result?.data||{},reward=Math.max(0,Number(data.reward_bc)||0);
 if(Number.isFinite(Number(data.state?.balance)))garageSave.balance=Math.max(0,Number(data.state.balance));
 runWaveRewards[wave]=reward;
 refreshGarage();node.textContent=reward>0?'+'+reward+' BCOIN · ВОЛНА ПОДТВЕРЖДЕНА':data.already_claimed?'НАГРАДА ЗА ЭТУ ВОЛНУ УЖЕ ПОЛУЧЕНА':'ВОЛНА ПОДТВЕРЖДЕНА · ДНЕВНОЙ ЛИМИТ ДОСТИГНУТ';
 try{window.parent.postMessage({type:'bc-steel-wallet-updated',rewardBC:reward},'*')}catch(e){}
 return true
}
async function retryPendingWaveRewards(){
 const api=window.parent&&window.parent.BloodChaosSteelWaveAPI,uid=currentSteelUserId();if(!api||typeof api.action!=='function'||!uid)return;
 const prefix='bc_steel_wave_pending:'+uid+':',keys=[];
 try{for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);if(key&&key.startsWith(prefix))keys.push(key)}}catch(e){return}
 for(const key of keys){
  const parts=key.split(':');const runId=parts[2],completedWave=Number(parts[3]);let pending=null;
  try{pending=JSON.parse(localStorage.getItem(key)||'null')}catch(e){}
  if(!pending||!pending.requestId||!Number.isFinite(Number(pending.kills))||!runId||!completedWave)continue;
  const result=await api.action(runId,completedWave,Number(pending.kills),pending.requestId);
  if(result?.error){if(String(result.error.message||'').includes('Недостаточно подтверждённых уничтожений')){try{localStorage.removeItem(key)}catch(e){}}continue}
  try{localStorage.removeItem(key)}catch(e){}
  const data=result?.data||{},reward=Math.max(0,Number(data.reward_bc)||0);
  if(Number.isFinite(Number(data.state?.balance)))garageSave.balance=Math.max(0,Number(data.state.balance));
  if(state==='upgrade'&&completedWave===wave){const node=$('waveRewardNotice');if(node)node.textContent=reward>0?'+'+reward+' BCOIN · ОТЛОЖЕННАЯ НАГРАДА ПОДТВЕРЖДЕНА':'НАГРАДА УЖЕ ПОЛУЧЕНА'}
  try{window.parent.postMessage({type:'bc-steel-wallet-updated',rewardBC:reward},'*')}catch(e){}
 }
 refreshGarage()
}
async function showUpgradeScreen(){
 if(wave>=7){state='upgrade';fireHeld=false;const notice=$('waveRewardNotice');if(notice)notice.textContent='7 ВОЛН ЗАЧИЩЕНО · ПРОВЕРЯЕМ НАГРАДУ…';if(!activeRunId){operationWon=true;await finish();return}const claimed=await claimWaveReward();if(claimed){operationWon=true;await finish();return}const panel=$('upgradeScreen'),wrap=$('upgradeChoices');if(wrap){wrap.innerHTML='';const retry=document.createElement('button');retry.className='upgrade-card';retry.innerHTML='<span class="upgrade-icon">◈</span><b>ПОВТОРИТЬ ПОДТВЕРЖДЕНИЕ</b><small>Семь волн пройдены. Награда сохранена и будет начислена после ответа сервера.</small><i>ПОВТОРИТЬ</i>';retry.addEventListener('click',async()=>{retry.disabled=true;if(await claimWaveReward()){operationWon=true;await finish()}else retry.disabled=false});wrap.appendChild(retry)}if(panel){$('upgradeWave').textContent='ПОБЕДА';panel.classList.remove('hidden')}return}
 state='upgrade';fireHeld=false;const panel=$('upgradeScreen'),wrap=$('upgradeChoices');if(!panel||!wrap)return;
 const elite=wave%5===0,source=elite?eliteUpgradePool:upgradePool,pool=[...source].sort(()=>Math.random()-.5).slice(0,3);wrap.innerHTML='';if(elite){const kicker=panel.querySelector('.result-kicker');if(kicker)kicker.innerHTML='BC <span>· ELITE BOSS REWARD</span>'}else{const kicker=panel.querySelector('.result-kicker');if(kicker)kicker.innerHTML='BC <span>· FIELD MODIFICATION</span>'}
 for(const item of pool){const level=upgradeLevels[item.id]||0,btn=document.createElement('button');btn.className='upgrade-card';btn.innerHTML='<span class="upgrade-icon">'+item.icon+'</span><b>'+item.name+'</b><small>'+item.desc+'</small><i>УЛУЧШЕНИЕ '+(level+1)+'</i>';btn.addEventListener('click',()=>applyUpgrade(item.id));wrap.appendChild(btn)}
 $('upgradeWave').textContent=String(wave+1).padStart(2,'0');panel.classList.remove('hidden');claimWaveReward();
}
function applyUpgrade(id){
 const u=player.userData;upgradeLevels[id]=(upgradeLevels[id]||0)+1;
 if(id==='armor'){u.maxHp+=30;u.hp=Math.min(u.maxHp,u.hp+30)}
 if(id==='field')u.hp=Math.min(u.maxHp,u.hp+45);
 if(id==='gun')u.reloadBonus=Math.min(.55,(u.reloadBonus||0)+.18);
 if(id==='caliber')u.damageBonus=(u.damageBonus||0)+.2;
 if(id==='engine')u.speedBonus=Math.min(.6,(u.speedBonus||0)+.15);
 if(id==='shield')u.shieldPoints=Math.min(150,(u.shieldPoints||0)+45);
 if(id==='drone')u.repairRate=(u.repairRate||0)+2.5;
 if(id==='critical')u.critChance=Math.min(.5,(u.critChance||0)+.08);
 if(id==='piercing')u.damageBonus=(u.damageBonus||0)+.15;
 if(id==='overdrive'){u.damageBonus=(u.damageBonus||0)+.25;u.speedBonus=Math.min(.7,(u.speedBonus||0)+.2)}
 if(id==='fortress'){u.maxHp+=40;u.hp=Math.min(u.maxHp,u.hp+40);u.shieldPoints=Math.min(180,(u.shieldPoints||0)+75)}
 if(id==='precision')u.critChance=Math.min(.6,(u.critChance||0)+.2);
 $('upgradeScreen').classList.add('hidden');wave++;waveKills=0;waveSpawned=0;waveTarget=4+wave*2;waveDuration=getWaveDuration(wave);waveTimer=waveDuration;waveBreak=0;spawnTimer=1.2;state='playing';paintHud();
 const notice=$('waveNotice');if(notice){notice.textContent='ВОЛНА '+String(wave).padStart(2,'0');notice.classList.add('show');setTimeout(()=>notice.classList.remove('show'),1500)}
}
async function finish(){
 if(finishPromise)return finishPromise;
 if(state==='over'&&!finishPending)return;
 hideBossIntro();state='over';fireHeld=false;
 const job=(async()=>{
  let awardBC=0,shownKills=kills,shownWave=wave,verifiedWon=false;
  let resultMessage=operationWon?'Цель операции достигнута.':'Боевой выезд завершён.';
  if(activeRunId){
   finishRequestId=finishRequestId||makeSteelRequestId();
   const pending={runId:activeRunId,requestId:finishRequestId,userId:activeRunUserId,kills,wave,bosses:bossKills,won:operationWon};
   try{localStorage.setItem(STEEL_PENDING_KEY,JSON.stringify(pending))}catch(e){}
   const res=currentSteelUserId()===activeRunUserId?await steelAction('finish',{run_id:activeRunId,kills,wave,bosses:bossKills,won:operationWon},finishRequestId):{data:null,error:{message:'Сессия аккаунта изменилась. Награда сохранена до возврата в исходный аккаунт.'}};
   if(res.error){
    if(isTerminalSteelFinishError(res.error)){localStorage.removeItem(STEEL_PENDING_KEY);activeRunId=null;activeRunUserId=null;finishPending=false;resultMessage+=' Эта операция уже закрыта сервером без повторной награды.';$('restartGame').textContent='НОВАЯ ОПЕРАЦИЯ'}
    else{finishPending=true;resultMessage+=' Сервер пока не подтвердил результат. Запрос сохранён; повтори начисление позже.';$('restartGame').textContent='ПОВТОРИТЬ НАЧИСЛЕНИЕ'}
   }else{
    localStorage.removeItem(STEEL_PENDING_KEY);
    const data=res.data||{};verifiedWon=!!data.won;applyGarageState(data.state);awardBC=Math.max(0,Number(data.reward_bc)||0);shownKills=Math.max(0,Number(data.validated_kills)||0);shownWave=Math.max(1,Number(data.validated_wave)||1);activeRunId=null;activeRunUserId=null;finishRequestId=null;finishPending=false;$('restartGame').textContent='ПОВТОРИТЬ ОПЕРАЦИЮ';
    if(data.abandoned)resultMessage+=' Слишком долгий перерыв: операция закрыта без награды.';
    else if(operationWon&&!verifiedWon)resultMessage+=' Сервер не подтвердил выполнение цели операции.';
    else if(!awardBC)resultMessage+=' Награда не начислена: проверь минимальное время операции и дневной лимит.';
    else resultMessage+=' Награда подтверждена сервером по длительности операции.';
    try{window.parent.postMessage({type:'bc-steel-reward-confirmed',rewardBC:awardBC},'*')}catch(e){}
   }
  }else resultMessage+=' ОФФЛАЙН-РЕЖИМ: серверные награды не сохраняются.';
  $('resultTitle').textContent=verifiedWon?'ОПЕРАЦИЯ ВЫПОЛНЕНА':operationWon?'РЕЗУЛЬТАТ НЕ ПОДТВЕРЖДЁН':'МАШИНА ПОТЕРЯНА';$('resultText').textContent=resultMessage;$('resultKills').textContent=String(shownKills).padStart(2,'0');$('resultWave').textContent=String(shownWave).padStart(2,'0');$('resultBC').textContent='+'+(awardBC+Object.values(runWaveRewards).reduce((sum,value)=>sum+Math.max(0,Number(value)||0),0))+' BC';refreshGarage();$('resultScreen').classList.remove('hidden');
 })();
 finishPromise=job;try{await job}finally{finishPromise=null}
}
let radarClock=0,waveTimer=15,waveDuration=15;
function getWaveDuration(n){if(n===1)return 18;if(n===2)return 25;if(n===3)return 32;return Math.min(95,32+(n-3)*5);}
function getArmorImpact(target,incomingDir,isPlayerTarget=false){
 if(!target||!incomingDir||!Number.isFinite(incomingDir.x)||!Number.isFinite(incomingDir.z))return{zone:'side',multiplier:1};
 const forward=new THREE.Vector3(0,0,-1).applyAxisAngle(new THREE.Vector3(0,1,0),target.rotation?.y||0);
 const towardShooter=new THREE.Vector3(-incomingDir.x,0,-incomingDir.z);
 if(towardShooter.lengthSq()<.0001)return{zone:'side',multiplier:1};
 const alignment=forward.dot(towardShooter.normalize());
 if(alignment>.55)return{zone:'front',multiplier:isPlayerTarget ? .72 : (target.userData?.role==='boss'||target.userData?.role==='heavy' ? .62 : .78)};
 if(alignment<-.55)return{zone:'rear',multiplier:isPlayerTarget?1.25:(target.userData?.role==='boss'||target.userData?.role==='heavy'?1.5:1.3)};
 return{zone:'side',multiplier:1};
}
function damagePlayer(amount,incomingDir=null){if(!player||!Number.isFinite(amount)||amount<=0)return;const u=player.userData,armor=getArmorImpact(player,incomingDir,true);let remaining=amount*armor.multiplier*(1-Math.max(0,Math.min(.2,u.damageReduction||0)));if((u.shieldPoints||0)>0){const absorbed=Math.min(u.shieldPoints,remaining);u.shieldPoints-=absorbed;remaining-=absorbed}if(remaining>0)u.hp=Math.max(0,u.hp-remaining);u.lastArmorImpact=armor.zone}
function update(dt){
 if(state!=='playing')return;const s=stats[selectedClass],u=player.userData;
 u.abilityCooldown=Math.max(0,(u.abilityCooldown||0)-dt);
 if((u.abilityTime||0)>0){u.abilityTime=Math.max(0,u.abilityTime-dt);if(u.abilityTime===0){u.speedBonus=Math.max(0,(u.speedBonus||0)-(u.abilitySpeedBonus||0));u.damageBonus=Math.max(0,(u.damageBonus||0)-(u.abilityDamageBonus||0));u.reloadBonus=Math.max(0,(u.reloadBonus||0)-(u.abilityReloadBonus||0));u.damageReduction=Math.max(0,(u.damageReduction||0)-(u.abilityDamageReduction||0));u.abilitySpeedBonus=0;u.abilityDamageBonus=0;u.abilityReloadBonus=0;u.abilityDamageReduction=0;const abilityButton=$('classAbilityButton');if(abilityButton)abilityButton.classList.remove('ability-active')}}
 const abilityButton=$('classAbilityButton'),abilityHint=$('classAbilityHint'),abilitySpec=classAbilities[selectedClass]||classAbilities.medium;
 if(abilityButton){abilityButton.disabled=(u.abilityCooldown||0)>0;abilityButton.querySelector('span').textContent=abilitySpec.name;if(abilityHint)abilityHint.textContent=(u.abilityCooldown||0)>0?'ПЕРЕЗАРЯДКА · '+Math.ceil(u.abilityCooldown)+' СЕК':'ГОТОВО · E'}
 const forward=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0),turn=(keys.KeyA||keys.ArrowLeft?1:0)-(keys.KeyD||keys.ArrowRight?1:0);u.dodgeTime=Math.max(0,(u.dodgeTime||0)-dt);const dodgeButton=$('dodgeButton');if(dodgeButton){dodgeButton.disabled=false;dodgeButton.classList.remove('cooling');dodgeButton.querySelector('small').textContent='БЕЗ ПЕРЕЗАРЯДКИ';}
 // Arcade tracked drive: clear acceleration, firm braking, and a predictable reverse gear.
 const effectiveSpeed=s.speed*(1+(u.speedBonus||0));const currentVelocity=u.driveVelocity||0,targetVelocity=forward*effectiveSpeed;
 const accelerating=forward!==0&&Math.sign(currentVelocity)===forward;
 const accel=forward===0?13:(currentVelocity!==0&&!accelerating?24:forward<0?9:11);
 u.driveVelocity=currentVelocity+(targetVelocity-currentVelocity)*(1-Math.exp(-accel*dt));
 const turnRate=s.turn*(Math.abs(currentVelocity)>1.1?.78:1);
 u.hullAngle=(u.hullAngle??player.rotation.y)+turn*turnRate*dt;player.rotation.y=u.hullAngle;
 const longitudinalAccel=(u.driveVelocity-(u.prevDriveVelocity??u.driveVelocity))/Math.max(dt,.001);u.prevDriveVelocity=u.driveVelocity;
 const suspensionBlend=1-Math.exp(-8*dt);u.hull.rotation.x+=(THREE.MathUtils.clamp(-longitudinalAccel*.0035,-.085,.085)-u.hull.rotation.x)*suspensionBlend;u.hull.rotation.z+=(-turn*.045-u.hull.rotation.z)*suspensionBlend;
 const speedValue=$('speedValue'),gearValue=$('gearValue');if(speedValue)speedValue.textContent=String(Math.round(Math.abs(u.driveVelocity)*7.2));if(gearValue)gearValue.textContent=u.driveVelocity>.25?'D · ВПЕРЁД':u.driveVelocity<-.25?'R · НАЗАД':'N · НЕЙТРАЛЬ';
 const move=u.driveVelocity*dt,dodgeStep=(u.dodgeTime>0?18*dt*(u.dodgeSign||1):0),dx=-Math.sin(u.hullAngle)*move+Math.cos(u.hullAngle)*dodgeStep,dz=-Math.cos(u.hullAngle)*move-Math.sin(u.hullAngle)*dodgeStep;
 const blockedByTank=(x,z)=>enemies.some(e=>Math.hypot(e.position.x-x,e.position.z-z)<2.65);
 // Slide along walls so a small collision does not freeze all movement.
 if(!blocked(player.position.x+dx,player.position.z+dz,1.5)&&!blockedByTank(player.position.x+dx,player.position.z+dz)){player.position.x+=dx;player.position.z+=dz}
 else {if(!blocked(player.position.x+dx,player.position.z,1.5)&&!blockedByTank(player.position.x+dx,player.position.z))player.position.x+=dx;if(!blocked(player.position.x,player.position.z+dz,1.5)&&!blockedByTank(player.position.x,player.position.z+dz))player.position.z+=dz;u.driveVelocity*=.35}
 u.aimAngle=0;u.aimBonus=Number.isFinite(u.aimBonus)?u.aimBonus:0; // Keep purchased module state compatible; player turret remains locked forward.
 if((u.repairRate||0)>0)u.hp=Math.min(u.maxHp,u.hp+u.repairRate*dt);
 u.turret.rotation.y=0;
 if(u.barrel){u.recoil=Math.max(0,(u.recoil||0)-dt*1.9*(1+THREE.MathUtils.clamp(Number(u.aimBonus)||0,0,.3)));u.barrel.position.z=-.34+(u.recoil||0);}
 u.fireCd=Math.max(0,u.fireCd-dt);const reloadRatio=THREE.MathUtils.clamp(1-u.fireCd/(s.reload/1000),0,1);$('reloadBar').style.width=(reloadRatio*100)+'%';$('reloadLabel').textContent=u.fireCd>0?'ПЕРЕЗАРЯДКА':'ГОТОВ К ВЫСТРЕЛУ';if(fireHeld||keys.Space)fire(player);
 updateAllies(dt);
 for(const e of enemies){
  const eu=e.userData;
  if(eu.healthBar){eu.healthBar.quaternion.copy(camera.quaternion);const ratio=THREE.MathUtils.clamp(eu.hp/eu.maxHp,0,1);eu.healthFill.scale.x=ratio;eu.healthFill.position.x=-(1-ratio)*.89;eu.healthFill.material.color.set(ratio>.55?0x75b77c:ratio>.25?0xd4a451:0xd45b4b)}
  if(eu.boss){const ratio=THREE.MathUtils.clamp(eu.hp/eu.maxHp,0,1),bar=$('bossHpBar'),label=$('bossHpText');if(bar)bar.style.width=(ratio*100)+'%';if(label)label.textContent=Math.ceil(ratio*100)+'%';}
  if(eu.boss&&eu.hp/eu.maxHp<=.35&&!eu.enraged){eu.enraged=true;eu.speed*=1.24;eu.rate=Math.max(.85,eu.rate*.82);eu.damage*=1.12;burst(e.position.clone().add(new THREE.Vector3(0,1.1,0)),0xff7048,2.1);const notice=$('waveNotice');if(notice){notice.textContent='БОСС · КРИТИЧЕСКАЯ ФАЗА';notice.classList.add('boss-notice','show');setTimeout(()=>notice.classList.remove('show','boss-notice'),2600)}}
  const dxp=player.position.x-e.position.x,dzp=player.position.z-e.position.z,dist=Math.hypot(dxp,dzp),ang=Math.atan2(-dxp,-dzp),visible=hasLineOfSight(e.position.x,e.position.z,player.position.x,player.position.z);
  eu.fireCd=Math.max(0,eu.fireCd-dt);
  let targetX=player.position.x,targetZ=player.position.z;
  if(eu.role==='flanker'){
   eu.flankTimer-=dt;if(eu.flankTimer<=0){eu.flank*=-1;eu.flankTimer=3.5+Math.random()*2.5}
   const sideX=-dzp/Math.max(1,dist),sideZ=dxp/Math.max(1,dist);
   targetX+=sideX*eu.flank*9;targetZ+=sideZ*eu.flank*9;
  }
  const targetDist=Math.hypot(targetX-e.position.x,targetZ-e.position.z);
  const desiredRange=eu.preferredRange||14;
  let desired=ang;
  if(eu.role==='flanker')desired=Math.atan2(-(targetX-e.position.x),-(targetZ-e.position.z));
  else if(eu.role==='heavy'||eu.role==='boss'||eu.role==='artillery')desired=dist>desiredRange+2?ang:dist<desiredRange-3?ang+Math.PI:ang;
  else desired=dist>desiredRange?ang:dist<desiredRange-2?ang+Math.PI:ang;
  if(eu.bossKind==='hunter'){
   eu.dashTimer-=dt;if(eu.dashTimer<=0&&dist>5){eu.dashTime=.72;eu.dashTimer=4.8}
   eu.dashTime=Math.max(0,eu.dashTime-dt);
  }
  const bossSpeed=eu.bossKind==='hunter'&&eu.dashTime>0?eu.speed*2.15:eu.speed;
  const step=(eu.boss?bossSpeed:eu.speed)*dt;
  const shouldMove=eu.role==='flanker'?targetDist>3.5:(eu.role==='boss'&&eu.bossKind==='hunter'?dist>3.4:(eu.role==='heavy'||eu.role==='boss'||eu.role==='artillery'?Math.abs(dist-desiredRange)>2.8:Math.abs(dist-desiredRange)>1.8));
  if(shouldMove){
   let heading=desired;
   if(blocked(e.position.x-Math.sin(heading)*Math.max(3.2,step*4),e.position.z-Math.cos(heading)*Math.max(3.2,step*4),1.65))heading=chooseEnemyHeading(e,targetX,targetZ,step);
   const turnDelta=Math.atan2(Math.sin(heading-e.rotation.y),Math.cos(heading-e.rotation.y));
   e.rotation.y+=THREE.MathUtils.clamp(turnDelta,-(eu.turnRate||1.8)*dt,(eu.turnRate||1.8)*dt);
   moveEnemyWithCollision(e,e.rotation.y,step,targetX,targetZ);
  }
  const turretGoal=ang+(eu.aimOffset||0)-e.rotation.y,turretDelta=Math.atan2(Math.sin(turretGoal-eu.turret.rotation.y),Math.cos(turretGoal-eu.turret.rotation.y));
  eu.turret.rotation.y+=THREE.MathUtils.clamp(turretDelta,-(eu.aimRate||2)*dt,(eu.aimRate||2)*dt);
  const firingRange=eu.role==='artillery'?39:eu.role==='scout'?23:eu.role==='flanker'?26:eu.role==='heavy'?34:eu.role==='boss'?36:29;
  const aimWindow=eu.role==='artillery'?.2:eu.role==='heavy'?.2:eu.role==='boss'?.26:.34;
  if(dist<firingRange&&visible&&eu.fireCd<=0&&Math.abs(turretDelta)<aimWindow){if(eu.bossKind==='artillery')fireBossSalvo(e);else fire(e,true)}
  if(dist<3.2&&Math.random()<dt*.5){damagePlayer(8*dt,new THREE.Vector3(player.position.x-e.position.x,0,player.position.z-e.position.z).normalize());paintHud()}
 }
 keepTanksApart();
 // Keep enemy hulls from passing through the two existing escort tanks.
 for(const e of enemies)for(const ally of allies){
  const dx=e.position.x-ally.position.x,dz=e.position.z-ally.position.z,dist=Math.hypot(dx,dz),minimum=e.userData.boss?3.35:2.85;
  if(dist>0.01&&dist<minimum){
   const push=Math.min(.38,(minimum-dist)*.42),nx=e.position.x+dx/dist*push,nz=e.position.z+dz/dist*push;
   if(!blocked(nx,nz,e.userData.boss?1.95:1.55)){e.position.x=nx;e.position.z=nz}
  }
 }
 for(let i=shells.length-1;i>=0;i--){const sh=shells[i];sh.life-=dt;sh.mesh.position.addScaledVector(sh.dir,(sh.speed||(sh.enemy?24:36))*dt);let crateHit=-1;for(let ci=destructibles.length-1;ci>=0;ci--){const crate=destructibles[ci].mesh;if(Math.abs(sh.mesh.position.x-crate.position.x)<.58&&Math.abs(sh.mesh.position.z-crate.position.z)<.58&&Math.abs(sh.mesh.position.y-crate.position.y)<1.05){crateHit=ci;break}}if(crateHit>=0){const item=destructibles[crateHit];item.hp--;burst(sh.mesh.position,0xd7b16c,.7);if(item.hp<=0){const pos=item.mesh.position.clone();scene.remove(item.mesh);destructibles.splice(crateHit,1);burst(pos,0xc49b62,1.35)}disposeProjectile(sh);shells.splice(i,1);continue}if(blocked(sh.mesh.position.x,sh.mesh.position.z,.25)){burst(sh.mesh.position,0x9b9b80,.65);disposeProjectile(sh);shells.splice(i,1);continue}let hitTarget=null;if(sh.enemy){if((u.dodgeTime||0)<=0&&sh.mesh.position.distanceTo(player.position.clone().add(new THREE.Vector3(0,1,0)))<1.5)hitTarget=player;else for(const a of allies){if(sh.mesh.position.distanceTo(a.position.clone().add(new THREE.Vector3(0,1,0)))<1.8){hitTarget=a;break}}}else{for(const e of enemies){if(sh.mesh.position.distanceTo(e.position.clone().add(new THREE.Vector3(0,1,0)))<2.1){hitTarget=e;break}}}if(hitTarget){const armorImpact=getArmorImpact(hitTarget,sh.dir,hitTarget===player);if(hitTarget!==player){hitTarget.userData.hp-=sh.damage*armorImpact.multiplier;hitTarget.userData.lastArmorImpact=armorImpact.zone;if(!hitTarget.userData.ally)showHitMarker(hitTarget.userData.hp<=0)}const impactColor=armorImpact.zone==='front'?0x9bb7c8:armorImpact.zone==='rear'?0xffd18a:(sh.enemy?0xe35b43:0xe4b978);burst(sh.mesh.position,impactColor,armorImpact.zone==='rear'?1.15:.85);disposeProjectile(sh);shells.splice(i,1);if(hitTarget===player){damagePlayer(sh.damage,sh.dir);const flash=$('damageFlash');if(flash){flash.classList.remove('hit');void flash.offsetWidth;flash.classList.add('hit')}paintHud()}else if(hitTarget.userData.ally){if(hitTarget.userData.hp<=0){const ai=allies.indexOf(hitTarget);if(ai>=0)allies.splice(ai,1);scene.remove(hitTarget);updateAllyCount();burst(hitTarget.position,0x829b9b,1.2)}}else if(hitTarget.userData.hp<=0){const wasBoss=!!hitTarget.userData.boss;const idx=enemies.indexOf(hitTarget);if(idx>=0)enemies.splice(idx,1);scene.remove(hitTarget);kills++;waveKills++;if(wasBoss){bossKills++;hideBossIntro();burst(hitTarget.position,0xf0a65a,1.8)}paintHud()}continue}if(sh.life<=0||Math.abs(sh.mesh.position.x)>70||Math.abs(sh.mesh.position.z)>48){disposeProjectile(sh);shells.splice(i,1)}}
 updateWeather(dt);
 for(let i=effects.length-1;i>=0;i--){const f=effects[i];f.life-=dt;if(f.burst){for(const p of f.particles||[]){p.mesh.position.x+=p.vx*dt;p.mesh.position.y+=p.vy*dt;p.mesh.position.z+=p.vz*dt;p.vy-=(p.smoke?1.4:9.5)*dt;if(p.smoke)p.mesh.scale.multiplyScalar(1+dt*1.8);p.mesh.material.opacity=Math.max(0,f.life/(p.smoke?.9:.72))}if(f.ring){f.ring.scale.multiplyScalar(1+dt*2.6);f.ring.material.opacity=Math.max(0,f.life/.9)}}if(f.life<=0){scene.remove(f.object);f.object.traverse?.(o=>{if(o.geometry&&o.geometry!==f.ring?.geometry)o.geometry.dispose();if(o.material&&o.material!==mats.dark)o.material.dispose()});effects.splice(i,1)}}
 if(selectedMode==='capture'){const inZone=Math.hypot(player.position.x,player.position.z)<7.1,contested=enemies.some(e=>Math.hypot(e.position.x,e.position.z)<9);if(inZone&&!contested)objectiveProgress=Math.min(100,objectiveProgress+dt*2.6);else if(contested)objectiveProgress=Math.max(0,objectiveProgress-dt*1.1);if(objectiveProgress>=100){operationWon=true;finish()}}
 if(selectedMode==='defense'){objectiveTime=Math.max(0,objectiveTime-dt);if(objectiveTime<=0){operationWon=true;finish()}}
 if(selectedMode!=='survival'){spawnTimer-=dt;if(spawnTimer<=0&&enemies.length<Math.min(3+Math.ceil(wave*.7),8)){spawnEnemy();spawnTimer=Math.max(1.05,2.45-wave*.06)}}
 else if(waveBreak>0){waveBreak-=dt;if(waveBreak<=0&&enemies.length===0){waveBreak=0;showUpgradeScreen()}else if(waveBreak<=0){waveBreak=.25}}else{waveTimer=Math.max(0,waveTimer-dt);spawnTimer-=dt;const maxActive=Math.min(3+Math.ceil(wave*.55),9);if(waveSpawned<waveTarget&&spawnTimer<=0&&enemies.length<maxActive){spawnEnemy();waveSpawned++;paintHud();spawnTimer=Math.max(.68,2.35-wave*.055)}if(waveTimer<=0&&waveSpawned>=waveTarget){waveBreak=5;spawnTimer=99}}
 radarClock+=dt;if(radarClock>=.12){radarClock=0;drawTacticalRadar()}const waveTimerNode=$('waveTimerValue');if(waveTimerNode){if(waveBreak>0)waveTimerNode.textContent='СЛЕД. ВОЛНА '+String(Math.ceil(waveBreak)).padStart(2,'0')+'s';else if(waveTimer<=0)waveTimerNode.textContent='ЗАЧИСТКА · '+enemies.length;else waveTimerNode.textContent='ДО ВОЛНЫ '+String(Math.ceil(waveTimer)).padStart(2,'0')+'s';}
 updateObjectiveHud();
 if(u.hp<=0)finish();
 const speedFactor=Math.min(1,Math.abs(u.driveVelocity||0)/(s.speed*(1+(u.speedBonus||0))));const targetYaw=player.rotation.y;const yawDelta=Math.atan2(Math.sin(targetYaw-cameraYaw),Math.cos(targetYaw-cameraYaw));cameraYaw+=yawDelta*(1-Math.exp(-4.8*dt));const desired=new THREE.Vector3(player.position.x+Math.sin(cameraYaw)*12.5,9.3+speedFactor*1.1,player.position.z+Math.cos(cameraYaw)*16);camera.position.lerp(desired,1-Math.pow(.00012,dt));camera.lookAt(player.position.x,1.15,player.position.z);
}
function render(){if(renderer)renderer.render(scene,camera)}
let lastRenderAt=0;function animate(){if(document.hidden){raf=0;return}raf=requestAnimationFrame(animate);const now=performance.now(),frameLimit=state==='menu'?33:(matchMedia('(pointer:coarse)').matches?20:0);if(frameLimit&&now-lastRenderAt<frameLimit)return;lastRenderAt=now;const dt=Math.min(clock.getDelta(),.04);if(state==='playing')update(dt);else if(state==='menu'&&garagePreview&&player&&!garageDragging){player.rotation.y+=dt*.16;player.userData.turret.rotation.y=0;}render()}
function showClassAbilityNotice(message){const notice=$('waveNotice');if(!notice)return;notice.textContent=message;notice.classList.add('show');window.setTimeout(()=>notice.classList.remove('show'),1700)}
function useClassAbility(){
 if(state!=='playing'||!player)return false;
 const u=player.userData,ability=classAbilities[selectedClass]||classAbilities.medium;
 if((u.abilityCooldown||0)>0)return false;
 if(selectedClass==='medium'){
  const restored=Math.min(u.maxHp-u.hp,Math.round(u.maxHp*.28));u.hp+=restored;
  showClassAbilityNotice('ПОЛЕВОЙ РЕМОНТ · +'+restored+' HP');
 }else{
  u.abilitySpeedBonus=ability.speed||0;u.abilityDamageBonus=ability.damage||0;u.abilityReloadBonus=ability.reload||0;u.abilityDamageReduction=ability.reduction||0;
  u.speedBonus=(u.speedBonus||0)+u.abilitySpeedBonus;u.damageBonus=(u.damageBonus||0)+u.abilityDamageBonus;u.reloadBonus=(u.reloadBonus||0)+u.abilityReloadBonus;u.damageReduction=(u.damageReduction||0)+u.abilityDamageReduction;
  u.abilityTime=ability.duration||4;showClassAbilityNotice(ability.name+' АКТИВИРОВАНА');
 }
 u.abilityCooldown=24;
 const button=$('classAbilityButton');if(button){button.classList.add('ability-active');button.querySelector('span').textContent=ability.name;button.querySelector('small').textContent='ПЕРЕЗАРЯДКА · 24 СЕК'}
 return true;
}
function tryDodge(){if(state!=='playing'||!player)return;const u=player.userData;u.dodgeTime=.34;u.dodgeSign=keys.KeyA?-1:keys.KeyD?1:(dodgeSide*=-1);u.driveVelocity*=.72;burst(player.position.clone().add(new THREE.Vector3(0,.5,0)),0x91c6c0,.9);const b=$('dodgeButton');if(b){b.classList.add('dodge-active');setTimeout(()=>b.classList.remove('dodge-active'),180)}}
function resetBattle(){hideBossIntro();enemies.forEach(e=>scene.remove(e));allies.forEach(a=>scene.remove(a));shells.forEach(s=>scene.remove(s.mesh));effects.forEach(f=>scene.remove(f.object));enemies=[];allies=[];shells=[];effects=[];bossSpawnedWave=0;wave=1;kills=0;bossKills=0;waveKills=0;waveSpawned=0;waveTarget=selectedMode==='survival'?4+wave*2:999999;waveDuration=getWaveDuration(1);waveTimer=waveDuration;waveBreak=0;spawnTimer=1;fireHeld=false;objectiveProgress=0;objectiveTime=90;operationWon=false;upgradeLevels={armor:0,gun:0,caliber:0,engine:0,field:0,shield:0,drone:0,critical:0,piercing:0,overdrive:0,fortress:0,precision:0};$('upgradeScreen').classList.add('hidden');spawnPlayer(false);spawnAllies();paintHud();$('resultScreen').classList.add('hidden');state='playing';updateObjectiveHud();}
async function begin(){
 if(state==='starting'||state==='playing')return;
 runWaveRewards={};
 state='starting';$('startGame').disabled=true;
 let pendingRun=false;const existingPending=localStorage.getItem(STEEL_PENDING_KEY);if(existingPending){await retryPendingSteelFinish();pendingRun=!!localStorage.getItem(STEEL_PENDING_KEY)}
 const res=pendingRun?{error:{message:'Предыдущий результат ожидает восстановления'}}:await steelAction('start',{mode:selectedMode,map:selectedMap,class:selectedClass},makeSteelRequestId());
 if(res.error){activeRunId=null;activeRunUserId=null;steelOnline=false;setGarageStatus(pendingRun?'ПРЕДЫДУЩАЯ НАГРАДА ОЖИДАЕТ СВЯЗИ · НОВЫЙ БОЙ БЕЗ НАГРАД':'ОФФЛАЙН · БОЙ ДОСТУПЕН, НАГРАДЫ ПОКА НЕ СОХРАНЯЮТСЯ')}
 else{activeRunId=res.data?.run_id||null;activeRunUserId=currentSteelUserId();if(!activeRunId){activeRunUserId=null;steelOnline=false;setGarageStatus('БОЙ ДОСТУПЕН · СЕРВЕР НЕ ВЫДАЛ НОМЕР ОПЕРАЦИИ')}else{steelOnline=true;applyGarageState(res.data?.state);setGarageStatus('ОПЕРАЦИЯ ЗАРЕГИСТРИРОВАНА НА СЕРВЕРЕ')}}
 finishPending=false;finishRequestId=null;buildArena();resetBattle();$('menuScreen').classList.add('hidden');$('resultScreen').classList.add('hidden');$('startGame').disabled=false
}
function returnToHangar(){if(state==='playing'||state==='starting'){if(activeRunId&&currentSteelUserId()===activeRunUserId)steelAction('abandon',{run_id:activeRunId},makeSteelRequestId());activeRunId=null;activeRunUserId=null;finishPending=false;finishRequestId=null;finishPromise=null}state='menu';fireHeld=false;keys={};document.exitPointerLock?.();hideBossIntro();enemies.forEach(e=>scene.remove(e));allies.forEach(a=>scene.remove(a));shells.forEach(s=>scene.remove(s.mesh));effects.forEach(f=>scene.remove(f.object));enemies=[];allies=[];shells=[];effects=[];$('upgradeScreen')?.classList.add('hidden');$('resultScreen')?.classList.add('hidden');$('errorScreen')?.classList.add('hidden');$('menuScreen')?.classList.add('hidden');const hangar=$('hangarScreen');if(hangar)hangar.hidden=false;else $('menuScreen')?.classList.remove('hidden');if(player){spawnPlayer(true);setGarageCamera()}if(currentSteelUserId())loadGarage();else{resetGarageLocal();refreshGarage()} }
function closeGame(){try{window.parent.postMessage({type:'bc-steel-exit'},'*')}catch(e){}}
function bindStick(id,onMove){const el=$(id),knob=el.querySelector('i');let active=null;function move(ev){const r=el.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2,dx=ev.clientX-cx,dy=ev.clientY-cy,max=r.width*.34,len=Math.hypot(dx,dy),k=len>max?max/len:1,x=dx*k,y=dy*k;knob.style.transform='translate(calc(-50% + '+x+'px),calc(-50% + '+y+'px))';onMove(x/max,y/max)}function stop(){active=null;knob.style.transform='translate(-50%,-50%)';onMove(0,0)}el.addEventListener('pointerdown',e=>{active=e.pointerId;el.setPointerCapture(active);move(e)});el.addEventListener('pointermove',e=>{if(e.pointerId===active)move(e)});['pointerup','pointercancel','lostpointercapture'].forEach(n=>el.addEventListener(n,stop))}
async function init(){
 try{const lowPower=matchMedia('(max-width: 760px)').matches||(navigator.hardwareConcurrency||4)<=4;renderer=new THREE.WebGLRenderer({antialias:!lowPower,alpha:false,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio||1,lowPower?1:1.35));cameraYaw=0;renderer.setSize(viewport.clientWidth||innerWidth,viewport.clientHeight||innerHeight,false);renderer.shadowMap.enabled=!lowPower;renderer.shadowMap.type=lowPower?THREE.BasicShadowMap:THREE.PCFSoftShadowMap;renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;renderer.domElement.style.filter='saturate(1.08) contrast(1.035)';viewport.appendChild(renderer.domElement);makeEnvironment();clock=new THREE.Clock();spawnPlayer(true);setGarageCamera();$('loadingScreen').classList.add('hidden');$('menuScreen').classList.remove('hidden');animate();loadGarage().catch(error=>{setGarageStatus('АНГАР ОТКРЫТ · СИНХРОНИЗАЦИЯ ПОВТОРИТСЯ ПОЗЖЕ');refreshGarage()})}catch(e){$('loadingScreen').classList.add('hidden');$('errorScreen').classList.remove('hidden');$('errorText').textContent='WebGL недоступен на этом устройстве: '+(e.message||'ошибка графики')}}
document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>{selectedMode=b.dataset.mode;document.querySelectorAll('[data-mode]').forEach(x=>x.classList.toggle('selected',x===b));updateObjectiveHud();if(objectiveMarker)objectiveMarker.visible=selectedMode==='capture'}));
document.querySelectorAll('[data-map]').forEach(b=>b.addEventListener('click',()=>{selectedMap=b.dataset.map;document.querySelectorAll('[data-map]').forEach(x=>x.classList.toggle('selected',x===b));if(state==='menu')buildArena()}));
document.querySelectorAll('[data-weather]').forEach(b=>b.addEventListener('click',()=>{selectedWeather=b.dataset.weather;document.querySelectorAll('[data-weather]').forEach(x=>x.classList.toggle('selected',x===b));if(state==='menu')applyWeather()}));
 $('startGame').addEventListener('click',begin);$('restartGame').addEventListener('click',()=>finishPending?finish():begin());$('backToMenu').addEventListener('click',()=>{$('resultScreen').classList.add('hidden');$('menuScreen').classList.remove('hidden');state='menu';if(currentSteelUserId())loadGarage();else{resetGarageLocal();refreshGarage()}spawnPlayer(true)});$('exitGame').addEventListener('click',returnToHangar);$('errorExit').addEventListener('click',closeGame);
document.querySelectorAll('[data-class]').forEach(b=>b.addEventListener('click',async()=>{if(!await selectGarageClass(b.dataset.class))return;document.querySelectorAll('[data-class]').forEach(x=>x.classList.toggle('selected',x===b));const hp=stats[selectedClass].hp;const stat=b.querySelector('i');if(stat)stat.innerHTML=hp+' <small>HP</small>';}));
document.querySelectorAll('[data-paint]').forEach(b=>b.addEventListener('click',async()=>{const name=b.dataset.paint;if(!steelOnline){if(name!=='olive'){setGarageStatus('ВОЙДИ В АККАУНТ ДЛЯ ПОКУПКИ КАМУФЛЯЖА');return}garageSave.paint='olive';refreshGarage();spawnPlayer(true);return}const action=garageSave.unlockedPaints[name]?'select_paint':'buy_paint';const res=await steelAction(action,{paint:name},makeSteelRequestId());if(res.error){const balance=$('garageCredits');if(balance){balance.classList.remove('garage-pulse');void balance.offsetWidth;balance.classList.add('garage-pulse')}setGarageStatus(res.error.message||'Не удалось обновить камуфляж.');return}applyGarageState(res.data?.state);refreshGarage();spawnPlayer(true);setGarageStatus('АНГАР СИНХРОНИЗИРОВАН · СЕРВЕР')}));
$('classAbilityButton')?.addEventListener('click',useClassAbility);window.addEventListener('keydown',e=>{if(e.code==='KeyE')useClassAbility();if((e.code==='ShiftLeft'||e.code==='ShiftRight')&&!keys[e.code])tryDodge();keys[e.code]=true;if(e.code==='Space')e.preventDefault()});window.addEventListener('keyup',e=>keys[e.code]=false);window.addEventListener('blur',()=>{keys={};fireHeld=false});
rendererPointer();
function rendererPointer(){
 viewport.addEventListener('pointerdown',e=>{
  if(state==='menu'&&e.pointerType==='mouse'){garageDragging=true;garageLastX=e.clientX;viewport.setPointerCapture(e.pointerId);return}
  if(state==='playing'&&e.pointerType==='mouse'&&e.button===0){fireHeld=true;viewport.setPointerCapture(e.pointerId)}
 });
 ['pointerup','pointercancel','lostpointercapture'].forEach(n=>viewport.addEventListener(n,e=>{
  if(state==='menu')garageDragging=false;
  if(e.pointerType==='mouse')fireHeld=false;
 }));
 viewport.addEventListener('contextmenu',e=>e.preventDefault());
 viewport.addEventListener('pointermove',e=>{if(state==='menu'&&garageDragging){player.rotation.y+=(e.clientX-garageLastX)*.012;garageLastX=e.clientX}});
}
$('fireButton').addEventListener('pointerdown',e=>{e.preventDefault();fireHeld=true;$('fireButton').setPointerCapture(e.pointerId)});$('dodgeButton').addEventListener('pointerdown',e=>{e.preventDefault();tryDodge()});['pointerup','pointercancel','lostpointercapture'].forEach(n=>$('fireButton').addEventListener(n,()=>fireHeld=false));
bindStick('moveStick',(x,y)=>{keys.KeyW=y<-.25;keys.KeyS=y>.25;keys.KeyA=x<-.25;keys.KeyD=x>.25});
/* Turret aim is intentionally fixed to the hull; the single stick only drives the tank. */
$('combatHelpClose')?.addEventListener('click',()=>{$('combatHelp')?.classList.remove('visible')});
let combatHelpShown=false;
const showCombatHelp=()=>{if(combatHelpShown||!matchMedia('(pointer:coarse)').matches)return;combatHelpShown=true;$('combatHelp')?.classList.add('visible')};
$('startGame')?.addEventListener('click',()=>{setTimeout(showCombatHelp,650)},{capture:true});

function resizeGameViewport(){if(!renderer||!camera||!viewport)return;const w=Math.max(1,viewport.clientWidth||innerWidth),h=Math.max(1,viewport.clientHeight||innerHeight);try{renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()}catch(e){}}
window.addEventListener('resize',resizeGameViewport,{passive:true});
window.addEventListener('online',()=>{if(currentSteelUserId()&&state!=='playing'&&state!=='starting')loadGarage();else if(steelOnline){retryPendingSteelFinish();retryPendingWaveRewards()}});
window.parent.addEventListener('bc:auth-state',e=>{if(e.detail?.authenticated){if(state==='menu')loadGarage()}else{steelOnline=false;if(state==='menu'){resetGarageLocal();refreshGarage()}setGarageStatus('ОФФЛАЙН · ВОЙДИ В АККАУНТ ДЛЯ НАГРАД')}});
window.addEventListener('orientationchange',()=>setTimeout(resizeGameViewport,220));
window.addEventListener('pageshow',resizeGameViewport);
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(raf)cancelAnimationFrame(raf);raf=0;fireHeld=false;keys={}}else{resizeGameViewport();lastRenderAt=0;if(!raf)raf=requestAnimationFrame(animate)}});
if(window.visualViewport)window.visualViewport.addEventListener('resize',resizeGameViewport);
if(typeof ResizeObserver!=='undefined'){const gameResizeObserver=new ResizeObserver(resizeGameViewport);gameResizeObserver.observe(viewport)}
window.BCSteelArenaStats=()=>({selectedClass,permanent:{...permanentUpgrades},base:{...(stats[selectedClass]||stats.medium)}});
window.addEventListener('bc-steel-modules-updated',()=>window.dispatchEvent(new CustomEvent('bc-steel-effective-stats-updated')));
window.addEventListener('bc-steel-equipment-updated',()=>window.dispatchEvent(new CustomEvent('bc-steel-effective-stats-updated')));
init();
})();