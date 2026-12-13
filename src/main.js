import * as THREE from 'three';
import './style.css';

const root=document.querySelector('#game');
setTimeout(()=>{const splash=document.querySelector('#loading');if(splash){splash.style.opacity='0';setTimeout(()=>splash.remove(),700);}},900);
const scene=new THREE.Scene();
scene.background=new THREE.Color(0x090b12);
scene.fog=new THREE.FogExp2(0x090b12,0.0105);
const camera=new THREE.PerspectiveCamera(65,innerWidth/innerHeight,.1,500);
const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;
renderer.domElement.className='webgl';root.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0x8799bd,0x171019,1.5));
const moon=new THREE.DirectionalLight(0x9aaccf,2.1);moon.position.set(-35,65,20);moon.castShadow=true;moon.shadow.mapSize.set(1024,1024);moon.shadow.camera.left=-70;moon.shadow.camera.right=70;moon.shadow.camera.top=70;moon.shadow.camera.bottom=-70;scene.add(moon);
const redGlow=new THREE.PointLight(0xb40d2b,75,42);redGlow.position.set(8,9,-20);scene.add(redGlow);
const ground=new THREE.Mesh(new THREE.PlaneGeometry(420,420),new THREE.MeshStandardMaterial({color:0x17191d,roughness:.96}));ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground);

const mat=(color,roughness=.8,metalness=0)=>new THREE.MeshStandardMaterial({color,roughness,metalness});
const asphalt=mat(0x17191e),sidewalk=mat(0x454247),concrete=mat(0x55535a),darkGlass=new THREE.MeshStandardMaterial({color:0x101a25,roughness:.2,metalness:.55}),brick=[0x3b3438,0x484047,0x30343c,0x4c4142,0x33343a].map(c=>mat(c)),windowMats=[0x526477,0x9b6a4c,0x283d50].map(c=>new THREE.MeshStandardMaterial({color:c,emissive:c,emissiveIntensity:.45,roughness:.25}));
const solidBuildings=[];
const box=(w,h,d,material,x,y,z,parent=scene)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m};
for(let z=-100;z<=100;z+=40){box(12,.12,220,asphalt,0,.04,z);for(let x=-100;x<=100;x+=40){box(220,.12,12,asphalt,x,.04,z);}}
for(let x=-100;x<=100;x+=40)for(let z=-100;z<=100;z+=40){for(let sideX of [-1,1])for(let sideZ of [-1,1]){const bx=x+sideX*12,bz=z+sideZ*12,w=12+Math.random()*5,d=12+Math.random()*5,h=10+Math.random()*30;const b=box(w,h,d,brick[Math.floor(Math.random()*brick.length)],bx,h/2,bz);b.rotation.y=(Math.random()-.5)*.08;solidBuildings.push({minX:bx-w/2-.7,maxX:bx+w/2+.7,minZ:bz-d/2-.7,maxZ:bz+d/2+.7});
for(let yy=3;yy<h-2;yy+=3.4)for(let xx=-w/2+1.3;xx<w/2-1;xx+=2.8){const win=box(.95,1.35,.12,windowMats[Math.floor(Math.random()*3)],bx+xx,yy,bz+d/2+.08);win.castShadow=false;}
box(w+.5,.45,d+.5,concrete,bx,h+.2,bz);
}}
const laneMat=mat(0xb8aeb0);
for(let z=-100;z<=100;z+=40)for(let x=-100;x<=100;x+=40){for(let k=-4;k<=4;k+=2){box(.12,.025,1.1,laneMat,k,.12,z);box(1.1,.025,.12,laneMat,x,.12,k);}}
function streetLamp(x,z){const g=new THREE.Group();g.position.set(x,0,z);scene.add(g);box(.16,5,.16,mat(0x25252b),0,2.5,0,g);box(1.3,.12,.22,mat(0x29262b),.5,5,0,g);const bulb=new THREE.PointLight(0xffc78d,18,13,2);bulb.position.set(1,4.8,0);g.add(bulb);const glow=box(.25,.13,.22,new THREE.MeshBasicMaterial({color:0xffd5a1}),1,4.8,0,g);glow.castShadow=false;}
for(let z=-90;z<=90;z+=40)for(let x=-90;x<=90;x+=40){streetLamp(x+7,z-7);streetLamp(x-7,z+7);}
const sign=box(5,1.2,.2,mat(0x8c1026),8,4,-22);const signLight=new THREE.PointLight(0xff173c,28,18);signLight.position.set(8,5,-20);scene.add(signLight);
// Bar facade sign and glowing letters
const signCanvas=document.createElement('canvas');signCanvas.width=512;signCanvas.height=128;const ctx=signCanvas.getContext('2d');ctx.fillStyle='#19070d';ctx.fillRect(0,0,512,128);ctx.strokeStyle='#d91d3b';ctx.lineWidth=8;ctx.strokeRect(5,5,502,118);ctx.fillStyle='#f4e9e9';ctx.font='bold 64px Arial';ctx.textAlign='center';ctx.fillText('THE LAST BAR',256,84);const signTex=new THREE.CanvasTexture(signCanvas);const signMesh=new THREE.Mesh(new THREE.PlaneGeometry(5,1.25),new THREE.MeshBasicMaterial({map:signTex}));signMesh.position.set(8,4,-21.86);scene.add(signMesh);

