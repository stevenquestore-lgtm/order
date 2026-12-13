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
}
function select(m){preset(m);const detail='Выбран '+(m==='ALL'?'режим «БАН ВСЕХ»':'кластер RU '+m.slice(1))+'.';
 if(active)applyCurrentFilter(detail+' Обновляем активный фильтр…');
 else document.getElementById('statusText').textContent=detail+' Можно изменить серверы отдельно и включить фильтр.';
}
document.querySelectorAll('.mode').forEach(b=>b.addEventListener('click',()=>select(b.dataset.mode)));
list.addEventListener('click',event=>{const button=event.target.closest('.cluster-toggle');if(!button)return;event.preventDefault();event.stopPropagation();toggleCluster(Number(button.dataset.cluster))});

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
document.getElementById('tree').addEventListener('click',()=>{const stats=(()=>{try{return JSON.parse(localStorage.getItem('bc_arcade')||'{}')}catch(e){return{}}})();const xp=Number(stats.xp)||0;const next=treeLooks[(treeLookIndex+1)%treeLooks.length];if(xp>=next.unlock)applyTreeLook(next.id);});
applyTreeLook(treeLookSaved,false);
window.setFilterStatus=(s,detail='')=>{active=s==='starting'||s==='active';const box=document.querySelector('.status');box.classList.toggle('on',active);document.getElementById('statusTitle').textContent=s==='starting'?'VPN-ФИЛЬТР ЗАПУСКАЕТСЯ':s==='active'?'VPN-ФИЛЬТР АКТИВЕН':s==='denied'?'НУЖНО РАЗРЕШЕНИЕ VPN':s==='error'?'ОШИБКА VPN-ФИЛЬТРА':'VPN-ФИЛЬТР ОСТАНОВЛЕН';document.getElementById('statusText').textContent=detail||(s==='active'?'Туннель создан. Заблокированные IP-адреса направляются в фильтр.':s==='starting'?'Android создаёт локальный VPN-туннель…':s==='denied'?'Разреши создание VPN-подключения в системном окне':s==='error'?'Не удалось запустить фильтр. Проверь интернет или DNS.':'Выбери кластер и нажми «ВКЛЮЧИТЬ ФИЛЬТР»');document.getElementById('start').disabled=s==='starting'||s==='active';document.getElementById('stop').disabled=s==='stopped'||s==='error'||s==='denied';render()};
function tick(){const d=new Date();document.getElementById('clock').textContent=d.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});const end=new Date('2027-01-01T00:00:00');const days=Math.max(0,Math.ceil((end-d)/86400000));document.getElementById('days').textContent=days+' ДНЕЙ'}tick();setInterval(tick,1000);render();
const canvas=document.getElementById('snow'),ctx=canvas.getContext('2d');let flakes=[];function resize(){canvas.width=innerWidth*devicePixelRatio;canvas.height=innerHeight*devicePixelRatio;ctx.setTransform(devicePixelRatio,0,0,devicePixelRatio,0,0);flakes=Array.from({length:Math.min(90,Math.floor(innerWidth/4))},()=>({x:Math.random()*innerWidth,y:Math.random()*innerHeight,r:Math.random()*2+.5,v:Math.random()*1.1+.3,w:Math.random()*1.2-.6}))}function snow(){ctx.clearRect(0,0,innerWidth,innerHeight);ctx.fillStyle='#d9ecffbb';for(const f of flakes){ctx.beginPath();ctx.arc(f.x,f.y,f.r,0,Math.PI*2);ctx.fill();f.y+=f.v;f.x+=f.w;if(f.y>innerHeight+4){f.y=-4;f.x=Math.random()*innerWidth}if(f.x<0||f.x>innerWidth)f.w*=-1}requestAnimationFrame(snow)}addEventListener('resize',resize);resize();snow();

