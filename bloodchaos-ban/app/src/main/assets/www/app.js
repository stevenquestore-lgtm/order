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
document.getElementById('tree').addEventListener('click',()=>{document.getElementById('tree').classList.toggle('lit');document.querySelector('.hero').classList.toggle('sparkle')});
window.setFilterStatus=(s,detail='')=>{active=s==='starting'||s==='active';const box=document.querySelector('.status');box.classList.toggle('on',active);document.getElementById('statusTitle').textContent=s==='starting'?'VPN-ФИЛЬТР ЗАПУСКАЕТСЯ':s==='active'?'VPN-ФИЛЬТР АКТИВЕН':s==='denied'?'НУЖНО РАЗРЕШЕНИЕ VPN':s==='error'?'ОШИБКА VPN-ФИЛЬТРА':'VPN-ФИЛЬТР ОСТАНОВЛЕН';document.getElementById('statusText').textContent=detail||(s==='active'?'Туннель создан. Заблокированные IP-адреса направляются в фильтр.':s==='starting'?'Android создаёт локальный VPN-туннель…':s==='denied'?'Разреши создание VPN-подключения в системном окне':s==='error'?'Не удалось запустить фильтр. Проверь интернет или DNS.':'Выбери кластер и нажми «ВКЛЮЧИТЬ ФИЛЬТР»');document.getElementById('start').disabled=s==='starting'||s==='active';document.getElementById('stop').disabled=s==='stopped'||s==='error'||s==='denied';render()};
function tick(){const d=new Date();document.getElementById('clock').textContent=d.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});const end=new Date('2027-01-01T00:00:00');const days=Math.max(0,Math.ceil((end-d)/86400000));document.getElementById('days').textContent=days+' ДНЕЙ'}tick();setInterval(tick,1000);render();
const canvas=document.getElementById('snow'),ctx=canvas.getContext('2d');let flakes=[];function resize(){canvas.width=innerWidth*devicePixelRatio;canvas.height=innerHeight*devicePixelRatio;ctx.setTransform(devicePixelRatio,0,0,devicePixelRatio,0,0);flakes=Array.from({length:Math.min(90,Math.floor(innerWidth/4))},()=>({x:Math.random()*innerWidth,y:Math.random()*innerHeight,r:Math.random()*2+.5,v:Math.random()*1.1+.3,w:Math.random()*1.2-.6}))}function snow(){ctx.clearRect(0,0,innerWidth,innerHeight);ctx.fillStyle='#d9ecffbb';for(const f of flakes){ctx.beginPath();ctx.arc(f.x,f.y,f.r,0,Math.PI*2);ctx.fill();f.y+=f.v;f.x+=f.w;if(f.y>innerHeight+4){f.y=-4;f.x=Math.random()*innerWidth}if(f.x<0||f.x>innerWidth)f.w*=-1}requestAnimationFrame(snow)}addEventListener('resize',resize);resize();snow();