const player=new THREE.Group();scene.add(player);
const body=box(.8,1.25,.45,mat(0x111318),0,1.05,0,player);body.castShadow=true;
const head=new THREE.Mesh(new THREE.SphereGeometry(.27,16,12),mat(0x9a7564));head.position.set(0,1.86,0);head.castShadow=true;player.add(head);
const jacket=box(.86,.25,.48,mat(0x8e1027),0,1.48,0,player);
const legMat=mat(0x17171c);const leg1=box(.28,.75,.32,legMat,-.22,.38,0,player),leg2=box(.28,.75,.32,legMat,.22,.38,0,player);
const arms=[];arms.push(box(.22,.78,.25,mat(0x15151a),-.55,1.12,0,player),box(.22,.78,.25,mat(0x15151a),.55,1.12,0,player));
player.position.set(-5,0,8);

const car=new THREE.Group();scene.add(car);car.position.set(1,0,5);
box(2.2,.65,4,mat(0x771326,.32,.5),0,.8,0,car);box(1.8,.7,2.1,darkGlass,0,1.42,-.05,car);box(2.05,.12,1.7,mat(0x25262b),0,1.06,-.95,car);
for(const x of [-1,1])for(const z of [-1.3,1.3]){const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.43,.43,.24,16),mat(0x09090b));wheel.rotation.z=Math.PI/2;wheel.position.set(x*1.12,.48,z);car.add(wheel);}
for(const x of [-.7,.7]){const lamp=new THREE.PointLight(0xffe6c2,8,16);lamp.position.set(x,.8,-2.1);car.add(lamp);box(.42,.18,.06,new THREE.MeshBasicMaterial({color:0xffe7bf}),x,.83,-2.03,car);}
function makeMarker(){const group=new THREE.Group();group.position.set(8,0,-22);scene.add(group);const ring=new THREE.Mesh(new THREE.TorusGeometry(2.1,.09,8,48),new THREE.MeshBasicMaterial({color:0xf02342}));ring.rotation.x=Math.PI/2;ring.position.y=.12;group.add(ring);const beam=new THREE.Mesh(new THREE.CylinderGeometry(.12,.8,5,16,1,true),new THREE.MeshBasicMaterial({color:0xf02342,transparent:true,opacity:.13,side:THREE.DoubleSide}));beam.position.y=2.5;group.add(beam);const top=new THREE.Mesh(new THREE.OctahedronGeometry(.55),new THREE.MeshBasicMaterial({color:0xff3854}));top.position.y=5.3;group.add(top);return group;}const marker=makeMarker();
const missions=[
 {x:8,z:-22,title:'ЗАЙТИ В THE LAST BAR',desc:'Найди вход в бар и забери конверт',reward:3200},
 {x:-35,z:-25,title:'ПЕРЕДАТЬ КОНВЕРТ',desc:'Доберись до отмеченного двора',reward:4800},
 {x:35,z:35,title:'УЙТИ С РАЙОНА',desc:'Доберись до точки эвакуации',reward:6500}
];
let missionIndex=0,totalCash=0;
function refreshMission(){
 const m=missions[missionIndex];
 if(m){marker.position.set(m.x,0,m.z);document.querySelector('#mission-title').textContent=m.title;document.querySelector('#mission-distance').textContent=m.desc;}
 else{marker.visible=false;document.querySelector('#mission-title').textContent='ЦЕПОЧКА ЗАДАНИЙ ПРОЙДЕНА';document.querySelector('#mission-distance').textContent='РАЙОН ПОКА В БЕЗОПАСНОСТИ';}
}
refreshMission();
let started=false,driving=false,yaw=0,pitch=.18,velocity=new THREE.Vector3(),carSpeed=0;
const keys={};addEventListener('keydown',e=>{keys[e.code]=true;if(e.code==='KeyE'&&started&&!e.repeat)interact();});addEventListener('keyup',e=>keys[e.code]=false);
renderer.domElement.addEventListener('click',()=>{if(started&&innerWidth>700)renderer.domElement.requestPointerLock?.();});
addEventListener('mousemove',e=>{if(document.pointerLockElement===renderer.domElement){yaw-=e.movementX*.0022;pitch=THREE.MathUtils.clamp(pitch-e.movementY*.0015,-.15,.65);}});
function completeMission(){
 const mission=missions[missionIndex];if(!mission)return;
 totalCash+=mission.reward;missionIndex++;
 document.querySelector('#cash').textContent=(2450+totalCash).toLocaleString('ru-RU');
 refreshMission();
 document.querySelector('#hint').textContent='ЗАДАНИЕ ВЫПОЛНЕНО';
}
function interact(){
 const hint=document.querySelector('#hint');
 if(missionIndex<missions.length&&player.position.distanceTo(marker.position)<3.2){completeMission();return;}
 if(!driving&&player.position.distanceTo(car.position)<4){driving=true;carSpeed=0;hint.textContent='WASD — управление · E — выйти';return;}
 if(driving){driving=false;const exit=new THREE.Vector3(2,0,0).applyAxisAngle(new THREE.Vector3(0,1,0),car.rotation.y);player.position.copy(car.position).add(exit);hint.textContent='WASD — движение · E — действие';return;}
 hint.textContent='Подойди к машине или красной метке';
}
document.querySelector('#start').addEventListener('click',()=>{started=true;document.querySelector('#start-screen').classList.add('hidden');document.querySelector('#hud').classList.remove('hidden');document.querySelector('#loading').style.opacity='0';setTimeout(()=>document.querySelector('#loading').remove(),700);});
const stick=document.querySelector('#stick'),knob=document.querySelector('#knob');let touch={x:0,y:0},stickOn=false;
stick.addEventListener('pointerdown',e=>{stickOn=true;stick.setPointerCapture(e.pointerId);moveStick(e);});stick.addEventListener('pointermove',e=>{if(stickOn)moveStick(e);});stick.addEventListener('pointerup',()=>{stickOn=false;touch={x:0,y:0};knob.style.transform='translate(0,0)';});stick.addEventListener('pointercancel',()=>{stickOn=false;touch={x:0,y:0};knob.style.transform='translate(0,0)';});
function moveStick(e){const r=stick.getBoundingClientRect(),dx=e.clientX-(r.left+r.width/2),dy=e.clientY-(r.top+r.height/2),len=Math.hypot(dx,dy),s=Math.min(1,48/(len||1));touch={x:dx*s/48,y:dy*s/48};knob.style.transform=`translate(${touch.x*42}px,${touch.y*42}px)`;}
document.querySelector('#sprint').addEventListener('pointerdown',()=>keys.ShiftLeft=true);document.querySelector('#sprint').addEventListener('pointerup',()=>keys.ShiftLeft=false);document.querySelector('#action').addEventListener('click',interact);
const mini=document.querySelector('#minimap'),mc=mini.getContext('2d');
function drawMap(){const w=mini.width,h=mini.height;mc.clearRect(0,0,w,h);mc.fillStyle='#10141b';mc.fillRect(0,0,w,h);mc.save();mc.translate(w/2,h/2);mc.strokeStyle='#62616a';mc.lineWidth=7;for(let n=-3;n<=3;n++){mc.beginPath();mc.moveTo(n*42,-100);mc.lineTo(n*42,100);mc.stroke();mc.beginPath();mc.moveTo(-100,n*42);mc.lineTo(100,n*42);mc.stroke();}mc.fillStyle='#e72b48';mc.beginPath();mc.arc((marker.position.x-player.position.x)*1.6,(marker.position.z-player.position.z)*1.6,5,0,Math.PI*2);mc.fill();mc.fillStyle='#fff';mc.beginPath();mc.arc(0,0,4,0,Math.PI*2);mc.fill();mc.restore();}
function circleHitsBuilding(x,z,radius){
 if(Math.abs(x)>112||Math.abs(z)>112)return true;
 for(const b of solidBuildings){
  const px=THREE.MathUtils.clamp(x,b.minX,b.maxX),pz=THREE.MathUtils.clamp(z,b.minZ,b.maxZ);
  if((x-px)*(x-px)+(z-pz)*(z-pz)<radius*radius)return true;
 }
 return false;
}
const clock=new THREE.Clock();const cameraTarget=new THREE.Vector3();
function update(dt){if(!started)return;const forward=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0)-touch.y;const side=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0)+touch.x;
if(driving){
 carSpeed=THREE.MathUtils.clamp(carSpeed+((forward*13)-carSpeed*(Math.abs(forward)>.05?1.5:2.8))*dt,-11,22);
 if(Math.abs(carSpeed)>.25)car.rotation.y-=side*dt*(.65+Math.abs(carSpeed)*.035);
 const nextCar=car.position.clone();nextCar.x-=Math.sin(car.rotation.y)*carSpeed*dt;nextCar.z-=Math.cos(car.rotation.y)*carSpeed*dt;
 if(!circleHitsBuilding(nextCar.x,nextCar.z,1.25)){car.position.copy(nextCar);}else{carSpeed*=-.18;}
 player.position.copy(car.position);yaw=car.rotation.y;
}else{
 const dir=new THREE.Vector3(side,0,-forward);if(dir.lengthSq()>1)dir.normalize();
 const moving=dir.lengthSq()>.01;const speed=(keys.ShiftLeft||keys.ShiftRight?7.2:4.2);
 dir.applyAxisAngle(new THREE.Vector3(0,1,0),yaw);
 velocity.x=THREE.MathUtils.damp(velocity.x,dir.x*speed, moving?12:8,dt);velocity.z=THREE.MathUtils.damp(velocity.z,dir.z*speed,moving?12:8,dt);
 const nextX=player.position.x+velocity.x*dt,nextZ=player.position.z+velocity.z*dt;
 if(!circleHitsBuilding(nextX,player.position.z,.48))player.position.x=nextX;else velocity.x=0;
 if(!circleHitsBuilding(player.position.x,nextZ,.48))player.position.z=nextZ;else velocity.z=0;
 if(moving)player.rotation.y=Math.atan2(-dir.x,-dir.z);
 leg1.rotation.x=moving?Math.sin(clock.elapsedTime*11)*.48:THREE.MathUtils.damp(leg1.rotation.x,0,10,dt);
 leg2.rotation.x=moving?-Math.sin(clock.elapsedTime*11)*.48:THREE.MathUtils.damp(leg2.rotation.x,0,10,dt);
 arms[0].rotation.x=moving?-Math.sin(clock.elapsedTime*11)*.28:THREE.MathUtils.damp(arms[0].rotation.x,0,10,dt);
 arms[1].rotation.x=moving?Math.sin(clock.elapsedTime*11)*.28:THREE.MathUtils.damp(arms[1].rotation.x,0,10,dt);
}
const dist=player.position.distanceTo(marker.position);
if(missionIndex<missions.length){
 document.querySelector('#mission-distance').textContent=missions[missionIndex].desc+' · '+Math.round(dist)+' М';
}
if(missionIndex<missions.length){
 const hint=document.querySelector('#hint');
 if(driving)hint.textContent='WASD — руль · E — выйти';
 else if(dist<3.2)hint.textContent='НАЖМИ E — ВЫПОЛНИТЬ ЗАДАНИЕ';
 else if(player.position.distanceTo(car.position)<4)hint.textContent='НАЖМИ E — СЕСТЬ В МАШИНУ';
 else hint.textContent='WASD — движение · SHIFT — бег · E — действие';
}
marker.rotation.y+=dt*.55;const offset=new THREE.Vector3(Math.sin(yaw)*10,5.2+pitch*5,Math.cos(yaw)*10);cameraTarget.copy(player.position).add(new THREE.Vector3(0,1.3,0));const desired=cameraTarget.clone().add(offset);camera.position.lerp(desired,1-Math.exp(-5*dt));camera.lookAt(cameraTarget);
drawMap();}
function animate(){requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.04);update(dt);renderer.render(scene,camera);}animate();
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));});
+mission.reward.toLocaleString('ru-RU');
}
function interact(){
 const hint=document.querySelector('#hint');
 if(missionIndex<missions.length&&player.position.distanceTo(marker.position)<3.2){completeMission();return;}
 if(!driving&&player.position.distanceTo(car.position)<4){driving=true;carSpeed=0;hint.textContent='WASD — управление · E — выйти';return;}
 if(driving){driving=false;const exit=new THREE.Vector3(2,0,0).applyAxisAngle(new THREE.Vector3(0,1,0),car.rotation.y);player.position.copy(car.position).add(exit);hint.textContent='WASD — движение · E — взаимодействие';return;}
 hint.textContent='Подойди к машине или красной метке, чтобы взаимодействовать';
}
document.querySelector('#start').addEventListener('click',()=>{started=true;document.querySelector('#start-screen').classList.add('hidden');document.querySelector('#hud').classList.remove('hidden');document.querySelector('#loading').style.opacity='0';setTimeout(()=>document.querySelector('#loading').remove(),700);});
const stick=document.querySelector('#stick'),knob=document.querySelector('#knob');let touch={x:0,y:0},stickOn=false;
stick.addEventListener('pointerdown',e=>{stickOn=true;stick.setPointerCapture(e.pointerId);moveStick(e);});stick.addEventListener('pointermove',e=>{if(stickOn)moveStick(e);});stick.addEventListener('pointerup',()=>{stickOn=false;touch={x:0,y:0};knob.style.transform='translate(0,0)';});stick.addEventListener('pointercancel',()=>{stickOn=false;touch={x:0,y:0};knob.style.transform='translate(0,0)';});
function moveStick(e){const r=stick.getBoundingClientRect(),dx=e.clientX-(r.left+r.width/2),dy=e.clientY-(r.top+r.height/2),len=Math.hypot(dx,dy),s=Math.min(1,48/(len||1));touch={x:dx*s/48,y:dy*s/48};knob.style.transform=`translate(${touch.x*42}px,${touch.y*42}px)`;}
document.querySelector('#sprint').addEventListener('pointerdown',()=>keys.ShiftLeft=true);document.querySelector('#sprint').addEventListener('pointerup',()=>keys.ShiftLeft=false);document.querySelector('#action').addEventListener('click',interact);
const mini=document.querySelector('#minimap'),mc=mini.getContext('2d');
function drawMap(){const w=mini.width,h=mini.height;mc.clearRect(0,0,w,h);mc.fillStyle='#10141b';mc.fillRect(0,0,w,h);mc.save();mc.translate(w/2,h/2);mc.strokeStyle='#62616a';mc.lineWidth=7;for(let n=-3;n<=3;n++){mc.beginPath();mc.moveTo(n*42,-100);mc.lineTo(n*42,100);mc.stroke();mc.beginPath();mc.moveTo(-100,n*42);mc.lineTo(100,n*42);mc.stroke();}mc.fillStyle='#e72b48';mc.beginPath();mc.arc((marker.position.x-player.position.x)*1.6,(marker.position.z-player.position.z)*1.6,5,0,Math.PI*2);mc.fill();mc.fillStyle='#fff';mc.beginPath();mc.arc(0,0,4,0,Math.PI*2);mc.fill();mc.restore();}
const clock=new THREE.Clock();const cameraTarget=new THREE.Vector3();
function update(dt){if(!started)return;const forward=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0)-touch.y;const side=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0)+touch.x;
if(driving){carSpeed+=(forward*15-carSpeed*1.7)*dt;car.rotation.y-=side*dt*(.9+Math.abs(carSpeed)*.06);car.position.x-=Math.sin(car.rotation.y)*carSpeed*dt;car.position.z-=Math.cos(car.rotation.y)*carSpeed*dt;player.position.copy(car.position);yaw=car.rotation.y;}
else{const dir=new THREE.Vector3(side,0,-forward);if(dir.lengthSq()>1)dir.normalize();const speed=(keys.ShiftLeft||keys.ShiftRight?8:4.8);dir.applyAxisAngle(new THREE.Vector3(0,1,0),yaw);velocity.x=THREE.MathUtils.damp(velocity.x,dir.x*speed,10,dt);velocity.z=THREE.MathUtils.damp(velocity.z,dir.z*speed,10,dt);player.position.addScaledVector(velocity,dt);if(dir.lengthSq()>.01)player.rotation.y=Math.atan2(-dir.x,-dir.z);const moving=dir.lengthSq()>.01;leg1.rotation.x=moving?Math.sin(clock.elapsedTime*12)*.55:0;leg2.rotation.x=moving?-Math.sin(clock.elapsedTime*12)*.55:0;arms[0].rotation.x=moving?-Math.sin(clock.elapsedTime*12)*.35:0;arms[1].rotation.x=moving?Math.sin(clock.elapsedTime*12)*.35:0;}
const dist=player.position.distanceTo(marker.position);
 if(missionIndex<missions.length){
  document.querySelector('#mission-distance').textContent=missions[missionIndex].desc+' · '+Math.round(dist)+' М';
  if(dist<3){
   totalCash+=missions[missionIndex].reward;
   missionIndex++;
   document.querySelector('#cash').textContent=totalCash.toLocaleString('ru-RU');
   refreshMission();
  }
 }
marker.rotation.y+=dt*.55;const offset=new THREE.Vector3(Math.sin(yaw)*10,5.2+pitch*5,Math.cos(yaw)*10);cameraTarget.copy(player.position).add(new THREE.Vector3(0,1.3,0));const desired=cameraTarget.clone().add(offset);camera.position.lerp(desired,1-Math.exp(-5*dt));camera.lookAt(cameraTarget);
drawMap();}
function animate(){requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.04);update(dt);renderer.render(scene,camera);}animate();
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));});