/* BLOODCHAOS MUSIC STUDIO — 12 original procedural compositions */
const musicTracks=[
 {name:'Снег над городом',mood:'ЗИМНИЙ ЭМБИЕНТ',genre:'PIANO',bpm:72,root:60,chords:[[0,4,7,11],[9,0,4,7],[5,9,0,4],[7,11,2,5]],melody:[7,4,2,4,7,11,9,7,4,2,0,2,4,7,9,7],icon:'❄'},
 {name:'Тихий свет',mood:'ДУШЕВНОЕ ПИАНИНО',genre:'SOFT PIANO',bpm:66,root:57,chords:[[0,3,7,10],[8,0,3,7],[5,8,0,3],[10,2,5,8]],melody:[12,10,8,7,8,10,12,15,12,10,8,5,7,8,10,8],icon:'☾'},
 {name:'После дождя',mood:'СВЕТЛАЯ МЕЛАНХОЛИЯ',genre:'CINEMATIC',bpm:78,root:62,chords:[[0,4,7,9],[7,11,2,5],[9,0,4,7],[5,9,0,4]],melody:[7,9,12,11,9,7,4,7,9,12,14,12,11,9,7,4],icon:'🌧'},
 {name:'Дорога домой',mood:'ТЁПЛАЯ НОСТАЛЬГИЯ',genre:'PIANO & STRINGS',bpm:74,root:55,chords:[[0,4,7,11],[5,9,0,4],[2,5,9,0],[7,11,2,5]],melody:[7,11,12,14,12,11,7,4,7,11,14,16,14,12,11,7],icon:'🏠'},
 {name:'Северное сияние',mood:'АТМОСФЕРНЫЙ КОСМОС',genre:'AMBIENT',bpm:68,root:60,chords:[[0,5,9,12],[7,11,2,5],[9,0,4,7],[5,9,0,4]],melody:[12,16,19,16,14,12,9,12,16,19,21,19,16,14,12,9],icon:'🌌'},
 {name:'Одинокий вокзал',mood:'НОЧНАЯ МЕЛАНХОЛИЯ',genre:'DARK PIANO',bpm:64,root:57,chords:[[0,3,7,10],[5,8,0,3],[10,2,5,8],[8,0,3,7]],melody:[12,10,8,5,8,10,12,15,14,12,10,8,5,8,10,8],icon:'🚉'},
 {name:'Первый снег',mood:'НЕЖНАЯ ЗИМА',genre:'MUSIC BOX',bpm:82,root:65,chords:[[0,4,7,11],[9,0,4,7],[5,9,0,4],[7,11,2,5]],melody:[12,16,19,16,14,16,19,21,19,16,14,12,11,12,14,16],icon:'❅'},
 {name:'Между звёзд',mood:'МЕДИТАТИВНЫЙ',genre:'DREAM AMBIENT',bpm:70,root:53,chords:[[0,5,9,12],[3,7,10,14],[8,0,3,7],[5,9,0,4]],melody:[12,14,17,19,17,14,12,9,12,14,17,21,19,17,14,12],icon:'✦'},
 {name:'Старые письма',mood:'СВЕТЛАЯ ГРУСТЬ',genre:'NOSTALGIC PIANO',bpm:69,root:60,chords:[[0,3,7,10],[8,0,3,7],[5,8,0,3],[7,11,2,5]],melody:[7,10,12,10,8,7,5,7,10,12,15,14,12,10,8,7],icon:'✉'},
 {name:'Тёплый вечер',mood:'СПОКОЙНЫЙ ВЕЧЕР',genre:'LOFI KEYS',bpm:84,root:62,chords:[[0,4,7,11],[5,9,0,4],[2,5,9,0],[7,11,2,5]],melody:[7,9,11,14,11,9,7,4,7,9,12,14,12,11,9,7],icon:'🌆'},
 {name:'Последний поезд',mood:'КИНОШНАЯ ТЕМА',genre:'CINEMATIC PIANO',bpm:76,root:55,chords:[[0,3,7,10],[10,2,5,8],[8,0,3,7],[5,8,0,3]],melody:[12,10,7,5,7,10,12,15,17,15,12,10,7,10,12,10],icon:'🚆'},
 {name:'Новый рассвет',mood:'НАДЕЖДА И СПОКОЙСТВИЕ',genre:'PIANO & PAD',bpm:80,root:60,chords:[[0,4,7,11],[5,9,0,4],[9,0,4,7],[7,11,2,5]],melody:[7,11,14,16,14,11,9,7,11,14,16,19,16,14,11,7],icon:'🌅'}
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
 filter.type='lowpass';filter.frequency.setValueAtTime(wave==='triangle'?1900:3200,when);filter.Q.value=.55;
 gain.gain.setValueAtTime(.0001,when);gain.gain.exponentialRampToValueAtTime(Math.max(.00015,volume),when+attack);
 gain.gain.setTargetAtTime(.0001,when+Math.max(attack+.02,duration-release),Math.max(.035,release/3));
 osc.connect(filter);filter.connect(gain);gain.connect(musicTrackGain||musicMaster);osc.start(when);osc.stop(when+duration+.08);
}
function musicChord(notes,when){
 notes.forEach((n,i)=>musicVoice(musicTracks[musicIndex].root+n,2.7,.012,'sine',when+i*.018,.55,.55));
}
function musicTick(){
 if(!musicCtx||!musicOn)return;
 const track=musicTracks[musicIndex],beat=60/track.bpm,when=musicCtx.currentTime+.035,step=musicStep%32,bar=Math.floor(step/8)%4,chord=track.chords[bar];
 const ambient=/AMBIENT|DREAM/.test(track.genre),dark=/DARK|CINEMATIC/.test(track.genre),bright=/MUSIC BOX|LOFI/.test(track.genre);
 if(step%8===0){musicChord(chord,when);musicVoice(track.root-12+chord[0],ambient?2.1:1.15,ambient?.025:.045,ambient?'sine':'triangle',when,.08,.32)}
 if(step%8===(bright?3:4))musicVoice(track.root-12+chord[2],.68,.022,ambient?'sine':'triangle',when,.04,.22);
 if(step%2===0){
  const degree=track.melody[(step/2)%track.melody.length],octave=(step%8===6?(bright?12:0):0),wave=ambient?'sine':dark?'sine':bright?'sine':'triangle';
  musicVoice(track.root+degree+octave,ambient?1.05:.68,ambient?.038:bright?.047:.055,wave,when,.018,ambient?.42:.22);
  if(step%8===(dark?4:2))musicVoice(track.root+degree+(bright?19:12),.42,ambient?.009:.014,'sine',when+.035,.025,.18);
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
 button.textContent=musicOn?'Ⅱ ПАУЗА':'▶ СЛУШАТЬ';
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
 try{
  if(!musicCtx){musicCtx=new(window.AudioContext||window.webkitAudioContext)();musicMaster=musicCtx.createGain();musicMaster.gain.value=Math.max(0,Math.min(1,Number(document.getElementById('musicVolume').value)/100));musicMaster.connect(musicCtx.destination)}
  if(musicCtx.state==='suspended')await musicCtx.resume();
  const now=musicCtx.currentTime;
  if(musicTrackGain){musicTrackGain.gain.cancelScheduledValues(now);musicTrackGain.gain.setTargetAtTime(.0001,now,.035)}
  musicTrackGain=musicCtx.createGain();musicTrackGain.gain.setValueAtTime(.0001,now);musicTrackGain.gain.linearRampToValueAtTime(1,now+.22);musicTrackGain.connect(musicMaster);
  musicOn=true;if(reset)musicStep=0;clearTimeout(musicTimer);musicUpdateUI();
  document.getElementById('musicStatus').textContent='Сейчас играет · '+musicTracks[musicIndex].name;
  musicTick();
 }catch(error){document.getElementById('musicStatus').textContent='Не удалось запустить звук в этом браузере';}
}
function musicChoose(next,autoplay=musicOn){
 musicIndex=(next+musicTracks.length)%musicTracks.length;musicStep=0;musicSave();musicUpdateUI();
 if(autoplay)startMusic(true);else document.getElementById('musicStatus').textContent='Выбрано · '+musicTracks[musicIndex].name+' · нажми ▶';
}
function musicNext(){
 let n=musicIndex;
 if(musicShuffle&&musicTracks.length>1){while(n===musicIndex)n=Math.floor(Math.random()*musicTracks.length)}
 else n=(musicIndex+1)%musicTracks.length;
 musicChoose(n,true);
}
function musicPrevious(){musicChoose(musicIndex===0?musicTracks.length-1:musicIndex-1,true)}
const musicSelect=document.getElementById('musicPlaylist');
musicTracks.forEach((t,i)=>{const option=document.createElement('option');option.value=String(i);option.textContent=String(i+1).padStart(2,'0')+' · '+t.name+' — '+t.mood;musicSelect.appendChild(option)});
musicSelect.addEventListener('change',()=>musicChoose(Number(musicSelect.value),musicOn));
document.getElementById('music').addEventListener('click',()=>musicOn?stopMusic():startMusic(true));
document.getElementById('musicNext').addEventListener('click',musicNext);
document.getElementById('musicPrev').addEventListener('click',musicPrevious);
document.getElementById('musicShuffle').addEventListener('click',()=>{musicShuffle=!musicShuffle;musicSave();musicUpdateUI()});
document.getElementById('musicVolume').addEventListener('input',e=>{const value=Number(e.target.value)/100;if(musicMaster)musicMaster.gain.setTargetAtTime(value,musicCtx.currentTime,.04);musicSave()});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&musicOn&&musicCtx)musicCtx.suspend();else if(!document.hidden&&musicOn&&musicCtx)musicCtx.resume()});
document.getElementById('musicVolume').value=String(Math.max(0,Math.min(100,Number(musicSaved.volume??58))));
musicUpdateUI();
const tabButtons=document.querySelectorAll('.tab');
tabButtons.forEach(btn=>btn.addEventListener('click',()=>{tabButtons.forEach(b=>b.classList.toggle('active',b===btn));document.querySelectorAll('.store').forEach(s=>s.classList.toggle('hidden',s.id!==btn.dataset.tab));}));
function openExternal(url){if(window.BloodChaos&&BloodChaos.openUrl){BloodChaos.openUrl(url)}else{window.open(url,'_blank')}}
document.querySelectorAll('[data-telegram]').forEach(btn=>btn.addEventListener('click',()=>{const topic=btn.getAttribute('data-telegram');openExternal('https://t.me/spsno?text='+encodeURIComponent('Здравствуйте! Интересует: '+topic+'. Подскажите состав, наличие и условия.'));}));
document.querySelectorAll('[data-shop]').forEach(btn=>btn.addEventListener('click',()=>openExternal('https://lesta.ru/shop/')));

