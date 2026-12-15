/* BLOODCHAOS PET EXPANSION · companion bond, habitat and field journal */
(()=> {
 'use strict';
 const $=s=>document.querySelector(s),now=()=>Date.now();
 const root=$('#pet'),panel=$('.pet-personality-panel');
 if(!root||!panel)return;
 const themes={
  emerald:{name:'ИЗУМРУДНЫЙ АНГАР',icon:'✦',desc:'Тёплый основной ангар'},
  arctic:{name:'АРКТИЧЕСКАЯ БАЗА',icon:'❄',desc:'Холодный свет и морозная сталь'},
  inferno:{name:'КРАСНАЯ КУЗНИЦА',icon:'♨',desc:'Тёплое свечение и красная броня'},
  midnight:{name:'НОЧНОЙ ДОЗОР',icon:'☾',desc:'Тёмный ночной режим'},
  aurora:{name:'СЕВЕРНОЕ СИЯНИЕ',icon:'✧',desc:'Бирюзовое сияние ангара'}
 };
 const ranks=[
  {min:0,name:'НОВОБРАНЕЦ',desc:'Вы только начинаете службу вместе.'},
  {min:20,name:'ЗНАКОМЫЙ',desc:'Питомец уже узнаёт привычки командира.'},
  {min:50,name:'НАДЁЖНЫЙ НАПАРНИК',desc:'Вы всё чаще действуете как единый экипаж.'},
  {min:100,name:'ВЕРНЫЙ БОЕЦ',desc:'Между вами сформировалось настоящее доверие.'},
  {min:180,name:'БОЕВОЙ БРАТ',desc:'Вы прошли вместе немало испытаний.'},
  {min:300,name:'ЛЕГЕНДА ЭКИПАЖА',desc:'Связь, достойная истории BLOODCHAOS.'}
 ];
 const actions={
  petFeed:'Командир покормил питомца',
  petPlay:'Совместная игра',
  petDance:'Танцевальное шоу',
  petSing:'Питомец исполнил мелодию',
  petDailyGift:'Получен подарок дня',
  petTrick:'Питомец показал трюк',
  petPatrol:'Боевой патруль',
  petSecretEvent:'Найдено секретное событие',
  petTrainingStart:'Начата тренировка на полигоне',
  petExpeditionStart:'Началась операция «Красный рубеж»'
 };
 let userId='guest',state={theme:'emerald',callSign:'',journal:[]},lastRank='';
 const storageKey=()=> 'bc_pet_expansion_v1:'+userId;
 const safeRead=()=>{
  try{
   const v=JSON.parse(localStorage.getItem(storageKey())||'{}');
   return {theme:themes[v.theme]?v.theme:'emerald',callSign:typeof v.callSign==='string'?v.callSign.slice(0,20):'',journal:Array.isArray(v.journal)?v.journal.filter(x=>x&&typeof x.text==='string').slice(0,30):[]};
  }catch(e){return {theme:'emerald',callSign:'',journal:[]}}
 };
 const persist=()=>{try{localStorage.setItem(storageKey(),JSON.stringify(state))}catch(e){}};
 const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n};
 const card=el('section','pet-expansion-card');card.id='petExpansionCard';
 const head=el('div','pet-expansion-head');head.append(el('small','', 'COMPANION SYSTEM · NEXT GENERATION'),el('b','', 'СВЯЗЬ И ЛИЧНЫЙ АНГАР'));card.append(head);
 const bond=el('div','pet-bond-panel');bond.append(el('div','pet-expansion-label','УРОВЕНЬ ДОВЕРИЯ'));
 const bondTop=el('div','pet-bond-top');const rankName=el('b','pet-bond-rank','НОВОБРАНЕЦ'),bondValue=el('span','pet-bond-value','0 / 20');bondTop.append(rankName,bondValue);bond.append(bondTop);
 const bondTrack=el('div','pet-expansion-track');const bondFill=el('i');bondTrack.append(bondFill);bond.append(bondTrack);
 const rankDesc=el('p','pet-expansion-copy','Вы только начинаете службу вместе.');bond.append(rankDesc);
 const stats=el('div','pet-companion-stats');bond.append(stats);const callSignDisplay=el('div','pet-callsign-display');callSignDisplay.textContent='ПОЗЫВНОЙ: НЕ НАЗНАЧЕН';bond.append(callSignDisplay);card.append(bond);
 const habitat=el('div','pet-habitat-panel');habitat.append(el('div','pet-expansion-label','ОФОРМЛЕНИЕ АНГАРА'));
 const themeGrid=el('div','pet-habitat-grid');
 Object.entries(themes).forEach(([id,t])=>{const b=el('button','pet-habitat-choice');b.type='button';b.dataset.habitat=id;b.append(el('span','',t.icon),el('b','',t.name),el('small','',t.desc));themeGrid.append(b)});
 habitat.append(themeGrid);
 const call=el('div','pet-callsign');const callLabel=el('label','','ПОЗЫВНОЙ ПИТОМЦА');callLabel.htmlFor='petCallSign';
 const callRow=el('div','pet-callsign-row');const callInput=el('input');callInput.id='petCallSign';callInput.maxLength=20;callInput.placeholder='Например: БРОНЯ';callInput.autocomplete='off';const callSave=el('button','','СОХРАНИТЬ');callSave.type='button';callRow.append(callInput,callSave);call.append(callLabel,callRow);habitat.append(call);card.append(habitat);
 const journal=el('div','pet-journal-panel');const journalHead=el('div','pet-journal-head');journalHead.append(el('b','','ЖУРНАЛ ЭКИПАЖА'),el('span','pet-journal-count','0 / 30'));journal.append(journalHead);
 const journalList=el('div','pet-journal-list');journalList.append(el('p','pet-journal-empty','Здесь будут появляться записи о ваших совместных занятиях.'));journal.append(journalList);
 const clear=el('button','pet-journal-clear','ОЧИСТИТЬ ЛОКАЛЬНЫЙ ЖУРНАЛ');clear.type='button';journal.append(clear);card.append(journal);
 panel.insertAdjacentElement('afterend',card);
 function applyTheme(){
  root.dataset.petHabitat=state.theme;
  themeGrid.querySelectorAll('button').forEach(b=>b.classList.toggle('active',b.dataset.habitat===state.theme));
 }
 function getPet(){return window.BloodChaosPetState&&typeof window.BloodChaosPetState==='object'?window.BloodChaosPetState:{}}
 function paintBond(){
  const p=getPet(),value=Math.max(0,Number(p.bond)||0);
  let current=ranks[0],next=null;
  for(let i=0;i<ranks.length;i++){if(value>=ranks[i].min)current=ranks[i];else{next=ranks[i];break}}
  const floor=current.min,ceil=next?next.min:current.min+100;
  const progress=next?Math.max(0,Math.min(100,(value-floor)/(ceil-floor)*100)):100;
  rankName.textContent=current.name;bondValue.textContent=next?(value+' / '+next.min):('МАКС · '+value);
  bondFill.style.width=progress+'%';rankDesc.textContent=current.desc+(next?' Следующий ранг: '+next.name+'.':' Максимальный ранг достигнут.');
  const level=Math.max(1,Number(p.level)||1),h=Math.max(0,Math.min(100,Number(p.happiness)||0)),energy=Math.max(0,Math.min(100,Number(p.energy)||0));
  const rows=[['УРОВЕНЬ',level],['НАСТРОЕНИЕ',h+'%'],['ЭНЕРГИЯ',energy+'%']];
  stats.replaceChildren(...rows.map(([k,v])=>{const d=el('div','pet-companion-stat');d.append(el('small','',k),el('b','',String(v)));return d}));
  const activity=[['ИГРЫ',p.plays],['КОРМЛЕНИЯ',p.feeds],['ТАНЦЫ',p.dances],['ТРЮКИ',p.tricks]].sort((a,b)=>(Number(b[1])||0)-(Number(a[1])||0))[0];
  const fav=activity&&Number(activity[1])>0?activity[0]:'ПОКА НЕ ОПРЕДЕЛЕНО';
  const favorite=el('div','pet-companion-stat pet-companion-favorite');favorite.append(el('small','', 'ЛЮБИМОЕ ЗАНЯТИЕ'),el('b','',fav));stats.append(favorite);
  if(lastRank&&lastRank!==current.name){const speech=$('#petSpeech');if(speech)speech.textContent='Командир, наша связь стала крепче! Новый ранг: '+current.name+'.'}
  lastRank=current.name;
 }
 function paintJournal(){
  journalHead.querySelector('.pet-journal-count').textContent=state.journal.length+' / 30';
  journalList.replaceChildren();
  if(!state.journal.length){journalList.append(el('p','pet-journal-empty','Здесь будут появляться записи о ваших совместных занятиях.'));return}
  state.journal.slice(0,8).forEach(item=>{
   const row=el('div','pet-journal-entry'),date=el('time','',new Date(item.at).toLocaleString('ru-RU',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}));
   row.append(el('span','',item.text),date);journalList.append(row);
  });
 }
 function addJournal(text){
  state.journal.unshift({text,at:now()});state.journal=state.journal.slice(0,30);persist();paintJournal();
 }
 themeGrid.addEventListener('click',e=>{const b=e.target.closest('[data-habitat]');if(!b||!themes[b.dataset.habitat])return;state.theme=b.dataset.habitat;persist();applyTheme()});
 callInput.addEventListener('input',()=>{callInput.value=callInput.value.replace(/[<>]/g,'').slice(0,20)});
 callSave.addEventListener('click',()=>{state.callSign=callInput.value.trim();persist();paintCallSign();const name=state.callSign||'БЕЗ ПОЗЫВНОГО';const speech=$('#petSpeech');if(speech)speech.textContent='Принято, командир. Мой позывной теперь: '+name+'.';});
 function paintCallSign(){callSignDisplay.textContent='ПОЗЫВНОЙ: '+(state.callSign||'НЕ НАЗНАЧЕН')}
 clear.addEventListener('click',()=>{if(!window.confirm('Очистить только локальный журнал питомца? Игровой прогресс и облачное сохранение не изменятся.'))return;state.journal=[];persist();paintJournal()});
 document.addEventListener('click',e=>{
  const b=e.target.closest('button[id]');
  if(!b||!actions[b.id])return;
  window.setTimeout(()=>addJournal(actions[b.id]),700);
 },true);
 function refresh(){paintBond();applyTheme()}
 function setUser(){
  const next=window.BloodChaosAuth&&window.BloodChaosAuth.isAuthenticated&&window.BloodChaosAuth.userId?String(window.BloodChaosAuth.userId):'guest';
  if(next===userId)return;
  userId=next;state=safeRead();callInput.value=state.callSign;lastRank='';refresh();paintCallSign();paintJournal();
 }
 window.addEventListener('bc:auth-state',setUser);
 setUser();refresh();paintJournal();
 window.setInterval(()=>{if(!document.hidden)paintBond()},1800);
})();
