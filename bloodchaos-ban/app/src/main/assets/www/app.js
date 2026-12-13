const musicCollapseToggle=document.getElementById('musicCollapseToggle'),musicPlayerContent=document.getElementById('musicPlayerContent');
if(musicCollapseToggle&&musicPlayerContent)musicCollapseToggle.addEventListener('click',()=>{
 const expanded=musicCollapseToggle.getAttribute('aria-expanded')==='true';
 musicCollapseToggle.setAttribute('aria-expanded',String(!expanded));
 musicPlayerContent.classList.toggle('hidden',expanded);
 musicCollapseToggle.querySelector('i').textContent=expanded?'⌄':'⌃';
});
const clusters=[['RU C0','Москва','login0.tanksblitz.ru'],['RU C1','Москва','login1.tanksblitz.ru'],['RU C2','Красноярск','login2.tanksblitz.ru'],['RU C3','Екатеринбург','login3.tanksblitz.ru'],['RU C4','временный','login4.tanksblitz.ru'],['RU C5','временный','login5.tanksblitz.ru']];
let mode='C2',active=false;
let blocked=new Set([0,1,3,4,5]);
const list=document.getElementById('clusters');
function applyCurrentFilter(message='Применяем настройки кластеров…'){
 if(!window.BloodChaos){setFilterStatus('denied');return}
 setFilterStatus('starting',message);
 try{BloodChaos.start(mode,Array.from(blocked).sort((a,b)=>a-b).join(','))}
 catch(error){setFilterStatus('error','Не удалось отправить команду Android: '+(error&&error.message?error.message:'неизвестная ошибка'))}
}
function preset(m){mode=m;blocked=new Set(clusters.map((_,i)=>i).filter(i=>m==='ALL'||i!==(m==='C2'?2:3)));document.querySelectorAll('.mode').forEach(b=>b.classList.toggle('active',b.dataset.mode===m));render()}
function toggleCluster(i){
 if(!Number.isInteger(i)||i<0||i>=clusters.length)return;
 if(blocked.has(i))blocked.delete(i);else blocked.add(i);
 mode='CUSTOM';document.querySelectorAll('.mode').forEach(x=>x.classList.remove('active'));render();
 const detail='Индивидуальный режим · заблокировано '+blocked.size+' из '+clusters.length+' серверов.';
 if(active)applyCurrentFilter(detail+' Перезапускаем DNS-фильтр с новым списком…');
 else document.getElementById('statusText').textContent=detail+' Изменения вступят в силу после запуска фильтра.';
}
function render(){
 list.innerHTML=clusters.map((c,i)=>{const x=blocked.has(i);return '<div class="cluster '+(x?'is-blocked':'is-open')+'"><span class="emoji">'+(x?'⛔':'🟢')+'</span><div class="info"><b>'+c[0]+' · '+c[1]+'</b><small>'+c[2]+':20016</small></div><span class="pill '+(!x?'allowed':'')+'">'+(x?'ЗАБЛОКИРОВАН':'ДОСТУПЕН')+'</span><button type="button" class="cluster-toggle '+(x?'blocked':'unblocked')+'" data-cluster="'+i+'" aria-pressed="'+x+'">'+(x?'РАЗБЛОКИРОВАТЬ':'ЗАБЛОКИРОВАТЬ')+'</button></div>'}).join('');
 const summary=document.getElementById('clusterManagerSummary');
 if(summary)summary.textContent=blocked.size+' из '+clusters.length+' серверов заблокировано · '+(mode==='CUSTOM'?'свой режим':mode==='ALL'?'бан всех':'режим RU '+mode);
}
function select(m){preset(m);const detail='Выбран '+(m==='ALL'?'режим «БАН ВСЕХ»':'кластер RU '+m.slice(1))+'.';
 if(active)applyCurrentFilter(detail+' Обновляем активный фильтр…');
 else document.getElementById('statusText').textContent=detail+' Можно изменить серверы отдельно и включить фильтр.';
}
document.querySelectorAll('.mode').forEach(b=>b.addEventListener('click',()=>select(b.dataset.mode)));
list.addEventListener('click',event=>{const button=event.target.closest('.cluster-toggle');if(!button)return;event.preventDefault();event.stopPropagation();toggleCluster(Number(button.dataset.cluster))});
const clusterToggle=document.getElementById('clusterManagerToggle'),clusterDetails=document.getElementById('clusterManagerDetails');
if(clusterToggle&&clusterDetails){
 clusterToggle.addEventListener('click',()=>{
  const expanded=clusterToggle.getAttribute('aria-expanded')==='true';
  clusterToggle.setAttribute('aria-expanded',String(!expanded));
  clusterDetails.classList.toggle('hidden',expanded);
  document.getElementById('clusterManagerAction').innerHTML=expanded?'РАСКРЫТЬ <i>⌄</i>':'СВЕРНУТЬ <i>⌃</i>';
 });
}
render();

document.getElementById('start').addEventListener('click',()=>{if(active)return;applyCurrentFilter('Запрашиваем запуск VPN-фильтра…')});
document.getElementById('stop').addEventListener('click',()=>{if(window.BloodChaos){document.getElementById('statusText').textContent='Отправлена команда остановки VPN-фильтра…';BloodChaos.stop()}else setFilterStatus('stopped')});
const treeLooks=[
 {id:'emerald',cls:'look-emerald',name:'ИЗУМРУД',unlock:0,desc:'Классическая ель'},
 {id:'gold',cls:'look-gold',name:'ЗОЛОТО',unlock:200,desc:'Тёплое золото'},
 {id:'frost',cls:'look-frost',name:'ЛЁД',unlock:400,desc:'Северный иней'},
 {id:'crimson',cls:'look-crimson',name:'РУБИН',unlock:700,desc:'Красный бархат'},
 {id:'neon',cls:'look-neon',name:'СИЯНИЕ',unlock:1100,desc:'Полярный свет'}
];
let treeLookIndex=0;
const treeLookSaved=(()=>{try{return localStorage.getItem('bc_tree_look')||'emerald'}catch(e){return'emerald'}})();
function applyTreeLook(id,save=true){
 const choice=treeLooks.find(x=>x.id===id)||treeLooks[0],tree=document.getElementById('tree');
 tree.classList.remove(...treeLooks.map(x=>x.cls),'lit');tree.classList.add(choice.cls,'lit');
 treeLookIndex=treeLooks.indexOf(choice);document.getElementById('treeLook').textContent='ТЕМА: '+choice.name;
 if(save)try{localStorage.setItem('bc_tree_look',choice.id)}catch(e){}
 document.querySelector('.hero').classList.remove('sparkle');void document.querySelector('.hero').offsetWidth;document.querySelector('.hero').classList.add('sparkle');
 setTimeout(()=>document.querySelector('.hero').classList.remove('sparkle'),850);
}
document.getElementById('tree').addEventListener('click',()=>{if(Date.now()<ignoreTreeClickUntil)return;const stats=(()=>{try{return JSON.parse(localStorage.getItem('bc_arcade')||'{}')}catch(e){return{}}})();const xp=Number(stats.xp)||0;const next=treeLooks[(treeLookIndex+1)%treeLooks.length];if(xp>=next.unlock)applyTreeLook(next.id);});
applyTreeLook(treeLookSaved,false);
window.setFilterStatus=(s,detail='')=>{active=s==='starting'||s==='active';const box=document.querySelector('.status');box.classList.toggle('on',active);document.getElementById('statusTitle').textContent=s==='starting'?'VPN-ФИЛЬТР ЗАПУСКАЕТСЯ':s==='active'?'VPN-ФИЛЬТР АКТИВЕН':s==='denied'?'НУЖНО РАЗРЕШЕНИЕ VPN':s==='error'?'ОШИБКА VPN-ФИЛЬТРА':'VPN-ФИЛЬТР ОСТАНОВЛЕН';document.getElementById('statusText').textContent=detail||(s==='active'?'Туннель создан. Заблокированные IP-адреса направляются в фильтр.':s==='starting'?'Android создаёт локальный VPN-туннель…':s==='denied'?'Разреши создание VPN-подключения в системном окне':s==='error'?'Не удалось запустить фильтр. Проверь интернет или DNS.':'Выбери кластер и нажми «ВКЛЮЧИТЬ ФИЛЬТР»');document.getElementById('start').disabled=s==='starting'||s==='active';document.getElementById('stop').disabled=s==='stopped'||s==='error'||s==='denied';render()};
function tick(){const d=new Date();document.getElementById('clock').textContent=d.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});const end=new Date('2027-01-01T00:00:00');const days=Math.max(0,Math.ceil((end-d)/86400000));document.getElementById('days').textContent=days+' ДНЕЙ'}tick();setInterval(tick,1000);render();
const canvas=document.getElementById('snow'),ctx=canvas.getContext('2d');let flakes=[];function resize(){canvas.width=innerWidth*devicePixelRatio;canvas.height=innerHeight*devicePixelRatio;ctx.setTransform(devicePixelRatio,0,0,devicePixelRatio,0,0);flakes=Array.from({length:Math.min(90,Math.floor(innerWidth/4))},()=>({x:Math.random()*innerWidth,y:Math.random()*innerHeight,r:Math.random()*2+.5,v:Math.random()*1.1+.3,w:Math.random()*1.2-.6}))}function snow(){ctx.clearRect(0,0,innerWidth,innerHeight);ctx.fillStyle='#d9ecffbb';for(const f of flakes){ctx.beginPath();ctx.arc(f.x,f.y,f.r,0,Math.PI*2);ctx.fill();f.y+=f.v;f.x+=f.w;if(f.y>innerHeight+4){f.y=-4;f.x=Math.random()*innerWidth}if(f.x<0||f.x>innerWidth)f.w*=-1}requestAnimationFrame(snow)}addEventListener('resize',resize);resize();snow();

