/* BLOODCHAOS · HIKARI VOICE 1.0 · offline HeyGen narration */
(function(){
 'use strict';
 const CUES=[{"id":1,"text":"Командир! Ты вернулся! Я уже приготовила для нас целую кучу приключений!","start":0,"end":5.38},{"id":2,"text":"Добро пожаловать домой. В ангаре всё спокойно, а теперь стало ещё лучше.","start":5.68,"end":10.77},{"id":3,"text":"Пс-с-с... Я хотела сказать тебе кое-что важное. Я рада, что мы одна команда.","start":10.77,"end":16.24},{"id":4,"text":"Хи-хи! Не делай такое серьёзное лицо. Сегодня мы точно найдём повод улыбнуться.","start":16.44,"end":22.56},{"id":5,"text":"Как думаешь, что интереснее сегодня: тренировка, исследование или маленькая шалость?","start":23.2,"end":29.42},{"id":6,"text":"Ты долго не заходил. Я скучала. Но теперь всё хорошо, ты здесь.","start":29.72,"end":35.26},{"id":7,"text":"Вперёд, командир! Новый день, новые цели и ни капли страха!","start":35.8,"end":40.86},{"id":8,"text":"Мне нравится, когда мы проводим время вместе. Даже обычный день становится особенным.","start":40.94,"end":46.5},{"id":9,"text":"Между нами... Я иногда репетирую приветствие, пока тебя нет. Только никому не рассказывай.","start":47.14,"end":54.49},{"id":10,"text":"Ой! Кажется, я опять слишком громко обрадовалась. Ну и пусть!","start":54.49,"end":60.3},{"id":11,"text":"Спасибо за заботу. Я обязательно запомню этот добрый момент.","start":60.8,"end":64.98},{"id":12,"text":"А если за тем поворотом спрятано что-то невероятное? Проверим?","start":65.52,"end":69.74},{"id":13,"text":"Смотри, сколько энергии! Я готова показать всё, чему научилась!","start":69.98,"end":74.6},{"id":14,"text":"Сегодня я немного устала. Давай побудем рядом и никуда не будем спешить.","start":74.98,"end":80.42},{"id":15,"text":"Ты справился! Я ни секунды не сомневалась в нашей команде.","start":80.64,"end":84.74},{"id":16,"text":"Эй! Так нечестно! Я тоже хочу выбрать маршрут!","start":85,"end":88.72},{"id":17,"text":"У меня есть маленькая мечта: однажды увидеть с тобой самый красивый рассвет.","start":88.96,"end":94.14},{"id":18,"text":"Тренировка начинается! Смотри внимательно, сейчас будет мой фирменный манёвр!","start":94.44,"end":100.14},{"id":19,"text":"Ха-ха! Видел? Я почти идеально приземлилась. Почти — это тоже результат!","start":101.38,"end":107.68},{"id":20,"text":"Новый уровень! Кажется, мы становимся легендой ангара.","start":107.96,"end":112.4},{"id":21,"text":"Как думаешь, какая способность мне подошла бы больше всего?","start":112.54,"end":116.46},{"id":22,"text":"Я храню наши маленькие победы. Они для меня важнее громких обещаний.","start":116.8,"end":122.2},{"id":23,"text":"У нас новое задание! Я уже проверила снаряжение. Можно выдвигаться!","start":122.62,"end":127.7},{"id":24,"text":"Спасибо, что не бросаешь меня после неудач. С тобой хочется пробовать снова.","start":127.94,"end":133.18},{"id":25,"text":"Иногда мне кажется, что я ещё слишком маленькая для больших испытаний. Но я буду расти.","start":133.54,"end":139.7},{"id":26,"text":"Ого! Вот это находка! Командир, скорее посмотри сюда!","start":139.9,"end":144.84},{"id":27,"text":"Хи-хи! Я придумала шутку. Ладно, она смешная только для меня.","start":145.54,"end":150.66},{"id":28,"text":"Подарок? Для меня? Ты умеешь делать сюрпризы!","start":150.92,"end":154.66},{"id":29,"text":"А что будет, если мы выберем другой путь? Я люблю такие загадки.","start":155.24,"end":160.32},{"id":30,"text":"Когда вокруг тихо, я вспоминаю наши приключения. И улыбаюсь.","start":160.52,"end":165.52},{"id":31,"text":"Пора на патруль! Ангар под моей защитой, командир!","start":165.62,"end":169.76},{"id":32,"text":"Ты сегодня отлично справляешься. Не забывай иногда хвалить и себя.","start":170.02,"end":174.68},{"id":33,"text":"Не переживай из-за ошибки. Даже самые сильные команды учатся на промахах.","start":175.02,"end":180.66},{"id":34,"text":"Кто посмел испортить наш план? Ничего, сейчас всё исправим!","start":180.86,"end":185.08},{"id":35,"text":"Я готова к экспедиции! Карта загружена, настроение боевое!","start":185.26,"end":189.38},{"id":36,"text":"Есть вещи, которые не измерить уровнем или опытом. Например, доверие.","start":189.68,"end":195.24},{"id":37,"text":"Ха! Я хотела выглядеть грозно, но, кажется, вышло мило.","start":196.46,"end":200.9},{"id":38,"text":"Мне нравится мой позывной. Особенно когда ты произносишь его.","start":201.5,"end":205.36},{"id":39,"text":"Слышал этот звук? Кажется, ангар приготовил нам новую тайну.","start":205.76,"end":210.28},{"id":40,"text":"Ура! Мы открыли новую стадию развития! Я стала сильнее!","start":210.46,"end":215.48},{"id":41,"text":"Если я вдруг замолчу, просто дай мне немного времени. Я скоро снова буду весёлой.","start":215.72,"end":222.04},{"id":42,"text":"Я горжусь тобой, командир. Ты сделал больше, чем сам замечаешь.","start":222.18,"end":226.68},{"id":43,"text":"Можно я побуду рядом ещё немного? Мне хорошо в нашей команде.","start":226.96,"end":231.8},{"id":44,"text":"Сегодня мы не просто тренируемся. Сегодня мы становимся лучше!","start":232.02,"end":236.3},{"id":45,"text":"Ты опять меня удивил! У тебя талант находить самые неожиданные решения.","start":237.96,"end":243.22},{"id":46,"text":"Как думаешь, что скрывает старая карта? Я уже хочу узнать!","start":243.54,"end":247.94},{"id":47,"text":"Спасибо за вкусняшку! Теперь у меня запас сил и отличное настроение.","start":248.32,"end":252.88},{"id":48,"text":"Я не маленькая! Я компактная, манёвренная и очень опасная... в настольных играх!","start":253.18,"end":259.36},{"id":49,"text":"Я не всегда умею подобрать правильные слова. Но я правда ценю тебя.","start":259.86,"end":264.8},{"id":50,"text":"Вперёд, мой командир! Пусть этот день запомнится нам надолго!","start":265.14,"end":269},{"id":51,"text":"Даже если сегодня ничего грандиозного не случится, я всё равно рада быть здесь.","start":269.6,"end":274.9},{"id":52,"text":"Уже уходишь? Ладно... Я буду ждать. Только возвращайся, хорошо?","start":275.14,"end":280.38},{"id":53,"text":"До следующего приключения! И да, я оставила тебе один сюрприз. Но не скажу какой!","start":281.36,"end":288.22},{"id":54,"text":"Спокойной ночи, командир. Пусть тебе приснятся победы, а завтра мы создадим новые.","start":288.52,"end":295.14}];
 const rules=[
  [/вернул|с возвращ|добро пожаловать|рад видеть/, [1,2,6]],
  [/покорм|вкусня|еда|рацион/, [47,11]],
  [/трениров|упражнен|тренирую|тренировка/, [18,13,44]],
  [/уровен|эволюц|стадия развития|прокач/, [20,40]],
  [/патрул|экспедиц|задани|мисси/, [31,35,23]],
  [/подар|сюрприз/, [28,53]],
  [/танц|шутк|игра|весел/, [27,4,19]],
  [/устал|отдых|сон|спокойной ночи/, [14,54]],
  [/уход|пока|до встречи|возвращай/, [52,53]],
  [/секрет|тайн|загадк|карта/, [39,46,12]],
  [/ошибк|неудач|не получилось/, [24,33]],
  [/побед|горжусь|команд/, [15,42,22]],
  [/довер|забот|рядом|вместе/, [11,43,8]],
  [/новое|находк|открыл|ура/, [26,7,23]],
  [/энерг|сильн|маневр|трюк/, [13,18,40]]
 ];
 const stopWords=new Set(['я','и','а','но','ты','мы','мне','меня','тебя','тебе','это','в','на','не','что','как','уже','вот','для','по','с','за','из','к','же','ли','бы','он','она','они','мой','моя','мои','наш','наша','наши']);
 let audio=null,current=null,last=[];let ready=false;
 const norm=s=>String(s||'').toLowerCase().replace(/ё/g,'е').replace(/[^а-яa-z0-9\s]/g,' ').replace(/\s+/g,' ').trim();
 const words=s=>norm(s).split(' ').filter(w=>w.length>2&&!stopWords.has(w));
 const pick=(ids)=>{const options=ids.map(id=>CUES[id-1]).filter(x=>x&&!last.includes(x.id));const pool=options.length?options:ids.map(id=>CUES[id-1]).filter(Boolean);return pool[Math.floor(Math.random()*pool.length)]};
 function choose(line){
  const n=norm(line);
  for(const [re,ids] of rules)if(re.test(n))return pick(ids);
  const target=new Set(words(line));let best=null,bestScore=0;
  for(const cue of CUES){const cw=words(cue.text);const hit=cw.filter(w=>target.has(w)).length;const score=hit/Math.max(3,Math.min(cw.length,target.size));if(score>bestScore){bestScore=score;best=cue}}
  if(best&&bestScore>=.34&&!last.includes(best.id))return best;
  return null;
 }
 function fallback(line){
  try{if(window.BloodChaos&&typeof window.BloodChaos.speak==='function'){window.BloodChaos.speak(line);return}}
  catch(e){}
  try{if(typeof window.BloodPetSpeak==='function'){window.BloodPetSpeak(line);return}}
  catch(e){}
 }
 let seekTimer=null,playbackTimer=null,playToken=0,metadataHandler=null,seekHandler=null;\n function browserFallback(line){try{if(!('speechSynthesis'in window)||typeof SpeechSynthesisUtterance==='undefined')return;window.speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(String(line));u.lang='ru-RU';u.rate=.94;u.pitch=1.08;u.volume=1;const list=window.speechSynthesis.getVoices();const v=list.find(x=>/^ru(-|$)/i.test(x.lang)&&/female|жен/i.test(x.name))||list.find(x=>/^ru(-|$)/i.test(x.lang));if(v)u.voice=v;window.speechSynthesis.speak(u)}catch(e){}}
 function clearPending(){
  if(seekTimer){clearTimeout(seekTimer);seekTimer=null}
  if(audio&&metadataHandler){audio.removeEventListener('loadedmetadata',metadataHandler);metadataHandler=null}
  if(audio&&seekHandler){audio.removeEventListener('seeked',seekHandler);seekHandler=null}
 }
 function stop(){
  playToken++;
  clearPending();
  if(audio){
   try{audio.pause();audio.removeEventListener('timeupdate',onTime);audio.onerror=null}catch(e){}
  }
  current=null;
 }
 function onTime(){if(current&&audio&&audio.currentTime>=current.end)stop()}
 function fail(token,line){
  if(token!==playToken)return;
  stop();
  fallback(line);
 }
 function play(cue,original){
  stop();
  if(!audio){audio=new Audio(new URL('hikari/hikari_voice_pack.mp3',document.baseURI).toString());audio.preload='auto'}
  const token=playToken,line=original||cue.text,target=Math.max(0,Number(cue.start)||0);
  current={...cue,text:line};
  audio.addEventListener('timeupdate',onTime);
  audio.onerror=()=>fail(token,line);
  const startPlayback=()=>{
   if(token!==playToken||!current||current.id!==cue.id)return;
   if(seekTimer){clearTimeout(seekTimer);seekTimer=null}
   const duration=Number(audio.duration);
   if(Number.isFinite(duration)&&duration>0&&target>=duration){fail(token,line);return}
   const begin=()=>{
    if(token!==playToken||!current||current.id!==cue.id)return;
    clearPending();
    try{
     const p=audio.play();
     if(p&&typeof p.catch==='function')p.catch(()=>fail(token,line));
    }catch(e){fail(token,line)}
   };
   if(target===0||Math.abs((Number(audio.currentTime)||0)-target)<.12){begin();return}
   seekHandler=()=>{
    if(token!==playToken||!current||current.id!==cue.id)return;
    if(Math.abs(audio.currentTime-target)<=.75)begin();
   };
   audio.addEventListener('seeked',seekHandler);
   seekTimer=setTimeout(()=>fail(token,line),2200);
   try{
    audio.currentTime=target;
    if(Math.abs(audio.currentTime-target)<.12)begin();
   }catch(e){fail(token,line)}
  };
  if(audio.readyState>=1)startPlayback();
  else{
   metadataHandler=()=>{metadataHandler=null;startPlayback()};
   audio.addEventListener('loadedmetadata',metadataHandler,{once:true});
   seekTimer=setTimeout(()=>fail(token,line),5000);
   try{audio.load()}catch(e){fail(token,line)}
  }
 }
 function speak(line,element){
  if(!line)return false;
  const cue=choose(line);if(!cue)return false;
  last.unshift(cue.id);last=last.slice(0,7);
  if(element)element.textContent=cue.text;
  play(cue,line);return true;
 }
 function preview(id){
  const cue=CUES.find(x=>x.id===Number(id));if(!cue)return false;
  play(cue,cue.text);return true;
 }
 window.HikariVoice={speak,preview,stop,get count(){return CUES.length},get voice(){return 'Alisa — Vibrant & Punchy'},get cues(){return CUES.map(x=>({id:x.id,text:x.text}))}};
})();