(()=>{'use strict';
const $=id=>document.getElementById(id),fmt=n=>new Intl.NumberFormat('ru-RU').format(Math.max(0,Number(n)||0)),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let authenticated=!!window.BloodChaosAuth?.isAuthenticated,busy=false,data=null,activeUserId=String(window.BloodChaosAuth?.userId||''),lastLoadedAt=0,lastLoadedUserId='',refreshPromise=null,refreshGeneration=0,actionGeneration=0;
let sceneAudioContext=null,sceneAudioTimer=null;
function makeRpcGuard(ms=12000){const accountId=String(window.BloodChaosAuth?.userId||''),controller=new AbortController();let timedOut=false,abortReject;const aborted=new Promise((resolve,reject)=>{abortReject=reject});const onAbort=()=>abortReject(new Error(timedOut?'Сервер не ответил за 12 секунд.':'Запрос отменён после смены аккаунта.'));controller.signal.addEventListener('abort',onAbort,{once:true});const timeout=setTimeout(()=>{timedOut=true;controller.abort()},ms);const onAuthChange=()=>{if(String(window.BloodChaosAuth?.userId||'')!==accountId)controller.abort()};window.addEventListener('bc:auth-state',onAuthChange);window.addEventListener('bc:auth-identity',onAuthChange);return {controller,accountId,accountChanged:()=>String(window.BloodChaosAuth?.userId||'')!==accountId,wait:promise=>Promise.race([Promise.resolve(promise),aborted]),finish:()=>{clearTimeout(timeout);controller.signal.removeEventListener('abort',onAbort);window.removeEventListener('bc:auth-state',onAuthChange);window.removeEventListener('bc:auth-identity',onAuthChange)}}}
const phases=[
 {n:1,title:'МЁРТВЫЙ СИГНАЛ',short:'СИГНАЛ',desc:'Три уникальных фрагмента сигнала в UNDERGROUND',target:'3 ФРАГМЕНТА'},
 {n:2,title:'ЧЁРНЫЙ АРХИВ',short:'АРХИВ',desc:'Заверши три исследования COMMAND CENTER',target:'3 ИССЛЕДОВАНИЯ'},
 {n:3,title:'ПРОТОКОЛ ПЯТИ',short:'ПЯТЬ ОТДЕЛОВ',desc:'Выполни операции всех пяти отделов',target:'5 ОТДЕЛОВ'},
 {n:4,title:'ПОСЛЕДНИЙ РУБЕЖ',short:'БОССЫ',desc:'Победи всех трёх боссов UNDERGROUND',target:'3 БОССА'},
 {n:5,title:'КРОВЬ И СТАЛЬ',short:'ФИНАЛ',desc:'Заверши PROJECT BLOOD и уничтожь источник сигнала',target:'ФИНАЛЬНАЯ ОПЕРАЦИЯ'}
];
const choices={
 1:[['follow_signal','ПРОСЛЕДИТЬ СИГНАЛ','Идти по следу неизвестного передатчика.'],['erase_trace','СТЕРЕТЬ СЛЕД','Скрыть координаты объекта от внешнего наблюдения.']],
 2:[['copy_archive','СКОПИРОВАТЬ АРХИВ','Сохранить данные, даже если это опасно.'],['purge_archive','УНИЧТОЖИТЬ АРХИВ','Лишить противника доступа к секретам.']],
 3:[['unify_departments','ОБЪЕДИНИТЬ ОТДЕЛЫ','Свести ресурсы пяти отделов в единый протокол.'],['isolate_departments','ИЗОЛИРОВАТЬ ОТДЕЛЫ','Оставить каждый отдел автономным.']],
 4:[['evacuate_squad','ЭВАКУИРОВАТЬ ГРУППУ','Сохранить команду и отдать противнику часть периметра.'],['hold_position','УДЕРЖАТЬ ПОЗИЦИЮ','Рискнуть всем ради контроля над объектом.']],
 5:[['contain_core','ЗАПЕЧАТАТЬ ЯДРО','Изолировать источник и сохранить его внутри комплекса.'],['destroy_core','УНИЧТОЖИТЬ ЯДРО','Полностью стереть источник сигнала.']]
};
const choiceNames={follow_signal:'ПРОСЛЕДИТЬ СИГНАЛ',erase_trace:'СТЕРЕТЬ СЛЕД',copy_archive:'СКОПИРОВАТЬ АРХИВ',purge_archive:'УНИЧТОЖИТЬ АРХИВ',unify_departments:'ОБЪЕДИНИТЬ ОТДЕЛЫ',isolate_departments:'ИЗОЛИРОВАТЬ ОТДЕЛЫ',evacuate_squad:'ЭВАКУИРОВАТЬ ГРУППУ',hold_position:'УДЕРЖАТЬ ПОЗИЦИЮ',contain_core:'ЗАПЕЧАТАТЬ ЯДРО',destroy_core:'УНИЧТОЖИТЬ ЯДРО'};
function error(message){const node=$('bcCcCampaignError');if(node){node.textContent=message;node.hidden=false}}
function render(){
 const host=$('bcCcProjectBloodCampaign');if(!host||!data)return;
 const phase=Math.max(1,Math.min(5,Number(data.phase)||1)),p=phases[phase-1],progress=Math.max(0,Number(data.progress)||0),target=Math.max(1,Number(data.target)||1),pct=Math.min(100,Math.round(progress/target*100));
 const steps=phases.map(x=>'<div class="bc-pbc-step '+(x.n<phase?'is-done':x.n===phase?'is-current':'')+'"><span>'+(x.n<phase?'✓':String(x.n).padStart(2,'0'))+'</span><small>'+x.short+'</small></div>').join('');
 const details=(data.details||[]).map(x=>'<div class="bc-pbc-detail '+(x.complete||x.defeated?'is-done':'')+'"><span>'+(x.complete||x.defeated?'✓':'○')+'</span><b>'+esc(x.name)+'</b></div>').join('');
 const selected=data.selectedChoice,opts=(choices[phase]||[]).map(([id,name,desc])=>'<button type="button" class="bc-pbc-choice '+(selected===id?'is-selected':'')+'" data-pbc-choice="'+id+'" '+(selected||busy?'disabled':'')+'><b>'+name+'</b><small>'+desc+'</small></button>').join('');
 const choiceBlock=selected?'<div class="bc-pbc-choice-locked"><span>РЕШЕНИЕ ЗАФИКСИРОВАНО</span><b>'+esc(choiceNames[selected]||selected)+'</b></div>':'<div class="bc-pbc-choices"><small>РЕШЕНИЕ КОМАНДИРА · ВЫБОР СОХРАНИТСЯ НАВСЕГДА</small>'+opts+'</div>';
 const reward=data.phaseReward?'<div class="bc-pbc-phase-reward">НАГРАДА ЗА ФАЗУ · ▰ '+fmt(data.phaseReward.alloy)+'　⌘ '+fmt(data.phaseReward.data)+'　ϟ '+fmt(data.phaseReward.energy)+'</div>':'';
 let action='';
 if(phase<5) action='<button class="bc-pbc-primary" type="button" data-pbc-action="advance" '+(!data.canAdvance||busy?'disabled':'')+'>ПОДТВЕРДИТЬ ЗАВЕРШЕНИЕ ФАЗЫ</button>';
 else if(data.campaignCompleted) action='<div class="bc-pbc-complete"><b>ОПЕРАЦИЯ ЗАВЕРШЕНА · CLASSIFIED</b><span>'+(data.secretEndingUnlocked?'АРХИТЕКТОР РАСКРЫТ. ПЕРЕДАЧА КОМАНДОВАНИЯ ЗАВЕРШЕНА.':((selected==='contain_core')?'ЯДРО ЗАПЕЧАТАНО. СИГНАЛ БОЛЬШЕ НЕ ПРОЙДЁТ.':'ИСТОЧНИК УНИЧТОЖЕН. ПРОТОКОЛ BLOOD ЗАКРЫТ.'))+'</span><small>МЕДАЛЬ: BLOOD PROTOCOL MASTER · ЧЕРТЁЖ BP12 ПОЛУЧЕН</small></div>';
 else if(data.battle?.state==='active') action=renderBattle();
 else if(data.battle?.state==='lost') action='<div class="bc-pbc-battle-lost"><b>СВЯЗЬ С КОМАНДИРОМ ПОТЕРЯНА</b><span>Ядро восстановило защиту. Перезапусти финальное столкновение.</span><button type="button" data-pbc-action="restart_final">ПОВТОРИТЬ ФИНАЛЬНЫЙ БОЙ</button></div>';
 else action='<button class="bc-pbc-primary" type="button" data-pbc-action="start_final" '+(!data.projectCompleted||!selected||busy?'disabled':'')+'>НАЧАТЬ ФИНАЛЬНУЮ ОПЕРАЦИЮ</button>';
 const decisionLog=phases.map(x=>{const id=data.choices?.[String(x.n)];return id?'<div class="bc-pbc-decision"><span>ФАЗА '+String(x.n).padStart(2,'0')+'</span><b>'+esc(choiceNames[id]||id)+'</b></div>':''}).filter(Boolean).join('');
 const decisionPanel=decisionLog?'<div class="bc-pbc-decision-log"><small>АРХИВ РЕШЕНИЙ КОМАНДИРА</small>'+decisionLog+'</div>':'';
 if(data.pendingScene){
  const scenePhase=Math.max(1,Math.min(5,Number(data.pendingScene.phase)||phase));
  host.innerHTML='<div class="bc-pbc-hero"><div class="bc-pbc-classified"><span>TOP SECRET · ENCRYPTED CHANNEL</span><b>INTERCEPT '+String(scenePhase).padStart(2,'0')+'/05</b></div><h3>PROJECT <em>BLOOD</em></h3><p>ЗАПИСЬ ПЕРЕХВАЧЕНА · ОЖИДАЕТ ПОДТВЕРЖДЕНИЯ</p><div class="bc-pbc-steps">'+steps+'</div></div>'+renderScene(data.pendingScene)+renderSceneArchive(data.pendingScene.id)+decisionPanel+'<div class="bc-pbc-foot">ПЕРЕХВАТ СОХРАНЁН НА СЕРВЕРЕ · НЕ ЗАКРЫВАЙ ДОСЬЕ ДО ПОДТВЕРЖДЕНИЯ</div>';
  return;
 }
 const title=phase===5?'PROJECT BLOOD · OMEGA':p.title;
 host.innerHTML='<div class="bc-pbc-hero"><div class="bc-pbc-classified"><span>TOP SECRET · OMEGA CLEARANCE</span><b>CAMPAIGN 01 / 05</b></div><h3>PROJECT <em>BLOOD</em></h3><p>СЕКРЕТНАЯ ОПЕРАЦИЯ · ЛИЧНОЕ ДЕЛО КОМАНДИРА</p><div class="bc-pbc-steps">'+steps+'</div></div>'+
 '<section class="bc-pbc-mission"><div class="bc-pbc-phase-label">ФАЗА '+String(phase).padStart(2,'0')+' / 05 <span>'+(data.campaignCompleted?'ЗАВЕРШЕНО':data.objectiveComplete?'ЦЕЛЬ ДОСТИГНУТА':'ОПЕРАЦИЯ АКТИВНА')+'</span></div><h4>'+esc(title)+'</h4><p>'+esc(data.story||p.desc)+'</p>'+
 (phase<5?'<div class="bc-pbc-progress"><i style="width:'+pct+'%"></i></div><div class="bc-pbc-progress-meta"><span>ПРОГРЕСС '+fmt(Math.min(progress,target))+' / '+fmt(target)+'</span><b>'+p.target+'</b></div>':'<div class="bc-pbc-project-gate '+(data.projectCompleted?'is-done':'')+'">'+(data.projectCompleted?'✓ 24-ЧАСОВАЯ СБОРКА PROJECT BLOOD ПОДТВЕРЖДЕНА':'○ СНАЧАЛА ЗАВЕРШИ 24-ЧАСОВУЮ СБОРКУ PROJECT BLOOD')+'</div>')+
 (details?'<div class="bc-pbc-details">'+details+'</div>':'')+choiceBlock+reward+action+'</section>'+decisionPanel+renderSceneArchive()+renderSecretRooms()+
 (data.battle?.state==='won'?'<div class="bc-pbc-victory"><b>ЯДРО НЕЙТРАЛИЗОВАНО</b><p>Финальная награда зачислена автоматически.</p><div>▰ 3 000　⌘ 2 000　ϟ 2 000</div><small>ЭКСКЛЮЗИВНЫЙ ЧЕРТЁЖ · BLOOD CORE RELIC</small></div>':'')+
 '<div class="bc-pbc-foot">ВСЕ РЕЗУЛЬТАТЫ ПРОВЕРЯЮТСЯ СЕРВЕРОМ · ПРОГРЕСС СОХРАНЯЕТСЯ</div>';
}

function renderSecretRooms(){
 const rooms=Array.isArray(data?.secretRooms)?data.secretRooms:[];
 const found=Array.isArray(data?.secretClues)?data.secretClues:[];
 const count=found.length;
 const roomCards=rooms.map(room=>{
  const items=(room.items||[]).map(item=>{
   if(item.found){
    const record=(data.sceneArchive||[]).find(x=>x&&x.id==='clue-'+item.id);
    return '<div class="bc-pbc-clue-found"><span>✓</span><b>'+esc(item.title)+'</b><small>УЛИКА В ДЕЛЕ</small>'+(record?'<p>'+esc(record.transcript||'')+'</p>':'')+'</div>';
   }
   return '<button type="button" class="bc-pbc-clue-button" data-pbc-room="'+esc(room.id)+'" data-pbc-clue="'+esc(item.id)+'" '+(!room.unlocked||busy||data.pendingScene?'disabled':'')+'><span>⌕</span><b>'+esc(item.title)+'</b><small>ОСМОТРЕТЬ ОБЪЕКТ</small></button>';
  }).join('');
  return '<article class="bc-pbc-room '+(room.unlocked?'is-open':'is-sealed')+'"><div class="bc-pbc-room-head"><div><small>'+ (room.unlocked?'ДОСТУП РАЗРЕШЁН':'ДОСТУП ЗАПЕЧАТАН') +'</small><b>'+esc(room.title)+'</b><p>'+esc(room.description)+'</p></div><span>'+(room.unlocked?'◈':'▣')+'</span></div><div class="bc-pbc-room-items">'+items+'</div></article>';
 }).join('');
 const identity=data.secretIdentityRevealed
  ? '<div class="bc-pbc-identity"><small>ЛИЧНОСТЬ ПРОТИВНИКА УСТАНОВЛЕНА</small><b>АРХИТЕКТОР НУЛЕВОГО ПРОТОКОЛА</b><p>Первый командир BLOOD. Цифровая копия личности основателя, создавшего комплекс и всю систему испытаний.</p>'+(data.secretEndingUnlocked?'<strong>СКРЫТАЯ ТРЕТЬЯ КОНЦОВКА РАЗБЛОКИРОВАНА</strong>':'<strong>ТРЕТЬЯ КОНЦОВКА НЕДОСТУПНА: ЯДРО БЫЛО ВЫБРАНО ДЛЯ УНИЧТОЖЕНИЯ</strong>')+'</div>'
  : (data.canRevealIdentity?'<button type="button" class="bc-pbc-reveal" data-pbc-reveal>РАСКРЫТЬ ЛИЧНОСТЬ ПРОТИВНИКА</button>':'<div class="bc-pbc-secret-hint">Собери все 6 улик в трёх помещениях. В последней фазе станет доступна расшифровка личности.</div>');
 return '<section class="bc-pbc-secret"><div class="bc-pbc-secret-head"><div><small>OPTIONAL CLASSIFIED INVESTIGATION</small><b>СЕКРЕТНЫЕ ПОМЕЩЕНИЯ</b></div><span>'+count+' / 6 УЛИК</span></div><div class="bc-pbc-secret-progress"><i style="width:'+Math.min(100,Math.round(count/6*100))+'%"></i></div><div class="bc-pbc-room-grid">'+roomCards+'</div>'+identity+'</section>';
}

function renderScene(scene){
 const transcript=String(scene.transcript||'');
 const impact=String(scene.impact||'');
 return '<section class="bc-pbc-scene"><div class="bc-pbc-scene-top"><span>▰ '+esc(scene.kind==='ending'?'FINAL TRANSMISSION':scene.kind==='interlude'?'CLASSIFIED INTERLUDE':'ENEMY AUDIO INTERCEPT')+'</span><b>REC · '+esc(scenePhaseLabel(scene.phase))+'</b></div><h4>'+esc(scene.title||'ПЕРЕХВАЧЕННОЕ СООБЩЕНИЕ')+'</h4><div class="bc-pbc-wave" aria-hidden="true">'+Array.from({length:34},(_,i)=>'<i style="--h:'+((i*17+11)%23+5)+'px"></i>').join('')+'</div><div class="bc-pbc-speaker">ГОЛОС: '+esc(scene.speaker||scene.voice||'НЕИЗВЕСТЕН')+'</div><blockquote>'+esc(transcript)+'</blockquote><div class="bc-pbc-impact"><small>ПОСЛЕДСТВИЕ РЕШЕНИЯ</small><b>'+esc(impact)+'</b></div><button type="button" class="bc-pbc-audio-button" data-pbc-audio>▶ ВОСПРОИЗВЕСТИ АУДИОПЕРЕХВАТ</button><button type="button" class="bc-pbc-primary" data-pbc-action="ack_scene">ПОДТВЕРДИТЬ ПЕРЕХВАТ И ПРОДОЛЖИТЬ</button></section>';
}
function renderSceneArchive(excludeId=null){
 const archive=Array.isArray(data?.sceneArchive)?data.sceneArchive:[];
 const entries=archive.map((scene,index)=>({scene,index})).filter(x=>x.scene&&x.scene.id!==excludeId);
 if(!entries.length)return '';
 return '<section class="bc-pbc-archive"><div class="bc-pbc-archive-head"><b>АРХИВ ПЕРЕХВАТОВ</b><span>'+entries.length+' ЗАПИСЕЙ · ДОСТУП КОМАНДИРА</span></div>'+entries.map(({scene,index})=>'<div class="bc-pbc-archive-item"><div><b>'+esc(scene.title||'ЗАПИСЬ')+'</b><small>'+esc(scenePhaseLabel(scene.phase))+' · '+esc(scene.speaker||'НЕИЗВЕСТЕН')+'</small></div><button type="button" data-pbc-replay="'+index+'">▶ ПОВТОРИТЬ</button></div>').join('')+'</section>';
}
function scenePhaseLabel(n){return 'PHASE '+String(Math.max(1,Math.min(5,Number(n)||1))).padStart(2,'0')}
function stopSceneAudio(){
 if(sceneAudioTimer){clearTimeout(sceneAudioTimer);sceneAudioTimer=null}
 try{window.speechSynthesis?.cancel()}catch(_){}
 try{sceneAudioContext?.suspend()}catch(_){}
}
function playSceneAudio(scene,trigger=null){
 if(!scene)return;
 stopSceneAudio();
 const button=trigger||document.querySelector('[data-pbc-audio]');
 if(button){button.textContent='◉ ПЕРЕХВАТ ВОСПРОИЗВОДИТСЯ';button.classList.add('is-playing')}
 try{
  const Ctx=window.AudioContext||window.webkitAudioContext;
  if(Ctx){
   sceneAudioContext=sceneAudioContext||new Ctx();
   sceneAudioContext.resume().catch(()=>{});
   const ctx=sceneAudioContext,buffer=ctx.createBuffer(1,Math.floor(ctx.sampleRate*.42),ctx.sampleRate),channel=buffer.getChannelData(0);
   for(let i=0;i<channel.length;i++)channel[i]=(Math.random()*2-1)*(.8-i/channel.length);
   const noise=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
   noise.buffer=buffer;filter.type='bandpass';filter.frequency.value=1450;filter.Q.value=.7;gain.gain.value=.075;
   noise.connect(filter);filter.connect(gain);gain.connect(ctx.destination);noise.start();
   const osc=ctx.createOscillator(),og=ctx.createGain();osc.type='sine';osc.frequency.value=740;og.gain.value=.018;osc.connect(og);og.connect(ctx.destination);osc.start(ctx.currentTime+.12);osc.stop(ctx.currentTime+.28);
  }
 }catch(_){}
 if('speechSynthesis' in window&&typeof SpeechSynthesisUtterance!=='undefined'){
  const utterance=new SpeechSynthesisUtterance(String(scene.transcript||''));
  utterance.lang='ru-RU';utterance.rate=.91;utterance.pitch=.78;utterance.volume=.95;
  const voice=window.speechSynthesis.getVoices().find(v=>String(v.lang||'').toLowerCase().startsWith('ru'));
  if(voice)utterance.voice=voice;
  utterance.onend=()=>{if(button){button.textContent='↻ ПОВТОРИТЬ АУДИОПЕРЕХВАТ';button.classList.remove('is-playing')}};
  sceneAudioTimer=setTimeout(()=>{try{window.speechSynthesis.speak(utterance)}catch(_){if(button){button.textContent='АУДИОКАНАЛ НЕДОСТУПЕН';button.classList.remove('is-playing')}}},220);
 }else if(button){button.textContent='СИГНАЛ ВОСПРОИЗВЕДЁН · ЧИТАЙ РАСШИФРОВКУ';button.classList.remove('is-playing')}
}
function renderBattle(){
 const b=data.battle||{},boss=Math.max(0,Number(b.bossHp)||0),player=Math.max(0,Number(b.commanderHp)||0),energy=Math.max(0,Number(b.energy)||0);
 const effects=[];const ch=data.choices||{};if(ch['1']==='follow_signal')effects.push('РАЗВЕДКА: −150 HP ЯДРА');if(ch['1']==='erase_trace')effects.push('СКРЫТНОСТЬ: −10 ВХОДЯЩЕГО УРОНА');if(ch['2']==='copy_archive')effects.push('АРХИВ: +35 К УРОНУ');if(ch['2']==='purge_archive')effects.push('САБОТАЖ: −15 ВХОДЯЩЕГО УРОНА');if(ch['3']==='unify_departments')effects.push('СЕТЬ: −5 РАСХОДА ЭНЕРГИИ');if(ch['3']==='isolate_departments')effects.push('ИЗОЛЯЦИЯ: −20 ВХОДЯЩЕГО УРОНА');if(ch['4']==='evacuate_squad')effects.push('ЭВАКУАЦИЯ: −20 ВХОДЯЩЕГО УРОНА');if(ch['4']==='hold_position')effects.push('ПЕРИМЕТР: +30 УРОНА / +15 РИСКА');if(ch['5']==='contain_core')effects.push('КОНТЕЙНМЕНТ: −20 ВХОДЯЩЕГО УРОНА');if(ch['5']==='destroy_core')effects.push('ПЕРЕГРУЗКА: −100 HP ЯДРА / +15 РИСКА');
 return '<div class="bc-pbc-battle"><div class="bc-pbc-battle-title"><b>ФИНАЛЬНЫЙ ПРОТИВНИК · BLOOD CORE</b><span>ХОД '+fmt(b.turn)+'</span></div><div class="bc-pbc-health"><div><span>ЯДРО · '+fmt(boss)+' / 1 100 HP</span><i><em style="width:'+Math.round(boss/1100*100)+'%"></em></i></div><div><span>КОМАНДИР · '+fmt(player)+' / 700 HP</span><i><em style="width:'+Math.round(player/700*100)+'%"></em></i></div><div><span>ЭНЕРГИЯ · '+fmt(energy)+' / 100</span><i><em style="width:'+energy+'%"></em></i></div></div><p>Ядро усиливает контратаку при падении прочности ниже 50%. Используй защиту, чтобы пережить тяжёлые импульсы.</p>'+(effects.length?'<div class="bc-pbc-active-effects"><small>АКТИВНЫЕ ПОСЛЕДСТВИЯ РЕШЕНИЙ</small>'+effects.map(x=>'<span>▸ '+esc(x)+'</span>').join('')+'</div>':'')+'<div class="bc-pbc-combat-actions"><button type="button" data-pbc-combat="strike" '+(energy<10||busy?'disabled':'')+'>ТОЧНЫЙ УДАР<small>−10 ЭНЕРГИИ · 125 УРОНА</small></button><button type="button" data-pbc-combat="heavy" '+(energy<35||busy?'disabled':'')+'>ТЯЖЁЛЫЙ УДАР<small>−35 ЭНЕРГИИ · 230 УРОНА</small></button><button type="button" data-pbc-combat="guard" '+(energy<5||busy?'disabled':'')+'>ЗАЩИТА<small>−5 ЭНЕРГИИ · −70% ВХОДЯЩЕГО УРОНА</small></button></div></div>';
}
async function run(action,choice=null,combat=null){
 if(busy||!authenticated)return;const generation=++actionGeneration,guard=makeRpcGuard(),host=$('bcCcProjectBloodCampaign');busy=true;if(host)host.classList.add('is-busy');
 try{if(action==='ack_scene')stopSceneAudio();const r=await guard.wait(window.BloodChaosProjectBloodCampaignAPI.action(action,choice,combat,{signal:guard.controller.signal}));if(guard.accountChanged()||generation!==actionGeneration)return;if(r?.error)throw r.error;if(!r?.data)throw new Error('Сервер не подтвердил действие.');refreshGeneration++;refreshPromise=null;data=r.data;lastLoadedAt=Date.now();lastLoadedUserId=guard.accountId;const err=$('bcCcCampaignError');if(err)err.hidden=true;render();window.dispatchEvent(new CustomEvent('bc:command-center-updated',{detail:{source:'campaign'}}))}
 catch(e){if(guard.accountChanged()||generation!==actionGeneration)return;error(guard.controller.signal.aborted?'Сервер не ответил за 12 секунд. Проверь статус операции перед повтором.':e?.message||'Операция не выполнена.')}
 finally{guard.finish();if(generation===actionGeneration){busy=false;if(host)host.classList.remove('is-busy');if(data)render()}}
}
async function refresh(force=false){authenticated=!!window.BloodChaosAuth?.isAuthenticated;const account=String(window.BloodChaosAuth?.userId||''),host=$('bcCcProjectBloodCampaign');if(!authenticated||!account||!host||!isCommandCenterActive()||busy)return false;if(!force&&data&&lastLoadedUserId===account&&lastLoadedAt&&Date.now()-lastLoadedAt<45000)return true;if(refreshPromise&&!force)return refreshPromise;if(force&&refreshPromise){refreshGeneration++;refreshPromise=null}const generation=++refreshGeneration,guard=makeRpcGuard();let promise;promise=(async()=>{try{const r=await guard.wait(window.BloodChaosProjectBloodCampaignAPI.action('load',null,null,{signal:guard.controller.signal}));if(guard.accountChanged()||generation!==refreshGeneration)return false;if(r?.error)throw r.error;if(!r?.data)throw new Error('Секретная операция недоступна.');data=r.data;lastLoadedAt=Date.now();lastLoadedUserId=account;render();return true}catch(e){if(guard.accountChanged()||generation!==refreshGeneration)return false;lastLoadedAt=0;lastLoadedUserId='';host.innerHTML='<div class="bc-cc-exp-error">'+esc(guard.controller.signal.aborted?'Сервер не ответил за 12 секунд.':e?.message||'Ошибка загрузки PROJECT BLOOD.')+'</div>';return false}finally{guard.finish();if(refreshPromise===promise)refreshPromise=null}})();refreshPromise=promise;return promise}
document.addEventListener('click',e=>{const replay=e.target.closest('[data-pbc-replay]');if(replay){playSceneAudio(data?.sceneArchive?.[Number(replay.dataset.pbcReplay)],replay);return}const audio=e.target.closest('[data-pbc-audio]');if(audio){playSceneAudio(data?.pendingScene,audio);return}const clue=e.target.closest('[data-pbc-clue]');if(clue){run('inspect_clue',clue.dataset.pbcClue,clue.dataset.pbcRoom);return}const reveal=e.target.closest('[data-pbc-reveal]');if(reveal){run('reveal_identity');return}const c=e.target.closest('[data-pbc-choice]');if(c){run('choose',c.dataset.pbcChoice);return}const a=e.target.closest('[data-pbc-action]');if(a){run(a.dataset.pbcAction);return}const b=e.target.closest('[data-pbc-combat]');if(b)run('combat',null,b.dataset.pbcCombat)});
const isCommandCenterActive=()=>{const page=$('bcoin-central');return !!page&&!page.classList.contains('hidden')};
function resetCampaignAccount(){refreshGeneration++;actionGeneration++;refreshPromise=null;busy=false;data=null;lastLoadedAt=0;lastLoadedUserId='';stopSceneAudio();const host=$('bcCcProjectBloodCampaign');if(host)host.textContent='ЗАГРУЖАЕМ ДАННЫЕ PROJECT BLOOD…'}
window.addEventListener('bc:auth-state',e=>{const nextAuthenticated=!!e.detail?.authenticated,next=nextAuthenticated?String(window.BloodChaosAuth?.userId||e.detail?.userId||''):'';if(!nextAuthenticated||next!==activeUserId){activeUserId=next;resetCampaignAccount()}authenticated=nextAuthenticated;if(authenticated&&isCommandCenterActive())refresh()});
window.addEventListener('bc:auth-identity',e=>{const next=String(window.BloodChaosAuth?.userId||e.detail?.userId||'');if(next===activeUserId)return;activeUserId=next;authenticated=!!window.BloodChaosAuth?.isAuthenticated&&!!next;resetCampaignAccount();if(authenticated&&isCommandCenterActive())refresh(true)});
window.addEventListener('bc:command-center-updated',e=>{if(e.detail?.source!=='campaign'&&isCommandCenterActive())refresh(true)});
window.addEventListener('bc-view-changed',()=>{if(isCommandCenterActive())refresh()});
window.addEventListener('focus',()=>{if(isCommandCenterActive()&&document.visibilityState!=='hidden')refresh()});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState!=='hidden'&&isCommandCenterActive())refresh()});
if(authenticated&&isCommandCenterActive())refresh(true);
})();