/* BLOODCHAOS MUSIC STUDIO — 12 original procedural compositions */
const musicTracks=[
 {name:'Снег над городом',mood:'ЗИМНИЙ ЭМБИЕНТ',genre:'PIANO',style:'piano',bpm:72,root:60,chords:[[0,4,7,11],[9,0,4,7],[5,9,0,4],[7,11,2,5]],melody:[7,4,2,4,7,11,9,7,4,2,0,2,4,7,9,7],icon:'❄'},
 {name:'Тихий свет',mood:'ДУШЕВНОЕ ПИАНИНО',genre:'SOFT PIANO',style:'piano',bpm:66,root:57,chords:[[0,3,7,10],[8,0,3,7],[5,8,0,3],[10,2,5,8]],melody:[12,10,8,7,8,10,12,15,12,10,8,5,7,8,10,8],icon:'☾'},
 {name:'После дождя',mood:'СВЕТЛАЯ МЕЛАНХОЛИЯ',genre:'CINEMATIC',style:'cinematic',bpm:78,root:62,chords:[[0,4,7,9],[7,11,2,5],[9,0,4,7],[5,9,0,4]],melody:[7,9,12,11,9,7,4,7,9,12,14,12,11,9,7,4],icon:'🌧'},
 {name:'Дорога домой',mood:'ТЁПЛАЯ НОСТАЛЬГИЯ',genre:'PIANO & STRINGS',style:'cinematic',bpm:74,root:55,chords:[[0,4,7,11],[5,9,0,4],[2,5,9,0],[7,11,2,5]],melody:[7,11,12,14,12,11,7,4,7,11,14,16,14,12,11,7],icon:'🏠'},
 {name:'Северное сияние',mood:'АТМОСФЕРНЫЙ КОСМОС',genre:'AMBIENT',style:'pad',bpm:68,root:60,chords:[[0,5,9,12],[7,11,2,5],[9,0,4,7],[5,9,0,4]],melody:[12,16,19,16,14,12,9,12,16,19,21,19,16,14,12,9],icon:'🌌'},
 {name:'Одинокий вокзал',mood:'НОЧНАЯ МЕЛАНХОЛИЯ',genre:'DARK PIANO',style:'cinematic',bpm:64,root:57,chords:[[0,3,7,10],[5,8,0,3],[10,2,5,8],[8,0,3,7]],melody:[12,10,8,5,8,10,12,15,14,12,10,8,5,8,10,8],icon:'🚉'},
 {name:'Первый снег',mood:'НЕЖНАЯ ЗИМА',genre:'MUSIC BOX',style:'musicbox',bpm:82,root:65,chords:[[0,4,7,11],[9,0,4,7],[5,9,0,4],[7,11,2,5]],melody:[12,16,19,16,14,16,19,21,19,16,14,12,11,12,14,16],icon:'❅'},
 {name:'Между звёзд',mood:'МЕДИТАТИВНЫЙ',genre:'DREAM AMBIENT',style:'pad',bpm:70,root:53,chords:[[0,5,9,12],[3,7,10,14],[8,0,3,7],[5,9,0,4]],melody:[12,14,17,19,17,14,12,9,12,14,17,21,19,17,14,12],icon:'✦'},
 {name:'Старые письма',mood:'СВЕТЛАЯ ГРУСТЬ',genre:'NOSTALGIC PIANO',style:'piano',bpm:69,root:60,chords:[[0,3,7,10],[8,0,3,7],[5,8,0,3],[7,11,2,5]],melody:[7,10,12,10,8,7,5,7,10,12,15,14,12,10,8,7],icon:'✉'},
 {name:'Тёплый вечер',mood:'СПОКОЙНЫЙ ВЕЧЕР',genre:'LOFI KEYS',style:'lofi',bpm:84,root:62,chords:[[0,4,7,11],[5,9,0,4],[2,5,9,0],[7,11,2,5]],melody:[7,9,11,14,11,9,7,4,7,9,12,14,12,11,9,7],icon:'🌆'},
 {name:'Последний поезд',mood:'КИНОШНАЯ ТЕМА',genre:'CINEMATIC PIANO',style:'cinematic',bpm:76,root:55,chords:[[0,3,7,10],[10,2,5,8],[8,0,3,7],[5,8,0,3]],melody:[12,10,7,5,7,10,12,15,17,15,12,10,7,10,12,10],icon:'🚆'},
 {name:'Новый рассвет',mood:'НАДЕЖДА И СПОКОЙСТВИЕ',genre:'PIANO & PAD',style:'pad',bpm:80,root:60,chords:[[0,4,7,11],[5,9,0,4],[9,0,4,7],[7,11,2,5]],melody:[7,11,14,16,14,11,9,7,11,14,16,19,16,14,11,7],icon:'🌅'}
,
{name:'Тихий океан',mood:'ГЛУБОКИЙ ЭМБИЕНТ',genre:'WIDE AMBIENT',style:'pad',bpm:62,root:48,chords:[[0,7,12,16],[5,12,16,19],[3,10,14,17],[7,14,19,22]],melody:[19,16,12,9,12,16,21,19,16,12,9,7,9,12,16,14],icon:'🌊'},
 {name:'Ночной город',mood:'НЕОНОВЫЙ СИНТВЕЙВ',genre:'SYNTHWAVE',style:'synth',bpm:96,root:52,chords:[[0,7,12,16],[8,15,20,24],[5,12,17,21],[10,17,22,26]],melody:[12,19,16,14,12,16,19,21,24,21,19,16,14,16,19,12],icon:'🌃'},
 {name:'Тёплый винил',mood:'СПОКОЙНЫЙ LO-FI БИТ',genre:'LO-FI BEATS',style:'lofi',bpm:86,root:57,chords:[[0,3,7,10],[8,0,3,7],[5,8,0,3],[10,2,5,8]],melody:[12,10,7,10,14,12,10,7,5,7,10,12,15,14,12,10],icon:'📻'},
 {name:'Последний свет',mood:'ОРКЕСТРОВАЯ МЕЛОДИЯ',genre:'CINEMATIC STRINGS',style:'cinematic',bpm:74,root:50,chords:[[0,4,7,11],[9,0,4,7],[5,9,0,4],[7,11,2,5]],melody:[16,14,12,11,9,11,12,16,19,16,14,12,11,9,7,9],icon:'🎻'},
 {name:'Хрустальный сон',mood:'ХРУСТАЛЬНАЯ ШКАТУЛКА',genre:'MUSIC BOX',style:'musicbox',bpm:90,root:64,chords:[[0,4,7,11],[9,0,4,7],[5,9,0,4],[7,11,2,5]],melody:[19,16,14,16,21,19,16,14,12,14,16,19,23,21,19,16],icon:'💎'},
 {name:'Пульс мегаполиса',mood:'ЭЛЕКТРОННЫЙ ПУЛЬС',genre:'DARK ELECTRO',style:'pulse',bpm:112,root:45,chords:[[0,7,12,15],[3,10,15,19],[5,12,17,20],[8,15,20,24]],melody:[12,12,19,15,12,22,19,15,10,10,17,14,10,19,17,14],icon:'⚡'},
 {name:'Ветер в соснах',mood:'ЛЕСНАЯ ТИШИНА',genre:'NATURE AMBIENT',style:'pad',bpm:58,root:55,chords:[[0,5,9,12],[7,12,16,19],[3,8,12,15],[5,9,12,16]],melody:[16,12,9,12,14,16,19,16,12,9,7,9,12,14,16,12],icon:'🌲'},
 {name:'Дальняя дорога',mood:'ТЁПЛАЯ ДОРОЖНАЯ ТЕМА',genre:'SOFT PLUCK',style:'pluck',bpm:92,root:52,chords:[[0,4,7,11],[5,9,0,4],[2,5,9,0],[7,11,2,5]],melody:[7,11,14,16,14,11,9,7,4,7,11,14,16,19,16,14],icon:'🚗'}
];
let musicCtx=null,musicTimer=null,musicOn=false,musicStep=0,musicMaster=null,musicTrackGain=null,musicIndex=0,musicShuffle=false;
const musicStore={read(){try{return JSON.parse(localStorage.getItem('bc_music')||'{}')}catch(e){return{}}},save(v){try{localStorage.setItem('bc_music',JSON.stringify(v))}catch(e){}}};
const musicSaved=musicStore.read();
musicIndex=Math.max(0,Math.min(musicTracks.length-1,Number(musicSaved.index)||0));
musicShuffle=!!musicSaved.shuffle;
function musicFreq(note){return 440*Math.pow(2,(note-69)/12)}
function musicVoice(note,duration,volume,wave,when,attack=.025,release=.12){
 const osc=musicCtx.createOscillator(),gain=musicCtx.createGain(),filter=musicCtx.createBiquadFilter();
 osc.type=wave||'sine';osc.frequency.setValueAtTime(musicFreq(note),when);
 filter.type='lowpass';filter.frequency.setValueAtTime(wave==='sawtooth'?1250:wave==='triangle'?1900:wave==='square'?1450:3200,when);filter.Q.value=wave==='sawtooth'?1.1:.55;
 gain.gain.setValueAtTime(.0001,when);gain.gain.exponentialRampToValueAtTime(Math.max(.00015,volume),when+attack);
 gain.gain.setTargetAtTime(.0001,when+Math.max(attack+.02,duration-release),Math.max(.035,release/3));
 osc.connect(filter);filter.connect(gain);gain.connect(musicTrackGain||musicMaster);osc.start(when);osc.stop(when+duration+.08);
}
function musicChord(notes,when,style='piano'){
 notes.forEach((n,i)=>{
  const wave=style==='cinematic'?'triangle':'sine';
  const vol=style==='pad'?.009:style==='cinematic'?.014:.012;
  musicVoice(musicTracks[musicIndex].root+n,style==='pad'?4.2:style==='cinematic'?3.2:2.7,vol,wave,when+i*.024,style==='pad'?.9:.55,.65);
 });
}
function musicKick(when){
 const osc=musicCtx.createOscillator(),gain=musicCtx.createGain();
 osc.type='sine';osc.frequency.setValueAtTime(105,when);osc.frequency.exponentialRampToValueAtTime(43,when+.14);
 gain.gain.setValueAtTime(.0001,when);gain.gain.exponentialRampToValueAtTime(.12,when+.008);gain.gain.exponentialRampToValueAtTime(.0001,when+.19);
 osc.connect(gain);gain.connect(musicTrackGain||musicMaster);osc.start(when);osc.stop(when+.2);
}
function musicNoise(when,duration,volume,cutoff){
 const length=Math.max(1,Math.floor(musicCtx.sampleRate*duration)),buffer=musicCtx.createBuffer(1,length,musicCtx.sampleRate),data=buffer.getChannelData(0);
 for(let i=0;i<length;i++)data[i]=Math.random()*2-1;
 const src=musicCtx.createBufferSource(),filter=musicCtx.createBiquadFilter(),gain=musicCtx.createGain();
 src.buffer=buffer;filter.type='highpass';filter.frequency.value=cutoff||1600;
 gain.gain.setValueAtTime(Math.max(.0001,volume),when);gain.gain.exponentialRampToValueAtTime(.0001,when+duration);
 src.connect(filter);filter.connect(gain);gain.connect(musicTrackGain||musicMaster);src.start(when);src.stop(when+duration);
}
function musicTick(){
 if(!musicCtx||!musicOn)return;
 const track=musicTracks[musicIndex],beat=60/track.bpm,when=musicCtx.currentTime+.035,step=musicStep%32,bar=Math.floor(step/8)%4,chord=track.chords[bar],style=track.style||'piano';
 const ambient=style==='pad',dark=style==='cinematic'||style==='pulse',bright=style==='musicbox'||style==='pluck';
 if(step%8===0){
  musicChord(chord,when,style);
  musicVoice(track.root-12+chord[0],style==='pad'?2.8:1.15,style==='pad'?.022:.04,style==='pad'?'sine':'triangle',when,.08,.42);
 }
 if(style==='lofi'){
  if(step%8===0)musicKick(when);
  if(step%8===4){musicNoise(when,.16,.055,700);musicVoice(track.root+7,.12,.018,'triangle',when,.004,.09)}
  if(step%2===0&&step%8!==0)musicNoise(when,.045,.012,6500);
 }
 if(style==='pulse'){
  if(step%4===0)musicVoice(track.root-12+chord[0],.22,.052,'square',when,.008,.12);
  if(step%4===2)musicNoise(when,.07,.012,4200);
 }
 if(style==='synth'&&step%2===0){
  const arp=[0,7,12,16,19,16,12,7][(step/2)%8];
  musicVoice(track.root+chord[0]+arp,.34,.026,'sawtooth',when,.012,.16);
 }
 if(step%8===(bright?3:4)&&style!=='lofi')musicVoice(track.root-12+chord[2],.72,style==='pad'?.016:.021,ambient?'sine':'triangle',when,.04,.3);
 if(step%2===0){
  const degree=track.melody[(step/2)%track.melody.length],octave=(step%8===6?(style==='musicbox'?12:0):0);
  const wave=style==='synth'?'sawtooth':style==='pulse'?'square':style==='pluck'?'triangle':'sine';
  const duration=style==='pad'?1.7:style==='musicbox'?.42:style==='pluck'?.32:style==='synth'?.38:.68;
  const volume=style==='pad'?.025:style==='musicbox'?.05:style==='pulse'?.022:style==='synth'?.025:style==='pluck'?.042:.048;
  musicVoice(track.root+degree+octave,duration,volume,wave,when,style==='pluck'?.006:.018,style==='pad'?.72:style==='musicbox'?.28:.2);
  if(style==='cinematic'&&step%8===2)musicVoice(track.root+degree+12,1.3,.014,'triangle',when+.035,.18,.5);
  if(style==='musicbox'&&step%4===0)musicVoice(track.root+degree+19,.24,.018,'sine',when+.045,.008,.15);
 }
 musicStep++;
 musicTimer=setTimeout(musicTick,beat*500);
}
function musicUpdateUI(){
 const t=musicTracks[musicIndex],button=document.getElementById('music'),select=document.getElementById('musicPlaylist');
 document.getElementById('musicCover').textContent=t.icon;
 document.getElementById('musicMood').textContent=t.mood;
 document.getElementById('musicTrackName').textContent=t.name;
 document.getElementById('musicTrackMeta').textContent=t.genre+' · '+t.bpm+' BPM';
 document.getElementById('musicEqualizer').classList.toggle('playing',musicOn);
 button.textContent=musicOn?'Ⅱ':'▶';
 button.setAttribute('aria-label',musicOn?'Поставить музыку на паузу':'Включить музыку');
 const collapseMeta=document.getElementById('musicCollapseMeta');if(collapseMeta)collapseMeta.textContent=t.name+' · '+(musicOn?'СЕЙЧАС ИГРАЕТ':'ПАУЗА');
 button.setAttribute('aria-pressed',String(musicOn));
 document.getElementById('musicShuffle').classList.toggle('active',musicShuffle);
 document.getElementById('musicShuffle').setAttribute('aria-pressed',String(musicShuffle));
 select.value=String(musicIndex);
}
function musicSave(){musicStore.save({index:musicIndex,shuffle:musicShuffle,volume:Number(document.getElementById('musicVolume').value)})}
function stopMusic(){
 musicOn=false;clearTimeout(musicTimer);if(musicCtx&&musicTrackGain){const now=musicCtx.currentTime;musicTrackGain.gain.cancelScheduledValues(now);musicTrackGain.gain.setTargetAtTime(.0001,now,.045)}musicUpdateUI();
 document.getElementById('musicStatus').textContent='Пауза · композиция сохранена';
}
async function startMusic(reset=true){
 clearTimeout(musicTimer);
 try{
  if(!musicCtx){musicCtx=new(window.AudioContext||window.webkitAudioContext)();musicMaster=musicCtx.createGain();musicMaster.gain.value=Math.max(0,Math.min(1,Number(document.getElementById('musicVolume').value)/100));musicMaster.connect(musicCtx.destination)}
  if(musicCtx.state==='suspended')await musicCtx.resume();
  const now=musicCtx.currentTime;
  if(musicTrackGain){musicTrackGain.gain.cancelScheduledValues(now);musicTrackGain.gain.setTargetAtTime(.0001,now,.035)}
  musicTrackGain=musicCtx.createGain();musicTrackGain.gain.setValueAtTime(.0001,now);musicTrackGain.gain.linearRampToValueAtTime(1,now+.22);musicTrackGain.connect(musicMaster);
  musicOn=true;if(reset)musicStep=0;clearTimeout(musicTimer);musicUpdateUI();
  document.getElementById('musicStatus').textContent='Сейчас играет · '+musicTracks[musicIndex].name;
  musicTick();
 }catch(error){musicOn=false;musicUpdateUI();document.getElementById('musicStatus').textContent='Не удалось запустить звук. Проверь разрешение на воспроизведение.';}
}
function musicChoose(next,autoplay=musicOn){
 musicIndex=(next+musicTracks.length)%musicTracks.length;musicStep=0;musicSave();musicUpdateUI();
 if(autoplay)startMusic(true);else document.getElementById('musicStatus').textContent='Выбрано · '+musicTracks[musicIndex].name+' · нажми ▶';
}
function musicNext(){
 let n=(musicIndex+1)%musicTracks.length;
 if(musicShuffle&&musicTracks.length>1)n=(musicIndex+1+Math.floor(Math.random()*(musicTracks.length-1)))%musicTracks.length;
 musicChoose(n,musicOn);
}
function musicPrevious(){musicChoose(musicIndex===0?musicTracks.length-1:musicIndex-1,musicOn)}
const musicSelect=document.getElementById('musicPlaylist');
musicTracks.forEach((t,i)=>{const option=document.createElement('option');option.value=String(i);option.textContent=String(i+1).padStart(2,'0')+' · '+t.name+' — '+t.mood;musicSelect.appendChild(option)});
musicSelect.addEventListener('change',()=>musicChoose(Number(musicSelect.value),musicOn));
const musicVolume=document.getElementById('musicVolume');musicVolume.addEventListener('change',musicSave);
document.getElementById('music').addEventListener('click',()=>musicOn?stopMusic():startMusic(true));
document.getElementById('musicNext').addEventListener('click',musicNext);
document.getElementById('musicPrev').addEventListener('click',musicPrevious);
document.getElementById('musicShuffle').addEventListener('click',()=>{musicShuffle=!musicShuffle;musicSave();musicUpdateUI()});
document.getElementById('musicVolume').addEventListener('input',e=>{const value=Math.max(0,Math.min(1,Number(e.target.value)/100));if(musicMaster&&musicCtx)musicMaster.gain.setTargetAtTime(value,musicCtx.currentTime,.04);musicSave()});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&musicOn&&musicCtx)musicCtx.suspend();else if(!document.hidden&&musicOn&&musicCtx)musicCtx.resume()});
document.getElementById('musicVolume').value=String(Math.max(0,Math.min(100,Number(musicSaved.volume??58))));
musicUpdateUI();
const tabButtons=document.querySelectorAll('.tab'),homeDashboard=document.getElementById('homeDashboard'),moreToggle=document.getElementById('moreToggle'),moreMenu=document.getElementById('moreMenu');
function closeMoreMenu(){moreMenu.classList.add('hidden');moreToggle.setAttribute('aria-expanded','false')}
let activeView='home',viewTransitionToken=0;
function switchView(target,btn){
 if(!target||target===activeView)return;
 const token=++viewTransitionToken;
 const current=activeView==='home'?homeDashboard:document.getElementById(activeView);
 const next=target==='home'?homeDashboard:document.getElementById(target);
 if(!next)return;
 if(current)current.classList.add('view-leave');
 window.setTimeout(()=>{
  if(token!==viewTransitionToken)return;
  if(current){current.classList.add('hidden');current.classList.remove('view-leave','view-enter')}
  document.querySelectorAll('.store').forEach(section=>section.classList.toggle('hidden',section.id!==target));
  homeDashboard.classList.toggle('hidden',target!=='home');
  next.classList.remove('view-leave');next.classList.add('view-enter');
  activeView=target;
  tabButtons.forEach(b=>b.classList.toggle('active',b===btn));
  moreToggle.classList.toggle('active',!['home','games','market','profile'].includes(target));
  closeMoreMenu();
  if(target==='profile'&&typeof paintProfile==='function')paintProfile();
  if(target==='missions'&&typeof paintMissions==='function')paintMissions();
  window.setTimeout(()=>{if(token===viewTransitionToken)next.classList.remove('view-enter')},360);
 },90);
}
tabButtons.forEach(btn=>btn.addEventListener('click',()=>switchView(btn.dataset.tab,btn)));
moreToggle.addEventListener('click',()=>{
 const open=moreToggle.getAttribute('aria-expanded')==='true';
 moreToggle.setAttribute('aria-expanded',String(!open));
 moreMenu.classList.toggle('hidden',open);
});
document.addEventListener('click',event=>{if(!event.target.closest('.tabs'))closeMoreMenu()});