let musicCtx=null,musicTimer=null,musicOn=false,musicStep=0;
const musicPatterns={
 techno:{bpm:128,notes:[55,55,82.41,55,65.41,55,98,55],lead:[440,523.25,659.25,523.25,392,440,523.25,659.25]},
 dark:{bpm:120,notes:[46.25,46.25,69.3,46.25,55,46.25,82.4,46.25],lead:[349.23,392,466.16,392,311.13,349.23,392,466.16]},
 synth:{bpm:110,notes:[65.41,65.41,98,65.41,73.42,73.42,110,73.42],lead:[523.25,659.25,783.99,659.25,440,523.25,659.25,783.99]},
 winter:{bpm:82,notes:[130.81,164.81,196,164.81,146.83,174.61,220,174.61],lead:[523.25,659.25,783.99,659.25,587.33,698.46,880,698.46]}
};
function tone(freq,duration,gain,type='sine',when=musicCtx.currentTime){const o=musicCtx.createOscillator(),g=musicCtx.createGain();o.type=type;o.frequency.setValueAtTime(freq,when);g.gain.setValueAtTime(.0001,when);g.gain.exponentialRampToValueAtTime(gain,when+.012);g.gain.exponentialRampToValueAtTime(.0001,when+duration);o.connect(g);g.connect(musicCtx.destination);o.start(when);o.stop(when+duration+.025)}
function kick(when){const o=musicCtx.createOscillator(),g=musicCtx.createGain();o.type='sine';o.frequency.setValueAtTime(125,when);o.frequency.exponentialRampToValueAtTime(42,when+.16);g.gain.setValueAtTime(.22,when);g.gain.exponentialRampToValueAtTime(.001,when+.18);o.connect(g);g.connect(musicCtx.destination);o.start(when);o.stop(when+.2)}
function hat(when){const n=musicCtx.createBufferSource(),b=musicCtx.createBuffer(1,Math.floor(musicCtx.sampleRate*.045),musicCtx.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;n.buffer=b;const f=musicCtx.createBiquadFilter();f.type='highpass';f.frequency.value=7500;const g=musicCtx.createGain();g.gain.value=.035;n.connect(f);f.connect(g);g.connect(musicCtx.destination);n.start(when)}
function musicBar(){if(!musicCtx||!musicOn)return;const p=musicPatterns[document.getElementById('musicTrack').value]||musicPatterns.techno,beat=60/p.bpm,when=musicCtx.currentTime+.03,step=musicStep++%8;if(document.getElementById('musicTrack').value!=='winter'){if(step%2===0)kick(when);hat(when);if(step%2===0)tone(p.notes[step],beat*.8,.055,'sawtooth',when);tone(p.lead[step],beat*.42,.018,'square',when+beat*.5)}else{tone(p.notes[step],beat*2,.035,'triangle',when);tone(p.lead[step],beat*2,.012,'sine',when+.12)}musicTimer=setTimeout(musicBar,beat*1000)}
function stopMusic(){musicOn=false;clearTimeout(musicTimer);document.getElementById('music').textContent='♫ ВКЛЮЧИТЬ МУЗЫКУ'}
async function startMusic(){if(!musicCtx)musicCtx=new(window.AudioContext||window.webkitAudioContext)();if(musicCtx.state==='suspended')await musicCtx.resume();musicOn=true;musicStep=0;clearTimeout(musicTimer);document.getElementById('music').textContent='♫ ВЫКЛЮЧИТЬ МУЗЫКУ';musicBar()}
document.getElementById('music').addEventListener('click',()=>musicOn?stopMusic():startMusic());
document.getElementById('musicTrack').addEventListener('change',()=>{if(musicOn)startMusic()});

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
function award(points){let bonus=0;if(!dailyData.done){dailyData.done=true;bonus=25;try{localStorage.setItem('bc_daily',JSON.stringify(dailyData))}catch(e){}paintDaily()}arcadeData.xp+=points+bonus;arcadeData.played++;arcadeStore.write(arcadeData);paintStats()}
paintStats();
function endArcade(){arcadeRunning=false;clearInterval(arcadeTimer);if(arcadePoints>arcadeData.best){arcadeData.best=arcadePoints;arcadeStore.write(arcadeData)}award(arcadePoints);document.getElementById('arcadeReady').innerHTML='🏁<br><b>БОЙ ОКОНЧЕН</b><small>Результат: '+arcadePoints+' очков · +' +arcadePoints+' XP</small>';document.getElementById('arcadeReady').style.display='block';document.getElementById('arcadeTime').textContent='0';document.getElementById('arcadeStart').textContent='ЕЩЁ РАЗ'}
function spawnTarget(){const board=document.getElementById('arcadeBoard');board.querySelectorAll('.target').forEach(x=>x.remove());const t=document.createElement('button');t.className='target';t.type='button';t.textContent=['🚜','🎯','💥','🛡️'][Math.floor(Math.random()*4)];t.style.left=(5+Math.random()*75)+'%';t.style.top=(8+Math.random()*65)+'%';t.addEventListener('click',()=>{if(!arcadeRunning)return;arcadePoints+=10;document.getElementById('arcadeScore').textContent=arcadePoints;t.remove();spawnTarget()});board.appendChild(t)}
document.getElementById('arcadeStart').addEventListener('click',()=>{if(arcadeRunning)return;arcadePoints=0;arcadeLeft=30;arcadeRunning=true;document.getElementById('arcadeScore').textContent='0';document.getElementById('arcadeTime').textContent='30';document.getElementById('arcadeReady').style.display='none';spawnTarget();clearInterval(arcadeTimer);arcadeTimer=setInterval(()=>{arcadeLeft--;document.getElementById('arcadeTime').textContent=arcadeLeft;if(arcadeLeft<=0)endArcade()},1000)});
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
function newDamage(){const hp=[900,1100,1250,1400,1600][Math.floor(Math.random()*5)],shot=[180,220,250,280,320][Math.floor(Math.random()*5)],answer=Math.ceil(hp/shot);document.getElementById('damageQuestion').textContent='У противника '+hp+' HP. Твой средний урон — '+shot+'. Сколько минимум попаданий нужно для уничтожения?';document.getElementById('damageOptions').innerHTML=[answer-1,answer,answer+1,answer+2].filter((v,i,a)=>v>0&&a.indexOf(v)===i).sort(()=>Math.random()-.5).map(v=>'<button class="answer" data-dmg="'+v+'">'+v+' выстр.</button>').join('');document.querySelectorAll('[data-dmg]').forEach(b=>b.addEventListener('click',()=>{const ok=Number(b.dataset.dmg)===answer;document.getElementById('damageFeedback').textContent=ok?'🎯 Точный расчёт! +15 XP':'💥 Неверно. Правильный ответ: '+answer+' выстр.';if(ok)award(15);document.querySelectorAll('[data-dmg]').forEach(x=>x.disabled=true)}))}
document.getElementById('damageStart').addEventListener('click',newDamage);
document.getElementById('shareScore').addEventListener('click',()=>{const msg='Мой результат в BLOODCHAOS ARCADE: '+arcadeData.xp+' XP, уровень '+(1+Math.floor(arcadeData.xp/100))+', рекорд арены '+arcadeData.best+'. Сможешь побить? https://t.me/spsno';openExternal('https://t.me/share/url?url='+encodeURIComponent('https://t.me/spsno')+'&text='+encodeURIComponent(msg))});

/* Tactical duel vs local AI */
arcadeData.duelWins=arcadeData.duelWins||0;
let duel={player:100,enemy:100,aimed:false,covered:false,over:false};
function duelPaint(){document.getElementById('duelPlayerHp').textContent=duel.player+' HP';document.getElementById('duelEnemyHp').textContent=duel.enemy+' HP';document.getElementById('duelPlayerBar').style.width=duel.player+'%';document.getElementById('duelEnemyBar').style.width=duel.enemy+'%'}
function duelMessage(s){document.getElementById('duelLog').textContent=s}
function duelFinish(win){duel.over=true;document.querySelectorAll('.duel-action').forEach(b=>b.disabled=true);if(win){arcadeData.duelWins++;arcadeStore.write(arcadeData);award(50);duelMessage('🏆 ПОБЕДА! Вражеский танк уничтожен. +50 XP.')}else{award(10);duelMessage('💥 ПОРАЖЕНИЕ. Твой танк уничтожен. За участие +10 XP.')}paintMedals()}
function duelTurn(action){if(duel.over)return;let damage=0,log='';if(action==='ap'){damage=duel.aimed?32:22;duel.aimed=false;log='Бронебойный снаряд нанёс '+damage+' урона.'}else if(action==='heat'){damage=duel.aimed?38:27;duel.aimed=false;log='Кумулятивный снаряд пробил броню на '+damage+' урона.'}else if(action==='aim'){duel.aimed=true;log='Ты свёл прицел. Следующий выстрел будет мощнее.'}else if(action==='cover'){duel.covered=true;log='Ты занял укрытие. Следующая атака противника будет слабее.'}
if(damage){duel.enemy=Math.max(0,duel.enemy-damage);if(duel.enemy===0){duelPaint();duelMessage(log+' Противник уничтожен!');duelFinish(true);return}}
const ai=['ap','heat','aim','ap'][Math.floor(Math.random()*4)];if(ai==='aim'){log+=' Противник наводится…'}else{let incoming=ai==='heat'?22:16;if(duel.covered){incoming=Math.ceil(incoming*.35);duel.covered=false}duel.player=Math.max(0,duel.player-incoming);log+=' Враг отвечает огнём: -'+incoming+' HP.'}
duelPaint();duelMessage(log);if(duel.player===0)duelFinish(false)}
document.querySelectorAll('.duel-action').forEach(b=>b.addEventListener('click',()=>duelTurn(b.dataset.duel)));
document.getElementById('duelReset').addEventListener('click',()=>{duel={player:100,enemy:100,aimed:false,covered:false,over:false};document.querySelectorAll('.duel-action').forEach(b=>b.disabled=false);duelPaint();duelMessage('Новый бой начался. Выбирай тактику!')});
function paintMedals(){const wins=arcadeData.duelWins||0,xp=arcadeData.xp;const items=[wins>=1,wins>=5,xp>=500,xp>=1500];document.getElementById('medals').innerHTML=items.map((ok,i)=>'<div class="medal '+(ok?'earned':'locked')+'">'+(ok?['🥉','🥈','🥇','👑'][i]:'🔒')+'<small>'+['ПЕРВЫЙ БОЙ','5 ПОБЕД','500 XP','1500 XP'][i]+'</small></div>').join('')}
paintMedals();duelPaint();

/* STEEL ARENA — playable top-down tank combat */
(()=>{const canvas=document.getElementById('tankArena');if(!canvas)return;const c=canvas.getContext('2d'),W=720,H=440;let running=false,last=0,raf=0,keys={},player,enemies=[],shots=[],fx=[],wave=1,kills=0,spawn=0,fireHeld=false;
const walls=[{x:145,y:92,w:90,h:24},{x:475,y:82,w:92,h:25},{x:310,y:190,w:100,h:30},{x:110,y:315,w:100,h:24},{x:505,y:315,w:90,h:24},{x:42,y:190,w:38,h:75},{x:640,y:190,w:38,h:75}];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),hit=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
function reset(){player={x:340,y:340,a:-Math.PI/2,turretA:-Math.PI/2,hp:100,cd:0,flash:0};enemies=[];shots=[];fx=[];wave=1;kills=0;spawn=0;updateHud();draw()}
function updateHud(){document.getElementById('arenaHp').textContent=Math.max(0,Math.ceil(player.hp))+' HP';document.getElementById('arenaWave').textContent=wave;document.getElementById('arenaKills').textContent=kills}
function tank(x,y,a,color,scale=1,turretA=a){c.save();c.translate(x,y);c.rotate(a);c.scale(scale,scale);c.fillStyle='#090e12';c.fillRect(-18,-14,36,28);c.fillStyle=color;c.fillRect(-14,-11,28,22);c.fillStyle='#263b35';c.fillRect(-8,-8,16,16);c.restore();c.save();c.translate(x,y);c.rotate(turretA);c.scale(scale,scale);c.fillStyle='#263b35';c.beginPath();c.arc(0,0,9,0,Math.PI*2);c.fill();c.fillStyle='#17232a';c.fillRect(-3,-25,6,28);c.fillStyle='#82918a';c.fillRect(-2,-29,4,13);c.restore()}
function draw(){c.clearRect(0,0,W,H);c.fillStyle='#25342e';c.fillRect(0,0,W,H);c.strokeStyle='#34483b';c.lineWidth=1;for(let x=0;x<W;x+=36){c.beginPath();c.moveTo(x,0);c.lineTo(x,H);c.stroke()}for(let y=0;y<H;y+=36){c.beginPath();c.moveTo(0,y);c.lineTo(W,y);c.stroke()}for(const w of walls){c.fillStyle='#59645a';c.fillRect(w.x,w.y,w.w,w.h);c.fillStyle='#849080';c.fillRect(w.x,w.y,w.w,5);c.fillStyle='#313d37';c.fillRect(w.x,w.y+w.h-5,w.w,5)}for(const s of shots){c.fillStyle=s.enemy?'#ff745e':'#ffe49b';c.beginPath();c.arc(s.x,s.y,4,0,Math.PI*2);c.fill();c.shadowColor=c.fillStyle;c.shadowBlur=9;c.fill();c.shadowBlur=0}for(const e of enemies){tank(e.x,e.y,e.a,'#9c4140',.9);c.fillStyle='#241b1d';c.fillRect(e.x-17,e.y-23,34,4);c.fillStyle='#e25c50';c.fillRect(e.x-17,e.y-23,34*e.hp/55,4)}tank(player.x,player.y,player.a,'#d0a74e',1,player.turretA);for(const f of fx){c.globalAlpha=f.life;c.fillStyle=f.color;c.beginPath();c.arc(f.x,f.y,f.r,0,7);c.fill();c.globalAlpha=1}c.fillStyle='#e5e8d8';c.font='12px sans-serif';c.fillText('BLOODCHAOS · TRAINING GROUNDS',14,22)}
function blocked(x,y){const box={x:x-13,y:y-13,w:26,h:26};return x<18||x>W-18||y<18||y>H-18||walls.some(w=>hit(box,w))}
function moveTank(t,dx,dy){const nx=t.x+dx,ny=t.y+dy;if(!blocked(nx,t.y))t.x=nx;if(!blocked(t.x,ny))t.y=ny}
function shoot(t,enemy){const angle=enemy?t.a:(t.turretA??t.a),speed=enemy?3.3:5.5;shots.push({x:t.x+Math.cos(angle)*29,y:t.y+Math.sin(angle)*29,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,enemy,life:90})}
function spawnEnemy(){const edges=[[30,30],[W-30,30],[30,H-30],[W-30,H-30],[W/2,30]];let p=edges[Math.floor(Math.random()*edges.length)];enemies.push({x:p[0],y:p[1],a:0,hp:55,cd:50+Math.random()*40})}
function boom(x,y,color){for(let i=0;i<12;i++)fx.push({x,y,vx:(Math.random()-.5)*3,vy:(Math.random()-.5)*3,life:1,r:2+Math.random()*3,color})}
function step(dt){if(!running)return;const k=dt/16.67,speed=2.45*k;let dx=0,dy=0;if(keys.up||keys.ArrowUp||keys.w)dy-=1;if(keys.down||keys.ArrowDown||keys.s)dy+=1;if(keys.left||keys.ArrowLeft||keys.a)dx-=1;if(keys.right||keys.ArrowRight||keys.d)dx+=1;if(dx||dy){const l=Math.hypot(dx,dy);dx/=l;dy/=l;player.a=Math.atan2(dy,dx);moveTank(player,dx*speed,dy*speed)}player.cd=Math.max(0,player.cd-dt);if((keys[' ']||fireHeld)&&player.cd<=0){shoot(player,false);player.cd=430}
let target=null,dist=1e9;for(const e of enemies){let d=Math.hypot(player.x-e.x,player.y-e.y);if(d<dist){dist=d;target=e}e.a=Math.atan2(player.y-e.y,player.x-e.x);e.cd-=dt;if(d>95){moveTank(e,Math.cos(e.a)*.72*k,Math.sin(e.a)*.72*k)}else if(Math.random()<.018){const a=e.a+Math.PI/2;moveTank(e,Math.cos(a)*1.2*k,Math.sin(a)*1.2*k)}if(e.cd<=0&&d<390){shoot(e,true);e.cd=1250+Math.random()*700}}
if(target){player.turretA=Math.atan2(target.y-player.y,target.x-player.x)}
for(const s of shots){s.x+=s.vx*k;s.y+=s.vy*k;s.life-=k;if(s.x<0||s.x>W||s.y<0||s.y>H||walls.some(w=>hit({x:s.x-2,y:s.y-2,w:4,h:4},w)))s.life=0;if(s.enemy){if(Math.hypot(s.x-player.x,s.y-player.y)<16){player.hp-=13;s.life=0;boom(player.x,player.y,'#ff765f');updateHud()}}else{for(const e of enemies){if(Math.hypot(s.x-e.x,s.y-e.y)<16){e.hp-=28;s.life=0;boom(e.x,e.y,'#ffd18b');if(e.hp<=0){e.dead=true;kills++;updateHud()}break}}}}
shots=shots.filter(s=>s.life>0);enemies=enemies.filter(e=>!e.dead);for(const f of fx){f.x+=f.vx*k;f.y+=f.vy*k;f.life-=.035*k}fx=fx.filter(f=>f.life>0);spawn-=dt;if(spawn<=0&&enemies.length<Math.min(2+wave,7)){spawn=1900;spawnEnemy()}if(kills>=wave*4){wave++;spawn=500;updateHud()}if(player.hp<=0){running=false;document.getElementById('arenaOverlay').classList.remove('hidden');document.querySelector('#arenaOverlay b').textContent='ТАНК УНИЧТОЖЕН';document.querySelector('#arenaOverlay span').textContent='Уничтожено: '+kills+' · достигнута волна '+wave;document.getElementById('arenaStart').textContent='ЕЩЁ РАЗ';if(typeof award==='function')award(kills*10+wave*5)}draw()}
function loop(t){if(!running)return;const dt=Math.min(34,t-last||16);last=t;step(dt);if(running)raf=requestAnimationFrame(loop)}
function start(){cancelAnimationFrame(raf);reset();running=true;document.getElementById('arenaOverlay').classList.add('hidden');last=performance.now();raf=requestAnimationFrame(loop)}
document.getElementById('arenaStart').addEventListener('click',start);
window.addEventListener('keydown',e=>{if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key))e.preventDefault();keys[e.key]=true});window.addEventListener('keyup',e=>keys[e.key]=false);
document.querySelectorAll('[data-drive]').forEach(b=>{const k=b.dataset.drive;b.addEventListener('pointerdown',e=>{e.preventDefault();keys[k]=true;b.setPointerCapture(e.pointerId)});['pointerup','pointercancel','lostpointercapture'].forEach(n=>b.addEventListener(n,()=>keys[k]=false))});
const fire=document.getElementById('arenaFire');fire.addEventListener('pointerdown',e=>{e.preventDefault();fireHeld=true;fire.setPointerCapture(e.pointerId)});['pointerup','pointercancel','lostpointercapture'].forEach(n=>fire.addEventListener(n,()=>fireHeld=false));
reset();})();


