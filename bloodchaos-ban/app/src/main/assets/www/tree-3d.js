/* BLOODCHAOS · real-time 3D winter tree showroom */
(()=> {
 const stage=document.querySelector('.tree-stage'),tree=document.getElementById('tree'),toggle=document.getElementById('tree3dToggle');
 if(!stage||!tree||!toggle)return;
 const status=document.getElementById('tree3dStatus'),$=id=>document.getElementById(id);
 let THREE=null,renderer=null,scene=null,camera=null,treeGroup=null,ornamentGroup=null,raf=0,active=false,loading=false,failed=false;
 let pitch=0,zoom=8.6,auto=false,drag=null,raycaster=null;
 const ornamentMeshes=new Map(),materials={},ornamentEffects=new Map();
 let winterSnow=null,winterSnowPositions=null,winterSnowGeometry=null,treeTopper=null,topperGlow=null;
 const setPalette={classic:{bauble:0xe9bd58,accent:0xb83b45,wire:0xd9b86f},arctic:{bauble:0x9feaff,accent:0xdff7ff,wire:0x8dd9e8},ruby:{bauble:0xc8324d,accent:0xf0c46b,wire:0xc68a54}};
 let garlandGroup=null,giftGroup=null,miniGroup=null,garlandBulbs=[];
 let holidayGroup=null,santa=null,maidens=[],heroes=[],foliageMaterials=[],leaderMaterial=null,tankGroup=null,tankModels=[],tankShots=[],tankAudio=null;
 const palette={warm:{bg:0x101b19,fog:0x101b19,key:0xffd69a,fill:0x8bc8ad},aurora:{bg:0x0b2024,fog:0x0b2024,key:0x7dffe0,fill:0x8dcaff},night:{bg:0x0a1020,fog:0x0a1020,key:0x9db7ff,fill:0x7189d8}};
 const saved=()=>{try{return JSON.parse(localStorage.getItem('bc_tree_garage')||'{}')}catch(e){return{}}};
 const ornamentCatalogIds=['ruby','gold','ice','bell','candy','snow','sapphire','halo','comet','crown','lantern','snowglobe','sapphirestar','moon','rubyheart','icecrown','goldenbell','auroraring','crystalwing','bloodorb','frostfire','royalcrest','polarstar','bloodcrown'];
 const equippedIds=()=>{const ids=saved().equipped;return Array.isArray(ids)?[...new Set(ids.filter(id=>ornamentCatalogIds.includes(id)))].slice(0,12):[]};
 const placement=(id,index)=>{const p=saved().placements?.[id];return p&&Number.isFinite(p.x)&&Number.isFinite(p.y)?{x:Math.max(8,Math.min(92,p.x)),y:Math.max(8,Math.min(88,p.y))}:{x:[43,61,31,52,70,23,77,39,63,16,84,50][index]||50,y:[32,47,58,69,73,24,28,58,60,74,76,16][index]||50}};
 function applyFoliageLook(id){
  const looks={
   emerald:[0x0d3527,0x12432d,0x1a5034,0x225b3b,0x17472f,0x28543a],
   gold:[0x51421e,0x77602a,0x9b7b32,0x665020,0x89703a,0x493717],
   frost:[0x174052,0x1e6177,0x2d8198,0x367f91,0x24566d,0x173b4c],
   crimson:[0x451522,0x6e1d30,0x92263c,0x59172b,0x7d2637,0x35101c],
   neon:[0x123b39,0x14615c,0x16877c,0x214d79,0x1a6a72,0x102e36]
  };
  const colors=looks[id]||looks.emerald;
  foliageMaterials.forEach((mat,i)=>mat.color.setHex(colors[i%5]));
  if(leaderMaterial)leaderMaterial.color.setHex(colors[5]);
 }
 window.BloodChaosTreeSetColor=applyFoliageLook;
 function setStatus(s){if(status)status.textContent=s}
 function loadThree(){return new Promise((resolve,reject)=>{if(THREE){resolve(THREE);return}import('./vendor/three.module.min.js').then(module=>resolve(module)).catch(reject)})}
 function makeMat(color,roughness=.72,metalness=.02){return new THREE.MeshStandardMaterial({color,roughness,metalness})}
 
 function tankMesh(name,paint,scale=1){
  const root=new THREE.Group();root.userData.tankId=name;const hull=makeMat(paint,.76,.48),dark=makeMat(0x171c1e,.94,.16),rubber=makeMat(0x090c0e,.98,0),metal=makeMat(0x747d7e,.42,.82),lamp=makeMat(0xffd58a,.2,.32);
  const part=(geo,mat,x,y,z,rx=0,ry=0,rz=0)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.rotation.set(rx,ry,rz);m.userData.tankId=name;root.add(m);return m};
  const trackWheels=[];
  part(new THREE.BoxGeometry(1.02,.34,1.55),hull,0,.48,0);part(new THREE.BoxGeometry(.96,.22,.62),hull,0,.68,.53,-.18);part(new THREE.BoxGeometry(.96,.2,.62),hull,0,.67,-.5,.12);part(new THREE.BoxGeometry(.92,.22,.7),dark,0,.36,0);
  for(const side of [-1,1]){
   part(new THREE.BoxGeometry(.12,.28,1.22),hull,side*.55,.55,-.02,0,0,side*-.12);part(new THREE.BoxGeometry(.1,.12,1.36),metal,side*.615,.4,0,0,0,side*-.08);
   const track=new THREE.Mesh(new THREE.TorusGeometry(.39,.105,16,64),dark);track.rotation.y=Math.PI/2;track.scale.set(1,1.72,1);track.position.set(side*.61,.39,0);track.userData.tankId=name;root.add(track);
   for(let i=0;i<7;i++){const z=-.66+i*.19,wheel=part(new THREE.CylinderGeometry(.145,.145,.105,24),rubber,side*.62,.38,z,0,0,Math.PI/2);trackWheels.push(wheel);part(new THREE.CylinderGeometry(.073,.073,.112,20),metal,side*.68,.38,z,0,0,Math.PI/2)}
   for(let i=0;i<24;i++){const a=i/24*Math.PI*2,y=.39+Math.sin(a)*.39,z=Math.cos(a)*.67;part(new THREE.BoxGeometry(.12,.045,.105),metal,side*.69,y,z,Math.cos(a)*.16,0,0)}
   for(let i=0;i<3;i++)part(new THREE.BoxGeometry(.035,.06,.24),dark,side*.57,.68,-.42+i*.38,0,0,side*.08);
  }
  part(new THREE.CylinderGeometry(.37,.42,.13,32),dark,0,.79,-.02);  const turret=new THREE.Group();turret.position.set(0,.83,-.02);root.add(turret);root.userData.turret=turret;
  const turretPart=(geo,mat,x,y,z,rx=0,ry=0,rz=0)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y-.83,z+.02);m.rotation.set(rx,ry,rz);m.userData.tankId=name;turret.add(m);return m};