function openExternal(url){if(window.BloodChaos&&BloodChaos.openUrl){BloodChaos.openUrl(url)}else{window.open(url,'_blank')}}
document.querySelectorAll('[data-telegram]').forEach(btn=>btn.addEventListener('click',()=>{const topic=btn.getAttribute('data-telegram');openExternal('https://t.me/spsno?text='+encodeURIComponent('Здравствуйте! Интересует: '+topic+'. Подскажите состав, наличие и условия.'));}));
document.querySelectorAll('[data-shop]').forEach(btn=>btn.addEventListener('click',()=>openExternal('https://lesta.ru/shop/')));

document.querySelectorAll('a.telegram-bar,.event a,.offer-cta,.telegram-service-link').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();openExternal(a.href)}));

/* BLOODCHAOS ARCADE — offline mini-games */
const arcadeStore={read(){try{return JSON.parse(localStorage.getItem('bc_arcade')||'{"xp":0,"best":0,"played":0}')}catch(e){return{xp:0,best:0,played:0}}},write(v){try{localStorage.setItem('bc_arcade',JSON.stringify(v))}catch(e){}}};
let arcadeData=arcadeStore.read(),arcadeTimer=null,arcadeLeft=30,arcadePoints=0,arcadeRunning=false,quizIndex=0,quizPoints=0,quizSet=[];
const dayKey=new Date().toLocaleDateString('en-CA');let dailyData={date:dayKey,done:false};try{dailyData=JSON.parse(localStorage.getItem('bc_daily')||'null')||dailyData}catch(e){}if(dailyData.date!==dayKey)dailyData={date:dayKey,done:false};function paintDaily(){document.getElementById('dailyStatus').textContent=dailyData.done?'✓ ВЫПОЛНЕНО · +25 XP ПОЛУЧЕНО':'НАГРАДА ЖДЁТ ТЕБЯ'}paintDaily();
function paintStats(){document.getElementById('playerLevel').textContent=Math.min(500,1+Math.floor(arcadeData.xp/100));document.getElementById('playerXp').textContent=arcadeData.xp+' XP';document.getElementById('playerBest').textContent=arcadeData.best}
function award(points){let bonus=0;if(!dailyData.done){dailyData.done=true;bonus=25;try{localStorage.setItem('bc_daily',JSON.stringify(dailyData))}catch(e){}paintDaily()}arcadeData.xp+=points+bonus;arcadeData.played++;arcadeStore.write(arcadeData);paintStats();window.dispatchEvent(new CustomEvent('bc:xp-awarded',{detail:{points:points,bonus:bonus,total:points+bonus}}))}
paintStats();
let arcadeHits=0,arcadeMisses=0,arcadeCombo=0;
function endArcade(){arcadeRunning=false;clearInterval(arcadeTimer);clearTimeout(window.bcRangeSpawn);clearTimeout(window.bcRangeExpire);document.querySelectorAll('.range-target').forEach(x=>x.remove());if(arcadePoints>arcadeData.best){arcadeData.best=arcadePoints;arcadeStore.write(arcadeData)}award(arcadePoints);const accuracy=arcadeHits+arcadeMisses?Math.round(arcadeHits/(arcadeHits+arcadeMisses)*100):0;document.getElementById('arcadeReady').innerHTML='<b>СЕССИЯ ЗАВЕРШЕНА</b><small>'+arcadePoints+' очков · точность '+accuracy+'% · попаданий '+arcadeHits+'</small>';document.getElementById('arcadeReady').style.display='flex';document.getElementById('arcadeTime').textContent='0';document.getElementById('arcadeStart').textContent='ПОВТОРИТЬ СЕССИЮ'}
function rangeHud(){document.getElementById('arcadeScore').textContent=arcadePoints;document.getElementById('arcadeHits').textContent=arcadeHits;document.getElementById('arcadeCombo').textContent=arcadeCombo}
function spawnTarget(){const board=document.getElementById('arcadeBoard');board.querySelectorAll('.range-target').forEach(x=>x.remove());const decoy=Math.random()<.22;const t=document.createElement('button');t.type='button';t.className='range-target '+(decoy?'range-decoy':'range-hostile')+(Math.random()<.35?' fast':'');t.setAttribute('aria-label',decoy?'Ложная цель':'Вражеский танк');t.innerHTML='<span class="range-hull"></span><span class="range-turret"></span><span class="range-label">'+(decoy?'НЕ СТРЕЛЯТЬ':'HOSTILE')+'</span>';t.style.left=(7+Math.random()*76)+'%';t.style.top=(10+Math.random()*68)+'%';t.addEventListener('click',e=>{e.stopPropagation();if(!arcadeRunning)return;if(decoy){arcadePoints=Math.max(0,arcadePoints-15);arcadeCombo=0;document.getElementById('arcadeReady').innerHTML='<b>ОШИБКА ИДЕНТИФИКАЦИИ</b><small>Ложная цель · −15 очков</small>';document.getElementById('arcadeReady').style.display='flex';setTimeout(()=>{if(arcadeRunning)document.getElementById('arcadeReady').style.display='none'},550)}else{arcadeHits++;arcadeCombo++;arcadePoints+=10+Math.min(arcadeCombo,5)*2;rangeHud()}t.remove();rangeHud();clearTimeout(window.bcRangeSpawn);clearTimeout(window.bcRangeExpire);window.bcRangeSpawn=setTimeout(()=>{if(arcadeRunning)spawnTarget()},320)});board.appendChild(t);window.bcRangeExpire=setTimeout(()=>{if(arcadeRunning&&t.isConnected){t.remove();arcadeMisses++;arcadeCombo=0;rangeHud();spawnTarget()}},1900+Math.random()*900)}
document.getElementById('arcadeBoard').addEventListener('click',e=>{if(!arcadeRunning||e.target.closest('.range-target'))return;arcadeMisses++;arcadeCombo=0;rangeHud()});
document.getElementById('arcadeStart').addEventListener('click',()=>{if(arcadeRunning)return;arcadePoints=0;arcadeHits=0;arcadeMisses=0;arcadeCombo=0;arcadeLeft=30;arcadeRunning=true;clearTimeout(window.bcRangeSpawn);clearTimeout(window.bcRangeExpire);rangeHud();document.getElementById('arcadeTime').textContent='30';document.getElementById('arcadeReady').style.display='none';spawnTarget();clearInterval(arcadeTimer);arcadeTimer=setInterval(()=>{arcadeLeft--;document.getElementById('arcadeTime').textContent=arcadeLeft;if(arcadeLeft<=0)endArcade()},1000)});
const quizBank=[
{q:'Как называется техника, у которой башня не вращается?',a:['ПТ-САУ','Тяжёлый танк','Лёгкий танк'],c:0,e:'У ПТ-САУ часто неподвижная рубка или ограниченный сектор наведения.'},
{q:'Что обычно помогает быстрее обнаружить противника?',a:['Маскировка','Обзор','Бронепробитие'],c:1,e:'Обзор помогает обнаруживать технику на дистанции.'},
{q:'Какой класс обычно сочетает скорость и разведку?',a:['Лёгкий танк','Тяжёлый танк','ПТ-САУ'],c:0,e:'Лёгкие танки часто используют скорость для разведки и флангов.'},
{q:'Что означает альфа-урон?',a:['Максимальная скорость','Урон за один выстрел','Прочность гусениц'],c:1,e:'Альфа — средний урон одного попадания.'},
{q:'Зачем танку укрытие после выстрела?',a:['Скрыть перезарядку','Снизить шанс ответного попадания','Увеличить обзор'],c:1,e:'После выстрела полезно уйти за укрытие, чтобы избежать ответного огня.'},
{q:'Как называется обход противника с фланга?',a:['Раш','Фланговый манёвр','Кемпинг'],c:1,e:'Фланговый манёвр позволяет атаковать с неожиданного направления.'},
{q:'Что важнее при игре от брони?',a:['Правильная постановка корпуса','Ехать прямо','Стрелять без сведения'],c:0,e:'Постановка корпуса и использование рельефа повышают эффективность брони.'}
];
function showQuiz(){const q=quizSet[quizIndex];document.getElementById('quizQuestion').textContent='Вопрос '+(quizIndex+1)+'/5 · '+q.q;document.getElementById('quizAnswers').innerHTML=q.a.map((a,i)=>'<button class="answer" data-answer="'+i+'">'+a+'</button>').join('');document.querySelectorAll('.answer').forEach(b=>b.addEventListener('click',()=>{const ok=Number(b.dataset.answer)===q.c;if(ok)quizPoints+=20;document.getElementById('quizFeedback').textContent=(ok?'✅ Верно! ':'❌ Не совсем. ')+q.e;document.querySelectorAll('.answer').forEach(x=>x.disabled=true);setTimeout(()=>{quizIndex++;if(quizIndex>=5){award(quizPoints);document.getElementById('quizQuestion').textContent='Раунд завершён! Результат: '+quizPoints+' / 100 XP';document.getElementById('quizAnswers').innerHTML='<button class="game-btn" id="quizStart">ИГРАТЬ ЕЩЁ</button>';document.getElementById('quizStart').addEventListener('click',startQuiz)}else showQuiz()},1100)}))}
function startQuiz(){quizSet=[...quizBank].sort(()=>Math.random()-.5).slice(0,5);quizIndex=0;quizPoints=0;document.getElementById('quizFeedback').textContent='';showQuiz()}
document.getElementById('quizStart').addEventListener('click',startQuiz);
let damageScenario=null;
function newDamage(){const hp=[980,1120,1260,1450,1680][Math.floor(Math.random()*5)],armor=[145,165,185,205,225][Math.floor(Math.random()*5)],angle=[0,25,40][Math.floor(Math.random()*3)],ap=[175,190,205,220][Math.floor(Math.random()*4)],heat=[220,240,260,280][Math.floor(Math.random()*4)];const effective=Math.round(armor/Math.cos(angle*Math.PI/180));damageScenario={hp,armor,angle,ap,heat};document.getElementById('damageQuestion').textContent='Цель: '+hp+' HP · броня '+armor+' мм под углом '+angle+'° · твои снаряды: АП '+ap+' мм / КС '+heat+' мм. Какой тип снаряда даст меньше выстрелов?';const apOk=ap>=effective,heatOk=heat>=armor;const apShots=apOk?Math.ceil(hp/230):99,heatShots=heatOk?Math.ceil(hp/300):99;const correct=apShots<heatShots?'ap':heatShots<apShots?'heat':(apOk?'ap':heatOk?'heat':'none');const choices=[{id:'ap',label:'БРОНЕБОЙНЫЙ АП'},{id:'heat',label:'КУМУЛЯТИВНЫЙ КС'},{id:'none',label:'НИ ОДИН НЕ ПРОБЬЁТ'}];document.getElementById('damageOptions').innerHTML=choices.sort(()=>Math.random()-.5).map(v=>'<button class="answer" data-ammo="'+v.id+'">'+v.label+'</button>').join('');document.getElementById('damageFeedback').textContent='Учитывай приведённую броню и пробитие. Выбери решение.';document.querySelectorAll('[data-ammo]').forEach(b=>b.addEventListener('click',()=>{const ok=b.dataset.ammo===correct;const detail=correct==='none'?'Оба снаряда не пробивают расчётную броню.':(correct==='ap'?'АП пробивает эффективные '+effective+' мм.':'КС пробивает '+armor+' мм брони.');document.getElementById('damageFeedback').textContent=(ok?'РЕШЕНИЕ ВЕРНО. ':'ОШИБКА. ')+detail;if(ok)award(20);document.querySelectorAll('[data-ammo]').forEach(x=>x.disabled=true)}))}
document.getElementById('damageStart').addEventListener('click',newDamage);
document.getElementById('shareScore').addEventListener('click',()=>{const msg='Мой результат в BLOODCHAOS ARCADE: '+arcadeData.xp+' XP, уровень '+(1+Math.floor(arcadeData.xp/100))+', рекорд арены '+arcadeData.best+'. Сможешь побить? https://t.me/spsno';openExternal('https://t.me/share/url?url='+encodeURIComponent('https://t.me/spsno')+'&text='+encodeURIComponent(msg))});


