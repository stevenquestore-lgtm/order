(()=>{'use strict';
 const $=id=>document.getElementById(id);
 const bridge=()=>window.BloodChaos&&typeof window.BloodChaos.musicPackStatus==='function'?window.BloodChaos:null;
 let state={installed:false,installedSha256:'',downloading:false,downloadedBytes:0,totalBytes:0,error:''};
 let config=null,poll=null,tikBloodDownloadGeneration=0,bundledTrackCount=0;
 const formatBytes=value=>{const n=Math.max(0,Number(value)||0);if(n<1024*1024)return Math.round(n/1024)+' KB';return (n/(1024*1024)).toFixed(1)+' MB'};
 const isTikBloodVisible=()=>{const page=$('tikblood');return !!(page&&!page.classList.contains('hidden')&&!document.hidden)};
 function canAttemptNetwork(){
  const native=bridge();
  if(native&&typeof native.networkStatus==='function'){
   try{const status=JSON.parse(native.networkStatus()||'{}');if(typeof status.internet==='boolean')return status.internet;if(typeof status.online==='boolean')return status.online}catch(_){}
  }
  return typeof navigator==='undefined'||navigator.onLine!==false;
 }
 async function fetchWithRetry(url,options={}){
  let lastError=null;
  for(let attempt=1;attempt<=3;attempt++){
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),9000);
   try{
    const response=await fetch(url,{...options,signal:controller.signal});
    if(response.ok||![408,425,429,500,502,503,504].includes(response.status))return response;
    lastError=new Error('HTTP '+response.status);
   }catch(error){
    lastError=error;
    if(!(error instanceof TypeError)&&error?.name!=='AbortError')throw error;
   }finally{clearTimeout(timer)}
   if(attempt<3)await new Promise(resolve=>setTimeout(resolve,attempt*500));
  }
  throw lastError||new Error('Сетевой запрос не выполнен');
 }
 function paintTikBlood(){
  const hint=$('tbLibraryHint'),progress=$('tbMusicPackProgress'),status=$('tbMusicPackStatus'),percentNode=$('tbMusicPackPercent'),fill=$('tbMusicPackProgressFill'),bytes=$('tbMusicPackBytes'),retry=$('tbMusicPackRetry');
  if(!hint||!progress||!status)return;
  const total=Math.max(0,Number(state.totalBytes)||Number(config&&config.size)||0);
  const done=Math.max(0,Number(state.downloadedBytes)||0);
  const percent=total>0?Math.min(100,Math.floor(done*100/total)):0;
  const current=!!(config&&state.installed&&state.installedSha256&&state.installedSha256.toLowerCase()===config.sha256.toLowerCase());
  if(!bridge()){hint.textContent='ПОЛНАЯ ОФЛАЙН-БИБЛИОТЕКА ДОСТУПНА В ANDROID-ПРИЛОЖЕНИИ';progress.classList.add('hidden');retry?.classList.add('hidden');return;}
  if(state.downloading){
   hint.textContent='ЗАГРУЖАЕТСЯ АРХИВ · ПРИ ПЕРЕХОДЕ В ДРУГОЙ РАЗДЕЛ ЗАГРУЗКА ПРИОСТАНОВИТСЯ';
   status.textContent='ЗАГРУЗКА '+(config&&config.trackCount||176)+' ТРЕКОВ';
   if(percentNode)percentNode.textContent=percent+'%';if(fill)fill.style.width=percent+'%';
   if(bytes)bytes.textContent=formatBytes(done)+' ИЗ '+formatBytes(total)+' · ПРОГРЕСС СОХРАНЯЕТСЯ ДЛЯ ПРОДОЛЖЕНИЯ';
   progress.classList.remove('hidden');retry?.classList.add('hidden');return;
  }
  if(current){
   hint.textContent='ПОЛНАЯ БИБЛИОТЕКА ГОТОВА · '+config.trackCount+' ТРЕКОВ В СЛУЧАЙНОЙ РОТАЦИИ';
   status.textContent='ЗАГРУЗКА ЗАВЕРШЕНА';if(percentNode)percentNode.textContent='100%';if(fill)fill.style.width='100%';
   if(bytes)bytes.textContent=formatBytes(total)+' СОХРАНЕНО НА УСТРОЙСТВЕ · РАБОТАЕТ ОФЛАЙН';
   progress.classList.remove('hidden');retry?.classList.add('hidden');return;
  }
  if(state.error){
   hint.textContent='ЗАГРУЗКА БИБЛИОТЕКИ ПРЕРВАНА · МОЖНО ПРОДОЛЖИТЬ';
   status.textContent='НЕ УДАЛОСЬ ЗАГРУЗИТЬ';if(percentNode)percentNode.textContent=percent+'%';if(fill)fill.style.width=percent+'%';
   if(bytes)bytes.textContent=state.error;progress.classList.remove('hidden');if(retry){retry.textContent='ПОВТОРИТЬ В МУЗЫКЕ';retry.classList.remove('hidden')}return;
  }
  if(state.paused){
   hint.textContent='ЧАСТЬ АРХИВА СОХРАНЕНА · ПРОДОЛЖИТЕ В РАЗДЕЛЕ МУЗЫКА';
   status.textContent='ЗАГРУЗКА ПРИОСТАНОВЛЕНА';if(percentNode)percentNode.textContent=percent+'%';if(fill)fill.style.width=percent+'%';
   if(bytes)bytes.textContent=formatBytes(done)+' ИЗ '+formatBytes(total)+' · ПРОГРЕСС СОХРАНЁН';progress.classList.remove('hidden');retry?.classList.remove('hidden');return;
  }
  hint.textContent='ПОЛНАЯ БИБЛИОТЕКА · '+(config&&config.trackCount||176)+' ТРЕКОВ · ЗАГРУЗКА ПО ЗАПРОСУ В РАЗДЕЛЕ МУЗЫКА';
  status.textContent='ОЖИДАЮ ЗАПУСКА';if(percentNode)percentNode.textContent='0%';if(fill)fill.style.width='0%';
  if(bytes)bytes.textContent=formatBytes(total)+' · ПЕРВАЯ ЗАГРУЗКА';progress.classList.add('hidden');retry?.classList.add('hidden');
 }
 function readNativeStatus(){
  const native=bridge();if(!native)return state;
  try{const parsed=JSON.parse(native.musicPackStatus()||'{}');state={...state,...parsed}}catch(error){console.warn('[BLOODCHAOS MUSIC] Native status unavailable',error)}
  return state;
 }
 async function loadConfig(){
  if(config)return config;
  const response=await fetchWithRetry(new URL('music-pack.json',document.baseURI).href,{cache:'no-store'});
  if(!response.ok)throw new Error('Не удалось получить параметры музыкальной библиотеки.');
  const value=await response.json();
  if(!value||typeof value.url!=='string'||!/^https:\/\/github\.com\/stevenquestore-lgtm\/order\/releases\/download\/v\d+\.\d+\.\d+\/BLOODCHAOS-music-pack\.zip$/.test(value.url)||!/^[a-f0-9]{64}$/i.test(value.sha256)||!Number.isSafeInteger(Number(value.size))||Number(value.size)<1048576||Number(value.trackCount)<100)throw new Error('Параметры музыкальной библиотеки не прошли проверку.');
  config=value;return config;
 }
 async function loadManifest(){
  try{await loadConfig()}catch(_){}
  readNativeStatus();
  const localPack=!!(state.installed&&bundledTrackCount<100);
  const candidates=localPack?['/music-pack/manifest.json','music/tracks/manifest.json']:['music/tracks/manifest.json','/music-pack/manifest.json'];
  let lastError=null;
  for(const path of candidates){
   try{
    const response=await fetchWithRetry(new URL(path,document.baseURI).href,{cache:'no-store'});
    if(!response.ok)throw new Error('HTTP '+response.status);
    const names=await response.json();
    if(!Array.isArray(names)||!names.length)throw new Error('Некорректный список композиций');
    return names.filter(name=>typeof name==='string'&&/\.(mp3|m4a)$/i.test(name));
   }catch(error){lastError=error}
  }
  throw lastError||new Error('Музыкальная библиотека недоступна.');
 }
 function trackUrl(name){
  const localPack=!!(state.installed&&bundledTrackCount<100);
  const prefix=localPack?'/music-pack/':'music/tracks/';
  return new URL(prefix+encodeURIComponent(name),document.baseURI).href;
 }
 function paint(){
  const status=$('bcMusicPackStatus'),button=$('bcMusicPackDownload'),fill=$('bcMusicPackProgressFill'),progress=$('bcMusicPackProgress');
  if(!status||!button)return;
  readNativeStatus();paintTikBlood();
  if(!bridge()){
   status.textContent='Полный архив загружается отдельно в разделе музыки и сохраняется на устройстве между обновлениями.';
   button.classList.add('hidden');if(progress)progress.classList.add('hidden');return;
  }
  button.classList.add('hidden');
  if(bundledTrackCount>=100){
   status.textContent='ПОЛНАЯ БИБЛИОТЕКА ВСТРОЕНА В APK · '+bundledTrackCount+' ТРЕКОВ · РАБОТАЕТ БЕЗ ЗАГРУЗКИ';
   button.classList.add('hidden');if(progress)progress.classList.add('hidden');return;
  }
  if(state.downloading){
   const percent=state.totalBytes>0?Math.min(100,Math.floor(state.downloadedBytes*100/state.totalBytes)):0;
   status.textContent='ЗАГРУЗКА ПОЛНОЙ БИБЛИОТЕКИ · '+percent+'% · '+formatBytes(state.downloadedBytes)+' / '+formatBytes(state.totalBytes);
   button.textContent='ЗАГРУЗКА…';button.disabled=true;
   if(progress)progress.classList.remove('hidden');if(fill)fill.style.width=percent+'%';
   return;
  }
  if(progress)progress.classList.add('hidden');
  if(state.error){
   status.textContent='Не удалось установить библиотеку: '+state.error;
   if(!/недостаточно свободного места/i.test(state.error)){button.classList.remove('hidden');button.textContent='ПОВТОРИТЬ ЗАГРУЗКУ';button.disabled=false;}return;
  }
  const current=!!(config&&state.installed&&state.installedSha256&&state.installedSha256.toLowerCase()===config.sha256.toLowerCase());
  if(current){
   status.textContent='ПОЛНАЯ БИБЛИОТЕКА УСТАНОВЛЕНА · '+config.trackCount+' ТРЕКОВ · РАБОТАЕТ БЕЗ ИНТЕРНЕТА';
   button.textContent='БИБЛИОТЕКА УСТАНОВЛЕНА';button.disabled=true;return;
  }
  if(state.installed){
   status.textContent='Установлена предыдущая версия полной библиотеки. Доступно обновление.';
   button.classList.remove('hidden');button.textContent='ОБНОВИТЬ МУЗЫКАЛЬНУЮ БИБЛИОТЕКУ';button.disabled=false;return;
  }
  if(state.paused){
   const percent=state.totalBytes>0?Math.min(100,Math.floor(state.downloadedBytes*100/state.totalBytes)):0;
   status.textContent='ЗАГРУЗКА ПРИОСТАНОВЛЕНА · '+percent+'% СОХРАНЕНО · ПРОДОЛЖИТЕ В РАЗДЕЛЕ МУЗЫКА';
   button.classList.remove('hidden');button.textContent='ПРОДОЛЖИТЬ ЗАГРУЗКУ';button.disabled=false;return;
  }
  const size=config?formatBytes(config.size):'';
  status.textContent='ПОЛНЫЙ АРХИВ · '+(config?config.trackCount:'176')+' ТРЕКОВ · '+size+' · ЗАГРУЗКА ПО НАЖАТИЮ В РАЗДЕЛЕ МУЗЫКА';
  button.classList.remove('hidden');button.textContent='СКАЧАТЬ ПОЛНУЮ БИБЛИОТЕКУ';button.disabled=false;
 }
 async function startDownload(owner='manual'){
  const native=bridge();if(!native)return;
  if(!canAttemptNetwork()){state.error='Android и WebView не видят доступную сеть. Проверь Wi-Fi или мобильный интернет и нажми повторить.';paint();return;}
  const requestGeneration=owner==='tikblood'?++tikBloodDownloadGeneration:0;
  buttonBusy(true);
  try{
   const meta=await loadConfig();
   if(owner==='tikblood'&&requestGeneration!==tikBloodDownloadGeneration){buttonBusy(false);return}
   readNativeStatus();
   if(state.installed&&state.installedSha256&&state.installedSha256.toLowerCase()===meta.sha256.toLowerCase()){
    buttonBusy(false);paint();return;
   }
   if(state.downloading){buttonBusy(false);paint();return}
   native.downloadMusicPack(meta.url,meta.sha256,Number(meta.size),owner==='tikblood');
   state.error='';state.downloading=true;state.downloadedBytes=0;state.totalBytes=Number(meta.size);
   if(poll)clearInterval(poll);
   poll=setInterval(()=>{
    readNativeStatus();paint();
    if(!state.downloading){clearInterval(poll);poll=null;window.dispatchEvent(new Event('bc:music-pack-updated'))}
   },900);
   paint();
  }catch(error){state.error=error&&error.message?error.message:'Ошибка запуска загрузки';paint()}
 }
 function buttonBusy(value){const button=$('bcMusicPackDownload');if(button)button.disabled=!!value}
 function pauseDownloadForNavigation(){
  const native=bridge();if(!native||typeof native.pauseMusicPackDownload!=='function')return;
  readNativeStatus();if(!state.downloading)return;
  native.pauseMusicPackDownload();readNativeStatus();paint();
 }
 function cancelDownload(owner){
  if(owner!=='tikblood')return false;
  // Invalidate a pending config fetch too, so it cannot start a download after exit.
  tikBloodDownloadGeneration++;
  if(poll){clearInterval(poll);poll=null}
  const native=bridge();
  if(!native||typeof native.cancelTikBloodMusicPackDownload!=='function')return false;
  native.cancelTikBloodMusicPackDownload();
  readNativeStatus();paint();return true;
 }

 window.BloodChaosMusicPack={loadManifest,trackUrl,download:(owner)=>startDownload(owner||'manual'),cancelDownload,refresh:async()=>{readNativeStatus();paint();return state},status:()=>readNativeStatus()};
 const button=$('bcMusicPackDownload');if(button)button.addEventListener('click',()=>startDownload('manual'));
 const tikRetry=$('tbMusicPackRetry');if(tikRetry){tikRetry.textContent='ПРОДОЛЖИТЬ В МУЗЫКЕ';tikRetry.addEventListener('click',()=>document.querySelector('.tab[data-tab="music"]')?.click())}
 // A restored network connection must not silently start a large archive transfer while Tik Blood is visible.
 window.addEventListener('online',async()=>{try{await loadConfig();state.error=''}catch(error){state.error=error.message}readNativeStatus();paint()});
 window.addEventListener('bc:music-pack-updated',async()=>{
  readNativeStatus();paint();
  try{await loadConfig()}catch(_){}
  paint();
 });
 // Leaving Music or opening Tik Blood pauses the archive and keeps its verified partial bytes for later resume.
 window.addEventListener('bc-view-will-change',event=>{
  const detail=event.detail||{};
  if((detail.from==='music'&&detail.to!=='music')||detail.to==='tikblood')pauseDownloadForNavigation();
 });
 (async()=>{try{await loadConfig()}catch(error){state.error=error.message}try{const bundled=await fetch(new URL('music/tracks/manifest.json',document.baseURI).href,{cache:'no-store'});if(bundled.ok){const names=await bundled.json();if(Array.isArray(names))bundledTrackCount=names.filter(name=>typeof name==='string'&&/\.(mp3|m4a)$/i.test(name)).length}}catch(_){}readNativeStatus();paint();if(state.downloading){if(poll)clearInterval(poll);poll=setInterval(()=>{readNativeStatus();paint();if(!state.downloading){clearInterval(poll);poll=null;window.dispatchEvent(new Event('bc:music-pack-updated'))}},900)}})();
})();