turretPart(new THREE.CylinderGeometry(.34,.4,.25,10),hull,0,.94,-.04);turretPart(new THREE.BoxGeometry(.66,.23,.72),hull,0,1.05,-.05,-.12);turretPart(new THREE.BoxGeometry(.43,.15,.34),hull,0,1.17,-.09,-.08);
  turretPart(new THREE.CylinderGeometry(.12,.14,.13,18),dark,0,1.26,-.16);turretPart(new THREE.CylinderGeometry(.09,.1,.08,18),hull,0,1.35,-.16);
  turretPart(new THREE.CylinderGeometry(.052,.073,1.02,20),metal,0,1.14,.68,Math.PI/2);turretPart(new THREE.CylinderGeometry(.072,.085,.19,20),dark,0,1.14,1.22,Math.PI/2);turretPart(new THREE.CylinderGeometry(.055,.055,.08,20),metal,0,1.14,1.34,Math.PI/2);turretPart(new THREE.BoxGeometry(.24,.11,.3),hull,0,1.17,.28);
  for(const side of [-1,1]){part(new THREE.BoxGeometry(.18,.035,.11),metal,side*.2,1.29,-.18,0,0,side*.12);part(new THREE.BoxGeometry(.1,.09,.13),dark,side*.24,1.14,-.38);part(new THREE.SphereGeometry(.055,14,10),lamp,side*.39,.68,.77);part(new THREE.CylinderGeometry(.045,.055,.18,12),dark,side*.34,.72,-.65,Math.PI/2);for(let i=0;i<4;i++)part(new THREE.SphereGeometry(.025,8,8),metal,side*.57,.74,-.48+i*.29)}
  // Модернизированная ходовая: восемь катков, усиленные траки и выраженные грунтозацепы.
  for(const side of [-1,1]){
   for(let i=0;i<8;i++){
    const z=-.66+i*.19;
    const wheel=part(new THREE.CylinderGeometry(.132,.132,.112,24),rubber,side*.625,.385,z,0,0,Math.PI/2);trackWheels.push(wheel);
    part(new THREE.CylinderGeometry(.076,.076,.12,20),metal,side*.697,.385,z,0,0,Math.PI/2);
    part(new THREE.CylinderGeometry(.026,.026,.124,12),dark,side*.762,.385,z,0,0,Math.PI/2);
   }
   for(let i=0;i<28;i++){
    const a=i/28*Math.PI*2,y=.39+Math.sin(a)*.39,z=Math.cos(a)*.69;
    const shoe=part(new THREE.BoxGeometry(.13,.052,.115),dark,side*.705,y,z,Math.cos(a)*.14,0,0);
    shoe.material=dark;
    part(new THREE.BoxGeometry(.035,.018,.045),metal,side*.737,y,z,Math.cos(a)*.14,0,0);
   }
   // Раздельные бортовые экраны, болты и усиленные передние крылья.
   for(let i=0;i<4;i++){
    const z=-.48+i*.31;
    part(new THREE.BoxGeometry(.075,.22,.27),hull,side*.635,.58,z,0,0,side*.025);
    for(const y of [.49,.67])part(new THREE.SphereGeometry(.022,10,8),metal,side*.68,y,z);
   }
   part(new THREE.BoxGeometry(.18,.07,1.48),dark,side*.66,.76,-.015,0,0,side*.025);
   part(new THREE.BoxGeometry(.16,.045,.42),hull,side*.65,.82,.47,0,0,side*.04);
   part(new THREE.BoxGeometry(.16,.045,.42),hull,side*.65,.82,-.49,0,0,-side*.04);
   // Крепления запасных траков и буксировочные проушины.
   for(let i=0;i<3;i++)part(new THREE.BoxGeometry(.045,.11,.16),metal,side*.58,.88,-.42+i*.32);
   part(new THREE.TorusGeometry(.075,.018,8,18),metal,side*.56,.48,.84,Math.PI/2,0,0);
   // Дополнительные бронеплиты на башне.
   part(new THREE.BoxGeometry(.2,.22,.42),hull,side*.39,1.08,-.12,0,0,side*.06);
   part(new THREE.BoxGeometry(.11,.1,.2),dark,side*.42,1.1,-.12);
  }
  // Башенный погон, люки, смотровые приборы и детали маски орудия.
  part(new THREE.TorusGeometry(.405,.035,10,48),metal,0,.83,-.02,Math.PI/2,0,0);
  turretPart(new THREE.CylinderGeometry(.19,.2,.055,24),dark,0,1.39,-.22);
  turretPart(new THREE.CylinderGeometry(.145,.16,.065,24),hull,0,1.43,-.22);
  turretPart(new THREE.TorusGeometry(.15,.014,8,28),metal,0,1.47,-.22);
  turretPart(new THREE.BoxGeometry(.22,.07,.2),dark,0,1.49,-.22);
  for(const side of [-1,1]){
   turretPart(new THREE.BoxGeometry(.12,.075,.16),metal,side*.28,1.34,-.34);
   turretPart(new THREE.BoxGeometry(.085,.05,.12),lamp,side*.29,1.38,-.34);
   turretPart(new THREE.CylinderGeometry(.035,.04,.11,12),dark,side*.25,1.38,.14,Math.PI/2,0,0);
   turretPart(new THREE.SphereGeometry(.04,12,10),lamp,side*.25,1.38,.2);
  }
  // Выхлопные решётки, кормовые фонари и буксировочные скобы.
  for(const side of [-1,1]){
   turretPart(new THREE.BoxGeometry(.2,.1,.24),dark,side*.3,.72,-.79);
   for(let i=0;i<5;i++)turretPart(new THREE.BoxGeometry(.025,.012,.19),metal,side*.3,.78+i*.012,-.79);
   turretPart(new THREE.BoxGeometry(.095,.07,.055),lamp,side*.34,.53,-.805);
   turretPart(new THREE.TorusGeometry(.07,.018,8,18),metal,side*.35,.39,-.82,Math.PI/2,0,0);
  }
  // Антенна и низкопрофильные приборы наблюдения.
  const antenna=turretPart(new THREE.CylinderGeometry(.008,.012,.48,8),metal,.32,1.58,-.36);
  antenna.rotation.z=-.12;
  turretPart(new THREE.BoxGeometry(.17,.045,.12),dark,-.27,1.37,-.3);
  turretPart(new THREE.SphereGeometry(.035,12,10),lamp,-.27,1.4,-.3);
  // Сегментированные кольца на стволе и массивная маска орудия.
  turretPart(new THREE.CylinderGeometry(.115,.13,.22,24),dark,0,1.14,.35,Math.PI/2);
  turretPart(new THREE.TorusGeometry(.078,.018,8,24),metal,0,1.14,.54,Math.PI/2,0,0);
  turretPart(new THREE.BoxGeometry(.3,.2,.22),hull,0,1.16,.31);
  root.userData.trackWheels=trackWheels;root.userData.baseY=root.position.y;root.userData.baseRoll=root.rotation.z;
  root.scale.setScalar(scale);return root;
 }
 function buildTanks(){
  tankGroup=new THREE.Group();treeGroup.add(tankGroup);tankModels=[];
  const specs=[
   ['СТАЛЬНОЙ ВОЛК',0x424b43,.51,-1.62,.08,1.32,-.48,'ШТУРМОВОЙ ТАНК','Тяжёлая броня и уверенный фронтальный прорыв.'],
   ['ЛЕДЯНОЙ КЛЫК',0x384654,.49,0,.08,2.32,0,'РАЗВЕДЧИК','Быстрый манёвр и точный выстрел с центральной позиции.'],
   ['ПУСТЫННЫЙ ГРОМ',0x8b7049,.52,1.62,.08,1.32,.48,'ТЯЖЁЛАЯ ПОДДЕРЖКА','Мощная огневая поддержка правого фланга.']
  ];
  for(const [name,paint,scale,x,y,z,rotation,role,description] of specs){
   const tank=tankMesh(name,paint,scale);tank.position.set(x,y,z);tank.rotation.y=rotation;
   tank.userData.baseY=y;tank.userData.baseRoll=0;tank.userData.idlePhase=tankModels.length*2.1;
   tank.userData.profile={name,role,description};
   tankGroup.add(tank);tankModels.push(tank);
  }
}
let selectedTank=null,tankInspector=null,tankInspectorTitle=null,tankInspectorRole=null,tankInspectorCopy=null,tankFireButton=null;
function ensureTankInspector(){
  if(tankInspector)return tankInspector;
  const host=document.getElementById('treeExperience');if(!host)return null;
  tankInspector=document.createElement('section');tankInspector.className='tree-tank-inspector';tankInspector.hidden=true;tankInspector.setAttribute('aria-live','polite');
  const copy=document.createElement('div');copy.className='tree-tank-inspector-copy';
  const eyebrow=document.createElement('small');eyebrow.textContent='TANK DIVISION · SELECTED UNIT';
  tankInspectorTitle=document.createElement('b');tankInspectorTitle.className='tree-tank-inspector-title';
  tankInspectorRole=document.createElement('span');tankInspectorRole.className='tree-tank-inspector-role';
  tankInspectorCopy=document.createElement('p');tankInspectorCopy.className='tree-tank-inspector-description';
  copy.append(eyebrow,tankInspectorTitle,tankInspectorRole,tankInspectorCopy);
  tankFireButton=document.createElement('button');tankFireButton.type='button';tankFireButton.className='tree-tank-fire';tankFireButton.textContent='ОГОНЬ';
  tankFireButton.addEventListener('click',()=>{if(selectedTank)fireTank(selectedTank)});
  tankInspector.append(copy,tankFireButton);
  const controls=host.querySelector('.tree-view-controls');host.insertBefore(tankInspector,controls||null);
  return tankInspector;
}
function selectTank(tank){
  if(!tank)return;selectedTank=tank;const panel=ensureTankInspector();if(!panel)return;
  const profile=tank.userData.profile||{name:tank.userData.tankId,role:'ТАНК ИМПЕРИИ',description:'Боевая единица зимнего гарнизона.'};
  tankInspectorTitle.textContent=profile.name;tankInspectorRole.textContent=profile.role;tankInspectorCopy.textContent=profile.description;
  panel.hidden=false;setStatus(profile.name+' · ВЫБРАН');
}
 function tankBlastSound(){try{const C=window.AudioContext||window.webkitAudioContext;if(!C)return;if(!tankAudio)tankAudio=new C();if(tankAudio.state==='suspended')tankAudio.resume();const c=tankAudio,n=c.currentTime,noise=c.createBufferSource(),buf=c.createBuffer(1,Math.floor(c.sampleRate*.8),c.sampleRate),d=buf.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/d.length,2.2);noise.buffer=buf;const lp=c.createBiquadFilter();lp.type='lowpass';lp.frequency.setValueAtTime(950,n);lp.frequency.exponentialRampToValueAtTime(48,n+.72);const ng=c.createGain();ng.gain.setValueAtTime(.95,n);ng.gain.exponentialRampToValueAtTime(.001,n+.78);noise.connect(lp);lp.connect(ng);ng.connect(c.destination);noise.start(n);noise.stop(n+.8);const boom=c.createOscillator(),bg=c.createGain();boom.type='sine';boom.frequency.setValueAtTime(72,n);boom.frequency.exponentialRampToValueAtTime(24,n+.48);bg.gain.setValueAtTime(.9,n);bg.gain.exponentialRampToValueAtTime(.001,n+.55);boom.connect(bg);bg.connect(c.destination);boom.start(n);boom.stop(n+.56)}catch(e){}}
 function fireTank(tank){tankBlastSound();const turret=tank.userData.turret||tank,muzzle=new THREE.Vector3(0,.31,1.45);turret.localToWorld(muzzle);const direction=new THREE.Vector3(0,0,1).applyQuaternion(turret.getWorldQuaternion(new THREE.Quaternion())).normalize();const flash=new THREE.Mesh(new THREE.SphereGeometry(.2,12,10),new THREE.MeshBasicMaterial({color:0xffd38a,transparent:true,opacity:.95}));flash.position.copy(muzzle);scene.add(flash);const projectile=new THREE.Mesh(new THREE.SphereGeometry(.075,12,10),new THREE.MeshBasicMaterial({color:0xffe4a6}));projectile.position.copy(muzzle);scene.add(projectile);const glow=new THREE.PointLight(0xff9c45,5,2);glow.position.copy(muzzle);scene.add(glow);tankShots.push({mesh:projectile,flash,glow,direction,life:0,origin:muzzle.clone()});tank.userData.recoil={time:0,base:tank.position.z};if(tank.userData.profile)setStatus(tank.userData.profile.name+' · ВЫСТРЕЛ');}

 function buildTree(){
  scene=new THREE.Scene();scene.background=new THREE.Color(palette.warm.bg);scene.fog=new THREE.Fog(palette.warm.fog,8,18);
  camera=new THREE.PerspectiveCamera(40,1,.1,60);camera.position.set(0,3.05,zoom);camera.lookAt(0,2.85,0);
  const mobileDevice=window.matchMedia('(max-width: 600px)').matches;renderer=new THREE.WebGLRenderer({antialias:!mobileDevice,alpha:false,powerPreference:'low-power'});renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,mobileDevice?1.25:1.75));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.24;
  renderer.domElement.className='tree-3d-canvas';renderer.domElement.setAttribute('aria-label','Интерактивная трёхмерная новогодняя ёлка');stage.appendChild(renderer.domElement);renderer.domElement.addEventListener('wheel',e=>{if(!active)return;e.preventDefault();zoom=Math.max(6,Math.min(11,zoom+e.deltaY*.008));camera.position.z=zoom;camera.lookAt(0,2.85,0)},{passive:false});
  scene.add(new THREE.HemisphereLight(0xcfe8e0,0x18251d,2.05));
  const keyLight=new THREE.DirectionalLight(0xffdfb1,3.2);keyLight.position.set(-4,7,5);scene.add(keyLight);
  const fillLight=new THREE.PointLight(0x74d9c0,24,12);fillLight.position.set(4,3,2);scene.add(fillLight);
  const rim=new THREE.PointLight(0x9ec9ff,18,11);rim.position.set(-3,4,-3);scene.add(rim);
  treeGroup=new THREE.Group();scene.add(treeGroup);ornamentGroup=new THREE.Group();treeGroup.add(ornamentGroup);
  const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.18,.24,.8,12),makeMat(0x68452d));trunk.position.y=.38;treeGroup.add(trunk);
  const greens=[0x0d3527,0x12432d,0x1a5034,0x225b3b,0x17472f],branchMat=greens.map(color=>makeMat(color,.96,0));foliageMaterials=branchMat;
  const branchGeo=new THREE.CylinderGeometry(.012,.052,1,5,1),twigGeo=new THREE.CylinderGeometry(.004,.023,1,4,1);
  leaderMaterial=makeMat(0x28543a,.92,0);const leader=new THREE.Mesh(new THREE.CylinderGeometry(.018,.105,4.55,8),leaderMaterial);leader.position.y=2.78;treeGroup.add(leader);
  const orient=(mesh,start,end)=>{const d=new THREE.Vector3().subVectors(end,start);mesh.position.copy(start).add(end).multiplyScalar(.5);mesh.scale.y=d.length();mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize())};
  const mobileTree=window.matchMedia('(max-width: 600px)').matches;for(let tier=0;tier<9;tier++){const y=.72+tier*.45,rad=1.82-tier*.195,branchCount=(mobileTree?10:14)+(tier<3?(mobileTree?4:6):0),drop=.32+(8-tier)*.025;for(let b=0;b<branchCount;b++){const angle=(b/branchCount)*Math.PI*2+tier*.31+(Math.random()-.5)*.11,dir=new THREE.Vector3(Math.cos(angle),0,Math.sin(angle)),start=new THREE.Vector3(0,y,0),mid=new THREE.Vector3(dir.x*rad*.55,y-drop*.42,dir.z*rad*.55),tip=new THREE.Vector3(dir.x*rad,y-drop,dir.z*rad);const main=new THREE.Mesh(branchGeo,branchMat[(tier+b)%branchMat.length]);orient(main,start,mid);treeGroup.add(main);const outer=new THREE.Mesh(branchGeo,branchMat[(tier+b+2)%branchMat.length]);outer.scale.set(.72,1,.72);orient(outer,mid,tip);treeGroup.add(outer);for(let twig=0;twig<3;twig++){const u=.3+twig*.22,base=start.clone().lerp(tip,u),side=dir.clone().multiplyScalar(.13+u*.16),tangent=new THREE.Vector3(-dir.z,0,dir.x).multiplyScalar((twig%2?1:-1)*(.08+u*.035)),end=base.clone().add(side).add(tangent);end.y=base.y-.08;const sprig=new THREE.Mesh(twigGeo,branchMat[(tier+twig+b)%branchMat.length]);orient(sprig,base,end);treeGroup.add(sprig)}}}
  const needleCount=mobileTree?1900:2900,needleGeo=new THREE.ConeGeometry(.032,.24,5),needleInst=new THREE.InstancedMesh(needleGeo,makeMat(0x285e3b,1,0),needleCount),dummy=new THREE.Object3D();
  for(let i=0;i<needleCount;i++){const y=.85+Math.random()*4.1,level=(y-.72)/.45,rad=Math.max(.08,1.82-level*.195),angle=Math.random()*Math.PI*2,r=rad*(.58+Math.random()*.43);dummy.position.set(Math.cos(angle)*r,y+(Math.random()-.5)*.15,Math.sin(angle)*r);dummy.rotation.set((Math.random()-.5)*.9,angle,(Math.random()-.5)*.9);const scale=.55+Math.random()*.85;dummy.scale.set(scale,scale,scale);dummy.updateMatrix();needleInst.setMatrixAt(i,dummy.matrix)}treeGroup.add(needleInst);
  // Snow caps add depth to the branch silhouette without hundreds of individual draw calls.
  const snowCount=mobileTree?260:520,snowGeo=new THREE.SphereGeometry(.038,5,4),snowMat=new THREE.MeshStandardMaterial({color:0xe9f3ed,roughness:.92,metalness:0});
  const snowCaps=new THREE.InstancedMesh(snowGeo,snowMat,snowCount);
  for(let i=0;i<snowCount;i++){const y=.9+Math.random()*3.9,level=(y-.72)/.45,rad=Math.max(.12,1.82-level*.195),angle=Math.random()*Math.PI*2,r=rad*(.74+Math.random()*.28);dummy.position.set(Math.cos(angle)*r,y+(Math.random()-.5)*.09,Math.sin(angle)*r);dummy.rotation.set((Math.random()-.5)*.45,angle,(Math.random()-.5)*.45);const s=.55+Math.random()*.9;dummy.scale.set(s*1.35,s*.65,s);dummy.updateMatrix();snowCaps.setMatrixAt(i,dummy.matrix)}
  treeGroup.add(snowCaps);
  const floor=new THREE.Mesh(new THREE.CylinderGeometry(2.82,2.92,.16,64),makeMat(0x263a32,.5,.18));floor.position.y=-.12;treeGroup.add(floor);
  const snowDeck=new THREE.Mesh(new THREE.CylinderGeometry(2.78,2.88,.055,64),new THREE.MeshStandardMaterial({color:0xcbded5,roughness:.94,metalness:0}));snowDeck.position.y=-.025;treeGroup.add(snowDeck);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(1.55,.018,6,64),new THREE.MeshStandardMaterial({color:0xd9bd7a,metalness:.8,roughness:.28,emissive:0x4a2d0b}));ring.rotation.x=Math.PI/2;ring.position.y=.04;treeGroup.add(ring);
  const sanctuaryRing=new THREE.Mesh(new THREE.TorusGeometry(2.58,.028,8,96),new THREE.MeshStandardMaterial({color:0xd7b66e,metalness:.82,roughness:.22,emissive:0x5b3b12,emissiveIntensity:.42}));sanctuaryRing.rotation.x=Math.PI/2;sanctuaryRing.position.y=.012;treeGroup.add(sanctuaryRing);
  const snowEdge=new THREE.Mesh(new THREE.TorusGeometry(2.78,.075,8,96),new THREE.MeshStandardMaterial({color:0xe5f0e9,roughness:.96,metalness:0}));snowEdge.rotation.x=Math.PI/2;snowEdge.position.y=-.035;treeGroup.add(snowEdge);
  const starShape=new THREE.Shape();for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,r=i%2===0?.34:.145,x=Math.cos(a)*r,y=Math.sin(a)*r;if(i===0)starShape.moveTo(x,y);else starShape.lineTo(x,y)}starShape.closePath();
  const starMat=new THREE.MeshStandardMaterial({color:0xffd77e,metalness:.78,roughness:.14,emissive:0x9c5e17,emissiveIntensity:.9});
  treeTopper=new THREE.Mesh(new THREE.ExtrudeGeometry(starShape,{depth:.075,bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:.025,bevelThickness:.025}),starMat);treeTopper.rotation.x=Math.PI/2;treeTopper.position.set(0,5.08,0);treeGroup.add(treeTopper);
  const starCore=new THREE.Mesh(new THREE.OctahedronGeometry(.085,1),new THREE.MeshPhysicalMaterial({color:0xfff0bd,metalness:.8,roughness:.08,emissive:0xffd77e,emissiveIntensity:2}));starCore.position.set(0,5.08,.055);treeGroup.add(starCore);
  topperGlow=new THREE.PointLight(0xffd58b,6.5,3.8);topperGlow.position.y=5.12;treeGroup.add(topperGlow);
  // Fine, gently drifting snow around the tree (lightweight for mobile GPUs).
  winterSnowGeometry=new THREE.BufferGeometry();winterSnowPositions=new Float32Array(380*3);
  for(let i=0;i<380;i++){winterSnowPositions[i*3]=(Math.random()-.5)*6.8;winterSnowPositions[i*3+1]=Math.random()*6.2-.15;winterSnowPositions[i*3+2]=(Math.random()-.5)*5.2}
  winterSnowGeometry.setAttribute('position',new THREE.BufferAttribute(winterSnowPositions,3));
  winterSnow=new THREE.Points(winterSnowGeometry,new THREE.PointsMaterial({color:0xe6f5ff,size:.042,transparent:true,opacity:.84,depthWrite:false,sizeAttenuation:true}));scene.add(winterSnow);
  buildFestiveDecor();applySet(saved().showroomSet||'classic');buildHolidayCharacters();buildTanks();
  raycaster=new THREE.Raycaster();
  syncOrnaments();resize();
 }
 function ornamentColor(id){return ({ruby:0xd7354c,gold:0xe9bd58,ice:0xa9e7f5,bell:0xe6bf68,candy:0xf4e8d8,snow:0xdff7ff,sapphire:0x38a9e5,halo:0x9affd5,comet:0xe9c56c,crown:0xd9b7ff,lantern:0xffa64d,snowglobe:0xe5f7ff,sapphirestar:0x76caff,moon:0xe7d9a8,rubyheart:0xe64b67,icecrown:0x9beaff,goldenbell:0xf2c96f,auroraring:0x9affd5,crystalwing:0xb8caff,bloodorb:0xe23a58,frostfire:0x8feaff,royalcrest:0xe8c878,polarstar:0xd7f3ff,bloodcrown:0xd34b60})[id]||0xe4c77e}
 function ornamentTier(id){return ['bloodcrown','polarstar','royalcrest','frostfire','bloodorb','crystalwing','auroraring','icecrown'].includes(id)?3:['crown','sapphirestar','moon','rubyheart','goldenbell','halo','comet'].includes(id)?2:1}
 function ornamentMaterial(id){const color=ornamentColor(id),tier=ornamentTier(id);return new THREE.MeshPhysicalMaterial({color,emissive:color,emissiveIntensity:tier===3?1.55:tier===2?.82:.22,metalness:id==='gold'||id==='bell'||id==='goldenbell'?.72:.3,roughness:tier===3?.085:.13,clearcoat:1,clearcoatRoughness:.035,reflectivity:1})}
 function makeOrnamentAura(id,obj){const tier=ornamentTier(id),color=new THREE.Color(ornamentColor(id));const material=new THREE.ShaderMaterial({uniforms:{uColor:{value:color},uIntensity:{value:tier===3?2.8:tier===2?1.75:.85},uTime:{value:0}},vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',fragmentShader:'uniform vec3 uColor;uniform float uIntensity;uniform float uTime;varying vec2 vUv;void main(){float d=distance(vUv,vec2(0.5));float halo=pow(max(0.0,1.0-smoothstep(0.04,0.5,d)),2.0);float pulse=0.82+0.18*sin(uTime*2.8);gl_FragColor=vec4(uColor,halo*uIntensity*pulse);}',transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});const aura=new THREE.Sprite(material);aura.scale.set(tier===3?1.2:tier===2?.92:.62,tier===3?1.2:tier===2?.92:.62,1);aura.position.z=-.055;obj.add(aura);const sparks=[];if(tier===3){const sparkMat=new THREE.MeshBasicMaterial({color:color,transparent:true,opacity:.95});for(let i=0;i<6;i++){const spark=new THREE.Mesh(new THREE.OctahedronGeometry(.026,0),sparkMat);obj.add(spark);sparks.push(spark)}}ornamentEffects.set(id,{material,aura,sparks,tier,phase:Math.random()*Math.PI*2})}
 function mapPos(id,index){const p=placement(id,index),angle=(p.x/100-.5)*Math.PI*1.38,y=4.82-(p.y/100)*4.05,rad=Math.max(.16,1.62*(1-y/5.45))+.07;return{x:Math.sin(angle)*rad,y,z:Math.cos(angle)*rad,angle}}
 function buildFestiveDecor(){
  garlandGroup=new THREE.Group();treeGroup.add(garlandGroup);
  giftGroup=new THREE.Group();treeGroup.add(giftGroup);giftGroup.visible=false;
  miniGroup=new THREE.Group();treeGroup.add(miniGroup);miniGroup.visible=false;
  const points=[];
  for(let i=0;i<=340;i++){
   const u=i/260,y=4.78-u*3.92,rad=Math.max(.12,1.56*(1-y/5.35))+.055,angle=u*Math.PI*2*5.2;
   points.push(new THREE.Vector3(Math.cos(angle)*rad,y,Math.sin(angle)*rad));
  }
  const curve=new THREE.CatmullRomCurve3(points);
  const cord=new THREE.Mesh(new THREE.TubeGeometry(curve,680,.016,6,false),new THREE.MeshStandardMaterial({color:0xd5b66e,metalness:.78,roughness:.27,emissive:0x36240a}));
  garlandGroup.add(cord);
  const bulbGeo=new THREE.SphereGeometry(.052,12,10),bulbColors=[0xffd47c,0x8de9d4,0xe68c9e,0xb3d7ff,0xfff0b5];
  for(let i=0;i<136;i++){
   const p=curve.getPoint(i/136),color=bulbColors[i%bulbColors.length],mat=new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:2.25,roughness:.16});
   const bulb=new THREE.Mesh(bulbGeo,mat);bulb.position.copy(p);garlandGroup.add(bulb);garlandBulbs.push({mesh:bulb,phase:i*.31,material:mat});
  }
  const miniGeo=new THREE.SphereGeometry(.075,10,8),miniMats=[0xc83a4e,0xe4bd64,0x9adbea,0xe9e9df].map(color=>new THREE.MeshPhysicalMaterial({color,metalness:.32,roughness:.17,clearcoat:1}));
  for(let i=0;i<44;i++){
   const y=.95+(i%11)*.34,angle=i*2.399963,rad=(1.58-(y-.78)/.49*.177)*(.7+(i%3)*.07),obj=new THREE.Mesh(miniGeo,miniMats[i%miniMats.length]);
   obj.position.set(Math.cos(angle)*rad,y,Math.sin(angle)*rad);miniGroup.add(obj);
  }
  const giftColors=[0x8e2638,0xc3a05d,0x1d6657,0x315b82];
  for(let i=0;i<4;i++){
   const g=new THREE.Group(),w=.58+(i%2)*.12,h=.38+(i%3)*.07,d=.5+(i%2)*.1,mat=makeMat(giftColors[i],.34,.16),gold=makeMat(0xe4c579,.28,.7);
   const box=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);box.position.y=h/2;g.add(box);
   const band=new THREE.Mesh(new THREE.BoxGeometry(.09,h+.015,d+.02),gold);band.position.set(0,h/2,0);g.add(band);
   const cross=new THREE.Mesh(new THREE.BoxGeometry(w+.02,h+.015,.075),gold);cross.position.y=h/2;g.add(cross);
   const bow1=new THREE.Mesh(new THREE.TorusGeometry(.105,.025,6,14,.9*Math.PI),gold);bow1.position.set(-.08,h+.07,0);bow1.rotation.z=.4;g.add(bow1);
   const bow2=bow1.clone();bow2.position.x=.08;bow2.rotation.z=Math.PI-.4;g.add(bow2);
   const a=i*Math.PI/2+.35,r=.85+(i%2)*.35;g.position.set(Math.cos(a)*r,.02,Math.sin(a)*r);g.rotation.y=-a;giftGroup.add(g);
  }
 }
 function buildHolidayPerson(kind){
  const isSanta=kind==='santa',root=new THREE.Group(),coat=makeMat(isSanta?0x9d1c2d:0x1d5eaa,.5,.08),trim=makeMat(0xf0eee5,.42,.02),skin=makeMat(0xe4b18e,.7,0),dark=makeMat(0x10131a,.35,.1),gold=makeMat(0xe9c66e,.25,.72);
  const sphere=(r,mat,x,y,z)=>{const m=new THREE.Mesh(new THREE.SphereGeometry(r,14,12),mat);m.position.set(x,y,z);root.add(m);return m};
  const body=new THREE.Mesh(new THREE.CylinderGeometry(.19,.29,.68,12),coat);body.position.y=.79;root.add(body);
  const belt=new THREE.Mesh(new THREE.CylinderGeometry(.245,.245,.07,12),isSanta?dark:trim);belt.position.y=.62;root.add(belt);
  const head=sphere(.19,skin,0,1.34,.015);
  sphere(.027,dark,-.065,1.37,.18);sphere(.027,dark,.065,1.37,.18);
  if(isSanta){
   const beard=new THREE.Mesh(new THREE.ConeGeometry(.15,.32,9),trim);beard.position.set(0,1.16,.13);root.add(beard);
   sphere(.09,trim,-.085,1.25,.16);sphere(.09,trim,.085,1.25,.16);
   const brim=new THREE.Mesh(new THREE.CylinderGeometry(.205,.205,.07,14),trim);brim.position.y=1.53;root.add(brim);
   const hat=new THREE.Mesh(new THREE.ConeGeometry(.145,.32,10),makeMat(0xb51f36,.5,.04));hat.position.set(0,1.7,0);hat.rotation.z=-.12;root.add(hat);sphere(.065,trim,-.025,1.87,0);
   const buckle=new THREE.Mesh(new THREE.BoxGeometry(.075,.055,.025),gold);buckle.position.set(0,.62,.25);root.add(buckle);
  }else{
   const skirt=new THREE.Mesh(new THREE.ConeGeometry(.34,.55,12),coat);skirt.position.y=.53;skirt.rotation.x=Math.PI;root.add(skirt);
   sphere(.12,makeMat(0x8c4c35,.8,0),-.16,1.32,-.005);sphere(.12,makeMat(0x8c4c35,.8,0),.16,1.32,-.005);
   const fur=new THREE.Mesh(new THREE.TorusGeometry(.205,.045,7,18),trim);fur.position.y=1.51;root.add(fur);
   const crown=new THREE.Mesh(new THREE.ConeGeometry(.17,.24,7),coat);crown.position.y=1.66;root.add(crown);
   const crownBand=new THREE.Mesh(new THREE.TorusGeometry(.16,.025,6,16),gold);crownBand.position.y=1.58;root.add(crownBand);
   sphere(.035,trim,0,1.79,0);
   const collar=new THREE.Mesh(new THREE.TorusGeometry(.19,.035,7,18),trim);collar.position.y=1.12;root.add(collar);
  }
  const arms=[];
  for(const side of [-1,1]){
   const pivot=new THREE.Group();pivot.position.set(side*.22,1.05,0);root.add(pivot);
   const sleeve=new THREE.Mesh(new THREE.CylinderGeometry(.065,.085,.43,9),coat);sleeve.position.set(side*.045,-.18,0);sleeve.rotation.z=-side*.28;pivot.add(sleeve);
   const glove=new THREE.Mesh(new THREE.SphereGeometry(.075,10,9),isSanta?trim:skin);glove.position.set(side*.105,-.4,.015);pivot.add(glove);
   if(isSanta){const cuff=new THREE.Mesh(new THREE.CylinderGeometry(.075,.075,.07,9),trim);cuff.position.set(side*.075,-.34,0);pivot.add(cuff)}
   arms.push(pivot);
  }
  for(const side of [-1,1]){
   const leg=new THREE.Mesh(new THREE.CylinderGeometry(.065,.07,.34,8),dark);leg.position.set(side*.12,.25,0);root.add(leg);
   const boot=new THREE.Mesh(new THREE.SphereGeometry(.09,10,8),dark);boot.position.set(side*.12,.09,.055);boot.scale.set(1,.65,1.35);root.add(boot);
  }
  root.scale.setScalar(isSanta ? .88 : .62);
  return{root,arms,body:body};
 }
 function buildHeroCharacter(kind){
  // Полностью процедурные персонажи: гладкие объёмы, анатомия и отдельные детали костюмов.
  const root=new THREE.Group(),arms=[],legs=[];
  const standard=(color,roughness=.48,metalness=.04)=>new THREE.MeshStandardMaterial({color,roughness,metalness});
  const spiderRed=standard(0xb51e2d,.36,.08),spiderBlue=standard(0x102f72,.4,.12),webMat=standard(0x17202b,.72,0);
  const batBlack=standard(0x111722,.38,.16),batArmor=standard(0x303947,.32,.28),batGold=standard(0xc69b42,.3,.62);
  const hulkGreen=standard(0x278b43,.62,0),hulkLight=standard(0x36a94e,.58,0),purple=standard(0x422451,.72,0);
  const ivory=standard(0xf0eee4,.25,.04),dark=standard(0x090d14,.35,.08);
  const ellipsoid=(parent,material,pos,scale,segments=22)=>{
   const m=new THREE.Mesh(new THREE.SphereGeometry(1,segments,16),material);
   m.position.set(pos[0],pos[1],pos[2]);m.scale.set(scale[0],scale[1],scale[2]);parent.add(m);return m;
  };
  const segment=(parent,from,to,r1,r2,material)=>{
   const p1=new THREE.Vector3(...from),p2=new THREE.Vector3(...to),d=p2.clone().sub(p1);
   const mesh=new THREE.Mesh(new THREE.CylinderGeometry(r2,r1,d.length(),16,1),material);
   mesh.position.copy(p1).add(p2).multiplyScalar(.5);mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());parent.add(mesh);
   ellipsoid(parent,material,from,[r1,r1,r1],16);ellipsoid(parent,material,to,[r2,r2,r2],16);return mesh;
  };
  const line=(parent,points,material,r=.008)=>{
   const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
   const mesh=new THREE.Mesh(new THREE.TubeGeometry(curve,Math.max(12,points.length*5),r,5,false),material);parent.add(mesh);return mesh;
  };
  const frontShape=(parent,points,z,material)=>{
   const shape=new THREE.Shape();shape.moveTo(points[0][0],points[0][1]);points.slice(1).forEach(p=>shape.lineTo(p[0],p[1]));shape.closePath();
   const mesh=new THREE.Mesh(new THREE.ShapeGeometry(shape),material);mesh.position.z=z;parent.add(mesh);return mesh;
  };
  const face=ellipsoid(root,kind==='spider'?spiderRed:kind==='bat'?batBlack:hulkGreen,[0,1.58,.025],kind==='hulk'?[.29,.3,.25]:[.205,.245,.2]);
  if(kind==='spider'){
   // Атлетичный красно-синий костюм с рельефной грудью и сеткой паутины.
   ellipsoid(root,spiderBlue,[0,.99,0],[.34,.48,.22]);
   ellipsoid(root,spiderRed,[0,1.12,.025],[.355,.31,.235]);
   ellipsoid(root,spiderBlue,[-.245,1.03,0],[.13,.37,.19]);ellipsoid(root,spiderBlue,[.245,1.03,0],[.13,.37,.19]);
   ellipsoid(root,spiderRed,[0,1.59,.01],[.212,.25,.205]);
   const eyeMat=new THREE.MeshPhysicalMaterial({color:0xf7fbff,roughness:.12,metalness:.18,clearcoat:1});
   for(const side of [-1,1]){
    const eye=frontShape(root,[[side*.035,1.61],[side*.075,1.69],[side*.16,1.68],[side*.145,1.59],[side*.09,1.55]],.205,eyeMat);
    eye.scale.set(side<0?-1:1,1,1);
   }
   // Паутина на маске и груди — тонкие изогнутые линии, а не наклейка-квадрат.
   const web=standard(0x541a24,.7,0);
   for(let j=-2;j<=2;j++){
    const x=j*.065;
    line(root,[[x,1.78,.17],[x*.85,1.68,.22],[x*.65,1.56,.225],[x*.4,1.46,.21]],web,.0045);
   }
   for(let y=1.49;y<=1.75;y+=.055){
    const w=.19*(1-Math.abs(y-1.62)*.7);
    line(root,[[-w,y,.208],[-w*.5,y+.012,.22],[0,y+.016,.225],[w*.5,y+.012,.22],[w,y,.208]],web,.0035);
   }
   for(let side of [-1,1]){
    line(root,[[side*.02,1.31,.215],[side*.12,1.24,.22],[side*.2,1.14,.2]],web,.005);
    line(root,[[side*.02,1.31,.215],[side*.08,1.18,.225],[side*.12,1.07,.22]],web,.005);
   }
   // Эмблема-паук с телом и восемью лапами.
   ellipsoid(root,dark,[0,1.14,.236],[.035,.075,.014],14);
   for(let s of [-1,1])for(let n=0;n<4;n++){
    const yy=1.19-n*.035,reach=.08+n*.018;
    line(root,[[s*.018,yy,.245],[s*reach,yy+.035,.245],[s*(reach+.035),yy+.085-(n%2)*.025,.235]],dark,.006);
   }
  }else if(kind==='bat'){
   // Бронекостюм с анатомической грудью, панелями и настоящим силуэтом плаща.
   ellipsoid(root,batArmor,[0,1.02,0],[.37,.48,.23]);
   ellipsoid(root,batBlack,[0,1.58,.01],[.22,.25,.2]);
   for(const side of [-1,1]){
    ellipsoid(root,batBlack,[side*.19,1.15,.005],[.15,.25,.19]);
    const ear=new THREE.Mesh(new THREE.ConeGeometry(.075,.34,5),batBlack);ear.position.set(side*.13,1.88,-.005);ear.rotation.z=-side*.16;root.add(ear);
    const eye=frontShape(root,[[side*.035,1.62],[side*.075,1.66],[side*.15,1.64],[side*.12,1.605]],.19,ivory);
   }
   // Скульптурные грудные пластины, рёбра брони и сегменты пресса.
   for(const side of [-1,1]){
    ellipsoid(root,batBlack,[side*.145,1.17,.19],[.16,.13,.075]);
    for(let n=0;n<3;n++)ellipsoid(root,batArmor,[side*.105,.94-n*.105,.205],[.09,.043,.045],16);
   }
   const batSymbol=standard(0x080c12,.28,.2);
   frontShape(root,[[-.16,1.27],[-.1,1.31],[-.045,1.26],[0,1.3],[.045,1.26],[.1,1.31],[.16,1.27],[.11,1.19],[.04,1.22],[0,1.16],[-.04,1.22],[-.11,1.19]],.255,batSymbol);
   // Плащ с широкими плечами и рваным волнистым нижним краем.
   const capeShape=new THREE.Shape();capeShape.moveTo(-.19,1.36);capeShape.quadraticCurveTo(-.42,1.28,-.48,.78);
   capeShape.lineTo(-.39,.67);capeShape.lineTo(-.29,.76);capeShape.lineTo(-.19,.64);capeShape.lineTo(-.08,.75);
   capeShape.lineTo(0,.62);capeShape.lineTo(.1,.75);capeShape.lineTo(.2,.64);capeShape.lineTo(.3,.76);
   capeShape.lineTo(.4,.66);capeShape.quadraticCurveTo(.47,1.22,.19,1.36);capeShape.closePath();
   const cape=new THREE.Mesh(new THREE.ShapeGeometry(capeShape,12),new THREE.MeshStandardMaterial({color:0x080d16,side:THREE.DoubleSide,roughness:.72}));
   cape.position.set(0,0,-.17);root.add(cape);
   // Золотой пояс и отдельные подсумки.
   const belt=new THREE.Mesh(new THREE.TorusGeometry(.245,.035,8,32),batGold);belt.rotation.x=Math.PI/2;belt.position.y=.69;root.add(belt);
   for(let i=-2;i<=2;i++){const pouch=ellipsoid(root,batGold,[i*.085,.69,.205],[.035,.045,.025],12)}
  }else{
   // Халк: крупный торс, трапеции, грудные мышцы, пресс, мощные руки и ноги.
   ellipsoid(root,hulkGreen,[0,1.12,0],[.48,.53,.29]);
   ellipsoid(root,hulkLight,[-.205,1.22,.205],[.255,.19,.12]);
   ellipsoid(root,hulkLight,[.205,1.22,.205],[.255,.19,.12]);
   ellipsoid(root,hulkGreen,[0,1.49,-.015],[.3,.19,.24]);
   for(let row=0;row<3;row++)for(let side of [-1,1]){
    ellipsoid(root,hulkLight,[side*.105,.99-row*.105,.247],[.09,.052,.045],16);
   }
   // Широкая шея, челюсть, тяжёлые надбровья и сжатая гримаса.
   ellipsoid(root,hulkGreen,[0,1.52,-.04],[.18,.19,.18]);
   ellipsoid(root,hulkLight,[0,1.43,.19],[.17,.105,.1]);
   for(let side of [-1,1]){
    ellipsoid(root,dark,[side*.105,1.64,.225],[.075,.035,.025],12);
    ellipsoid(root,ivory,[side*.09,1.59,.23],[.025,.014,.012],10);
   }
   line(root,[[-.1,1.48,.27],[0,1.455,.29],[.1,1.48,.27]],dark,.012);
   // Рваные фиолетовые шорты.
   const shorts=new THREE.Mesh(new THREE.CylinderGeometry(.34,.32,.29,18,1,true),purple);shorts.position.y=.57;root.add(shorts);
   ellipsoid(root,purple,[0,.43,.01],[.34,.12,.25]);
   for(let side of [-1,1]){
    frontShape(root,[[side*.02,.53],[side*.31,.53],[side*.29,.39],[side*.19,.34],[side*.1,.4]],.23,purple);
   }
  }
  // Динамические плечевые узлы, предплечья и кисти; вся геометрия скруглена.
  for(const side of [-1,1]){
   const isHulk=kind==='hulk',isBat=kind==='bat',armMat=kind==='spider'?spiderRed:kind==='bat'?batArmor:hulkGreen;
   const pivot=new THREE.Group();pivot.position.set(side*(isHulk?.39:.29),1.31,0);root.add(pivot);
   const shoulder=ellipsoid(pivot,armMat,[0,0,0],[isHulk?.22:.14,isHulk?.2:.15,isHulk?.17:.15]);
   segment(pivot,[0,-.04,0],[side*(isHulk?.1:.045),-.31,.015],isHulk?.17:.105,isHulk?.135:.075,armMat);
   ellipsoid(pivot,armMat,[side*(isHulk?.1:.045),-.31,.015],[isHulk?.14:.085,isHulk?.14:.085,isHulk?.13:.08]);
   segment(pivot,[side*(isHulk?.1:.045),-.31,.015],[side*(isHulk?.13:.065),-.57,.07],isHulk?.14:.085,isHulk?.16:.085,armMat);
   const fist=ellipsoid(pivot,isHulk?hulkLight:kind==='spider'?spiderRed:batBlack,[side*(isHulk?.13:.065),-.66,.09],[isHulk?.18:.105,isHulk?.14:.095,isHulk?.15:.1]);
   if(isHulk)for(let k=0;k<3;k++)ellipsoid(pivot,hulkGreen,[side*(.04+k*.08),-.68,.2],[.045,.075,.045],12);
   if(isBat){const gauntlet=ellipsoid(pivot,batBlack,[side*.07,-.52,.07],[.1,.12,.11]);}
   if(kind==='spider'){
    const cuff=ellipsoid(pivot,spiderBlue,[side*.055,-.49,.04],[.09,.09,.095]);
   }
   arms.push(pivot);
   const legGroup=new THREE.Group();legGroup.position.set(side*(isHulk?.2:.13),.52,0);root.add(legGroup);
   const legMat=kind==='hulk'?hulkGreen:kind==='spider'?spiderBlue:batBlack;
   segment(legGroup,[0,0,0],[side*.015,-.28,.015],isHulk?.16:.105,isHulk?.14:.085,legMat);
   segment(legGroup,[side*.015,-.28,.015],[side*.02,-.52,.045],isHulk?.14:.09,isHulk?.12:.08,legMat);
   ellipsoid(legGroup,kind==='hulk'?purple:legMat,[side*.02,-.57,.11],[isHulk?.16:.105,.075,.19]);
   legs.push(legGroup);
  }
  // Контурные детали костюма и блики подчёркивают форму при вращении.
  if(kind==='spider'){
   for(let side of [-1,1])line(root,[[side*.22,1.28,.1],[side*.3,1.02,.12],[side*.2,.78,.13]],spiderRed,.018);
  }
  if(kind==='bat'){
   const shoulderMark=standard(0x596271,.38,.35);
   for(let side of [-1,1])ellipsoid(root,shoulderMark,[side*.3,1.3,.02],[.13,.07,.14]);
  }
  root.scale.setScalar(kind==='hulk'?1.12:.94);
  return{root,arms,legs,torso:face,kind};
 }
 function buildHolidayCharacters(){
  holidayGroup=new THREE.Group();treeGroup.add(holidayGroup);
  // Старые фигурки Деда Мороза, Человека-паука, Бэтмена и Халка удалены.
  // Оставлена только Снегурочка — отдельный зимний персонаж у подножия ели.
  santa=null;heroes=[];
  const snowMaiden=buildHolidayPerson('maiden');
  snowMaiden.root.scale.setScalar(.92);snowMaiden.root.position.set(2.28,.02,1.45);snowMaiden.root.rotation.y=-.12;holidayGroup.add(snowMaiden.root);
  maidens.push({...snowMaiden,baseY:.02});
 }
 function applySet(name){
  const key=setPalette[name]?name:'classic',p=setPalette[key],data=saved();data.showroomSet=key;
  try{localStorage.setItem('bc_tree_garage',JSON.stringify(data))}catch(e){}
  if(miniGroup)miniGroup.children.forEach((obj,i)=>{const colors=[p.bauble,p.accent,p.wire,0xe9e9df];obj.material.color.setHex(colors[i%colors.length])});
  if(garlandBulbs.length)garlandBulbs.forEach((b,i)=>{const color=i%3===0?p.bauble:i%3===1?p.accent:p.wire;b.material.color.setHex(color);b.material.emissive.setHex(color)});
  document.querySelectorAll('[data-tree-set]').forEach(b=>b.classList.toggle('active',b.dataset.treeSet===key));
  window.dispatchEvent(new Event('bc-tree-3d-change'));
 }
 function syncOrnaments(){
  if(!ornamentGroup)return;
  for(const [id,obj] of ornamentMeshes){if(!equippedIds().includes(id)){ornamentGroup.remove(obj);ornamentMeshes.delete(id);const effect=ornamentEffects.get(id);if(effect){effect.material.dispose();ornamentEffects.delete(id)}}}
  equippedIds().forEach((id,index)=>{
   let obj=ornamentMeshes.get(id);
   if(!obj){
    obj=new THREE.Group();obj.userData.ornamentId=id;
    let mesh;
    if(id==='bell'||id==='goldenbell'){mesh=new THREE.Mesh(new THREE.SphereGeometry(.13,18,14,0,Math.PI*2,0,Math.PI*.78),ornamentMaterial(id));const rim=new THREE.Mesh(new THREE.TorusGeometry(.105,.018,6,20),ornamentMaterial(id));rim.position.y=-.09;obj.add(rim)}
    else if(['ice','snow','sapphire','halo','sapphirestar','icecrown'].includes(id)){mesh=new THREE.Mesh(new THREE.OctahedronGeometry(.16,1),ornamentMaterial(id))}
    else if(id==='bloodcrown'){mesh=new THREE.Mesh(new THREE.TorusGeometry(.14,.032,10,40),ornamentMaterial(id));for(let n=0;n<5;n++){const a=n*Math.PI*2/5,spike=new THREE.Mesh(new THREE.ConeGeometry(.035,.17,6),ornamentMaterial(id));spike.position.set(Math.cos(a)*.13,.14,Math.sin(a)*.13);spike.rotation.z=-Math.cos(a)*.35;spike.rotation.x=Math.sin(a)*.35;obj.add(spike)}}
    else if(id==='crystalwing'){mesh=new THREE.Mesh(new THREE.OctahedronGeometry(.12,1),ornamentMaterial(id));const wingMat=ornamentMaterial(id);for(const side of [-1,1]){const wing=new THREE.Mesh(new THREE.OctahedronGeometry(.105,1),wingMat);wing.position.x=side*.16;wing.scale.set(.65,1.25,.42);wing.rotation.z=side*.5;obj.add(wing)}}
    else if(id==='polarstar'){mesh=new THREE.Mesh(new THREE.DodecahedronGeometry(.17,1),ornamentMaterial(id))}
    else if(id==='frostfire'){mesh=new THREE.Mesh(new THREE.IcosahedronGeometry(.17,1),ornamentMaterial(id));const core=new THREE.Mesh(new THREE.OctahedronGeometry(.075,1),new THREE.MeshBasicMaterial({color:0xffffff}));obj.add(core)}
    else if(id==='bloodorb'){mesh=new THREE.Mesh(new THREE.SphereGeometry(.16,32,24),ornamentMaterial(id));const core=new THREE.Mesh(new THREE.SphereGeometry(.07,20,16),new THREE.MeshBasicMaterial({color:0xffdce7}));obj.add(core)}
    else if(['crown','royalcrest'].includes(id)){mesh=new THREE.Mesh(new THREE.TorusKnotGeometry(.105,.035,64,10),ornamentMaterial(id))}
    else if(id==='auroraring'){mesh=new THREE.Mesh(new THREE.TorusGeometry(.16,.035,10,32),ornamentMaterial(id))}
    else if(id==='moon'){mesh=new THREE.Mesh(new THREE.TorusGeometry(.14,.045,10,24,Math.PI*1.6),ornamentMaterial(id))}
    else if(id==='lantern'||id==='snowglobe'){mesh=new THREE.Mesh(new THREE.SphereGeometry(.17,24,20),ornamentMaterial(id));const cage=new THREE.Mesh(new THREE.TorusGeometry(.18,.018,6,24),ornamentMaterial(id));obj.add(cage)}
    else{mesh=new THREE.Mesh(new THREE.SphereGeometry(.14,24,18),ornamentMaterial(id))}
    mesh.userData.ornamentId=id;obj.add(mesh);
    const goldMetal=makeMat(0xf0d89b,.2,.92);
    const cap=new THREE.Mesh(new THREE.CylinderGeometry(.047,.052,.058,12),goldMetal);cap.position.y=.145;obj.add(cap);
    const collar=new THREE.Mesh(new THREE.TorusGeometry(.049,.009,8,20),goldMetal);collar.position.y=.116;obj.add(collar);
    const hanger=new THREE.Mesh(new THREE.TorusGeometry(.038,.008,8,20),goldMetal);hanger.position.set(0,.202,0);hanger.rotation.x=Math.PI/2;obj.add(hanger);
    const glint=new THREE.Mesh(new THREE.SphereGeometry(.028,12,10),new THREE.MeshBasicMaterial({color:0xffffff}));glint.position.set(-.052,.075,.112);obj.add(glint);
    const microGlint=new THREE.Mesh(new THREE.SphereGeometry(.012,8,8),new THREE.MeshBasicMaterial({color:0xffffff}));microGlint.position.set(.045,-.035,.13);obj.add(microGlint);
    if(['ruby','gold','lantern','snowglobe','rubyheart','bloodorb'].includes(id)){
     const filigree=new THREE.Mesh(new THREE.TorusGeometry(id==='bloodorb'?.17:.145,.009,8,36),makeMat(id==='gold'||id==='bloodorb'?0xf4d58c:0xd9f4ff,.24,.82));
     filigree.rotation.x=Math.PI/2;filigree.position.z=.018;obj.add(filigree);
    }
    if(id==='bloodorb'||id==='frostfire'||id==='polarstar'){
     const orbit=new THREE.Mesh(new THREE.TorusGeometry(.22,.009,8,48),makeMat(id==='bloodorb'?0xff8da4:0xbceeff,.18,.88));
     orbit.rotation.set(.85,.35,.2);obj.add(orbit);
    }
    if(id==='icecrown'){
     const circlet=new THREE.Mesh(new THREE.TorusGeometry(.16,.022,8,40),makeMat(0xa7efff,.16,.9));circlet.position.y=-.045;obj.add(circlet);
     for(let n=0;n<7;n++){const angle=(n/7)*Math.PI*2,spike=new THREE.Mesh(new THREE.ConeGeometry(.026,.13,6),ornamentMaterial(id));spike.position.set(Math.cos(angle)*.15,.095,Math.sin(angle)*.15);spike.rotation.z=-Math.cos(angle)*.3;spike.rotation.x=Math.sin(angle)*.3;obj.add(spike)}
    }
    ornamentGroup.add(obj);ornamentMeshes.set(id,obj);makeOrnamentAura(id,obj);
   }
   const p=mapPos(id,index);obj.position.set(p.x,p.y,p.z);obj.rotation.y=p.angle;
  });
 }
 function applyScene(name){
  const p=palette[name]||palette.warm;scene.background.setHex(p.bg);scene.fog.color.setHex(p.fog);
  scene.children.forEach(o=>{if(o.isDirectionalLight)o.color.setHex(p.key);if(o.isPointLight&&o.position.x>0)o.color.setHex(p.fill)});
 }
 function resize(){
  if(!renderer||!camera)return;
  const rect=stage.getBoundingClientRect(),w=Math.max(1,Math.round(rect.width)),h=Math.max(160,Math.round(rect.height));
  if(!rect.width||!rect.height)return;
  const mobile=window.matchMedia('(max-width: 600px)').matches;
  const ratio=Math.min(window.devicePixelRatio||1,mobile?2.25:2.8);
  if(Math.abs(renderer.getPixelRatio()-ratio)>.01)renderer.setPixelRatio(ratio);
  const size=renderer.getSize(new THREE.Vector2());
  if(size.x!==w||size.y!==h)renderer.setSize(w,h,false);
  camera.aspect=w/h;camera.updateProjectionMatrix();
 }
 let layoutRefreshFrame=0;
 function refreshAfterLayout(){
  if(layoutRefreshFrame)cancelAnimationFrame(layoutRefreshFrame);
  layoutRefreshFrame=requestAnimationFrame(()=>{layoutRefreshFrame=requestAnimationFrame(()=>{
   layoutRefreshFrame=0;
   if(!active||!renderer)return;
   if(stage.getBoundingClientRect().width<2||stage.getBoundingClientRect().height<2)return;
   resize();syncOrnaments();
   if(!raf)renderLoop();
  })});
 }
 function renderLoop(){
  if(!active||!renderer)return;
  raf=requestAnimationFrame(renderLoop);
  if(auto&&!drag)treeGroup.rotation.y+=.0025;
  const time=performance.now()*.001;
  tankShots=tankShots.filter(shot=>{shot.life+=.016;shot.mesh.position.copy(shot.origin).addScaledVector(shot.direction,shot.life*8.5);shot.glow.position.copy(shot.mesh.position);if(shot.life>.16){shot.flash.visible=false;shot.glow.intensity=Math.max(0,5*(1-(shot.life-.16)/.7))}if(shot.life>.86){const boom=new THREE.PointLight(0xff8b42,12,2.6);boom.position.copy(shot.mesh.position);scene.add(boom);setTimeout(()=>scene.remove(boom),180);scene.remove(shot.mesh,shot.flash,shot.glow);shot.mesh.geometry.dispose();shot.mesh.material.dispose();shot.flash.geometry.dispose();shot.flash.material.dispose();return false}return true});
  tankModels.forEach(t=>{
   const phase=t.userData.idlePhase||0;
   t.position.y=(t.userData.baseY||0)+Math.sin(time*1.7+phase)*.008;
   t.rotation.z=(t.userData.baseRoll||0)+Math.sin(time*1.2+phase)*.004;
   if(t.userData.turret&&!t.userData.recoil)t.userData.turret.rotation.y=Math.sin(time*.42+phase)*.075;
   t.userData.trackWheels?.forEach((wheel,index)=>{wheel.rotation.x+=.0035*(index%2?-1:1)});
   if(t.userData.recoil){const r=t.userData.recoil;r.time+=.016;t.position.z=r.base-Math.sin(Math.min(1,r.time/.12)*Math.PI)*.07;if(r.time>.24){t.position.z=r.base;delete t.userData.recoil}}
  });
  garlandBulbs.forEach(b=>{b.material.emissiveIntensity=.9+2.25*(.5+.5*Math.sin(time*2.1+b.phase))});for(const [id,effect] of ornamentEffects){effect.material.uniforms.uTime.value=time+effect.phase;const pulse=.82+.18*Math.sin(time*3.1+effect.phase);effect.aura.scale.setScalar((effect.tier===3?1.2:effect.tier===2?.92:.62)*pulse);effect.sparks.forEach((spark,i)=>{const a=time*1.25+i*Math.PI*2/effect.sparks.length+effect.phase,r=.22+.025*Math.sin(time*4+i);spark.position.set(Math.cos(a)*r,Math.sin(a*1.4)*.1,Math.sin(a)*r);spark.rotation.set(time*1.7+i,time*2+i,0);spark.scale.setScalar(.72+.38*(.5+.5*Math.sin(time*5+i)))})}
  if(treeTopper){treeTopper.rotation.y=time*.48;treeTopper.rotation.z=Math.sin(time*.8)*.08;const pulse=.5+.5*Math.sin(time*2.4);treeTopper.scale.setScalar(1+pulse*.075);if(topperGlow)topperGlow.intensity=3.8+pulse*3.2}
  if(winterSnow&&winterSnowPositions){for(let i=0;i<winterSnowPositions.length/3;i++){const k=i*3;winterSnowPositions[k+1]-=.006+(i%5)*.0007;winterSnowPositions[k]+=.0012*Math.sin(time+i*.7);if(winterSnowPositions[k+1]<-.2){winterSnowPositions[k+1]=6;winterSnowPositions[k]=(Math.random()-.5)*6.8;winterSnowPositions[k+2]=(Math.random()-.5)*5.2}}winterSnowGeometry.attributes.position.needsUpdate=true}
  if(santa){const a=time*.72,r=2.42;santa.root.position.set(Math.sin(a)*r,.04,Math.cos(a)*r);santa.root.rotation.y=a;santa.body.rotation.z=Math.sin(time*3.2)*.07;santa.arms[0].rotation.z=-.95+Math.sin(time*5.2)*.5;santa.arms[1].rotation.z=.95-Math.sin(time*5.2)*.5}
  maidens.forEach((m,i)=>{const beat=time*4.4+i*1.8;m.root.position.y=m.baseY+Math.sin(time*2.6+i)*.13;m.root.rotation.y=Math.sin(time*1.45+i)*.32;m.body.rotation.z=Math.sin(time*3.1+i)*.09;m.arms[0].rotation.z=-.9+Math.sin(beat)*.42;m.arms[1].rotation.z=.9-Math.sin(beat+1)*.42});
  heroes.forEach((h,i)=>{const beat=time*4.8+i*1.7;h.root.position.y=.04+Math.abs(Math.sin(beat))*.18;h.root.rotation.y=Math.sin(time*1.5+i)*.34;h.torso.rotation.z=Math.sin(time*3.2+i)*.1;h.arms[0].rotation.z=-.7+Math.sin(beat)*.72;h.arms[1].rotation.z=.7-Math.sin(beat+1.1)*.72;h.legs.forEach((leg,j)=>{leg.rotation.x=Math.sin(beat+j*Math.PI)*.28})});
  renderer.render(scene,camera);
 }
 function show(){
  if(!active){active=true;tree.classList.add('tree-3d-hidden');stage.classList.add('tree-stage-3d');}
  renderer.domElement.style.display='block';
  toggle.textContent='СБРОСИТЬ РАКУРС';toggle.setAttribute('aria-pressed','true');setStatus('3D · ПЕРЕТАСКИВАЙ ДЛЯ ОБЗОРА');
  refreshAfterLayout();
 }
 function resetView(){if(!treeGroup||!camera)return;treeGroup.rotation.set(0,0,0);pitch=0;zoom=8.6;camera.position.set(0,3.05,zoom);camera.lookAt(0,2.85,0);auto=false;setStatus('3D · РАКУРС СБРОШЕН')}
 async function start(){
  if(failed){setStatus('3D НЕДОСТУПНО · ПРОВЕРЬ ИНТЕРНЕТ');return}
  if(!renderer&&!loading){loading=true;toggle.disabled=true;setStatus('ЗАГРУЗКА 3D-ДВИЖКА…');try{THREE=await loadThree();buildTree();applyFoliageLook((()=>{try{return localStorage.getItem('bc_tree_look')||'emerald'}catch(e){return'emerald'}})());}catch(e){failed=true;setStatus('НЕ УДАЛОСЬ ЗАГРУЗИТЬ 3D · ПРОВЕРЬ ИНТЕРНЕТ')}finally{loading=false;toggle.disabled=false}}
  if(renderer)show();
 }
 toggle.addEventListener('click',()=>active?resetView():start());
 // Витрина сразу открывается при входе: 3D-ель не спрятана за дополнительным нажатием.
 window.addEventListener('bc-tree-3d-change',syncOrnaments);
 window.addEventListener('storage',syncOrnaments);
 window.addEventListener('resize',refreshAfterLayout);
 window.addEventListener('orientationchange',refreshAfterLayout);
 window.addEventListener('bc-view-changed',()=>{if(active)refreshAfterLayout()});
 const treeResizeObserver=typeof ResizeObserver!=='undefined'?new ResizeObserver(()=>{if(active)refreshAfterLayout()}):null;
 if(treeResizeObserver)treeResizeObserver.observe(stage);
 // Stop the WebGL loop while the tree's tab is hidden; resume after layout is visible again.
 const treeVisibilityObserver=typeof IntersectionObserver!=='undefined'?new IntersectionObserver(entries=>{
  const visible=entries.some(entry=>entry.isIntersecting&&entry.intersectionRatio>0);
  if(!visible){cancelAnimationFrame(raf);raf=0}
  else if(active)refreshAfterLayout();
 },{threshold:0.01}):null;
 if(treeVisibilityObserver)treeVisibilityObserver.observe(stage);
 document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(raf);raf=0}else if(active)refreshAfterLayout()});
 document.querySelectorAll('[data-tree-scene]').forEach(btn=>btn.addEventListener('click',()=>{if(renderer)applyScene(btn.dataset.treeScene)}));
 document.querySelectorAll('[data-tree-set]').forEach(btn=>btn.addEventListener('click',()=>applySet(btn.dataset.treeSet)));
 $('treeRotateLeft')?.addEventListener('click',e=>{if(active&&treeGroup){e.stopImmediatePropagation();treeGroup.rotation.y-=.32}},true);
 $('treeRotateRight')?.addEventListener('click',e=>{if(active&&treeGroup){e.stopImmediatePropagation();treeGroup.rotation.y+=.32}},true);
 $('treeZoom')?.addEventListener('input',e=>{if(active&&camera){e.stopImmediatePropagation();zoom=9.4-(Number(e.target.value)-85)/40*2.7;camera.position.z=zoom;camera.lookAt(0,2.85,0)}},true);
 $('treeAutoRotate')?.addEventListener('click',e=>{if(active){e.stopImmediatePropagation();auto=!auto;setStatus('3D · АВТОПОВОРОТ '+(auto?'ВКЛЮЧЁН':'ВЫКЛЮЧЕН'))}},true);
 $('treeResetView')?.addEventListener('click',e=>{if(active){e.stopImmediatePropagation();treeGroup.rotation.set(0,0,0);pitch=0;zoom=8.6;camera.position.set(0,3.05,zoom);camera.lookAt(0,2.85,0);auto=false;setStatus('3D · ВИД СБРОШЕН')}},true);
 function pointerDown(e){
  if(!active||!renderer)return;const rect=renderer.domElement.getBoundingClientRect(),ndc=new THREE.Vector2((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);
  raycaster.setFromCamera(ndc,camera);const hits=raycaster.intersectObjects([...tankGroup.children,...ornamentGroup.children].flatMap(o=>o.children),true);
  const hit=hits.find(h=>h.object.userData.tankId||h.object.userData.ornamentId);
  drag={x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,tank:hit?.object.userData.tankId||null,ornament:hit?.object.userData.ornamentId||null};renderer.domElement.setPointerCapture(e.pointerId);e.preventDefault();
 }
 function pointerMove(e){
  if(!drag||!active)return;
  if(drag.tank)return;
  if(drag.ornament){
   const rect=renderer.domElement.getBoundingClientRect(),nx=(e.clientX-rect.left)/rect.width,ny=(e.clientY-rect.top)/rect.height;
   const id=drag.ornament,angle=Math.atan2(nx-.5,.52),x=Math.max(8,Math.min(92,(angle/(Math.PI*1.38)+.5)*100)),y=Math.max(8,Math.min(88,ny*100));
   const data=saved();data.placements=data.placements||{};data.placements[id]={x,y};try{localStorage.setItem('bc_tree_garage',JSON.stringify(data))}catch(err){}syncOrnaments();window.dispatchEvent(new Event('bc-tree-3d-change'));
  }else{treeGroup.rotation.y+=(e.clientX-drag.x)*.009;pitch=Math.max(-.35,Math.min(.35,pitch+(e.clientY-drag.y)*.003));treeGroup.rotation.x=pitch;drag.x=e.clientX;drag.y=e.clientY}
 }
 function pointerUp(e){if(drag&&Math.hypot((e.clientX??drag.x)-drag.startX,(e.clientY??drag.y)-drag.startY)<9){if(drag.tank){const tank=tankModels.find(t=>t.userData.tankId===drag.tank);if(tank){selectTank(tank);fireTank(tank)}}else if(!drag.ornament&&window.BloodChaosCycleTreeLook){window.BloodChaosCycleTreeLook();if(window.BloodChaosLaunchFireworks)window.BloodChaosLaunchFireworks()}}drag=null}
 stage.addEventListener('pointerdown',pointerDown);stage.addEventListener('pointermove',pointerMove);stage.addEventListener('pointerup',pointerUp);stage.addEventListener('pointercancel',pointerUp);
 // Keep the expensive WebGL scene out of the app's startup path. The lightweight
 // sanctuary remains visible; the full interactive 3D scene starts only on user request.
 setStatus('ЁЛКА ГОТОВА · НАЖМИ «ОТКРЫТЬ 3D» ДЛЯ ПОЛНОЙ СЦЕНЫ');
 toggle.textContent='ОТКРЫТЬ 3D';
 toggle.setAttribute('aria-pressed','false');
})();