document.querySelectorAll('a.telegram-bar,.event a,.offer-cta,.telegram-service-link').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();openExternal(a.href)}));

/* BLOODCHAOS ARCADE — offline mini-games */
const arcadeStore={read(){try{return JSON.parse(localStorage.getItem('bc_arcade')||'{"xp":0,"best":0,"played":0}')}catch(e){return{xp:0,best:0,played:0}}},write(v){try{localStorage.setItem('bc_arcade',JSON.stringify(v))}catch(e){}}};
let arcadeData=arcadeStore.read(),arcadeTimer=null,arcadeLeft=30,arcadePoints=0,arcadeRunning=false,quizIndex=0,quizPoints=0,quizSet=[];
const dayKey=new Date().toLocaleDateString('en-CA');let dailyData={date:dayKey,done:false};try{dailyData=JSON.parse(localStorage.getItem('bc_daily')||'null')||dailyData}catch(e){}if(dailyData.date!==dayKey)dailyData={date:dayKey,done:false};function paintDaily(){document.getElementById('dailyStatus').textContent=dailyData.done?'✓ ВЫПОЛНЕНО · +25 XP ПОЛУЧЕНО':'НАГРАДА ЖДЁТ ТЕБЯ'}paintDaily();
function paintStats(){document.getElementById('playerLevel').textContent=1+Math.floor(arcadeData.xp/100);document.getElementById('playerXp').textContent=arcadeData.xp+' XP';document.getElementById('playerBest').textContent=arcadeData.best}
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