/* DEMO COMMUNITY WIDGETS — visibly labelled, never presented as verified activity */
(()=>{'use strict';
const count=document.getElementById('demoOnlineCount');
if(count){
 let value=32;
 const update=()=>{
  const delta=Math.floor(Math.random()*7)-3;
  value=Math.max(20,Math.min(50,value+(delta===0?(Math.random()<.5?-1:1):delta)));
  count.textContent=String(value);
  const note=document.getElementById('demoOnlineUpdated');
  if(note)note.textContent='Демо-значение обновлено · '+new Date().toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
  setTimeout(update,18000+Math.floor(Math.random()*22000));
 };
 setTimeout(update,9000);
}
const box=document.getElementById('demoReviews');
if(box){
 const first=['Steel','Night','V0LK','Frost','Shadow','Turbo','Ghost','Arctic','Raven','Blitz','Nova','Storm'];
 const second=['Fox','Rider','Wolf','Commander','Tiger','Pilot','Hunter','Ace','Viper','Bear','One','X'];
 const samples=[
  '«Сначала уточнили наличие и подробно объяснили условия. Так и должно быть.»',
  '«Показали состав предложения до оплаты, ответили на все вопросы.»',
  '«Общение спокойное, без давления. Условия обсудили заранее.»',
  '«Понравилось, что ничего не обещают без проверки доступности.»',
  '«Попросил подробности по набору — всё расписали в Telegram.»',
  '«Удобно, что можно узнать детали и спокойно принять решение.»',
  '«Перед договорённостью уточнили способ получения и итоговую стоимость.»',
  '«На вопросы ответили нормально, объяснили возможные ограничения.»',
  '«Хорошо, что заранее предупреждают о проверке наличия.»',
  '«Сначала обсудили детали, никаких паролей и кодов не просили.»'
 ];
 const makeNick=()=>first[Math.floor(Math.random()*first.length)]+second[Math.floor(Math.random()*second.length)]+(10+Math.floor(Math.random()*989));
 const render=()=>{
  const chosen=[...samples].sort(()=>Math.random()-.5).slice(0,3);
  box.innerHTML=chosen.map((s,i)=>'<article class="review-card"><div class="review-user"><span class="review-avatar">'+(i===0?'✦':i===1?'◆':'★')+'</span><b>'+makeNick()+'</b><small>ДЕМО</small></div><p>'+s+'</p></article>').join('');
  const status=document.getElementById('reviewRotation');
  if(status)status.textContent='Демонстрационные примеры · '+new Date().toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
 };
 setTimeout(render,7000);
 setInterval(render,16000);
}
})();