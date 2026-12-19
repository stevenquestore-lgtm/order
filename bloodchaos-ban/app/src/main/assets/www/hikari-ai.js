(()=>{'use strict';
 const $=id=>document.getElementById(id);
 const button=$('hikariListenButton'),status=$('hikariVoiceStatus'),bubble=$('petSpeech'),replyShell=$('hikariReplyShell'),stopButton=$('hikariStopSpeaking'),guideExplainButton=$('hikariGuideExplain'),guideStepsButton=$('hikariGuideSteps'),guideNextButton=$('hikariGuideNext'),guideErrorButton=$('hikariGuideError'),chatForm=$('hikariChatForm'),chatInput=$('hikariChatInput'),chatLog=$('hikariChatLog'),chatSend=$('hikariChatSend');
 if(!button||!status||!bubble)return;
 const setReply=text=>{bubble.textContent=String(text||'');if(replyShell)replyShell.hidden=!bubble.textContent.trim();bubble.scrollTop=0};
 const renderChat=(items=history)=>{if(!chatLog)return;const visible=items.slice(-10);if(visible.length&&visible[visible.length-1].role==='assistant')visible.pop();chatLog.replaceChildren();if(!visible.length){const empty=document.createElement('div');empty.className='hikari-chat-empty';empty.textContent='Начни разговор с Хикари. Можно спросить о чём угодно.';chatLog.appendChild(empty);return}visible.forEach(item=>{const row=document.createElement('div');row.className='hikari-chat-message '+(item.role==='user'?'from-user':'from-hikari');const who=document.createElement('span');who.className='hikari-chat-author';who.textContent=item.role==='user'?'ТЫ':'ХИКАРИ';const body=document.createElement('p');body.textContent=item.content;row.append(who,body);chatLog.appendChild(row)});chatLog.scrollTop=chatLog.scrollHeight};
 const setSpeaking=value=>{const active=!!value;if(replyShell)replyShell.classList.toggle('is-speaking',active);if(stopButton)stopButton.hidden=!active};
 window.HikariReplyUI={show:setReply,setSpeaking};
 window.HikariAI=Object.freeze({ask:askHikari});
 if(stopButton)stopButton.addEventListener('click',()=>{voiceStopRequested=true;try{window.HikariVoice?.stop()}catch(e){}setSpeaking(false);setStatus('Озвучка Хикари остановлена. Текст ответа сохранён.')});
 const accountId=()=>{try{const auth=window.BloodChaosAuth;return auth?.isAuthenticated&&auth.userId?String(auth.userId):'guest'}catch(e){return 'guest'}};
 const historyKey=(id=accountId())=> 'bc_hikari_ai_dialogue_'+id;
 let historyAccount=accountId(),sessionGeneration=0;
 const isCurrentSession=(generation,account)=>generation===sessionGeneration&&account===historyAccount&&account===accountId();
 const context='Хикари — виртуальная AI-напарница внутри приложения BLOODCHAOS. Пользователь — командир, обращайся к нему естественно и по-дружески. Хикари говорит от первого лица, помнит ход текущего диалога, интересуется делами командира и помогает с BLOODCHAOS, играми и обычными вопросами. Важно: пользователь говорит голосом, ответ показывай крупным текстом рядом с персонажем и обязательно озвучивай тем же постоянным голосом Хикари, если голос включён. Для выразительной озвучки можешь поставить в самом начале один служебный маркер [laughs], [whispers] или [sad], только если эмоция действительно подходит; маркер не показывай в видимом тексте. Отвечай по-русски, живо, подробно и содержательно: обычно 2–4 абзаца, но не растягивай простые ответы. Не утверждай, что слышишь или видишь что-либо помимо распознанного текста. Не выдумывай действия, которые приложение якобы выполнило.';
 const teachingRules='РЕЖИМ HIKARI 2.0 — УЧИТЕЛЬ И ПРОВОДНИК. Если командир спрашивает о разделе приложения, объясняй его простыми словами и давай короткую последовательность действий. Для инструкций используй нумерованные шаги и точные названия видимых кнопок. Сначала учитывай текущий раздел из контекста. Не придумывай функции, элементы интерфейса, состояние аккаунта или результаты операций. Не выполняй и не обещай покупки, траты BCoin, получение наград, удаление данных, смену аккаунта или сетевые настройки; такие действия пользователь подтверждает сам в интерфейсе. Если данных недостаточно, задай один конкретный уточняющий вопрос. Если операция могла завершиться после тайм-аута, попроси проверить баланс и историю, а не повторять действие вслепую. Когда доступен серверный снимок игрового прогресса, используй его как подтверждённое состояние аккаунта и объясняй механику по руководству; не смешивай его с локальными учебными отметками. Серверный снимок игрового прогресса не содержит BCoin. Если в контексте отдельно присутствует свежий снимок BCOIN CENTRAL, используй его только для ответа о балансе и истории; он доступен только для чтения. Не выполняй покупки, списания или выдачу наград.';
 let history=[],busy=false,listening=false,recognition=null,lastSpokenAnswer='',lastSpokenEmotion='',voiceStopRequested=false;
 const retryVoiceButton=document.createElement('button');retryVoiceButton.type='button';retryVoiceButton.textContent='↻ ПОВТОРИТЬ ОЗВУЧКУ ХИКАРИ';retryVoiceButton.hidden=true;retryVoiceButton.style.cssText='display:none;margin:8px 0;padding:10px 14px;border:1px solid currentColor;border-radius:10px;background:transparent;color:inherit;font-weight:700;cursor:pointer';status.insertAdjacentElement('afterend',retryVoiceButton);
 async function speakLastAnswer(){if(!lastSpokenAnswer||!window.HikariVoice?.speakDynamic)return;voiceStopRequested=false;retryVoiceButton.hidden=true;retryVoiceButton.style.display='none';setStatus('Хикари снова пытается озвучить ответ…');const ok=await window.HikariVoice.speakDynamic(lastSpokenAnswer,bubble,lastSpokenEmotion,setSpeaking);if(voiceStopRequested){setStatus('Озвучка Хикари остановлена.');return}if(ok){setStatus('Хикари ответила · голос Хикари');}else{setStatus('Не получилось озвучить. Попробуй ещё раз.');retryVoiceButton.hidden=false;retryVoiceButton.style.display='inline-block'}}
 retryVoiceButton.addEventListener('click',speakLastAnswer);
 const loadHistory=account=>{try{const saved=JSON.parse(localStorage.getItem(historyKey(account))||'[]');return Array.isArray(saved)?saved.filter(x=>x&&['user','assistant'].includes(x.role)&&typeof x.content==='string').slice(-12):[]}catch(e){return []}};
 history=loadHistory(historyAccount);
 const save=(account=historyAccount,items=history)=>{try{localStorage.setItem(historyKey(account),JSON.stringify(items.slice(-12)))}catch(e){}};
 const setStatus=(text)=>{status.textContent=text};
 const setListening=value=>{listening=!!value;button.setAttribute('aria-pressed',String(listening));button.textContent=listening?'🎙 СЛУШАЮ ТЕБЯ…':'🎙 ГОВОРИТЬ С ХИКАРИ'};
 const setBusy=value=>{busy=!!value;button.disabled=busy;if(chatInput)chatInput.disabled=busy;if(chatSend)chatSend.disabled=busy||!chatInput?.value.trim();button.textContent=busy?'ХИКАРИ ДУМАЕТ…':(listening?'🎙 СЛУШАЮ ТЕБЯ…':'🎙 ГОВОРИТЬ С ХИКАРИ')};
 async function askHikari(transcript){
  const question=String(transcript||'').trim();if(!question||busy)return;
  const requestAccount=historyAccount,requestGeneration=sessionGeneration,requestHistory=history;
  const isCurrent=()=>isCurrentSession(requestGeneration,requestAccount);
  setListening(false);setBusy(true);setReply('Я услышала тебя, командир. Сейчас подумаю над ответом…');setStatus('Ты: '+question);
  requestHistory.push({role:'user',content:question});while(requestHistory.length>12)requestHistory.shift();save(requestAccount,requestHistory);renderChat(requestHistory);
  const wantsCoachAnalysis=/разбери ошибку|разбор ошибки|почему ошибка|что пошло не так|последн.*ошибк|диагностируй ошибку|разбери последнюю попытку|проанализируй мои действия|что я сделал не так|разбор моей попытки/i.test(question);
  try{
   const learningCommand=await window.HikariLearning?.handleRequest?.(question);
   if(!isCurrent())return;
   if(learningCommand?.handled){
    const answer=String(learningCommand.answer||'').trim();if(!answer)throw new Error('Не удалось обработать учебный профиль.');
    if(!isCurrent())return;requestHistory.push({role:'assistant',content:answer});while(requestHistory.length>12)requestHistory.shift();save(requestAccount,requestHistory);renderChat(requestHistory);setReply(answer);
    if(window.HikariVoice&&typeof window.HikariVoice.speakDynamic==='function'){
     lastSpokenAnswer=answer;lastSpokenEmotion='';retryVoiceButton.hidden=true;retryVoiceButton.style.display='none';voiceStopRequested=false;
     setStatus('Хикари отвечает…');window.HikariVoice.speakDynamic(answer,bubble,'',setSpeaking).then(ok=>{if(voiceStopRequested||!isCurrent())return;if(ok)setStatus('Хикари ответила · голос Хикари');else{setStatus('Ответ сохранён текстом · озвучку можно повторить.');retryVoiceButton.hidden=false;retryVoiceButton.style.display='inline-block'}}).catch(()=>{if(voiceStopRequested||!isCurrent())return;setStatus('Ответ сохранён текстом · озвучку можно повторить.');retryVoiceButton.hidden=false;retryVoiceButton.style.display='inline-block'});
    }else setStatus('Хикари ответила текстом · голосовой модуль недоступен');
    return;
   }
   const memoryCommand=window.HikariMemory?.handleRequest?.(question);
   if(memoryCommand?.handled){
    const answer=String(memoryCommand.answer||'').trim();if(!answer)throw new Error('Не удалось обработать команду памяти.');
    if(!isCurrent())return;requestHistory.push({role:'assistant',content:answer});while(requestHistory.length>12)requestHistory.shift();save(requestAccount,requestHistory);renderChat(requestHistory);setReply(answer);
    if(window.HikariVoice&&typeof window.HikariVoice.speakDynamic==='function'){
     lastSpokenAnswer=answer;lastSpokenEmotion='';retryVoiceButton.hidden=true;retryVoiceButton.style.display='none';voiceStopRequested=false;
     setStatus('Хикари отвечает…');window.HikariVoice.speakDynamic(answer,bubble,'',setSpeaking).then(ok=>{if(voiceStopRequested||!isCurrent())return;if(ok)setStatus('Хикари ответила · голос Хикари');else{setStatus('Ответ сохранён текстом · озвучку можно повторить.');retryVoiceButton.hidden=false;retryVoiceButton.style.display='inline-block'}}).catch(()=>{if(voiceStopRequested||!isCurrent())return;setStatus('Ответ сохранён текстом · озвучку можно повторить.');retryVoiceButton.hidden=false;retryVoiceButton.style.display='inline-block'});
    }else setStatus('Хикари ответила текстом · голосовой модуль недоступен');
    return;
   }
   const localGuide=wantsCoachAnalysis?null:window.HikariGuide?.handleRequest?.(question);
   if(localGuide&&localGuide.handled){
    const answer=String(localGuide.answer||'').trim();if(localGuide.stop){setReply(answer||'Озвучка остановлена.');setStatus('Озвучка остановлена · я слушаю');return;}if(!answer)throw new Error('Не удалось подготовить подсказку по разделу.');
    if(!isCurrent())return;requestHistory.push({role:'assistant',content:answer});while(requestHistory.length>12)requestHistory.shift();save(requestAccount,requestHistory);renderChat(requestHistory);setReply(answer);
    if(window.HikariVoice&&typeof window.HikariVoice.speakDynamic==='function'){
     lastSpokenAnswer=answer;lastSpokenEmotion='';retryVoiceButton.hidden=true;retryVoiceButton.style.display='none';
     setStatus('Хикари объясняет раздел…');voiceStopRequested=false;
     window.HikariVoice.speakDynamic(answer,bubble,'',setSpeaking).then(ok=>{if(voiceStopRequested||!isCurrent())return;if(ok)setStatus('Хикари ответила · голос Хикари');else{setStatus('Не получилось озвучить. Хикари ждёт повторной попытки.');retryVoiceButton.hidden=false;retryVoiceButton.style.display='inline-block'}}).catch(()=>{if(voiceStopRequested||!isCurrent())return;setStatus('Не получилось озвучить. Хикари ждёт повторной попытки.');retryVoiceButton.hidden=false;retryVoiceButton.style.display='inline-block'});
    }else setStatus('Хикари ответила текстом · голосовой модуль недоступен');
    return;
   }
   if(!window.BloodChaosOnline||typeof window.BloodChaosOnline.askBloodAI!=='function')throw new Error('BLOOD AI ещё подключается. Проверь интернет и повтори.');
   const memoryContext=window.HikariMemory?.context?.()||'';
   const learningContext=await window.HikariLearning?.getContext?.()||'';
   if(!isCurrent())return;
   const companionEvent=window.HikariPersonality?.state?.lastGameEvent,companionContext=companionEvent&&Date.now()-Number(companionEvent.at)<6*60*60*1000?'ПОСЛЕДНЕЕ ИГРОВОЕ СОБЫТИЕ ХИКАРИ: '+String(companionEvent.label||companionEvent.type||'событие')+'. '+String(companionEvent.line||''):'';
   const liveContext=(window.HikariGuide?.getContext?.()||'')+'\n\n'+(window.HikariCoach?.getContext?.()||'')+'\n\n'+learningContext+'\n\n'+companionContext;
   const reply=await window.BloodChaosOnline.askBloodAI(requestHistory.slice(-12),context+'\n\n'+teachingRules+'\n\n'+memoryContext+'\n\n'+liveContext,'hikari');
   if(!isCurrent())return;
   const rawAnswer=String(reply||'').trim();const emotionMatch=rawAnswer.match(/^\[(laughs|whispers|sad)\]\s*/i);const emotion=emotionMatch?emotionMatch[1].toLowerCase():'';const answer=rawAnswer.replace(/^\[(laughs|whispers|sad)\]\s*/i,'').trim();if(!answer)throw new Error('Хикари пока не смогла сформировать ответ.');
   if(!isCurrent())return;requestHistory.push({role:'assistant',content:answer});while(requestHistory.length>12)requestHistory.shift();save(requestAccount,requestHistory);renderChat(requestHistory);
   setReply(answer);
   if(window.HikariVoice&&typeof window.HikariVoice.speakDynamic==='function'){
    lastSpokenAnswer=answer;lastSpokenEmotion=emotion;retryVoiceButton.hidden=true;retryVoiceButton.style.display='none';
    setStatus('Хикари отвечает своим голосом…');
    voiceStopRequested=false;window.HikariVoice.speakDynamic(answer,bubble,emotion,setSpeaking).then(ok=>{if(voiceStopRequested||!isCurrent())return;if(ok)setStatus('Хикари ответила · голос Хикари');else{setStatus('Не получилось озвучить. Хикари ждёт повторной попытки.');retryVoiceButton.hidden=false;retryVoiceButton.style.display='inline-block'}}).catch(()=>{if(voiceStopRequested||!isCurrent())return;setStatus('Не получилось озвучить. Хикари ждёт повторной попытки.');retryVoiceButton.hidden=false;retryVoiceButton.style.display='inline-block'});
   }else setStatus('Хикари ответила текстом · голосовой модуль недоступен');
  }catch(error){if(!isCurrent())return;requestHistory.pop();save(requestAccount,requestHistory);renderChat(requestHistory);if(chatInput){chatInput.value=question;if(chatSend)chatSend.disabled=false}const localFallback=wantsCoachAnalysis?window.HikariCoach?.explainLastError?.():'';setReply('Командир, я не смогла подключиться к BLOOD AI. '+(error&&error.message?error.message:'Проверь интернет и попробуй ещё раз.')+(localFallback?'\n\nЛокальный разбор того, что удалось зафиксировать:\n'+localFallback:''));setStatus('Нет соединения с BLOOD AI');}
  finally{if(isCurrent())setBusy(false)}
 }
 function handleNative(state,text){
  if(state==='listening'){setListening(true);setStatus('Слушаю тебя, командир…');return}
  if(state==='level'){if(text)setStatus(text);return}
  if(state==='partial'){if(text){setReply('Ты: '+text);setStatus('Слышу: '+text)}return}
  if(state==='processing'){setListening(false);setStatus('Распознаю твою фразу…');return}
  if(state==='result'){setListening(false);if(text)askHikari(text);else setStatus('Не расслышала. Попробуй ещё раз.');return}
  if(state==='error'){setListening(false);setStatus(text||'Не удалось распознать речь. Проверь разрешение микрофона.');return}
  if(state==='permission'){setStatus(text||'Разреши доступ к микрофону.');return}
  if(state==='stopped'){setListening(false);setStatus(text||'Прослушивание остановлено.');}
 }
 window.HikariVoiceInput={onNativeResult:handleNative};
 function startBrowserRecognition(){
  const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!Speech){setStatus('Голосовой ввод недоступен в этом браузере. Открой Хикари в приложении BLOODCHAOS.');return}
  try{
   recognition=new Speech();recognition.lang='ru-RU';recognition.interimResults=false;recognition.maxAlternatives=1;
   recognition.onstart=()=>{setListening(true);setStatus('Слушаю тебя, командир…')};
   recognition.onresult=event=>{const transcript=event.results?.[0]?.[0]?.transcript||'';setListening(false);if(transcript)askHikari(transcript);else setStatus('Не расслышала. Попробуй ещё раз.')};
   recognition.onerror=event=>{setListening(false);setStatus(event.error==='not-allowed'?'Разреши доступ к микрофону в настройках браузера.':'Не удалось распознать речь: '+event.error)};
   recognition.onend=()=>{if(listening)setListening(false)};
   recognition.start();
  }catch(error){setListening(false);setStatus('Не удалось включить микрофон. Попробуй ещё раз.')}
 }
 function startListening(){
  if(busy)return;
  if(listening)return;
  if(window.BloodChaos&&typeof window.BloodChaos.startVoiceRecognition==='function'){
   setStatus('Запрашиваю микрофон…');
   try{window.BloodChaos.startVoiceRecognition()}catch(e){setStatus('Не удалось запустить микрофон Android.')}
  }else startBrowserRecognition();
 }
 button.addEventListener('click',startListening);
 guideExplainButton?.addEventListener('click',()=>askHikari('Хикари, объясни текущий раздел простыми словами.'));
 guideStepsButton?.addEventListener('click',()=>askHikari('Хикари, проведи меня по текущему разделу пошагово.'));
 guideNextButton?.addEventListener('click',()=>askHikari('Хикари, что мне делать дальше? Проверь текущие задания и прогресс на экране.'));
 guideErrorButton?.addEventListener('click',()=>askHikari('Хикари, разбери последнюю обнаруженную ошибку и мои действия перед ней.'));
  const quickPrompts={
   hikariRandom:'Хикари, сейчас твоя очередь проявить инициативу. Не задавай обычный вопрос: придумай что-нибудь неожиданное и интересное, чего ты сама хочешь прямо сейчас. Расскажи от первого лица о своей идее, маленьком приключении или необычном желании. Будь живой, с характером, 2–4 абзаца.',
   hikariKnowledge:'Хикари, включи режим познания. Расскажи мне один действительно удивительный, проверяемый научный, исторический или технологический факт. Объясни простыми словами, почему это так, добавь неожиданный вывод и задай в конце короткую загадку по теме. Не выдумывай факты.',
   hikariFun:'Хикари, устрой мне мини-шоу без дополнительных указаний: выбери сама один формат — смешной стендап, дружеский подкол, абсурдную сценку из ангара, мини-квиз или неожиданную историю. Сделай это остроумно и доброжелательно, не проси меня придумывать тему. В конце добавь эффектную реплику.'
  };
  Object.entries(quickPrompts).forEach(([id,prompt])=>$(id)?.addEventListener('click',()=>askHikari(prompt+' Выполни это как самостоятельную инициативу Хикари: не пересказывай инструкцию и не говори, что получил промпт.')));
 const switchAccount=()=>{const next=accountId();if(next===historyAccount)return;sessionGeneration++;historyAccount=next;history=loadHistory(next);busy=false;voiceStopRequested=true;lastSpokenAnswer='';lastSpokenEmotion='';try{recognition?.abort()}catch(e){}try{window.HikariVoice?.stop()}catch(e){}setListening(false);setBusy(false);setSpeaking(false);setReply('');setStatus(next==='guest'?'Гостевой диалог Хикари':'Диалог загружен для текущего аккаунта');renderChat(history)};
 window.addEventListener('bc:auth-state',switchAccount);
 window.addEventListener('bc:auth-identity',switchAccount);
 window.addEventListener('focus',switchAccount);
 if(history.length){const last=history.filter(x=>x.role==='assistant').slice(-1)[0];if(last)setReply(last.content)}
 renderChat();
 if(chatForm&&chatInput){chatForm.addEventListener('submit',event=>{event.preventDefault();const message=chatInput.value.trim();if(!message||busy)return;chatInput.value='';chatInput.style.height='auto';askHikari(message);});chatInput.addEventListener('input',()=>{chatInput.style.height='auto';chatInput.style.height=Math.min(chatInput.scrollHeight,132)+'px';if(chatSend)chatSend.disabled=busy||!chatInput.value.trim()});chatInput.addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing&&event.keyCode!==229){event.preventDefault();chatForm.requestSubmit()}});if(chatSend)chatSend.disabled=true;}
 setStatus('Голосовой ввод и текстовый чат готовы · BLOOD AI');
})();