/* BLOOD CASINO UPDATE 5 · unlimited slots, 5 daily wheels and blackjack */
(()=> {
 const root=document.getElementById('bloodCasino');if(!root)return;
 const $=id=>document.getElementById(id),key='bc_casino_v1',day=()=>new Date().toLocaleDateString('en-CA');
 const blankBJ=()=>({active:false,done:true,bet:0,deck:[],player:[],dealer:[],result:''});
 const defaults=()=>({date:day(),balance:100,spins:0,cases:0,wheelUsed:false,wheelSpins:0,collection:[],history:[],earned:0,foundToday:0,sound:true,bestWin:0,jackpots:0,caseType:'standard',totalSpins:0,totalCases:0,totalWheels:0,totalBlackjack:0,blackjackWins:0,blackjack:blankBJ(),achievements:{},lastAchievement:''});
 let state;try{state={...defaults(),...JSON.parse(localStorage.getItem(key)||'{}')}}catch(e){state=defaults()}
 if(state.date!==day()){state.date=day();state.balance=Math.max(100,Number(state.balance)||0);state.cases=0;state.wheelSpins=0;state.wheelUsed=false;state.earned=0;state.foundToday=0}
 state.balance=Math.max(0,Number(state.balance)||0);state.spins=Math.max(0,Number(state.spins)||0);state.totalSpins=Math.max(state.spins,Number(state.totalSpins)||0);state.cases=Math.max(0,Number(state.cases)||0);state.wheelSpins=Math.max(0,Number(state.wheelSpins)||0);if(state.wheelUsed&&state.wheelSpins===0)state.wheelSpins=1;state.wheelUsed=state.wheelSpins>=5;state.earned=Math.max(0,Number(state.earned)||0);state.foundToday=Math.max(0,Number(state.foundToday)||0);state.collection=Array.isArray(state.collection)?state.collection:[];state.history=Array.isArray(state.history)?state.history:[];state.sound=state.sound!==false;state.bestWin=Math.max(0,Number(state.bestWin)||0);state.jackpots=Math.max(0,Number(state.jackpots)||0);state.caseType=['standard','premium','legendary'].includes(state.caseType)?state.caseType:'standard';state.totalCases=Math.max(0,Number(state.totalCases)||0);state.totalWheels=Math.max(0,Number(state.totalWheels)||0);state.totalBlackjack=Math.max(0,Number(state.totalBlackjack)||0);state.blackjackWins=Math.max(0,Number(state.blackjackWins)||0);state.blackjack=state.blackjack&&typeof state.blackjack==='object'?{...blankBJ(),...state.blackjack}:blankBJ();state.achievements=state.achievements&&typeof state.achievements==='object'?state.achievements:{};state.lastAchievement=String(state.lastAchievement||'');
 const symbols=['◆','●','✦','♛','☼'],items=[{id:'carbon',name:'КАРБОН',icon:'⬟',rarity:'ОБЫЧНЫЙ'},{id:'signal',name:'СИГНАЛ',icon:'◈',rarity:'ОБЫЧНЫЙ'},{id:'frost',name:'МОРОЗ',icon:'❄',rarity:'РЕДКИЙ'},{id:'ember',name:'УГОЛЁК',icon:'✦',rarity:'РЕДКИЙ'},{id:'royal',name:'КОРОНА',icon:'♛',rarity:'ЭПИЧЕСКИЙ'},{id:'nova',name:'НОВА',icon:'✺',rarity:'ЭПИЧЕСКИЙ'},{id:'phantom',name:'ФАНТОМ',icon:'◉',rarity:'ЛЕГЕНДАРНЫЙ'},{id:'bloodstar',name:'BLOOD STAR',icon:'✹',rarity:'ЛЕГЕНДАРНЫЙ'}];
 const save=()=>{try{localStorage.setItem(key,JSON.stringify(state))}catch(e){}};
 const achievements=[
  {id:'spin1',name:'ПЕРВЫЙ ЗАПУСК',desc:'Сделай первое вращение слотов',reward:15,ok:()=>state.totalSpins>=1,icon:'▶'},
  {id:'spin5',name:'НА РАЗГОНЕ',desc:'Сделай 5 вращений слотов',reward:25,ok:()=>state.totalSpins>=5,icon:'✦'},
  {id:'wheel1',name:'УДАЧНОЕ КОЛЕСО',desc:'Используй ежедневное колесо',reward:15,ok:()=>state.totalWheels>=1,icon:'◉'},
  {id:'case1',name:'ПЕРВАЯ НАХОДКА',desc:'Открой свой первый кейс',reward:20,ok:()=>state.totalCases>=1,icon:'▣'},
  {id:'case3',name:'ОХОТНИК ЗА ЛУТОМ',desc:'Открой 3 кейса',reward:35,ok:()=>state.totalCases>=3,icon:'◆'},
  {id:'jackpot',name:'ДЖЕКПОТ',desc:'Собери три одинаковых символа',reward:75,ok:()=>state.jackpots>=1,icon:'♛'},
  {id:'bj1',name:'ПЕРВАЯ РАЗДАЧА',desc:'Сыграй первую партию в блэкджек',reward:20,ok:()=>state.totalBlackjack>=1,icon:'♠'},
  {id:'bj5',name:'КАРТОЧНЫЙ СТОЛ',desc:'Сыграй пять партий в блэкджек',reward:45,ok:()=>state.totalBlackjack>=5,icon:'♥'},
  {id:'bjwin',name:'21 ОЧКО',desc:'Победи дилера в блэкджеке',reward:50,ok:()=>state.blackjackWins>=1,icon:'21'},
  {id:'rare',name:'РЕДКИЙ ЭКЗЕМПЛЯР',desc:'Найди предмет эпического или легендарного уровня',reward:45,ok:()=>items.some(x=>state.collection.includes(x.id)&&['ЭПИЧЕСКИЙ','ЛЕГЕНДАРНЫЙ'].includes(x.rarity)),icon:'✺'},
  {id:'collector',name:'ПОЛНАЯ КОЛЛЕКЦИЯ',desc:'Собери все 8 предметов',reward:100,ok:()=>state.collection.length>=items.length,icon:'✹'}
 ];
 function checkAchievements(){const fresh=[];achievements.forEach(x=>{if(!state.achievements[x.id]&&x.ok()){state.achievements[x.id]=true;state.balance+=x.reward;state.earned+=x.reward;fresh.push(x)}});if(fresh.length){state.lastAchievement=fresh.map(x=>x.name+' +'+x.reward).join(' · ');tone(880,.24,'triangle')}}
 const tone=(freq=440,dur=.12,wave='sine')=>{if(!state.sound)return;try{const A=window.AudioContext||window.webkitAudioContext;if(!A)return;const ctx=new A(),o=ctx.createOscillator(),g=ctx.createGain();o.type=wave;o.frequency.value=freq;g.gain.setValueAtTime(.055,ctx.currentTime);g.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+dur);o.connect(g);g.connect(ctx.destination);o.start();o.stop(ctx.currentTime+dur);o.onended=()=>ctx.close()}catch(e){}};
 const log=msg=>{state.history.unshift({msg,time:new Date().toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'})});state.history=state.history.slice(0,10);save();paintHistory()};
 function paintHistory(){$('casinoHistoryList').innerHTML=state.history.length?state.history.map(x=>'<div class="casino-history-row"><span>'+String(x.msg).replace(/[<>]/g,'')+'</span><small>'+x.time+'</small></div>').join(''):'<small>История пока пуста.</small>'}
 const caseCost=()=>({standard:25,premium:50,legendary:80}[state.caseType]);
 function cardValue(c){return c.rank==='A'?11:(['K','Q','J'].includes(c.rank)?10:Number(c.rank))}
 function handScore(hand){let sum=hand.reduce((n,c)=>n+cardValue(c),0),aces=hand.filter(c=>c.rank==='A').length;while(sum>21&&aces-->0)sum-=10;return sum}
 function makeDeck(){const suits=['♠','♥','♦','♣'],ranks=['A','2','3','4','5','6','7','8','9','10','J','Q','K'],deck=[];for(const suit of suits)for(const rank of ranks)deck.push({suit,rank});for(let i=deck.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]]}return deck}
 function cardHTML(card,hidden=false){if(hidden)return '<span class="casino-bj-card back"><i>BC</i></span>';return '<span class="casino-bj-card '+('♥♦'.includes(card.suit)?'red':'')+'"><b>'+card.rank+'</b><i>'+card.suit+'</i></span>'}
 function paintBJ(){const b=state.blackjack;$('casinoBJDealerHand').innerHTML=b.dealer.length?b.dealer.map((x,i)=>b.active&&i===1?cardHTML(x,true):cardHTML(x)).join(''):'<span class="casino-bj-empty">КАРТЫ ДИЛЕРА</span>';$('casinoBJPlayerHand').innerHTML=b.player.length?b.player.map(cardHTML).join(''):'<span class="casino-bj-empty">ТВОИ КАРТЫ</span>';$('casinoBJDealerScore').textContent=b.dealer.length?(b.active?handScore([b.dealer[0]]):handScore(b.dealer)):'—';$('casinoBJPlayerScore').textContent=b.player.length?handScore(b.player):'—';$('casinoBJDeal').disabled=b.active||state.balance<5;$('casinoBJHit').disabled=!b.active;$('casinoBJStand').disabled=!b.active;$('casinoBJBet').disabled=b.active;document.querySelectorAll('[data-bj-bet]').forEach(x=>x.disabled=b.active);if(b.result)$('casinoBJResult').textContent=b.result}
 function paint(){
  $('casinoBestWin').textContent=state.bestWin?('+'+state.bestWin):'—';$('casinoJackpotCount').textContent=state.jackpots;$('casinoBalance').textContent=state.balance;$('casinoEarned').textContent=state.earned||0;$('casinoFoundToday').textContent=state.foundToday||0;$('casinoSound').textContent='ЗВУК: '+(state.sound?'ВКЛ':'ВЫКЛ');$('casinoSound').setAttribute('aria-pressed',String(state.sound));$('casinoPlays').textContent=state.totalSpins;$('casinoSpin').disabled=state.balance<10;$('casinoSpin').textContent=state.balance<10?'НЕДОСТАТОЧНО ЖЕТОНОВ':'КРУТИТЬ · 10 ЖЕТОНОВ';$('casinoWheelSpin').disabled=state.wheelSpins>=5;$('casinoWheelSpin').textContent=state.wheelSpins>=5?'ВСЕ 5 ВРАЩЕНИЙ ИСПОЛЬЗОВАНЫ':'КРУТИТЬ · ОСТАЛОСЬ '+(5-state.wheelSpins);$('casinoWheelStatus').textContent=state.wheelSpins+' / 5 вращений использовано сегодня';$('casinoOpenCase').disabled=state.balance<caseCost()||state.cases>=3;$('casinoOpenCase').textContent=state.cases>=3?'ЛИМИТ КЕЙСОВ НА СЕГОДНЯ ИСЧЕРПАН':'ОТКРЫТЬ КЕЙС · '+caseCost()+' ЖЕТОНОВ';document.querySelectorAll('[data-case-type]').forEach(x=>x.classList.toggle('active',x.dataset.caseType===state.caseType));
  const remaining=items.filter(x=>!state.collection.includes(x.id)),weights={standard:{'ОБЫЧНЫЙ':34,'РЕДКИЙ':24,'ЭПИЧЕСКИЙ':12,'ЛЕГЕНДАРНЫЙ':5},premium:{'ОБЫЧНЫЙ':12,'РЕДКИЙ':25,'ЭПИЧЕСКИЙ':22,'ЛЕГЕНДАРНЫЙ':14},legendary:{'ОБЫЧНЫЙ':3,'РЕДКИЙ':12,'ЭПИЧЕСКИЙ':25,'ЛЕГЕНДАРНЫЙ':30}}[state.caseType],sum=remaining.reduce((n,x)=>n+(weights[x.rarity]||1),0);
  $('casinoCaseOdds').textContent=sum?'Шансы сейчас · '+['ОБЫЧНЫЙ','РЕДКИЙ','ЭПИЧЕСКИЙ','ЛЕГЕНДАРНЫЙ'].map(r=>r+': '+Math.round(remaining.filter(x=>x.rarity===r).reduce((n,x)=>n+(weights[r]||1),0)/sum*100)+'%').join(' · ')+' · меняются по мере сбора коллекции.':'Коллекция собрана полностью.';
  $('casinoCollectionCount').textContent=state.collection.length+' / '+items.length;$('casinoCollectionProgress').textContent=state.collection.length+' / '+items.length+' СОБРАНО';$('casinoCollectionGrid').innerHTML=items.map((x,i)=>{const owned=state.collection.includes(x.id);return '<div class="casino-collect-item '+(owned?'owned rarity-'+x.rarity.toLowerCase():'locked')+'"><span class="casino-card-index">0'+(i+1)+'</span><i>'+(owned?x.icon:'?')+'</i><b>'+(owned?x.name:'ЗАСЕКРЕЧЕНО')+'</b><small>'+(owned?x.rarity:'НЕ НАЙДЕНО')+'</small><em>'+(owned?'В АРХИВЕ':'ОТКРОЙ В КЕЙСЕ')+'</em></div>'}).join('');
  const unlocked=achievements.filter(x=>state.achievements[x.id]).length;$('casinoAchievementCount').textContent=unlocked+' / '+achievements.length;$('casinoAchievementGrid').innerHTML=achievements.map(x=>{const ok=!!state.achievements[x.id];return '<div class="casino-achievement-card '+(ok?'unlocked':'')+'"><i>'+(ok?x.icon:'🔒')+'</i><div><b>'+x.name+'</b><small>'+x.desc+'</small><em>'+(ok?'ПОЛУЧЕНО':'НАГРАДА · '+x.reward+' ЖЕТОНОВ')+'</em></div><span>'+(ok?'✓':'+'+x.reward)+'</span></div>'}).join('');
  $('casinoAchievementNotice').textContent=state.lastAchievement;$('casinoAchievementNotice').classList.toggle('hidden',!state.lastAchievement);$('casinoLobbySlotsMeta').textContent='БЕЗ ЛИМИТА · '+state.totalSpins+' СЫГРАНО';$('casinoLobbyWheelMeta').textContent=(5-state.wheelSpins)+' / 5 БЕСПЛАТНЫХ СПИНОВ';$('casinoLobbyCasesMeta').textContent=(3-state.cases)+' / 3 ОТКРЫТИЙ ОСТАЛОСЬ';$('casinoLobbyCollectionMeta').textContent=state.collection.length+' / '+items.length+' ПРЕДМЕТОВ';$('casinoLobbyProgressLabel').textContent=state.collection.length+' / '+items.length;$('casinoLobbyProgressBar').style.width=(state.collection.length/items.length*100)+'%';$('casinoLobbyDaily').textContent=state.wheelSpins+' / 5';paintBJ();paintHistory();save()
 }
 function tab(name){root.querySelectorAll('[data-casino-tab]').forEach(x=>x.classList.toggle('active',x.dataset.casinoTab===name));$('casinoLobby').classList.toggle('hidden',name!=='lobby');['slots','wheel','blackjack','cases','collection'].forEach(x=>$('casino'+x[0].toUpperCase()+x.slice(1)).classList.toggle('hidden',x!==name))}
 root.querySelectorAll('[data-casino-tab]').forEach(x=>x.addEventListener('click',()=>tab(x.dataset.casinoTab)));
 root.querySelectorAll('[data-casino-machine]').forEach(b=>b.addEventListener('click',()=>{root.querySelectorAll('[data-casino-machine]').forEach(x=>x.classList.toggle('active',x===b));$('casinoMachine').dataset.skin=b.dataset.casinoMachine}));
 root.querySelectorAll('[data-case-type]').forEach(b=>b.addEventListener('click',()=>{state.caseType=b.dataset.caseType;save();paint()}));
 $('casinoSpin').addEventListener('click',()=>{if(state.balance<10)return;state.spins++;state.totalSpins++;state.balance-=10;const r=Math.random(),triple=r<.05,pair=r>=.05&&r<.30;let result,payout=0,roll;if(triple){roll=[symbols[4],symbols[4],symbols[4]];payout=100;result='Три одинаковых символа · +100 жетонов'}else if(pair){const v=symbols[Math.floor(Math.random()*symbols.length)];roll=[v,v,symbols[(symbols.indexOf(v)+1)%symbols.length]];payout=20;result='Пара символов · +20 жетонов'}else{roll=[0,1,2].map(()=>symbols[Math.floor(Math.random()*symbols.length)]);while(roll[0]===roll[1]&&roll[1]===roll[2])roll[2]=symbols[(symbols.indexOf(roll[2])+1)%symbols.length];result='Совпадений нет · 0 жетонов'}['casinoReel1','casinoReel2','casinoReel3'].forEach((id,i)=>$(id).textContent=roll[i]);state.balance+=payout;state.earned+=payout;state.bestWin=Math.max(state.bestWin,payout);if(triple){state.jackpots++;$('casinoJackpotValue').textContent='+'+payout;$('casinoJackpot').classList.remove('show');void $('casinoJackpot').offsetWidth;$('casinoJackpot').classList.add('show');setTimeout(()=>$('casinoJackpot').classList.remove('show'),2600)}tone(triple?880:pair?620:220,.18,triple?'triangle':'sine');checkAchievements();$('casinoMachine').classList.remove('casino-spinning');void $('casinoMachine').offsetWidth;$('casinoMachine').classList.add('casino-spinning');$('casinoSlotResult').textContent=result+' · Баланс: '+state.balance;log('Слоты: '+result);paint()});
 const wheelPrizes=[10,20,0,50,15,100,25,5,75,0,30,200];
 $('casinoWheelSpin').addEventListener('click',()=>{if(state.wheelSpins>=5)return;state.wheelSpins++;state.wheelUsed=state.wheelSpins>=5;state.totalWheels++;const index=Math.floor(Math.random()*wheelPrizes.length),value=wheelPrizes[index];$('casinoWheelVisual').style.transform='rotate('+(1440+360-(index*30+15))+'deg)';state.balance+=value;state.earned+=value;state.bestWin=Math.max(state.bestWin,value);tone(value>=75?980:value?740:280,.22,value>=75?'triangle':'sine');$('casinoWheelResult').textContent=value?'СЕКТОР '+(index+1)+' · ПОЛУЧЕНО +'+value+' ЖЕТОНОВ':'СЕКТОР '+(index+1)+' · ПУСТОЙ СЕКТОР';log('Колесо: '+(value?'+'+value+' жетонов':'0 жетонов'));checkAchievements();paint()});
 function settleBJ(result,multiplier){const bj=state.blackjack,bet=bj.bet,payout=Math.floor(bet*multiplier),profit=payout-bet;state.balance+=payout;if(profit>0){state.earned+=profit;state.bestWin=Math.max(state.bestWin,profit)}if(result.startsWith('ПОБЕДА')||result.startsWith('BLACKJACK'))state.blackjackWins++;bj.active=false;bj.done=true;bj.result=result+(payout?' · '+(profit>=0?'+'+profit:'−'+Math.abs(profit))+' жетонов':' · ставка потеряна');checkAchievements();log('Блэкджек: '+bj.result);tone(multiplier>=2?900:multiplier===1?520:180,.24,multiplier>=2?'triangle':'sine');paint()}
 function bjHit(){const bj=state.blackjack;if(!bj.active)return;bj.player.push(bj.deck.pop());const score=handScore(bj.player);if(score>21)settleBJ('ПЕРЕБОР · '+score+' ОЧКОВ',0);else{bj.result='У тебя '+score+'. Ещё карту или остановиться?';paint()}}
 function bjStand(){const bj=state.blackjack;if(!bj.active)return;while(handScore(bj.dealer)<17&&bj.deck.length)bj.dealer.push(bj.deck.pop());const p=handScore(bj.player),d=handScore(bj.dealer);if(d>21||p>d)settleBJ('ПОБЕДА · '+p+' ПРОТИВ '+d,2);else if(p===d)settleBJ('НИЧЬЯ · '+p+' : '+d,1);else settleBJ('ДИЛЕР ПОБЕДИЛ · '+d+' ПРОТИВ '+p,0)}
 $('casinoBJDeal').addEventListener('click',()=>{const bet=Math.floor(Number($('casinoBJBet').value));if(!Number.isFinite(bet)||bet<5||bet>state.balance||bet%5!==0){$('casinoBJResult').textContent='Ставка от 5 жетонов, кратная 5. Не больше текущего баланса.';return}state.balance-=bet;state.totalBlackjack++;const deck=makeDeck();state.blackjack={active:true,done:false,bet,deck,player:[deck.pop(),deck.pop()],dealer:[deck.pop(),deck.pop()],result:'Раунд начался · выбери действие.'};const bj=state.blackjack,p=handScore(bj.player),d=handScore(bj.dealer);if(p===21)settleBJ(d===21?'НИЧЬЯ · BLACKJACK У ОБОИХ':'BLACKJACK · 21 ОЧКО',d===21?1:2.5);else if(d===21)settleBJ('ДИЛЕР ОТКРЫЛ BLACKJACK',0);else{checkAchievements();log('Блэкджек: ставка '+bet+' жетонов');paint()}});
 $('casinoBJHit').addEventListener('click',bjHit);$('casinoBJStand').addEventListener('click',bjStand);document.querySelectorAll('[data-bj-bet]').forEach(x=>x.addEventListener('click',()=>{$('casinoBJBet').value=x.dataset.bjBet}));
 $('casinoOpenCase').addEventListener('click',()=>{const cost=caseCost();if(state.cases>=3||state.balance<cost)return;state.balance-=cost;state.cases++;state.totalCases++;const available=items.filter(x=>!state.collection.includes(x.id));if(!available.length){state.balance+=cost;$('casinoCaseResult').textContent='Коллекция собрана полностью. Жетоны возвращены.';paint();return}const weights={standard:{'ОБЫЧНЫЙ':34,'РЕДКИЙ':24,'ЭПИЧЕСКИЙ':12,'ЛЕГЕНДАРНЫЙ':5},premium:{'ОБЫЧНЫЙ':12,'РЕДКИЙ':25,'ЭПИЧЕСКИЙ':22,'ЛЕГЕНДАРНЫЙ':14},legendary:{'ОБЫЧНЫЙ':3,'РЕДКИЙ':12,'ЭПИЧЕСКИЙ':25,'ЛЕГЕНДАРНЫЙ':30}}[state.caseType],pool=available.map(x=>({item:x,weight:weights[x.rarity]||1})),total=pool.reduce((n,x)=>n+x.weight,0);let pick=Math.random()*total,chosen=pool[0].item;for(const x of pool){pick-=x.weight;if(pick<=0){chosen=x.item;break}}state.collection.push(chosen.id);state.foundToday++;$('casinoRarityName').textContent=chosen.name;$('casinoRarityType').textContent=chosen.rarity;$('casinoRarityReveal').className='casino-rarity-reveal rarity-'+chosen.rarity.toLowerCase()+' revealed';tone(chosen.rarity==='ЛЕГЕНДАРНЫЙ'?980:chosen.rarity==='ЭПИЧЕСКИЙ'?760:chosen.rarity==='РЕДКИЙ'?560:380,.28,'triangle');$('casinoCaseVisual').classList.remove('opening');void $('casinoCaseVisual').offsetWidth;$('casinoCaseVisual').classList.add('opening');$('casinoCaseResult').textContent='НАЙДЕНО: '+chosen.name+' · '+chosen.rarity+' · '+({standard:'SUPPLY',premium:'ELITE',legendary:'RELIC'}[state.caseType]);log('Кейс '+state.caseType+': найден предмет '+chosen.name);checkAchievements();paint()});
 $('casinoSound').addEventListener('click',()=>{state.sound=!state.sound;save();paint();if(state.sound)tone(660,.1)});$('casinoClearHistory').addEventListener('click',()=>{state.history=[];save();paintHistory()});
 window.addEventListener('focus',()=>{if(state.date!==day()){state.date=day();state.cases=0;state.wheelSpins=0;state.wheelUsed=false;state.earned=0;state.foundToday=0;state.balance=Math.max(100,state.balance);paint()}});
 tab('lobby');paint();
})();

