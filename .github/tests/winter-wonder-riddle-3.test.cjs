const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');

test('Winter Wonder exposes ten daily riddles with a visible progress counter and next-question action',()=>{
 const ui=read('bloodchaos-ban/app/src/main/assets/www/winter-wonder-3.js');
 const css=read('bloodchaos-ban/app/src/main/assets/www/winter-wonder-3.css');
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 assert.ok(ui.includes('ЗАГАДКИ ДНЯ'));
 assert.ok(html.includes('id="treeRiddleJump"'));
 assert.ok(ui.includes("const riddleJumpButton=$('treeRiddleJump');if(riddleJumpButton)riddleJumpButton.addEventListener('click'"),'the daily-riddle shortcut must have a direct click binding');
 assert.ok(ui.includes('window.BloodChaosOpenWinterRiddles=openDailyRiddles'),'the daily-riddle action must be exposed for a reliable direct button binding');
 assert.ok(ui.includes("card.style.display='block'"),'opening the challenge must explicitly reveal the riddle card');
 assert.ok(ui.includes("withRiddleTimeout(window.BloodChaosWinterRiddleAPI.action('load'))"),'a hung initial server request must time out and leave retry available');
 assert.ok(ui.includes('event.preventDefault();event.stopPropagation();openDailyRiddles();'),'the button tap must invoke the daily-riddle action directly');
 assert.ok(!ui.includes("if(!window.BloodChaosAuth?.isAuthenticated){q.textContent='Загадки доступны после входа"),'startup auth races must not silently block the riddle request');
 assert.ok(ui.includes("block:'center'"),'the daily-riddle shortcut must bring the challenge into the center of the viewport');
 assert.ok(ui.includes("riddleLoaded=false;void loadRiddle()"),'the shortcut must explicitly retry the daily round');
 assert.ok(ui.includes("if(status)status.textContent=riddleLoading?'Загружаем вопрос с сервера…':'Открываем загадки дня…'"),'the daily-riddle entry button must give immediate feedback');
 assert.ok(ui.includes('if(riddleLoading)return;'),'repeated taps must not start overlapping riddle requests');
 assert.ok(ui.includes("button.textContent='ПОВТОРИТЬ ЗАГРУЗКУ'"),'a failed riddle request must leave a usable retry action');
 assert.ok(ui.includes('ЗАГАДКА 1 ИЗ 10'));
 assert.ok(ui.includes('СЛЕДУЮЩАЯ ЗАГАДКА'));
 assert.ok(ui.includes('Одна попытка на эту загадку'));
 assert.ok(ui.includes('остальные загадки всё ещё доступны'));
 assert.ok(ui.includes('completedCount'));
 assert.ok(ui.includes('bcoinAwarded'));
 assert.ok(css.includes('winter-riddle-progress'));
 assert.ok(css.includes('winter-riddle-title-row'));
 for(const old of ['Одна попытка. Верный ответ принесёт','Сегодня второй попытки не будет','Следующая загадка появится завтра'])assert.ok(!ui.includes(old),old);
});

test('Daily riddle answers are server-validated, each question is attempted once, and wrong answers do not block later questions',()=>{
 const sql=read('bloodchaos-ban/supabase/migrations/20261223014740_bc_winter_riddle_round_v2.sql');
 const online=read('bloodchaos-ban/app/src/main/assets/www/online.js');
 for(const s of ['primary key (user_id, riddle_day, riddle_number)','check (riddle_number between 1 and 10)','generate_series(1,10)','p_question_number<>v_question_number','on conflict(user_id,riddle_day,riddle_number) do nothing','case when v_correct then 50 else 0 end','lifetime_earned=lifetime_earned+50','bc_coin_ledger','v_completed=10'])assert.ok(sql.includes(s),s);
 assert.ok(online.includes("bc_winter_riddle_round_action"));
 assert.ok(online.includes("window.addEventListener('bc:supabase-ready',onReady)"),'the riddle RPC must wait only for the Supabase client, not the unrelated post-login migration');
 assert.ok(online.includes("const sessionResult=await client.auth.getSession()"),'the riddle RPC must check the actual Supabase session directly');
 assert.ok(online.includes("window.dispatchEvent(new Event('bc:supabase-ready'))"),'the Supabase client must announce readiness immediately after creation');
 assert.ok(online.includes("void bloodAuthChanged();await syncProfile()"),'auth readiness must be announced before profile and background login work');
 assert.ok(online.includes("window.setTimeout(()=>resolve({data:null,error:{message:'PROFILE_LOOKUP_TIMEOUT'}}),4000)"),'profile lookup must not hold login on a slow profile query for eight seconds');
 assert.ok(online.includes('p_question_number:questionNumber'));
 assert.ok(!online.includes("bc_winter_riddle_action',{p_action:action,p_answer:answer}"));
});