/* STEEL ARENA — playable top-down tank combat */
(()=>{const canvas=document.getElementById('tankArena');if(!canvas)return;const c=canvas.getContext('2d'),W=720,H=440;let running=false,last=0,raf=0,keys={},player,enemies=[],shots=[],fx=[],wave=1,kills=0,spawn=0,fireHeld=false,aimPoint=null,aimUntil=0;
const maps={yard:[{x:145,y:92,w:90,h:24},{x:475,y:82,w:92,h:25},{x:310,y:190,w:100,h:30},{x:110,y:315,w:100,h:24},{x:505,y:315,w:90,h:24},{x:42,y:190,w:38,h:75},{x:640,y:190,w:38,h:75}],ruins:[{x:85,y:85,w:125,h:24},{x:275,y:70,w:35,h:105},{x:445,y:105,w:170,h:24},{x:160,y:235,w:155,h:26},{x:405,y:230,w:35,h:110},{x:570,y:310,w:90,h:24},{x:55,y:350,w:85,h:24}],depot:[{x:100,y:80,w:210,h:24},{x:410,y:80,w:210,h:24},{x:100,y:335,w:210,h:24},{x:410,y:335,w:210,h:24},{x:235,y:155,w:45,h:125},{x:440,y:155,w:45,h:125}]};let activeMap='yard',walls=maps.yard,arenaMode='survival',selectedShell='ap',captureProgress=0,bossWaveSpawned=false;const garage=(()=>{try{return Object.assign({credits:100,engine:0,armor:0,cannon:0},JSON.parse(localStorage.getItem('bc_garage')||'{}'))}catch{return{credits:100,engine:0,armor:0,cannon:0}}})();const saveGarage=()=>{try{localStorage.setItem('bc_garage',JSON.stringify(garage))}catch{}};function paintGarage(){const ids={engine:'garageEngineLevel',armor:'garageArmorLevel',cannon:'garageCannonLevel'};Object.keys(ids).forEach(k=>{const el=document.getElementById(ids[k]);if(el)el.textContent='УР. '+garage[k]+' / 3'});const credits=document.getElementById('garageCredits');if(credits)credits.textContent=garage.credits;document.querySelectorAll('[data-upgrade]').forEach(b=>{const k=b.dataset.upgrade,level=garage[k],cost=100+level*80;b.textContent=level>=3?'МАКС.':cost+' CR';b.disabled=level>=3||garage.credits<cost})}function buyUpgrade(k){if(!['engine','armor','cannon'].includes(k)||garage[k]>=3)return;const cost=100+garage[k]*80;if(garage.credits<cost){const s=document.getElementById('garageStatus');if(s)s.textContent='Недостаточно кредитов. Заработай их в бою.';return}garage.credits-=cost;garage[k]++;saveGarage();paintGarage();reset();const s=document.getElementById('garageStatus');if(s)s.textContent='Модернизация установлена. Параметры применены к следующему бою.'}document.querySelectorAll('[data-upgrade]').forEach(b=>b.addEventListener('click',()=>buyUpgrade(b.dataset.upgrade)));document.querySelectorAll('[data-arena-mode]').forEach(b=>b.addEventListener('click',()=>{if(running)return;arenaMode=b.dataset.arenaMode;document.querySelectorAll('[data-arena-mode]').forEach(x=>x.classList.toggle('active',x===b));const s=document.getElementById('garageStatus');if(s)s.textContent=arenaMode==='capture'?'Захват: удерживай центральную зону, не пуская туда врагов.':'Выживание: отбивай волны и побеждай босса каждой пятой волны.';reset()}));document.querySelectorAll('[data-shell]').forEach(b=>b.addEventListener('click',()=>{if(running)return;selectedShell=b.dataset.shell;document.querySelectorAll('[data-shell]').forEach(x=>x.classList.toggle('active',x===b));const info=document.getElementById('shellInfo');if(info)info.textContent=selectedShell==='ap'?'AP: высокий урон по одной цели.':'HE: взрывной урон по области, ниже урон прямого попадания.'}));paintGarage();const tankClasses={medium:{name:'СРЕДНИЙ',hp:100,speed:2.45,reload:430,damage:28,color:'#d0a74e',armor:'сбалансированная'},scout:{name:'РАЗВЕДЧИК',hp:75,speed:3.25,reload:330,damage:20,color:'#65b99a',armor:'лёгкая'},heavy:{name:'ТЯЖЁЛЫЙ',hp:145,speed:1.75,reload:650,damage:43,color:'#b6a16b',armor:'усиленная'}};let selectedTank='medium';const tankStats=()=>tankClasses[selectedTank];function paintTankClass(){const t=tankStats();document.querySelectorAll('[data-tank-class]').forEach(b=>b.classList.toggle('active',b.dataset.tankClass===selectedTank));const info=document.getElementById('tankClassStats');if(info)info.textContent=t.name+' · скорость '+t.speed.toFixed(2)+' · перезарядка '+t.reload+' мс · урон '+t.damage+' · броня '+t.armor;}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),hit=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
function reset(){const base=tankStats(),stats={...base,hp:base.hp+garage.armor*15,speed:base.speed+garage.engine*.18,damage:base.damage+garage.cannon*5};player={x:340,y:340,a:-Math.PI/2,turretA:-Math.PI/2,hp:stats.hp,maxHp:stats.hp,stats,cd:0,flash:0};enemies=[];shots=[];fx=[];wave=1;kills=0;spawn=0;captureProgress=0;bossWaveSpawned=false;aimPoint=null;aimUntil=0;updateHud();draw()}
function updateHud(){document.getElementById('arenaHp').textContent=Math.max(0,Math.ceil(player.hp))+' / '+player.maxHp+' HP';document.getElementById('arenaWave').textContent=wave;document.getElementById('arenaKills').textContent=kills;const cp=document.getElementById('captureProgress');if(cp)cp.textContent=Math.floor(captureProgress)+'%'}
function tank(x,y,a,color,scale=1,turretA=a){c.save();c.translate(x,y);c.rotate(a);c.scale(scale,scale);c.shadowColor='#0009';c.shadowBlur=7;c.shadowOffsetY=3;c.fillStyle='#11191b';c.fillRect(-19,-15,38,30);c.shadowBlur=0;c.shadowOffsetY=0;c.fillStyle='#34423d';for(let yy=-12;yy<=8;yy+=20){c.fillRect(-17,yy,34,4);c.fillStyle='#8c9a8b';for(let xx=-13;xx<=12;xx+=7){c.beginPath();c.arc(xx,yy+2,1.3,0,Math.PI*2);c.fill()}c.fillStyle='#34423d'}c.fillStyle=color;c.beginPath();c.moveTo(-13,-10);c.lineTo(10,-10);c.lineTo(15,-5);c.lineTo(15,7);c.lineTo(10,11);c.lineTo(-13,11);c.closePath();c.fill();c.strokeStyle='#d7dfc5';c.globalAlpha=.35;c.stroke();c.globalAlpha=1;c.fillStyle='#1d2927';c.fillRect(-6,-7,12,14);c.fillStyle='#81918a';c.fillRect(-3,-6,6,12);c.restore();c.save();c.translate(x,y);c.rotate(turretA);c.scale(scale,scale);c.fillStyle='#172321';c.fillRect(-3,-23,6,25);c.fillStyle='#697c70';c.fillRect(-2,-27,4,11);c.fillStyle=color;c.beginPath();c.arc(0,0,9,0,Math.PI*2);c.fill();c.strokeStyle='#d8e0ca';c.globalAlpha=.4;c.stroke();c.globalAlpha=1;c.fillStyle='#aab8a6';c.fillRect(-2,-3,4,6);c.restore()}
function draw(){c.clearRect(0,0,W,H);c.fillStyle='#25342e';c.fillRect(0,0,W,H);if(arenaMode==='capture'){c.save();c.globalAlpha=.2;c.fillStyle='#65c59c';c.beginPath();c.arc(W/2,H/2,58,0,Math.PI*2);c.fill();c.globalAlpha=.8;c.strokeStyle='#8bd7ae';c.lineWidth=2;c.beginPath();c.arc(W/2,H/2,58,0,Math.PI*2);c.stroke();c.restore()}c.strokeStyle='#34483b';c.lineWidth=1;for(let x=0;x<W;x+=36){c.beginPath();c.moveTo(x,0);c.lineTo(x,H);c.stroke()}for(let y=0;y<H;y+=36){c.beginPath();c.moveTo(0,y);c.lineTo(W,y);c.stroke()}for(const w of walls){c.fillStyle='#59645a';c.fillRect(w.x,w.y,w.w,w.h);c.fillStyle='#849080';c.fillRect(w.x,w.y,w.w,5);c.fillStyle='#313d37';c.fillRect(w.x,w.y+w.h-5,w.w,5)}for(const s of shots){c.fillStyle=s.enemy?'#ff745e':'#ffe49b';c.beginPath();c.arc(s.x,s.y,4,0,Math.PI*2);c.fill();c.shadowColor=c.fillStyle;c.shadowBlur=9;c.fill();c.shadowBlur=0}for(const e of enemies){tank(e.x,e.y,e.a,e.color||'#9c4140',e.scale||.9,e.turretA??e.a);c.fillStyle='#241b1d';const bw=e.boss?62:34;c.fillRect(e.x-bw/2,e.y-(e.boss?35:23),bw, e.boss?7:4);c.fillStyle=e.boss?'#ff7658':'#e25c50';c.fillRect(e.x-bw/2,e.y-(e.boss?35:23),bw*Math.max(0,e.hp/(e.maxHp||55)),e.boss?7:4);if(e.boss){c.fillStyle='#ffd2bd';c.font='10px sans-serif';c.textAlign='center';c.fillText('ELITE · PHASE '+e.phase,e.x,e.y-42);c.textAlign='left'}}tank(player.x,player.y,player.a,tankStats().color,1,player.turretA);for(const f of fx){c.globalAlpha=f.life;c.fillStyle=f.color;c.beginPath();c.arc(f.x,f.y,f.r,0,7);c.fill();c.globalAlpha=1}c.fillStyle='#e5e8d8';c.font='12px sans-serif';c.fillText('BLOODCHAOS · '+({yard:'TRAINING YARD',ruins:'RUIN SECTOR',depot:'DEPOT 09'}[activeMap]||'TRAINING GROUNDS'),14,22)}
function blocked(x,y){const box={x:x-13,y:y-13,w:26,h:26};return x<18||x>W-18||y<18||y>H-18||walls.some(w=>hit(box,w))}
function moveTank(t,dx,dy){const nx=t.x+dx,ny=t.y+dy;if(!blocked(nx,t.y))t.x=nx;if(!blocked(t.x,ny))t.y=ny}
function clearShot(x1,y1,x2,y2){const steps=Math.ceil(Math.hypot(x2-x1,y2-y1)/8);for(let i=1;i<steps;i++){const x=x1+(x2-x1)*i/steps,y=y1+(y2-y1)*i/steps;if(walls.some(w=>x>=w.x&&x<=w.x+w.w&&y>=w.y&&y<=w.y+w.h))return false}return true}
function steerEnemy(e,angle,speed,k){const candidates=[angle,angle+0.55,angle-0.55,angle+1.05,angle-1.05,angle+Math.PI/2,angle-Math.PI/2];let best=null,bestScore=Infinity;for(const a of candidates){const x=e.x+Math.cos(a)*speed*k,y=e.y+Math.sin(a)*speed*k;if(blocked(x,y))continue;const score=Math.hypot(player.x-x,player.y-y)+Math.abs(Math.atan2(Math.sin(a-angle),Math.cos(a-angle)))*17;if(score<bestScore){bestScore=score;best=a}}if(best!==null){e.a=best;moveTank(e,Math.cos(best)*speed*k,Math.sin(best)*speed*k)}}
function shoot(t,enemy){const angle=t.turretA??t.a,speed=enemy?3.0+wave*.12:5.5;shots.push({x:t.x+Math.cos(angle)*29,y:t.y+Math.sin(angle)*29,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,enemy,damage:enemy?(t.damage||13):(t.stats?.damage||28)*(selectedShell==='he'?.72:1),shell:enemy?'ap':selectedShell,life:90})}
function spawnEnemy(){const edges=[[30,30],[W-30,30],[30,H-30],[W-30,H-30],[W/2,30]];let p=edges[Math.floor(Math.random()*edges.length)];let type;if(wave%5===0&&!bossWaveSpawned){bossWaveSpawned=true;type={name:'ЭЛИТНЫЙ БОСС',hp:420+wave*35,speed:.42,color:'#b84d39',scale:1.48,damage:27,boss:true}}else type=[{name:'разведчик',hp:38+wave*6,speed:1.05,color:'#b17b49',scale:.78,damage:9},{name:'штурмовой',hp:58+wave*8,speed:.72,color:'#9c4140',scale:.9,damage:13},{name:'тяжёлый',hp:92+wave*12,speed:.48,color:'#786d65',scale:1.08,damage:18}][Math.min(2,Math.floor(Math.random()*Math.min(3,1+wave/2)))];enemies.push({x:p[0],y:p[1],a:0,hp:type.hp,maxHp:type.hp,cd:50+Math.random()*40,speed:type.speed,color:type.color,scale:type.scale,damage:type.damage,type:type.name,boss:!!type.boss,phase:1})}
function boom(x,y,color){for(let i=0;i<12;i++)fx.push({x,y,vx:(Math.random()-.5)*3,vy:(Math.random()-.5)*3,life:1,r:2+Math.random()*3,color})}
function step(dt){if(!running)return;const k=dt/16.67,speed=player.stats.speed*k;let dx=0,dy=0;if(keys.up||keys.ArrowUp||keys.w)dy-=1;if(keys.down||keys.ArrowDown||keys.s)dy+=1;if(keys.left||keys.ArrowLeft||keys.a)dx-=1;if(keys.right||keys.ArrowRight||keys.d)dx+=1;if(dx||dy){const l=Math.hypot(dx,dy);dx/=l;dy/=l;player.a=Math.atan2(dy,dx);moveTank(player,dx*speed,dy*speed)}player.cd=Math.max(0,player.cd-dt);if((keys[' ']||fireHeld)&&player.cd<=0){shoot(player,false);player.cd=player.stats.reload}
let target=null,dist=1e9;for(const e of enemies){let d=Math.hypot(player.x-e.x,player.y-e.y);if(d<dist){dist=d;target=e}e.turretA=Math.atan2(player.y-e.y,player.x-e.x);e.cd-=dt;if(d>105){steerEnemy(e,Math.atan2(player.y-e.y,player.x-e.x),(e.speed||.68)+wave*.025,k)}else if(Math.random()<.035){steerEnemy(e,e.a+(Math.random()-.5)*2,1.15,k)}if(e.cd<=0&&d<390&&clearShot(e.x,e.y,player.x,player.y)){shoot(e,true);e.cd=Math.max(620,1350-wave*60)+Math.random()*450}else if(e.cd<=0)e.cd=180;}
if(aimPoint&&performance.now()<aimUntil){player.turretA=Math.atan2(aimPoint.y-player.y,aimPoint.x-player.x)}else if(target){player.turretA=Math.atan2(target.y-player.y,target.x-player.x)}
for(const s of shots){s.x+=s.vx*k;s.y+=s.vy*k;s.life-=k;if(s.x<0||s.x>W||s.y<0||s.y>H||walls.some(w=>hit({x:s.x-2,y:s.y-2,w:4,h:4},w)))s.life=0;if(s.enemy){if(Math.hypot(s.x-player.x,s.y-player.y)<16){player.hp-=s.damage||13+Math.floor(wave/2)*2;s.life=0;boom(player.x,player.y,'#ff765f');updateHud()}}else{for(const e of enemies){if(Math.hypot(s.x-e.x,s.y-e.y)<(e.boss?27:16)){const hitDamage=s.damage||player.stats.damage;e.hp-=hitDamage;s.life=0;boom(e.x,e.y,s.shell==='he'?'#ff9b55':'#ffd18b');if(s.shell==='he'){for(const other of enemies){if(other!==e&&Math.hypot(other.x-e.x,other.y-e.y)<58){other.hp-=hitDamage*.42;if(other.hp<=0&&!other.dead){other.dead=true;kills++;if(other.boss){garage.credits+=180;saveGarage();paintGarage()}}}}}if(e.boss&&e.hp<e.maxHp*.5&&e.phase===1){e.phase=2;e.speed*=1.55;e.damage+=10;e.color='#ed6845';boom(e.x,e.y,'#ff633f')}if(e.hp<=0){e.dead=true;kills++;if(e.boss){garage.credits+=180;saveGarage();paintGarage()}updateHud()}break}}}}
if(arenaMode==='capture'){const inside=Math.hypot(player.x-W/2,player.y-H/2)<58,contested=enemies.some(e=>Math.hypot(e.x-W/2,e.y-H/2)<62);if(inside&&!contested){captureProgress=Math.min(100,captureProgress+.22*k);if(captureProgress>=100){captureProgress=0;garage.credits+=80;saveGarage();paintGarage();if(typeof award==='function')award(50);boom(W/2,H/2,'#83e0ad')}}else if(contested)captureProgress=Math.max(0,captureProgress-.12*k);updateHud()}shots=shots.filter(s=>s.life>0);enemies=enemies.filter(e=>!e.dead);for(const f of fx){f.x+=f.vx*k;f.y+=f.vy*k;f.life-=.035*k}fx=fx.filter(f=>f.life>0);spawn-=dt;if(spawn<=0&&enemies.length<Math.min(2+wave,7)){spawn=1900;spawnEnemy()}if(kills>=wave*4){wave++;bossWaveSpawned=false;spawn=500;updateHud()}if(player.hp<=0){running=false;lockMaps(false);garage.credits+=kills*12+wave*20;saveGarage();paintGarage();document.getElementById('arenaOverlay').classList.remove('hidden');document.querySelector('#arenaOverlay b').textContent='ТАНК УНИЧТОЖЕН';document.querySelector('#arenaOverlay span').textContent='Уничтожено: '+kills+' · достигнута волна '+wave;document.getElementById('arenaStart').textContent='ЕЩЁ РАЗ';if(typeof award==='function')award(kills*10+wave*5)}draw()}
function loop(t){if(!running)return;const dt=Math.min(34,t-last||16);last=t;step(dt);if(running)raf=requestAnimationFrame(loop)}
function lockMaps(lock){document.querySelectorAll('[data-arena-map],[data-arena-mode],[data-shell],[data-tank-class],[data-upgrade]').forEach(b=>b.disabled=lock)}
function start(){cancelAnimationFrame(raf);reset();running=true;lockMaps(true);document.getElementById('arenaOverlay').classList.add('hidden');last=performance.now();raf=requestAnimationFrame(loop)}
document.getElementById('arenaStart').addEventListener('click',start);document.querySelectorAll('[data-tank-class]').forEach(b=>b.addEventListener('click',()=>{if(running)return;selectedTank=b.dataset.tankClass;paintTankClass();reset()}));paintTankClass();document.querySelectorAll('[data-arena-map]').forEach(b=>b.addEventListener('click',()=>{if(running)return;activeMap=b.dataset.arenaMap;walls=maps[activeMap];document.querySelectorAll('[data-arena-map]').forEach(x=>x.classList.toggle('active',x===b));reset()}));canvas.addEventListener('pointermove',e=>{const r=canvas.getBoundingClientRect();aimPoint={x:(e.clientX-r.left)*W/r.width,y:(e.clientY-r.top)*H/r.height};aimUntil=performance.now()+4500});canvas.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&e.button===0){const r=canvas.getBoundingClientRect();aimPoint={x:(e.clientX-r.left)*W/r.width,y:(e.clientY-r.top)*H/r.height};aimUntil=performance.now()+4500;fireHeld=true;canvas.setPointerCapture(e.pointerId)}});['pointerup','pointercancel','lostpointercapture'].forEach(n=>canvas.addEventListener(n,()=>{fireHeld=false}));
window.addEventListener('keydown',e=>{if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key))e.preventDefault();keys[e.key]=true});window.addEventListener('keyup',e=>keys[e.key]=false);
document.querySelectorAll('[data-drive]').forEach(b=>{const k=b.dataset.drive;b.addEventListener('pointerdown',e=>{e.preventDefault();keys[k]=true;b.setPointerCapture(e.pointerId)});['pointerup','pointercancel','lostpointercapture'].forEach(n=>b.addEventListener(n,()=>keys[k]=false))});
const fire=document.getElementById('arenaFire');fire.addEventListener('pointerdown',e=>{e.preventDefault();fireHeld=true;fire.setPointerCapture(e.pointerId)});['pointerup','pointercancel','lostpointercapture'].forEach(n=>fire.addEventListener(n,()=>fireHeld=false));
reset();})();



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
 const rankFor=level=>level>=20?'ЛЕГЕНДА':level>=10?'ЭЛИТНЫЙ КОМАНДИР':level>=5?'ВЕТЕРАН':level>=2?'БОЕЦ':'НОВОБРАНЕЦ';
 function paintProfile(){
  const s=readStats(),xp=Math.max(0,Number(s.xp)||0),level=1+Math.floor(xp/100),into=xp%100;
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
 }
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
  {id:'crown',name:'КОРОНА ПОЛЯРНОЙ НОЧИ',kind:'crown',xp:2200,icon:'♛',rarity:'МИФИЧЕСКИЙ'}
 ];
 const $=id=>document.getElementById(id);
 const readStats=()=>{try{return JSON.parse(localStorage.getItem('bc_arcade')||'{}')}catch(e){return{}}};
 const readSaved=()=>{try{return JSON.parse(localStorage.getItem('bc_tree_garage')||'{}')}catch(e){return{}}};
 let saved=readSaved(),previewId=null,equipped=Array.isArray(saved.equipped)?saved.equipped.filter(id=>['ruby','gold','ice','bell','candy','snow','sapphire','halo','comet','crown'].includes(id)).slice(0,5):[];
 const unlocked=item=>{const s=readStats();return (Number(s.xp)||0)>=(item.xp||0)&&(Number(s.played)||0)>=(item.played||0)&&(Number(s.duelWins)||0)>=(item.wins||0)};
 const save=()=>{saved.equipped=equipped;try{localStorage.setItem('bc_tree_garage',JSON.stringify(saved))}catch(e){}};
 let lastStarXp=Number(saved.starXpSeen)||0;
 const icon=item=>'<i class="wardrobe-emoji '+item.kind+'">'+item.icon+'</i>';
 function render(){
  const stats=readStats(),xp=Number(stats.xp)||0,played=Number(stats.played)||0,wins=Number(stats.duelWins)||0;
  $('treeWardrobe').innerHTML=items.map(item=>{const open=unlocked(item),on=item.topper?open:equipped.includes(item.id),preview=previewId===item.id,need=item.topper?'ОТКРОЕТСЯ НА 15 УРОВНЕ':item.xp?'НУЖНО '+item.xp+' XP':item.played?'НУЖНО '+item.played+' БОЁВ':'НУЖНО '+item.wins+' ПОБЕД';return '<button type="button" class="wardrobe-item rarity-'+(item.rarity||'common').toLowerCase().replace('ё','e')+' '+(on?'equipped':'')+' '+(preview?'previewing':'')+' '+(!open?'locked':'')+'" data-tree-item="'+item.id+'" '+(!open?'disabled':'')+'><span class="wardrobe-icon">'+icon(item)+'</span><b>'+item.name+'</b><small>'+(open?(preview?'ПРЕДПРОСМОТР':on?'УСТАНОВЛЕНО':'ПОСМОТРЕТЬ')+' · '+(item.rarity||'ОБЫЧНЫЙ'):need+' · '+(item.rarity||'ОБЫЧНЫЙ'))+'</small></button>'}).join('');
  $('treeSlots').textContent=equipped.length+' / 5';$('treeUnlockHint').textContent='УРОВЕНЬ '+(1+Math.floor(xp/100))+' · '+xp+' XP';
  const themePicker=$('treeThemePicker');themePicker.innerHTML=treeLooks.map(t=>{const open=xp>=t.unlock,active=tree.classList.contains(t.cls);return '<button type="button" class="tree-theme-chip '+(active?'active':'')+' '+(!open?'locked':'')+'" data-tree-theme="'+t.id+'" '+(!open?'disabled':'')+'><span class="theme-swatch '+t.id+'"></span><b>'+t.name+'</b>'+(open?'':'<small>УР. '+(1+Math.floor(t.unlock/100))+'</small>')+'</button>'}).join('');
  const displayIds=equipped.filter(id=>id!=='redstar');if(previewId&&!displayIds.includes(previewId)&&previewId!=='redstar')displayIds.push(previewId);layer.innerHTML=displayIds.map((id,index)=>{const item=items.find(x=>x.id===id);if(!item)return'';const isPreview=id===previewId&&!equipped.includes(id),position=isPreview&&equipped.length>=5?5:index+1;return '<span class="tree-addon addon-pos-'+position+' '+item.kind+(isPreview?' preview-addon':'')+'"><i>'+item.icon+'</i></span>'}).join('');
  const starUnlocked=xp>=1400;const starEquipped=starUnlocked;
  const redStar=document.getElementById('treeRedStar'),defaultStar=tree.querySelector('.tree-default-star');
  if(starUnlocked){redStar.setAttribute('opacity','1');defaultStar.style.opacity='0';if(lastStarXp<1400){tree.classList.remove('star-unlock-burst');void tree.offsetWidth;tree.classList.add('star-unlock-burst');const toast=$('treeUnlockToast');toast.classList.add('show');setTimeout(()=>toast.classList.remove('show'),3600)}lastStarXp=Math.max(lastStarXp,xp);saved.starXpSeen=lastStarXp;try{localStorage.setItem('bc_tree_garage',JSON.stringify(saved))}catch(e){}}
  else{redStar.setAttribute('opacity','0');defaultStar.style.opacity='1';}
  tree.classList.toggle('tree-decorated',equipped.length>0);
 }
 $('treeWorkshopToggle').addEventListener('click',()=>{$('treeWorkshop').classList.toggle('hidden');$('treeWorkshopToggle').classList.toggle('active');render()});
 $('treeThemePicker').addEventListener('click',event=>{const btn=event.target.closest('[data-tree-theme]');if(!btn||btn.disabled)return;applyTreeLook(btn.dataset.treeTheme);render()});
 $('treeWardrobe').addEventListener('click',event=>{const btn=event.target.closest('[data-tree-item]');if(!btn||btn.disabled)return;previewId=btn.dataset.treeItem;render();const item=items.find(x=>x.id===previewId);$('treePreviewName').textContent=item?item.name:'ПРЕДПРОСМОТР';$('treePreviewPanel').hidden=false;if(previewId==='redstar')$('treeUnlockHint').textContent='Звезда открывается автоматически на 15 уровне.';else $('treeUnlockHint').textContent=equipped.includes(previewId)?'Это украшение уже установлено.':'Посмотри на ёлке и нажми «УСТАНОВИТЬ», если нравится.'});
 $('treePreviewCancel').addEventListener('click',()=>{previewId=null;$('treePreviewPanel').hidden=true;render()});
 $('treePreviewApply').addEventListener('click',()=>{if(!previewId)return;if(previewId==='redstar'){previewId=null;$('treePreviewPanel').hidden=true;render();return;}if(!equipped.includes(previewId))equipped=equipped.length>=5?[...equipped.slice(1),previewId]:[...equipped,previewId];save();const item=items.find(x=>x.id===previewId);previewId=null;$('treePreviewPanel').hidden=true;render();$('treeUnlockHint').textContent=(item?item.name:'Украшение')+' установлено на ёлку.'});
 $('treeClearDecor').addEventListener('click',()=>{equipped=[];previewId=null;$('treePreviewPanel').hidden=true;save();render()});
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
  {xp:100,icon:'❄',name:'НОВОБРАНЕЦ',desc:'Знак первого выхода'},
  {xp:250,icon:'🎯',name:'МЕТКИЙ',desc:'Знак точности'},
  {xp:450,icon:'⚙',name:'МЕХАНИК',desc:'Знак мастерской'},
  {xp:700,icon:'🛡',name:'ЗАЩИТНИК',desc:'Знак стойкости'},
  {xp:1000,icon:'⚔',name:'ДУЭЛЯНТ',desc:'Знак бойца'},
  {xp:1400,icon:'🏅',name:'ВЕТЕРАН',desc:'Знак ветерана'},
  {xp:1850,icon:'👑',name:'ЭЛИТА',desc:'Знак элиты'},
  {xp:2400,icon:'✦',name:'ЛЕГЕНДА',desc:'Главная награда сезона'}
 ];
 const read=()=>{try{return JSON.parse(localStorage.getItem('bc_arcade')||'{}')}catch(e){return{}}};
 const $=id=>document.getElementById(id);
 function paint(){
  const xp=Math.max(0,Number(read().xp)||0),done=rewards.filter(r=>xp>=r.xp).length,next=rewards[done];
  $('seasonPassLevel').textContent=done+' / '+rewards.length;
  const previous=done?rewards[done-1].xp:0,target=next?next.xp:rewards[rewards.length-1].xp;
  const pct=next?Math.max(0,Math.min(100,(xp-previous)/(target-previous)*100)):100;
  $('seasonPassBar').style.width=pct+'%';
  $('seasonPassNext').textContent=next?'До «'+next.name+'» осталось '+Math.max(0,next.xp-xp)+' XP · следующий рубеж '+next.xp+' XP':'Сезон завершён — открыты все награды.';
  $('seasonPassTrack').innerHTML=rewards.map((r,i)=>'<i class="season-step '+(xp>=r.xp?'done':'')+'" title="'+r.name+' · '+r.xp+' XP"></i>').join('');
 }
 window.addEventListener('bc:xp-awarded',paint);
 window.addEventListener('focus',paint);
 document.querySelectorAll('.tab[data-tab="missions"]').forEach(b=>b.addEventListener('click',paint));
 paint();
})();