/* Tactical duel vs local AI */
arcadeData.duelWins=arcadeData.duelWins||0;
let duel={player:100,enemy:100,aimed:false,covered:false,over:false,enemyIntent:'aim',turn:1};
function duelPaint(){document.getElementById('duelPlayerHp').textContent=duel.player+' HP';document.getElementById('duelEnemyHp').textContent=duel.enemy+' HP';document.getElementById('duelPlayerBar').style.width=duel.player+'%';document.getElementById('duelEnemyBar').style.width=duel.enemy+'%'}
function duelMessage(s){document.getElementById('duelLog').textContent=s}
function duelIntent(){return duel.enemyIntent==='aim'?'Противник сводится — готовит мощный выстрел':duel.enemyIntent==='fire'?'Противник готов стрелять':'Противник маневрирует и перезаряжается'}
function duelFinish(win){duel.over=true;document.querySelectorAll('.duel-action').forEach(b=>b.disabled=true);if(win){arcadeData.duelWins++;arcadeStore.write(arcadeData);award(50);duelMessage('ПОБЕДА. Противник уничтожен. Награда: 50 XP.')}else{award(10);duelMessage('Бой окончен. Танк выведен из строя. За участие: 10 XP.')}paintMedals()}
function duelTurn(action){if(duel.over)return;let log='',damage=0;if(action==='ap'||action==='heat'){damage=action==='ap'?22:30;if(duel.aimed)damage+=10;if(duel.enemyIntent==='cover')damage=Math.ceil(damage*.65);duel.enemy=Math.max(0,duel.enemy-damage);duel.aimed=false;log=(action==='ap'?'АП':'КС')+' нанёс '+damage+' урона.'}else if(action==='aim'){duel.aimed=true;log='Прицел сводится. Следующий выстрел получит +10 урона.'}else if(action==='cover'){duel.covered=true;log='Занял укрытие. Входящий урон будет снижен.'}
if(duel.enemy===0){duelPaint();duelMessage(log+' Цель уничтожена.');duelFinish(true);return}
let incoming=duel.enemyIntent==='fire'?24:duel.enemyIntent==='aim'?0:12;if(duel.covered&&incoming){incoming=Math.ceil(incoming*.25);duel.covered=false}duel.player=Math.max(0,duel.player-incoming);duel.enemyIntent=['aim','fire','reload'][Math.floor(Math.random()*3)];duel.turn++;duelPaint();duelMessage(log+' '+(incoming?'Ответный огонь: −'+incoming+' HP. ':'Противник не стреляет. ')+duelIntent()+'.');if(duel.player===0)duelFinish(false)}
document.querySelectorAll('.duel-action').forEach(b=>b.addEventListener('click',()=>duelTurn(b.dataset.duel)));
document.getElementById('duelReset').addEventListener('click',()=>{duel={player:100,enemy:100,aimed:false,covered:false,over:false,enemyIntent:'aim',turn:1};document.querySelectorAll('.duel-action').forEach(b=>b.disabled=false);duelPaint();duelMessage('Новый бой. '+duelIntent()+'. Сначала оцени угрозу.')});
function paintMedals(){const wins=arcadeData.duelWins||0,xp=arcadeData.xp;const items=[wins>=1,wins>=5,xp>=500,xp>=1500];document.getElementById('medals').innerHTML=items.map((ok,i)=>'<div class="medal '+(ok?'earned':'locked')+'">'+(ok?['🥉','🥈','🥇','👑'][i]:'🔒')+'<small>'+['ПЕРВЫЙ БОЙ','5 ПОБЕД','500 XP','1500 XP'][i]+'</small></div>').join('')}
paintMedals();duelPaint();duelMessage('Бой готов. '+duelIntent()+'.');