test('Tree keeps five 3D tanks and each lighting scene has a strong distinct colour and glow',()=>{
 const bridge=read('bloodchaos-ban/app/src/main/assets/www/tree-3d.js');
 const css=read('bloodchaos-ban/app/src/main/assets/www/style.css');
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 const app=read('bloodchaos-ban/app/src/main/assets/www/app.js');
 assert.ok(bridge.includes('function decorateTank'));
 assert.ok(bridge.includes('СЕВЕРНЫЙ ПРИЗРАК'));
 assert.ok(bridge.includes('БАГРОВЫЙ СТРАЖ'));
 assert.ok(bridge.includes('tankModels.push(tank)'));
 assert.ok(bridge.includes('holidayBeacon.intensity'));
 assert.ok(bridge.includes('THREE.WebGLRenderer'));
 assert.ok(bridge.includes('currentScene'));
 assert.ok(bridge.includes('giftGroup.visible=true'),'gift boxes must be visible in the showroom');
 assert.ok(bridge.includes('miniGroup.visible=true'),'default bauble ornaments must be visible in the showroom');
 assert.ok(bridge.includes('for(let i=0;i<136;i++)'),'the tree must retain its glowing garland bulbs');
 assert.ok(bridge.includes('for(let i=0;i<44;i++)'),'the tree must render its default baubles');
 assert.ok(bridge.includes('auto=rotationPreference()'),'3D rotation must follow the saved auto-rotation preference');
 assert.ok(app.includes("auto:true,autoPreferenceSet:true"),'auto-rotation must be enabled for first-time users');
 assert.ok(app.includes('window.BloodChaosSetTreeAutoRotate=enabled=>'),'2D and 3D auto-rotation controls must stay synchronized');
 assert.ok(bridge.includes('applyScene(initialScene)'));
 for(const scene of ['warm','aurora','night'])assert.ok(css.includes('.hero.tree-scene-'+scene));
 assert.ok(html.includes('ПОЛЕЗНЫЕ ТЕМЫ ДЛЯ КОМАНДИРА'));
 assert.ok(!html.includes('НАЖМИ НА ТАНК, ЧТОБЫ ВЫСТРЕЛИТЬ.'));
});

test('Useful Tanks Blitz tips rotate without claiming unavailable integrations are already active',()=>{
 const ui=read('bloodchaos-ban/app/src/main/assets/www/winter-wonder-3.js');
 for(const phrase of ['ПРОФИЛЬ И СТАТИСТИКА','УМНЫЕ ЦЕЛИ','БРОНЯ И ПРОБИТИЕ','ТАКТИКА','КЛАНОВЫЙ ЦЕНТР','ПОДБОР ТЕХНИКИ','МОДИФИКАЦИИ'])assert.ok(ui.includes(phrase),phrase);
 assert.ok(ui.includes('setInterval'));
});


test('Tik Blood fully stops on navigation and Android background without touching BLOODCHAOS MUSIC',()=>{
 const tik=read('bloodchaos-ban/app/src/main/assets/www/tik-blood.js');
 const app=read('bloodchaos-ban/app/src/main/assets/www/app.js');
 const native=read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/MainActivity.java');
 assert.ok(tik.includes('window.addEventListener("bc:app-background", deactivateFeed)'),'Tik Blood must stop on native Activity pause');
 assert.ok(tik.includes('soundtrack.pause()'),'Tik Blood soundtrack must pause on exit');
 assert.ok(tik.includes('soundtrack.removeAttribute("src")'),'Tik Blood soundtrack source must be released');
 assert.ok(tik.includes('lifecycleGeneration++'),'leaving the page must invalidate any pending media play promise');
 assert.ok(tik.includes('generation !== lifecycleGeneration || !isPageActive()'),'late video/audio play promises must not restart playback after exit');
 assert.ok(tik.includes('videos = [];')&&tik.includes('index = 0;')&&tik.includes('feedStarted = false;')&&tik.includes('lastFeedAt = 0;'),'the next Tik Blood entry must start a fresh feed');
 assert.ok(app.includes("if(activeView==='tikblood'&&target!=='tikblood'&&typeof window.BCTikBloodCleanup==='function')"),'leaving Tik Blood must synchronously invoke its cleanup');
 assert.ok(native.includes("window.dispatchEvent(new Event('bc:app-background'));"),'Android onPause must notify the WebView before pausing timers');
 assert.ok(native.includes('BloodChaosMusicBackgroundActive&&window.BloodChaosMusicBackgroundActive()'),'background BLOODCHAOS MUSIC keep-alive decision must remain intact');
});
