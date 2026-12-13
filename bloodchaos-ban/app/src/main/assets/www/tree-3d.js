/* BLOODCHAOS · real-time 3D winter tree showroom */
(()=> {
 const stage=document.querySelector('.tree-stage'),tree=document.getElementById('tree'),toggle=document.getElementById('tree3dToggle');
 if(!stage||!tree||!toggle)return;
 const status=document.getElementById('tree3dStatus'),$=id=>document.getElementById(id);
 let THREE=null,renderer=null,scene=null,camera=null,treeGroup=null,ornamentGroup=null,raf=0,active=false,loading=false,failed=false;
 let pitch=0,zoom=8.6,auto=false,drag=null,raycaster=null;
 const ornamentMeshes=new Map(),materials={};
 const setPalette={classic:{bauble:0xe9bd58,accent:0xb83b45,wire:0xd9b86f},arctic:{bauble:0x9feaff,accent:0xdff7ff,wire:0x8dd9e8},ruby:{bauble:0xc8324d,accent:0xf0c46b,wire:0xc68a54}};
 let garlandGroup=null,giftGroup=null,miniGroup=null,garlandBulbs=[];
 let holidayGroup=null,santa=null,maidens=[],heroes=[];
 const palette={warm:{bg:0x101b19,fog:0x101b19,key:0xffd69a,fill:0x8bc8ad},aurora:{bg:0x0b2024,fog:0x0b2024,key:0x7dffe0,fill:0x8dcaff},night:{bg:0x0a1020,fog:0x0a1020,key:0x9db7ff,fill:0x7189d8}};
 const saved=()=>{try{return JSON.parse(localStorage.getItem('bc_tree_garage')||'{}')}catch(e){return{}}};
 const equippedIds=()=>Array.isArray(saved().equipped)?saved().equipped.filter(x=>x!=='redstar').slice(0,12):[];
 const placement=(id,index)=>{const p=saved().placements?.[id];return p&&Number.isFinite(p.x)&&Number.isFinite(p.y)?{x:Math.max(8,Math.min(92,p.x)),y:Math.max(8,Math.min(88,p.y))}:{x:[43,61,31,52,70,23,77,39,63,16,84,50][index]||50,y:[32,47,58,69,73,24,28,58,60,74,76,16][index]||50}};
 function setStatus(s){if(status)status.textContent=s}
 function loadThree(){return new Promise((resolve,reject)=>{if(window.THREE){resolve(window.THREE);return}const script=document.createElement('script');script.src='https://cdn.jsdelivr.net/npm/three@0.152.2/build/three.min.js';script.async=true;script.onload=()=>window.THREE?resolve(window.THREE):reject(new Error('THREE unavailable'));script.onerror=()=>reject(new Error('CDN unavailable'));document.head.appendChild(script)})}
 function makeMat(color,roughness=.72,metalness=.02){return new THREE.MeshStandardMaterial({color,roughness,metalness})}
 function buildTree(){
  scene=new THREE.Scene();scene.background=new THREE.Color(palette.warm.bg);scene.fog=new THREE.Fog(palette.warm.fog,8,18);
  camera=new THREE.PerspectiveCamera(40,1,.1,60);camera.position.set(0,3.05,zoom);camera.lookAt(0,2.85,0);
  renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'low-power'});renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.7));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.18;
  renderer.domElement.className='tree-3d-canvas';renderer.domElement.setAttribute('aria-label','Интерактивная трёхмерная новогодняя ёлка');stage.appendChild(renderer.domElement);renderer.domElement.addEventListener('wheel',e=>{if(!active)return;e.preventDefault();zoom=Math.max(6,Math.min(11,zoom+e.deltaY*.008));camera.position.z=zoom;camera.lookAt(0,2.85,0)},{passive:false});
  scene.add(new THREE.HemisphereLight(0xcfe8e0,0x18251d,2.05));
  const keyLight=new THREE.DirectionalLight(0xffdfb1,3.2);keyLight.position.set(-4,7,5);scene.add(keyLight);
  const fillLight=new THREE.PointLight(0x74d9c0,24,12);fillLight.position.set(4,3,2);scene.add(fillLight);
  const rim=new THREE.PointLight(0x9ec9ff,18,11);rim.position.set(-3,4,-3);scene.add(rim);
  treeGroup=new THREE.Group();scene.add(treeGroup);ornamentGroup=new THREE.Group();treeGroup.add(ornamentGroup);
  const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.18,.24,.8,12),makeMat(0x68452d));trunk.position.y=.38;treeGroup.add(trunk);
  const greens=[0x0d3527,0x12432d,0x1a5034,0x225b3b,0x17472f],branchMat=greens.map(color=>makeMat(color,.96,0));
  const branchGeo=new THREE.CylinderGeometry(.012,.052,1,5,1),twigGeo=new THREE.CylinderGeometry(.004,.023,1,4,1);
  const leader=new THREE.Mesh(new THREE.CylinderGeometry(.018,.105,4.55,8),makeMat(0x28543a,.92,0));leader.position.y=2.78;treeGroup.add(leader);
  const orient=(mesh,start,end)=>{const d=new THREE.Vector3().subVectors(end,start);mesh.position.copy(start).add(end).multiplyScalar(.5);mesh.scale.y=d.length();mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize())};
  for(let tier=0;tier<9;tier++){const y=.72+tier*.45,rad=1.82-tier*.195,branchCount=10+(tier<3?4:0),drop=.32+(8-tier)*.025;for(let b=0;b<branchCount;b++){const angle=(b/branchCount)*Math.PI*2+tier*.31+(Math.random()-.5)*.11,dir=new THREE.Vector3(Math.cos(angle),0,Math.sin(angle)),start=new THREE.Vector3(0,y,0),mid=new THREE.Vector3(dir.x*rad*.55,y-drop*.42,dir.z*rad*.55),tip=new THREE.Vector3(dir.x*rad,y-drop,dir.z*rad);const main=new THREE.Mesh(branchGeo,branchMat[(tier+b)%branchMat.length]);orient(main,start,mid);treeGroup.add(main);const outer=new THREE.Mesh(branchGeo,branchMat[(tier+b+2)%branchMat.length]);outer.scale.set(.72,1,.72);orient(outer,mid,tip);treeGroup.add(outer);for(let twig=0;twig<3;twig++){const u=.3+twig*.22,base=start.clone().lerp(tip,u),side=dir.clone().multiplyScalar(.13+u*.16),tangent=new THREE.Vector3(-dir.z,0,dir.x).multiplyScalar((twig%2?1:-1)*(.08+u*.035)),end=base.clone().add(side).add(tangent);end.y=base.y-.08;const sprig=new THREE.Mesh(twigGeo,branchMat[(tier+twig+b)%branchMat.length]);orient(sprig,base,end);treeGroup.add(sprig)}}}
  const needleGeo=new THREE.ConeGeometry(.035,.22,4),needleInst=new THREE.InstancedMesh(needleGeo,makeMat(0x285e3b,1,0),1100),dummy=new THREE.Object3D();
  for(let i=0;i<1100;i++){const y=.85+Math.random()*4.1,level=(y-.72)/.45,rad=Math.max(.08,1.82-level*.195),angle=Math.random()*Math.PI*2,r=rad*(.58+Math.random()*.43);dummy.position.set(Math.cos(angle)*r,y+(Math.random()-.5)*.15,Math.sin(angle)*r);dummy.rotation.set((Math.random()-.5)*.9,angle,(Math.random()-.5)*.9);const scale=.55+Math.random()*.85;dummy.scale.set(scale,scale,scale);dummy.updateMatrix();needleInst.setMatrixAt(i,dummy.matrix)}treeGroup.add(needleInst);
  const floor=new THREE.Mesh(new THREE.CylinderGeometry(1.95,2.1,.12,48),makeMat(0x263a32,.5,.18));floor.position.y=-.08;treeGroup.add(floor);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(1.55,.018,6,64),new THREE.MeshStandardMaterial({color:0xd9bd7a,metalness:.8,roughness:.28,emissive:0x4a2d0b}));ring.rotation.x=Math.PI/2;ring.position.y=.04;treeGroup.add(ring);
  const star=new THREE.Mesh(new THREE.OctahedronGeometry(.28,1),new THREE.MeshStandardMaterial({color:0xffd77e,metalness:.72,roughness:.18,emissive:0x9c5e17,emissiveIntensity:.7}));star.position.y=5.05;treeGroup.add(star);
  const starGlow=new THREE.PointLight(0xffd58b,5,3);starGlow.position.y=5.1;treeGroup.add(starGlow);
  buildFestiveDecor();applySet(saved().showroomSet||'classic');buildHolidayCharacters();
  raycaster=new THREE.Raycaster();
  syncOrnaments();resize();
 }
 function ornamentMaterial(id){
  const colors={ruby:0xd7354c,gold:0xe9bd58,ice:0xa9e7f5,bell:0xe6bf68,candy:0xf4e8d8,snow:0xdff7ff,sapphire:0x38a9e5,halo:0x9affd5,comet:0xe9c56c,crown:0xd9b7ff,lantern:0xffa64d,snowglobe:0xe5f7ff,sapphirestar:0x76caff,moon:0xe7d9a8,rubyheart:0xe64b67,icecrown:0x9beaff,goldenbell:0xf2c96f,auroraring:0x9affd5,crystalwing:0xb8caff,bloodorb:0xe23a58,frostfire:0x8feaff,royalcrest:0xe8c878,polarstar:0xd7f3ff,bloodcrown:0xd34b60};
  return new THREE.MeshPhysicalMaterial({color:colors[id]||0xe4c77e,metalness:id==='gold'||id==='bell'?.68:.28,roughness:.12,clearcoat:1,clearcoatRoughness:.06,reflectivity:1});
 }
 function mapPos(id,index){const p=placement(id,index),angle=(p.x/100-.5)*Math.PI*1.38,y=4.82-(p.y/100)*4.05,rad=Math.max(.16,1.62*(1-y/5.45))+.07;return{x:Math.sin(angle)*rad,y,z:Math.cos(angle)*rad,angle}}
 function buildFestiveDecor(){
  garlandGroup=new THREE.Group();treeGroup.add(garlandGroup);
  giftGroup=new THREE.Group();treeGroup.add(giftGroup);
  miniGroup=new THREE.Group();treeGroup.add(miniGroup);
  const points=[];
  for(let i=0;i<=260;i++){
   const u=i/260,y=4.78-u*3.92,rad=Math.max(.12,1.56*(1-y/5.35))+.055,angle=u*Math.PI*2*5.2;
   points.push(new THREE.Vector3(Math.cos(angle)*rad,y,Math.sin(angle)*rad));
  }
  const curve=new THREE.CatmullRomCurve3(points);
  const cord=new THREE.Mesh(new THREE.TubeGeometry(curve,520,.018,5,false),new THREE.MeshStandardMaterial({color:0xd5b66e,metalness:.78,roughness:.27,emissive:0x36240a}));
  garlandGroup.add(cord);
  const bulbGeo=new THREE.SphereGeometry(.045,9,7),bulbColors=[0xffd47c,0x8de9d4,0xe68c9e,0xb3d7ff];
  for(let i=0;i<64;i++){
   const p=curve.getPoint(i/64),color=bulbColors[i%bulbColors.length],mat=new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:1.35,roughness:.2});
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
  const root=new THREE.Group(),arms=[],legs=[];
  const mat=(color,metalness=.04)=>new THREE.MeshStandardMaterial({color,roughness:.48,metalness});
  const colors={
   spider:{body:0x123d91,suit:0xc92535,mask:0xc92535,trim:0x111c3b,eye:0xf4f5ff},
   bat:{body:0x171b27,suit:0x252b38,mask:0x11151e,trim:0xc6a94f,eye:0xffe6a1},
   hulk:{body:0x248b43,suit:0x4d286f,mask:0x43b95c,trim:0x172b1b,eye:0xf5f2d9}
  }[kind];
  const sphere=(r,m,x,y,z)=>{const o=new THREE.Mesh(new THREE.SphereGeometry(r,16,12),m);o.position.set(x,y,z);root.add(o);return o};
  const torso=new THREE.Mesh(new THREE.BoxGeometry(kind==='hulk'?.62:.42,kind==='hulk'?.7:.62,.27),mat(colors.body));torso.position.y=.94;root.add(torso);
  if(kind==='hulk'){sphere(.23,mat(colors.body),-.28,1.08,0);sphere(.23,mat(colors.body),.28,1.08,0)}
  const head=sphere(kind==='hulk'?.27:.2,mat(colors.mask),0,1.48,.02);
  if(kind==='spider'){
   const eyeMat=mat(colors.eye),eye1=new THREE.Mesh(new THREE.SphereGeometry(.055,10,8),eyeMat),eye2=eye1.clone();
   eye1.position.set(-.085,1.51,.19);eye2.position.set(.085,1.51,.19);eye1.scale.set(.7,1.35,.35);eye2.scale.copy(eye1.scale);root.add(eye1,eye2);
   const chest=new THREE.Mesh(new THREE.SphereGeometry(.07,10,8),mat(0xe9e9ee));chest.position.set(0,1.02,.16);root.add(chest);
  }else if(kind==='bat'){
   const earGeo=new THREE.ConeGeometry(.075,.27,4),earMat=mat(0x10131c);
   [-.12,.12].forEach(x=>{const ear=new THREE.Mesh(earGeo,earMat);ear.position.set(x,1.75,0);ear.rotation.z=x<0?.12:-.12;root.add(ear)});
   const eyeMat=new THREE.MeshBasicMaterial({color:0xffe4a0});[-.075,.075].forEach(x=>{const eye=new THREE.Mesh(new THREE.SphereGeometry(.025,8,6),eyeMat);eye.position.set(x,1.5,.18);root.add(eye)});
   const cape=new THREE.Mesh(new THREE.ConeGeometry(.43,.88,4),mat(0x090d16));cape.position.set(0,.72,-.2);cape.rotation.x=Math.PI;cape.scale.set(1,.75,.22);root.add(cape);
   const emblem=new THREE.Mesh(new THREE.BoxGeometry(.13,.06,.025),mat(colors.trim,.35));emblem.position.set(0,1.02,.15);root.add(emblem);
  }else{
   const brow=mat(0x175c2c);[-.08,.08].forEach(x=>{const eye=new THREE.Mesh(new THREE.SphereGeometry(.025,8,6),brow);eye.position.set(x,1.53,.24);root.add(eye)});
   const shorts=new THREE.Mesh(new THREE.BoxGeometry(.58,.24,.3),mat(colors.suit));shorts.position.y=.47;root.add(shorts);
  }
  for(const side of [-1,1]){
   const pivot=new THREE.Group();pivot.position.set(side*(kind==='hulk'?.36:.25),1.18,0);root.add(pivot);
   const upper=new THREE.Mesh(new THREE.CylinderGeometry(kind==='hulk'?.12:.075,kind==='hulk'?.14:.08,.43,10),mat(kind==='spider'?colors.suit:colors.body));upper.position.y=-.2;upper.rotation.z=-side*.16;pivot.add(upper);
   const fist=new THREE.Mesh(new THREE.SphereGeometry(kind==='hulk'?.14:.085,10,8),mat(colors.mask));fist.position.set(side*.04,-.43,.02);pivot.add(fist);arms.push(pivot);
   const leg=new THREE.Mesh(new THREE.CylinderGeometry(.085,.09,.38,9),mat(kind==='hulk'?colors.body:colors.trim));leg.position.set(side*.14,.25,0);root.add(leg);legs.push(leg);
  }
  const scale=kind==='hulk'?1.16:.92;root.scale.setScalar(scale);
  let fart=null;
  if(kind==='hulk'){
   fart=new THREE.Group();const green=new THREE.MeshBasicMaterial({color:0x78ed4c,transparent:true,opacity:.38,depthWrite:false});
   for(let i=0;i<6;i++){const puff=new THREE.Mesh(new THREE.SphereGeometry(.12+(i%3)*.035,10,8),green.clone());puff.position.set((i%3-.9)*.13,.48+(i%2)*.08,-.32-(i%2)*.08);fart.add(puff)}
   root.add(fart);
  }
  return{root,arms,legs,torso,fart,kind};
 }
 function buildHolidayCharacters(){
  holidayGroup=new THREE.Group();scene.add(holidayGroup);
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(18,18),makeMat(0x15221f,1,0));ground.rotation.x=-Math.PI/2;ground.position.y=-.17;holidayGroup.add(ground);
  santa=buildHolidayPerson('santa');holidayGroup.add(santa.root);
  const placements=[[-.92,4.55,1.48],[.92,4.72,1.48]];
  maidens=placements.map((p)=>{const m=buildHolidayPerson('maiden');m.root.position.set(p[0],p[1],p[2]);m.baseY=p[1];holidayGroup.add(m.root);return m});
  const heroSpots=[['spider',-2.28,0,1.22],['bat',0,0,2.48],['hulk',2.28,0,1.22]];
  heroes=heroSpots.map(([kind,x,y,z])=>{const h=buildHeroCharacter(kind);h.root.position.set(x,y,z);holidayGroup.add(h.root);return h});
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
  for(const [id,obj] of ornamentMeshes){if(!equippedIds().includes(id)){ornamentGroup.remove(obj);ornamentMeshes.delete(id)}}
  equippedIds().forEach((id,index)=>{
   let obj=ornamentMeshes.get(id);
   if(!obj){
    obj=new THREE.Group();obj.userData.ornamentId=id;
    let mesh;
    if(id==='bell'||id==='goldenbell'){mesh=new THREE.Mesh(new THREE.SphereGeometry(.13,18,14,0,Math.PI*2,0,Math.PI*.78),ornamentMaterial(id));const rim=new THREE.Mesh(new THREE.TorusGeometry(.105,.018,6,20),ornamentMaterial(id));rim.position.y=-.09;obj.add(rim)}
    else if(['ice','snow','sapphire','halo','sapphirestar','icecrown','crystalwing','polarstar','frostfire'].includes(id)){mesh=new THREE.Mesh(new THREE.OctahedronGeometry(.16,1),ornamentMaterial(id))}
    else if(['crown','bloodcrown','royalcrest'].includes(id)){mesh=new THREE.Mesh(new THREE.TorusKnotGeometry(.105,.035,48,8),ornamentMaterial(id))}
    else if(id==='auroraring'){mesh=new THREE.Mesh(new THREE.TorusGeometry(.16,.035,10,32),ornamentMaterial(id))}
    else if(id==='moon'){mesh=new THREE.Mesh(new THREE.TorusGeometry(.14,.045,10,24,Math.PI*1.6),ornamentMaterial(id))}
    else if(id==='lantern'||id==='snowglobe'){mesh=new THREE.Mesh(new THREE.SphereGeometry(.17,24,20),ornamentMaterial(id));const cage=new THREE.Mesh(new THREE.TorusGeometry(.18,.018,6,24),ornamentMaterial(id));obj.add(cage)}
    else{mesh=new THREE.Mesh(new THREE.SphereGeometry(.14,24,18),ornamentMaterial(id))}
    mesh.userData.ornamentId=id;obj.add(mesh);
    const cap=new THREE.Mesh(new THREE.CylinderGeometry(.045,.045,.055,8),makeMat(0xd8bd7d,.25,.85));cap.position.y=.145;obj.add(cap);
    const glint=new THREE.Mesh(new THREE.SphereGeometry(.026,8,8),new THREE.MeshBasicMaterial({color:0xffffff}));glint.position.set(-.05,.07,.105);obj.add(glint);
    ornamentGroup.add(obj);ornamentMeshes.set(id,obj);
   }
   const p=mapPos(id,index);obj.position.set(p.x,p.y,p.z);obj.rotation.y=p.angle;
  });
 }
 function applyScene(name){
  const p=palette[name]||palette.warm;scene.background.setHex(p.bg);scene.fog.color.setHex(p.fog);
  scene.children.forEach(o=>{if(o.isDirectionalLight)o.color.setHex(p.key);if(o.isPointLight&&o.position.x>0)o.color.setHex(p.fill)});
 }
 function resize(){if(!renderer||!camera)return;const w=Math.max(1,stage.clientWidth),h=Math.max(160,stage.clientHeight);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()}
 function renderLoop(){
  if(!active||!renderer)return;
  raf=requestAnimationFrame(renderLoop);
  if(auto&&!drag)treeGroup.rotation.y+=.0025;
  const time=performance.now()*.001;garlandBulbs.forEach(b=>{b.material.emissiveIntensity=.65+.55*(.5+.5*Math.sin(time*2.1+b.phase))});
  if(santa){const a=time*.72,r=2.42;santa.root.position.set(Math.sin(a)*r,.04,Math.cos(a)*r);santa.root.rotation.y=a;santa.body.rotation.z=Math.sin(time*3.2)*.07;santa.arms[0].rotation.z=-.95+Math.sin(time*5.2)*.5;santa.arms[1].rotation.z=.95-Math.sin(time*5.2)*.5}
  maidens.forEach((m,i)=>{const beat=time*4.4+i*1.8;m.root.position.y=m.baseY+Math.sin(time*2.6+i)*.13;m.root.rotation.y=Math.sin(time*1.45+i)*.32;m.body.rotation.z=Math.sin(time*3.1+i)*.09;m.arms[0].rotation.z=-.9+Math.sin(beat)*.42;m.arms[1].rotation.z=.9-Math.sin(beat+1)*.42});
  heroes.forEach((h,i)=>{const beat=time*4.8+i*1.7;h.root.position.y=.04+Math.abs(Math.sin(beat))*.18;h.root.rotation.y=Math.sin(time*1.5+i)*.34;h.torso.rotation.z=Math.sin(time*3.2+i)*.1;h.arms[0].rotation.z=-.7+Math.sin(beat)*.72;h.arms[1].rotation.z=.7-Math.sin(beat+1.1)*.72;h.legs.forEach((leg,j)=>{leg.rotation.x=Math.sin(beat+j*Math.PI)*.28});if(h.fart){const pulse=.45+.55*(.5+.5*Math.sin(time*2.8));h.fart.scale.setScalar(.78+pulse*.55);h.fart.position.x=.17+Math.sin(time*1.7)*.09;h.fart.children.forEach((p,j)=>{p.position.y=.46+j*.035+Math.sin(time*2+j)*.035;p.material.opacity=.2+.2*pulse})}});
  renderer.render(scene,camera);
 }
 function show(){
  if(active)return;active=true;tree.classList.add('tree-3d-hidden');stage.classList.add('tree-stage-3d');
  renderer.domElement.style.display='block';resize();renderLoop();toggle.textContent='СБРОСИТЬ РАКУРС';toggle.setAttribute('aria-pressed','true');setStatus('3D · ПЕРЕТАСКИВАЙ ДЛЯ ОБЗОРА');
 }
 function resetView(){if(!treeGroup||!camera)return;treeGroup.rotation.set(0,0,0);pitch=0;zoom=8.6;camera.position.set(0,3.05,zoom);camera.lookAt(0,2.85,0);auto=false;setStatus('3D · РАКУРС СБРОШЕН')}
 async function start(){
  if(failed){setStatus('3D НЕДОСТУПНО · ПРОВЕРЬ ИНТЕРНЕТ');return}
  if(!renderer&&!loading){loading=true;toggle.disabled=true;setStatus('ЗАГРУЗКА 3D-ДВИЖКА…');try{THREE=await loadThree();buildTree();}catch(e){failed=true;setStatus('НЕ УДАЛОСЬ ЗАГРУЗИТЬ 3D · ПРОВЕРЬ ИНТЕРНЕТ')}finally{loading=false;toggle.disabled=false}}
  if(renderer)show();
 }
 toggle.addEventListener('click',()=>active?resetView():start());
 window.addEventListener('bc-tree-3d-change',syncOrnaments);
 window.addEventListener('storage',syncOrnaments);
 window.addEventListener('resize',resize);
 document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(raf)}else if(active)renderLoop()});
 document.querySelectorAll('[data-tree-scene]').forEach(btn=>btn.addEventListener('click',()=>{if(renderer)applyScene(btn.dataset.treeScene)}));
 document.querySelectorAll('[data-tree-set]').forEach(btn=>btn.addEventListener('click',()=>applySet(btn.dataset.treeSet)));
 $('treeRotateLeft')?.addEventListener('click',e=>{if(active&&treeGroup){e.stopImmediatePropagation();treeGroup.rotation.y-=.32}},true);
 $('treeRotateRight')?.addEventListener('click',e=>{if(active&&treeGroup){e.stopImmediatePropagation();treeGroup.rotation.y+=.32}},true);
 $('treeZoom')?.addEventListener('input',e=>{if(active&&camera){e.stopImmediatePropagation();zoom=9.4-(Number(e.target.value)-85)/40*2.7;camera.position.z=zoom;camera.lookAt(0,2.85,0)}},true);
 $('treeAutoRotate')?.addEventListener('click',e=>{if(active){e.stopImmediatePropagation();auto=!auto;setStatus('3D · АВТОПОВОРОТ '+(auto?'ВКЛЮЧЁН':'ВЫКЛЮЧЕН'))}},true);
 $('treeResetView')?.addEventListener('click',e=>{if(active){e.stopImmediatePropagation();treeGroup.rotation.set(0,0,0);pitch=0;zoom=8.6;camera.position.set(0,3.05,zoom);camera.lookAt(0,2.85,0);auto=false;setStatus('3D · ВИД СБРОШЕН')}},true);
 function pointerDown(e){
  if(!active||!renderer)return;const rect=renderer.domElement.getBoundingClientRect(),ndc=new THREE.Vector2((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);
  raycaster.setFromCamera(ndc,camera);const hits=raycaster.intersectObjects([...ornamentGroup.children].flatMap(o=>o.children),true);
  const hit=hits.find(h=>h.object.userData.ornamentId);
  drag={x:e.clientX,y:e.clientY,ornament:hit?.object.userData.ornamentId||null};renderer.domElement.setPointerCapture(e.pointerId);e.preventDefault();
 }
 function pointerMove(e){
  if(!drag||!active)return;
  if(drag.ornament){
   const rect=renderer.domElement.getBoundingClientRect(),nx=(e.clientX-rect.left)/rect.width,ny=(e.clientY-rect.top)/rect.height;
   const id=drag.ornament,angle=Math.atan2(nx-.5,.52),x=Math.max(8,Math.min(92,(angle/(Math.PI*1.38)+.5)*100)),y=Math.max(8,Math.min(88,ny*100));
   const data=saved();data.placements=data.placements||{};data.placements[id]={x,y};try{localStorage.setItem('bc_tree_garage',JSON.stringify(data))}catch(err){}syncOrnaments();window.dispatchEvent(new Event('bc-tree-3d-change'));
  }else{treeGroup.rotation.y+=(e.clientX-drag.x)*.009;pitch=Math.max(-.35,Math.min(.35,pitch+(e.clientY-drag.y)*.003));treeGroup.rotation.x=pitch;drag.x=e.clientX;drag.y=e.clientY}
 }
 function pointerUp(){drag=null}
 stage.addEventListener('pointerdown',pointerDown);stage.addEventListener('pointermove',pointerMove);stage.addEventListener('pointerup',pointerUp);stage.addEventListener('pointercancel',pointerUp);
 setStatus('3D · ЗАГРУЗКА РЕАЛИСТИЧНОЙ ЁЛКИ…');toggle.textContent='СБРОСИТЬ РАКУРС';toggle.setAttribute('aria-pressed','true');start();
})();