/* DEMO VISITOR COUNTER — clearly marked as illustrative, not live users */
(()=>{const count=document.getElementById('demoOnlineCount');if(!count)return;let value=32;
 const update=()=>{const delta=Math.floor(Math.random()*7)-3;value=Math.max(20,Math.min(50,value+(delta||1)));count.textContent=String(value);const note=document.getElementById('demoOnlineUpdated');if(note)note.textContent='Демо-показатель · '+new Date().toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});setTimeout(update,18000+Math.floor(Math.random()*22000));};
 setTimeout(update,9000);
})();


/* BLOODCHAOS WORK 2.0 — local commander profile, missions and safe diagnostics */
(()=> {
 const readStats=()=>{try{return JSON.parse(localStorage.getItem('bc_arcade')||'{"xp":0,"best":0,"played":0,"duelWins":0}')}catch(e){return{xp:0,best:0,played:0,duelWins:0}}};
 const readProfile=()=>{try{return JSON.parse(localStorage.getItem('bc_commander')||'{}')}catch(e){return{}}};
 let profile=readProfile();
 const $=id=>document.getElementById(id);
 const safeWrite=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));return true}catch(e){return false}};
 const rankFor=level=>level>=500?'BLOOD LEGEND':level>=400?'КОМАНДОР':level>=300?'ПОЛЯРНЫЙ СТРАЖ':level>=200?'ЭЛИТА':level>=100?'ВЕТЕРАН':level>=20?'ЛЕГЕНДА':level>=10?'ЭЛИТНЫЙ КОМАНДИР':level>=5?'ВЕТЕРАН':level>=2?'БОЕЦ':'НОВОБРАНЕЦ';
 function paintHomeCommander(){
  const s=readStats(),xp=Math.max(0,Number(s.xp)||0),level=Math.min(500,1+Math.floor(xp/100)),into=level===500?100:xp%100;
  const values={homeCommanderAvatar:profile.avatar||'BC',homeCommanderName:(profile.nick||'КОМАНДИР').toUpperCase(),homeCommanderRank:rankFor(level),homeCommanderLevel:level,homeCommanderXp:into+' / 100 XP',homeCommanderTotalXp:xp+' XP',homeCommanderPlayed:s.played||0,homeCommanderBest:s.best||0};
  Object.entries(values).forEach(([id,value])=>{const el=$(id);if(el)el.textContent=value});
  const bar=$('homeCommanderBar');if(bar)bar.style.width=into+'%';
 }
 function paintProfile(){
  const s=readStats(),xp=Math.max(0,Number(s.xp)||0),level=Math.min(500,1+Math.floor(xp/100)),into=level===500?100:xp%100;
  $('commanderAvatar').textContent=profile.avatar||'BC';$('commanderName').textContent=(profile.nick||'КОМАНДИР').toUpperCase();
  $('commanderRank').textContent=rankFor(level);$('commanderLevel').textContent=level;
  $('commanderXpLabel').textContent=into+' / 100 XP';$('commanderXpBar').style.width=into+'%';
  $('profileXp').textContent=xp;$('profilePlayed').textContent=s.played||0;$('profileBest').textContent=s.best||0;$('profileWins').textContent=s.duelWins||0;
  $('commanderNick').value=profile.nick||'';
  document.querySelectorAll('.avatar-choice').forEach(b=>b.classList.toggle('active',b.dataset.avatar===(profile.avatar||'BC')));
  const items=[
   ['ПЕРВЫЙ ВЫХОД','Сыграть одну мини-игру',(s.played||0)>=1,'🎮'],
   ['ПЕРВЫЙ УРОВЕНЬ','Набрать 100 XP',xp>=100,'✦'],
   ['МЕТКИЙ СТРЕЛОК','Набрать 100 очков за раунд',(s.best||0)>=100,'🎯'],
   ['ДУЭЛЯНТ','Победить в трёх дуэлях',(s.duelWins||0)>=3,'⚔'],
   ['ВЕТЕРАН','Сыграть 10 раундов',(s.played||0)>=10,'🏅']
  ];
  $('profileAchievements').innerHTML=items.map(x=>'<div class="achievement '+(x[2]?'unlocked':'')+'"><span>'+(x[2]?x[3]:'🔒')+'</span><b>'+x[0]+'</b><small>'+x[1]+'</small><em>'+(x[2]?'ОТКРЫТО':'ЗАКРЫТО')+'</em></div>').join('');
  paintHomeCommander();
 }
 const profileToGames=$('profileToGames');
 if(profileToGames)profileToGames.addEventListener('click',()=>document.querySelector('.tab[data-tab="games"]')?.click());
 const homeDeploy=$('homeDeploy'),homeAllGames=$('homeAllGames');
 if(homeDeploy)homeDeploy.addEventListener('click',()=>{const launch=$('launchSteelArena');if(launch)launch.click();else document.querySelector('.tab[data-tab="games"]')?.click()});
 if(homeAllGames)homeAllGames.addEventListener('click',()=>$('moreToggle')&&document.querySelector('.tab[data-tab="games"]')?.click());
 document.querySelectorAll('.avatar-choice').forEach(b=>b.addEventListener('click',()=>{const typed=$('commanderNick').value;profile.avatar=b.dataset.avatar;paintProfile();$('commanderNick').value=typed}));
 $('saveCommander').addEventListener('click',()=>{const nick=$('commanderNick').value.trim().replace(/[<>]/g,'').slice(0,18);if(!nick){$('profileSaveStatus').textContent='Введи позывной перед сохранением.';return}profile.nick=nick;if(!safeWrite('bc_commander',profile)){$('profileSaveStatus').textContent='Не удалось сохранить: хранилище недоступно.';return}$('profileSaveStatus').textContent='Профиль сохранён на этом устройстве.';paintProfile()});
 function paintMissions(){
  const s=readStats(),daily=(()=>{try{return JSON.parse(localStorage.getItem('bc_daily')||'{}')}catch(e){return{}}})();
  $('missionDailyState').textContent=daily.done?'✓ ВЫПОЛНЕНО · +25 XP':'ОЖИДАЕТ ВЫПОЛНЕНИЯ';
  const missions=[
   ['СЕРИЯ БОЁВ','Заверши 3 мини-игры',Math.min(3,s.played||0),3],
   ['НАКОПИТЬ ОПЫТ','Заработай 100 XP',Math.min(100,s.xp||0),100],
   ['МЕТКИЙ ВЫСТРЕЛ','Установи рекорд 100 очков',Math.min(100,s.best||0),100],
   ['ТАНКОВАЯ ДУЭЛЬ','Одержи 1 победу над ботом',Math.min(1,s.duelWins||0),1]
  ];
  $('missionList').innerHTML=missions.map(m=>{const done=m[2]>=m[3],pct=Math.min(100,Math.round(m[2]/m[3]*100));return '<article class="mission-row '+(done?'complete':'')+'"><div><b>'+m[0]+'</b><small>'+m[1]+'</small></div><strong>'+(done?'✓ ГОТОВО':m[2]+' / '+m[3])+'</strong><div class="mission-progress"><i style="width:'+pct+'%"></i></div></article>'}).join('');
 }
 const diagRow=(name,value,ok)=>'<div class="diagnostic-row"><span>'+name+'</span><b class="'+(ok===true?'ok':ok===false?'bad':'')+'">'+value+'</b></div>';
 async function runDiagnostics(){
  const btn=$('runDiagnostics');btn.disabled=true;btn.textContent='ПРОВЕРЯЕМ…';
  $('diagnosticSummary').innerHTML='<span class="diagnostic-dot checking"></span><b>ВЫПОЛНЯЕТСЯ ПРОВЕРКА</b><small>Не закрывай раздел до завершения.</small>';
  const rows=[];const online=navigator.onLine;rows.push(diagRow('Состояние сети',online?'Система сообщает: онлайн':'Система сообщает: офлайн',online));
  const bridge=!!(window.BloodChaos&&typeof window.BloodChaos.start==='function');rows.push(diagRow('Android-мост',bridge?'Доступен':'Не обнаружен',bridge));
  let storage=false;try{const k='bc_diag_test';localStorage.setItem(k,'1');storage=localStorage.getItem(k)==='1';localStorage.removeItem(k)}catch(e){}rows.push(diagRow('Локальное хранилище',storage?'Работает':'Недоступно',storage));
  const graphics=!!(document.createElement('canvas').getContext('2d'));const audio=!!(window.AudioContext||window.webkitAudioContext);rows.push(diagRow('Графика',graphics?'Canvas доступен':'Canvas недоступен',graphics));rows.push(diagRow('Аудио',audio?'Web Audio доступен':'Web Audio недоступен',audio));
  let net='Не проверено',netOk=null;
  if(online){try{const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),6500);await fetch('https://www.google.com/generate_204',{mode:'no-cors',cache:'no-store',signal:controller.signal});clearTimeout(timeout);net='Внешний узел ответил';netOk=true}catch(e){net='Нет ответа от тестового узла';netOk=false}}
  else{net='Устройство офлайн';netOk=false}
  rows.unshift(diagRow('Тест интернет-доступа',net,netOk));
  const vpn=$('statusTitle').textContent;rows.push(diagRow('VPN-фильтр','Текущий статус: '+vpn,null));
  $('diagnosticList').innerHTML=rows.join('');
  const failed=rows.filter(x=>x.includes('class="bad"')).length;
  $('diagnosticSummary').innerHTML='<span class="diagnostic-dot '+(failed?'warning':'')+'"></span><b>'+(failed?'ЕСТЬ ПУНКТЫ ДЛЯ ПРОВЕРКИ':'ПРОВЕРКА ЗАВЕРШЕНА')+'</b><small>'+rows.length+' тестов · '+failed+' предупреждений</small>';
  btn.disabled=false;btn.textContent='ПОВТОРИТЬ ДИАГНОСТИКУ';
 }
 $('runDiagnostics').addEventListener('click',runDiagnostics);
 const snow=$('snowToggle'),motion=$('motionToggle'),canvas=$('snow');
 let settings={snow:true,motion:false};try{settings=Object.assign(settings,JSON.parse(localStorage.getItem('bc_visual_settings')||'{}'))}catch(e){}
 snow.checked=settings.snow;motion.checked=settings.motion;
 function applyVisual(){canvas.style.display=snow.checked?'block':'none';document.body.classList.toggle('reduced-motion',motion.checked);settings={snow:snow.checked,motion:motion.checked};safeWrite('bc_visual_settings',settings)}
 snow.addEventListener('change',applyVisual);motion.addEventListener('change',applyVisual);applyVisual();
 document.querySelectorAll('.tab').forEach(b=>b.addEventListener('click',()=>{if(b.dataset.tab==='profile')paintProfile();if(b.dataset.tab==='missions')paintMissions()}));
 window.addEventListener('focus',()=>{paintProfile();paintMissions()});
 window.addEventListener('bc:xp-awarded',()=>{paintHomeCommander();paintProfile()});
  paintProfile();paintMissions();
})();