/* STEEL ARENA · isolated full-screen game page */
(()=>{const launch=document.getElementById('launchSteelArena'),overlay=document.getElementById('steelArenaOverlay'),frame=document.getElementById('steelArenaFrame'),close=document.getElementById('steelArenaClose');if(!launch||!overlay||!frame||!close)return;function hide(){overlay.classList.add('hidden');frame.src='about:blank';document.body.classList.remove('steel-game-open')}function show(){overlay.classList.remove('hidden');document.body.classList.add('steel-game-open');if(!frame.src||frame.src==='about:blank')frame.src='steel-arena.html'}launch.addEventListener('click',show);close.addEventListener('click',hide);window.addEventListener('message',event=>{if(event.source!==frame.contentWindow||!event.data)return;if(event.data.type==='bc-steel-exit')hide();if(event.data.type==='bc-steel-score'){const points=Math.max(0,Math.min(5000,Number(event.data.points)||0)),kills=Math.max(0,Number(event.data.kills)||0);if(typeof award==='function')award(points);if(typeof arcadeData!=='undefined'&&typeof arcadeStore!=='undefined'){arcadeData.best=Math.max(Number(arcadeData.best)||0,kills);arcadeStore.write(arcadeData);if(typeof paintStats==='function')paintStats()}}})})();