/* Local notification center — only real on-device events, no fake push status */
(()=> {
 const list=document.getElementById('systemNotifications');if(!list)return;
 const key='bc_notifications';
 const read=()=>{try{return JSON.parse(localStorage.getItem(key)||'[]')}catch(e){return[]}};
 const write=v=>{try{localStorage.setItem(key,JSON.stringify(v.slice(0,20)))}catch(e){}};
 const time=()=>new Date().toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
 function add(title,detail,kind='info'){const items=read();items.unshift({title,detail,kind,time:time(),id:Date.now()});write(items);paint()}
 function paint(){const items=read();list.innerHTML=items.length?items.map(n=>'<article class="notification-item '+(n.kind==='reward'?'reward':'')+'"><span class="notification-icon">'+(n.kind==='reward'?'✦':'◈')+'</span><div><b>'+String(n.title).replace(/[<>]/g,'')+'</b><p>'+String(n.detail).replace(/[<>]/g,'')+'</p><small>'+n.time+'</small></div></article>').join(''):'<div class="notifications-empty">Пока нет новых событий. Прогресс и награды появятся здесь.</div>'}
 document.getElementById('clearNotifications').addEventListener('click',()=>{write([]);paint()});
 window.addEventListener('bc:xp-awarded',e=>{const d=e.detail||{};add('ОПЫТ ПОЛУЧЕН','Начислено '+d.total+' XP'+(d.bonus?' · бонус задания дня +'+d.bonus+' XP':''), 'reward')});
 add('BLOODCHAOS WORK','Локальный журнал событий готов к работе.');
 paint();
})();


/* Winter garage: unlockable tank-themed tree accessories, stored locally */
(()=> {
 const tree=document.getElementById('tree'),layer=document.getElementById('treeAddonLayer');
 if(!tree||!layer)return;
 const items=[
  {id:'ruby',name:'РУБИНОВЫЙ ШАР',kind:'bauble ruby',xp:25,icon:'●',rarity:'ОБЫЧНЫЙ'},
  {id:'gold',name:'ЗОЛОТОЙ ШАР',kind:'bauble gold',xp:100,icon:'●',rarity:'РЕДКИЙ'},
  {id:'ice',name:'ЛЕДЯНОЙ КРИСТАЛЛ',kind:'crystal',xp:250,icon:'✧',rarity:'РЕДКИЙ'},
  {id:'bell',name:'ЗОЛОТОЙ КОЛОКОЛЬЧИК',kind:'bell',played:3,icon:'♟',rarity:'ЭПИЧЕСКИЙ'},
  {id:'candy',name:'СЕВЕРНАЯ КОНФЕТА',kind:'candy',xp:450,icon:'❄',rarity:'РЕДКИЙ'},
  {id:'snow',name:'СНЕЖИНКА',kind:'snowflake',played:5,icon:'❄',rarity:'ЭПИЧЕСКИЙ'},
  {id:'sapphire',name:'САПФИРОВАЯ КАПЛЯ',kind:'sapphire',xp:700,icon:'♦',rarity:'ЭПИЧЕСКИЙ'},
  {id:'halo',name:'СЕВЕРНОЕ СИЯНИЕ',kind:'halo',xp:1000,icon:'✧',rarity:'ЛЕГЕНДАРНЫЙ'},
  {id:'redstar',name:'КРАСНАЯ ЗВЕЗДА · УР. 15',kind:'topper',xp:1400,icon:'★',topper:true,rarity:'МИФИЧЕСКИЙ'},
  {id:'comet',name:'ЗОЛОТОЙ КОМЕТНЫЙ ШАР',kind:'comet',xp:1800,icon:'✦',rarity:'ЛЕГЕНДАРНЫЙ'},
  {id:'crown',name:'КОРОНА ПОЛЯРНОЙ НОЧИ',kind:'crown',xp:2200,icon:'♛',rarity:'МИФИЧЕСКИЙ'},
  {id:'lantern',name:'СЕВЕРНЫЙ ФОНАРЬ',kind:'lantern',xp:2500,icon:'🏮',rarity:'ЭПИЧЕСКИЙ'},
  {id:'snowglobe',name:'СНЕЖНЫЙ ШАР',kind:'snowglobe',xp:5000,icon:'❄',rarity:'ЭПИЧЕСКИЙ'},
  {id:'sapphirestar',name:'САПФИРОВАЯ ЗВЕЗДА',kind:'sapphirestar',xp:7500,icon:'✦',rarity:'ЛЕГЕНДАРНЫЙ'},
  {id:'moon',name:'ЛУННЫЙ ПОДВЕС',kind:'moon',xp:10000,icon:'☾',rarity:'ЛЕГЕНДАРНЫЙ'},
  {id:'rubyheart',name:'РУБИНОВОЕ СЕРДЦЕ',kind:'rubyheart',xp:12500,icon:'♥',rarity:'ЛЕГЕНДАРНЫЙ'},
  {id:'icecrown',name:'ЛЕДЯНАЯ КОРОНА',kind:'icecrown',xp:15000,icon:'♛',rarity:'МИФИЧЕСКИЙ'},
  {id:'goldenbell',name:'КОЛОКОЛ ПРАВИТЕЛЯ',kind:'goldenbell',xp:17500,icon:'♟',rarity:'МИФИЧЕСКИЙ'},
  {id:'auroraring',name:'КОЛЬЦО СИЯНИЯ',kind:'auroraring',xp:20000,icon:'◉',rarity:'МИФИЧЕСКИЙ'},
  {id:'crystalwing',name:'КРИСТАЛЬНОЕ КРЫЛО',kind:'crystalwing',xp:25000,icon:'❖',rarity:'МИФИЧЕСКИЙ'},
  {id:'bloodorb',name:'BLOOD ORB',kind:'bloodorb',xp:30000,icon:'✹',rarity:'МИФИЧЕСКИЙ'},
  {id:'frostfire',name:'МОРОЗНОЕ ПЛАМЯ',kind:'frostfire',xp:35000,icon:'♨',rarity:'МИФИЧЕСКИЙ'},
  {id:'royalcrest',name:'ГЕРБ КОМАНДИРА',kind:'royalcrest',xp:40000,icon:'⚜',rarity:'МИФИЧЕСКИЙ'},
  {id:'polarstar',name:'ПОЛЯРНАЯ ЗВЕЗДА',kind:'polarstar',xp:45000,icon:'✧',rarity:'МИФИЧЕСКИЙ'},
  {id:'bloodcrown',name:'КОРОНА BLOODCHAOS · УР. 500',kind:'bloodcrown',xp:49900,icon:'♛',rarity:'МИФИЧЕСКИЙ'}
 ];
 const $=id=>document.getElementById(id);
 const readStats=()=>{try{return JSON.parse(localStorage.getItem('bc_arcade')||'{}')}catch(e){return{}}};
 const readSaved=()=>{try{return JSON.parse(localStorage.getItem('bc_tree_garage')||'{}')}catch(e){return{}}};
 let saved=readSaved(),previewId=null,equipped=Array.isArray(saved.equipped)?saved.equipped.filter(id=>['ruby','gold','ice','bell','candy','snow','sapphire','halo','comet','crown','lantern','snowglobe','sapphirestar','moon','rubyheart','icecrown','goldenbell','auroraring','crystalwing','bloodorb','frostfire','royalcrest','polarstar','bloodcrown'].includes(id)).slice(0,12):[],placements=saved.placements&&typeof saved.placements==='object'?saved.placements:{};
 const unlocked=item=>{const s=readStats();return (Number(s.xp)||0)>=(item.xp||0)&&(Number(s.played)||0)>=(item.played||0)&&(Number(s.duelWins)||0)>=(item.wins||0)};
 const save=()=>{saved.equipped=equipped;saved.placements=placements;try{const current=JSON.parse(localStorage.getItem('bc_tree_garage')||'{}');saved.showroomSet=current.showroomSet||saved.showroomSet;localStorage.setItem('bc_tree_garage',JSON.stringify(saved))}catch(e){}};
 let lastStarXp=Number(saved.starXpSeen)||0;
 const icon=item=>'<i class="wardrobe-emoji '+item.kind+'">'+item.icon+'</i>';
 function render(){
  const stats=readStats(),xp=Number(stats.xp)||0,played=Number(stats.played)||0,wins=Number(stats.duelWins)||0;
  $('treeWardrobe').innerHTML=items.map(item=>{const open=unlocked(item),on=item.topper?open:equipped.includes(item.id),preview=previewId===item.id,need=item.topper?'ОТКРОЕТСЯ НА 15 УРОВНЕ':item.xp?'НУЖНО УР. '+Math.min(500,1+Math.floor(item.xp/100))+' · '+item.xp+' XP':item.played?'НУЖНО '+item.played+' БОЁВ':'НУЖНО '+item.wins+' ПОБЕД';return '<button type="button" class="wardrobe-item rarity-'+(item.rarity||'common').toLowerCase().replace('ё','e')+' '+(on?'equipped':'')+' '+(preview?'previewing':'')+' '+(!open?'locked':'')+'" data-tree-item="'+item.id+'" '+(!open?'disabled':'')+'><span class="wardrobe-icon">'+icon(item)+'</span><b>'+item.name+'</b><small>'+(open?(preview?'ПРЕДПРОСМОТР':on?'УСТАНОВЛЕНО':'ПОСМОТРЕТЬ')+' · '+(item.rarity||'ОБЫЧНЫЙ'):need+' · '+(item.rarity||'ОБЫЧНЫЙ'))+'</small></button>'}).join('');
  $('treeSlots').textContent=equipped.length+' / 12';$('treeUnlockHint').textContent='УРОВЕНЬ '+Math.min(500,1+Math.floor(xp/100))+' / 500 · '+xp+' XP';
  const themePicker=$('treeThemePicker');themePicker.innerHTML=treeLooks.map(t=>{const open=xp>=t.unlock,active=tree.classList.contains(t.cls);return '<button type="button" class="tree-theme-chip '+(active?'active':'')+' '+(!open?'locked':'')+'" data-tree-theme="'+t.id+'" '+(!open?'disabled':'')+'><span class="theme-swatch '+t.id+'"></span><b>'+t.name+'</b>'+(open?'':'<small>УР. '+(1+Math.floor(t.unlock/100))+'</small>')+'</button>'}).join('');
  const displayIds=equipped.filter(id=>id!=='redstar');if(previewId&&!displayIds.includes(previewId)&&previewId!=='redstar')displayIds.push(previewId);layer.innerHTML=displayIds.map((id,index)=>{const item=items.find(x=>x.id===id);if(!item)return'';const isPreview=id===previewId&&!equipped.includes(id),position=isPreview&&equipped.length>=5?5:index+1,placed=placements[id]||{},left=Number.isFinite(placed.x)?Math.max(8,Math.min(92,placed.x)):null,top=Number.isFinite(placed.y)?Math.max(8,Math.min(88,placed.y)):null,style=left!==null&&top!==null?' style="left:'+left+'%;top:'+top+'%"':'';return '<span class="tree-addon addon-pos-'+position+' '+item.kind+(isPreview?' preview-addon':'')+'" data-tree-ornament="'+id+'" role="button" tabindex="0" aria-label="Переместить украшение '+item.name+'"'+style+'><i>'+item.icon+'</i><span class="ornament-glint"></span></span>'}).join('');
  const starUnlocked=xp>=1400;const starEquipped=starUnlocked;
  const redStar=document.getElementById('treeRedStar'),defaultStar=tree.querySelector('.tree-default-star');
  if(starUnlocked){redStar.setAttribute('opacity','1');defaultStar.style.opacity='0';if(lastStarXp<1400){tree.classList.remove('star-unlock-burst');void tree.offsetWidth;tree.classList.add('star-unlock-burst');const toast=$('treeUnlockToast');toast.classList.add('show');setTimeout(()=>toast.classList.remove('show'),3600)}lastStarXp=Math.max(lastStarXp,xp);saved.starXpSeen=lastStarXp;try{localStorage.setItem('bc_tree_garage',JSON.stringify(saved))}catch(e){}}
  else{redStar.setAttribute('opacity','0');defaultStar.style.opacity='1';}
  tree.classList.toggle('tree-decorated',equipped.length>0);
  window.dispatchEvent(new Event('bc-tree-3d-change'));
 }
 $('treeWorkshopToggle').addEventListener('click',()=>{$('treeWorkshop').classList.toggle('hidden');$('treeWorkshopToggle').classList.toggle('active');render()});
 $('treeThemePicker').addEventListener('click',event=>{const btn=event.target.closest('[data-tree-theme]');if(!btn||btn.disabled)return;applyTreeLook(btn.dataset.treeTheme);render()});
 $('treeWardrobe').addEventListener('click',event=>{const btn=event.target.closest('[data-tree-item]');if(!btn||btn.disabled)return;previewId=btn.dataset.treeItem;render();const item=items.find(x=>x.id===previewId);$('treePreviewName').textContent=item?item.name:'ПРЕДПРОСМОТР';$('treePreviewPanel').hidden=false;if(previewId==='redstar')$('treeUnlockHint').textContent='Звезда открывается автоматически на 15 уровне.';else $('treeUnlockHint').textContent=equipped.includes(previewId)?'Это украшение уже установлено.':'Посмотри на ёлке и нажми «УСТАНОВИТЬ», если нравится.'});
 $('treePreviewCancel').addEventListener('click',()=>{previewId=null;$('treePreviewPanel').hidden=true;render()});
 $('treePreviewApply').addEventListener('click',()=>{if(!previewId)return;if(previewId==='redstar'){previewId=null;$('treePreviewPanel').hidden=true;render();return;}if(!equipped.includes(previewId))equipped=equipped.length>=12?[...equipped.slice(1),previewId]:[...equipped,previewId];save();const item=items.find(x=>x.id===previewId);previewId=null;$('treePreviewPanel').hidden=true;render();$('treeUnlockHint').textContent=(item?item.name:'Украшение')+' установлено на ёлку.'});
 $('treeClearDecor').addEventListener('click',()=>{equipped=[];previewId=null;$('treePreviewPanel').hidden=true;save();render()});

 // Drag equipped ornaments directly on the tree; custom positions persist locally.
 let ornamentDrag=null,ignoreTreeClickUntil=0;
 layer.addEventListener('pointerdown',event=>{
  const ornament=event.target.closest('[data-tree-ornament]');if(!ornament)return;
  event.preventDefault();event.stopPropagation();
  const rect=layer.getBoundingClientRect();ornamentDrag={id:ornament.dataset.treeOrnament,el:ornament,rect,pointerId:event.pointerId};
  ornament.setPointerCapture(event.pointerId);ornament.classList.add('is-moving');
 });
 layer.addEventListener('pointermove',event=>{
  if(!ornamentDrag||event.pointerId!==ornamentDrag.pointerId)return;
  const x=Math.max(8,Math.min(92,(event.clientX-ornamentDrag.rect.left)/ornamentDrag.rect.width*100));
  const y=Math.max(8,Math.min(88,(event.clientY-ornamentDrag.rect.top)/ornamentDrag.rect.height*100));
  ornamentDrag.el.style.left=x+'%';ornamentDrag.el.style.top=y+'%';
  placements[ornamentDrag.id]={x,y};
 });
 const finishOrnamentDrag=event=>{
  if(!ornamentDrag||event.pointerId!==ornamentDrag.pointerId)return;
  ornamentDrag.el.classList.remove('is-moving');ornamentDrag=null;ignoreTreeClickUntil=Date.now()+450;save();
 };
 layer.addEventListener('pointerup',finishOrnamentDrag);layer.addEventListener('pointercancel',finishOrnamentDrag);
 layer.addEventListener('keydown',event=>{
  const el=event.target.closest('[data-tree-ornament]');if(!el||!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.key))return;
  event.preventDefault();const id=el.dataset.treeOrnament,rect=layer.getBoundingClientRect(),current=placements[id]||{x:(el.offsetLeft+el.offsetWidth/2)/rect.width*100,y:(el.offsetTop+el.offsetHeight/2)/rect.height*100},step=2;
  current.x=Math.max(8,Math.min(92,current.x+(event.key==='ArrowLeft'?-step:event.key==='ArrowRight'?step:0)));
  current.y=Math.max(8,Math.min(88,current.y+(event.key==='ArrowUp'?-step:event.key==='ArrowDown'?step:0)));
  placements[id]=current;el.style.left=current.x+'%';el.style.top=current.y+'%';save();
 });

 window.addEventListener('storage',render);
 window.addEventListener('focus',render);
 const observer=new MutationObserver(()=>{render()});
 const statsNode=document.getElementById('playerXp');if(statsNode)observer.observe(statsNode,{childList:true,subtree:true,characterData:true});
 render();
})();


/* WINTER SEASON PASS UPDATE · local XP milestones */
(()=> {
 const root=document.getElementById('winter-season-pass');if(!root)return;
 const rewards=[
  {xp:0,level:1,icon:'❄',name:'НОВОБРАНЕЦ',desc:'Начало пути'},
  {xp:400,level:5,icon:'🎯',name:'МЕТКИЙ',desc:'Первые достижения'},
  {xp:900,level:10,icon:'⚙',name:'МЕХАНИК',desc:'Мастерская украшений'},
  {xp:2400,level:25,icon:'🛡',name:'ЗАЩИТНИК',desc:'Редкий декор'},
  {xp:4900,level:50,icon:'⚔',name:'ДУЭЛЯНТ',desc:'Особые украшения'},
  {xp:9900,level:100,icon:'🏅',name:'ВЕТЕРАН',desc:'Награда сотого уровня'},
  {xp:14900,level:150,icon:'👑',name:'ЭЛИТА',desc:'Коллекция элиты'},
  {xp:19900,level:200,icon:'✦',name:'ЛЕГЕНДА',desc:'Награда 200 уровня'},
  {xp:29900,level:300,icon:'❖',name:'ПОЛЯРНЫЙ СТРАЖ',desc:'Награда 300 уровня'},
  {xp:39900,level:400,icon:'♜',name:'КОМАНДОР',desc:'Награда 400 уровня'},
  {xp:44900,level:450,icon:'✹',name:'КРОВЬ И ЛЁД',desc:'Предпоследний рубеж'},
  {xp:49900,level:500,icon:'♛',name:'BLOOD LEGEND',desc:'Максимальный уровень'}
 ];
 const read=()=>{try{return JSON.parse(localStorage.getItem('bc_arcade')||'{}')}catch(e){return{}}};
 const $=id=>document.getElementById(id);
 function paint(){
  const xp=Math.max(0,Number(read().xp)||0),done=rewards.filter(r=>xp>=r.xp).length,next=rewards[done];
  const level=Math.min(500,1+Math.floor(xp/100));$('seasonPassLevel').textContent=level+' / 500';
  const previous=done?rewards[done-1].xp:0,target=next?next.xp:rewards[rewards.length-1].xp;
  const pct=next?Math.max(0,Math.min(100,(xp-previous)/(target-previous)*100)):100;
  $('seasonPassBar').style.width=pct+'%';
  $('seasonPassNext').textContent=next?'Уровень '+level+' / 500 · до '+next.level+' уровня («'+next.name+'») осталось '+Math.max(0,next.xp-xp)+' XP':'МАКСИМАЛЬНЫЙ УРОВЕНЬ 500 · открыты все награды.';
  $('seasonPassTrack').innerHTML=rewards.map((r,i)=>'<i class="season-step '+(xp>=r.xp?'done':'')+'" title="'+r.name+' · '+r.xp+' XP"></i>').join('');
 }
 window.addEventListener('bc:xp-awarded',paint);
 window.addEventListener('focus',paint);
 document.querySelectorAll('.tab[data-tab="missions"]').forEach(b=>b.addEventListener('click',paint));
 paint();
})();

/* STEEL ARENA · isolated full-screen game page */
(()=>{const launch=document.getElementById('launchSteelArena'),overlay=document.getElementById('steelArenaOverlay'),frame=document.getElementById('steelArenaFrame'),close=document.getElementById('steelArenaClose');if(!launch||!overlay||!frame||!close)return;function hide(){overlay.classList.add('hidden');frame.src='about:blank';document.body.classList.remove('steel-game-open')}function show(){overlay.classList.remove('hidden');document.body.classList.add('steel-game-open');if(!frame.src||frame.src==='about:blank')frame.src='steel-arena.html'}launch.addEventListener('click',show);close.addEventListener('click',hide);window.addEventListener('message',event=>{if(event.source!==frame.contentWindow||!event.data)return;if(event.data.type==='bc-steel-exit')hide();if(event.data.type==='bc-steel-score'){const points=Math.max(0,Math.min(5000,Number(event.data.points)||0)),kills=Math.max(0,Number(event.data.kills)||0);if(typeof award==='function')award(points);if(typeof arcadeData!=='undefined'&&typeof arcadeStore!=='undefined'){arcadeData.best=Math.max(Number(arcadeData.best)||0,kills);arcadeStore.write(arcadeData);if(typeof paintStats==='function')paintStats()}}})})();

/* PANZER MARSHAL · official unmodified browser build */
(()=>{const launch=document.getElementById('launchPanzerMarshal'),overlay=document.getElementById('panzerMarshalOverlay'),frame=document.getElementById('panzerMarshalFrame'),close=document.getElementById('panzerMarshalClose');if(!launch||!overlay||!frame||!close)return;function hide(){overlay.classList.add('hidden');frame.src='about:blank';document.body.classList.remove('steel-game-open')}function show(){overlay.classList.remove('hidden');document.body.classList.add('steel-game-open');if(!frame.src||frame.src==='about:blank')frame.src='https://panzermarshal.com/'}launch.addEventListener('click',show);close.addEventListener('click',hide)})();


/* BOOT + SECTION TRANSITIONS */
(()=>{const bootScreen=document.getElementById('bootScreen');const finishBoot=()=>{document.body.classList.remove('app-booting');if(bootScreen){bootScreen.classList.add('boot-screen-out');window.setTimeout(()=>bootScreen.remove(),420)}};if(document.readyState==='complete')window.setTimeout(finishBoot,120);else window.addEventListener('load',()=>window.setTimeout(finishBoot,120),{once:true});})();


/* NEXT GENERATION · collapsible upgrade center */
(()=>{
 const groups=[...document.querySelectorAll('[data-bc-accordion]')];
 groups.forEach(group=>group.addEventListener('toggle',()=>{
  if(!group.open)return;
  groups.forEach(other=>{if(other!==group)other.open=false});
 }));
 const openTree=document.getElementById('upgradeOpenTree');
 if(openTree)openTree.addEventListener('click',()=>{
  const toggle=document.getElementById('treeWorkshopToggle');
  const panel=document.getElementById('treeWorkshop');
  if(toggle&&panel&&panel.classList.contains('hidden'))toggle.click();
  if(panel)panel.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'center'});
 });
 const openProfile=document.getElementById('upgradeOpenProfile');
 if(openProfile)openProfile.addEventListener('click',()=>{
  const tab=document.querySelector('.tabs .tab[data-tab="profile"]');
  if(tab)tab.click();
 });
})();


/* WINTER ROOM · tree rotation, zoom and lighting scenes */
(()=>{
 const tree=document.getElementById('tree'),stage=tree?.closest('.tree-stage'),hero=document.querySelector('.hero');
 if(!tree||!stage||!hero)return;
 const $=id=>document.getElementById(id);
 const key='bc_tree_view_v1';
 const scenes={warm:'ТЁПЛЫЙ ВЕЧЕР',aurora:'СЕВЕРНОЕ СИЯНИЕ',night:'ПОЛЯРНАЯ НОЧЬ'};
 let state={turn:0,zoom:100,scene:'warm',auto:false};
 try{state={...state,...JSON.parse(localStorage.getItem(key)||'{}')}}catch(e){}
 let drag=null,autoTimer=null;
 const save=()=>{try{localStorage.setItem(key,JSON.stringify(state))}catch(e){}};
 function paint(){
  tree.style.setProperty('--tree-turn',state.turn+'deg');
  tree.style.setProperty('--tree-zoom',state.zoom/100);
  hero.classList.remove('tree-scene-warm','tree-scene-aurora','tree-scene-night');
  hero.classList.add('tree-scene-'+state.scene);
  $('treeZoom').value=String(state.zoom);
  $('treeSceneLabel').textContent=scenes[state.scene];
  document.querySelectorAll('[data-tree-scene]').forEach(b=>b.classList.toggle('active',b.dataset.treeScene===state.scene));
  $('treeAutoRotate').setAttribute('aria-pressed',String(state.auto));
  $('treeAutoRotate').textContent='АВТОПОВОРОТ: '+(state.auto?'ВКЛ':'ВЫКЛ');
 }
 function rotate(delta){state.turn=Math.max(-28,Math.min(28,state.turn+delta));paint();save()}
 $('treeRotateLeft').addEventListener('click',()=>rotate(-8));
 $('treeRotateRight').addEventListener('click',()=>rotate(8));
 $('treeZoom').addEventListener('input',e=>{state.zoom=Number(e.target.value);paint();save()});
 $('treeResetView').addEventListener('click',()=>{state.turn=0;state.zoom=100;state.scene='warm';state.auto=false;stopAuto();paint();save()});
 document.querySelectorAll('[data-tree-scene]').forEach(b=>b.addEventListener('click',()=>{state.scene=b.dataset.treeScene;paint();save()}));
 function stopAuto(){if(autoTimer)clearInterval(autoTimer);autoTimer=null}
 function startAuto(){stopAuto();autoTimer=setInterval(()=>{state.turn=state.turn>=24?-24:state.turn+1;tree.style.setProperty('--tree-turn',state.turn+'deg')},90)}
 $('treeAutoRotate').addEventListener('click',()=>{state.auto=!state.auto;if(state.auto)startAuto();else stopAuto();paint();save()});
 stage.addEventListener('pointerdown',e=>{if(stage.classList.contains('tree-stage-3d'))return;drag={x:e.clientX,turn:state.turn};stage.classList.add('dragging');try{stage.setPointerCapture(e.pointerId)}catch(_){}});
 stage.addEventListener('pointermove',e=>{if(stage.classList.contains('tree-stage-3d')||!drag)return;const delta=(e.clientX-drag.x)*.16;state.turn=Math.max(-28,Math.min(28,drag.turn+delta));tree.style.setProperty('--tree-turn',state.turn+'deg')});
 const finish=()=>{if(!drag)return;drag=null;stage.classList.remove('dragging');save()};
 stage.addEventListener('pointerup',finish);stage.addEventListener('pointercancel',finish);stage.addEventListener('lostpointercapture',finish);
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&state.auto){stopAuto()}else if(!document.hidden&&state.auto)startAuto()});
 paint();if(state.auto)startAuto();
})();

/* BLOOD CASINO UPDATE 5 · release sync */

/* BLOODCHAOS UPDATE 5 · final 3D tree renderer build sync */
