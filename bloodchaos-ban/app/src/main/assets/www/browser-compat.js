/* Browser runtime compatibility layer. Android-only controls remain unavailable, web gameplay stays enabled. */
(()=>{'use strict';
if(window.BloodChaos)return;
const notify=(name,detail='')=>window.dispatchEvent(new CustomEvent(name,{detail}));
const unavailable=label=>{console.info('[BLOODCHAOS web] Android-only feature unavailable:',label);return false};
window.BloodChaos={
 networkStatus(){return JSON.stringify({available:navigator.onLine,source:'browser'})},
 start(){notify('bc-native-feature-unavailable',{feature:'VPN filter',message:'VPN управляется настройками устройства.'});return unavailable('VPN filter')},
 stop(){notify('bc-native-feature-unavailable',{feature:'VPN filter'});return unavailable('VPN filter')},
 checkClusterPings(){notify('bc-native-feature-unavailable',{feature:'cluster ping'});return unavailable('cluster ping')},
 checkForUpdates(){notify('bc-native-feature-unavailable',{feature:'APK updater'});return unavailable('APK updater')},
 checkForDeltaUpdates(){return unavailable('Android delta updater')},
 downloadUpdate(){return unavailable('APK updater')},
 forceRetryUpdateDownload(){return unavailable('APK updater')},
 downloadUpdateWithManifest(){return unavailable('APK updater')},
 openDownloadedUpdate(){return unavailable('APK installer')},
 updateDownloadState(){return JSON.stringify({available:false,platform:'web'})},
 downloadMusicPack(){notify('bc-native-feature-unavailable',{feature:'background music pack download'});return unavailable('native music pack downloader')},
 cancelTikBloodMusicPackDownload(){return true},
 musicPackStatus(){return JSON.stringify({downloading:false,platform:'web'})},
 setGameFullscreen(){document.documentElement.requestFullscreen?.().catch(()=>{});return true},
 setGameOrientation(){return unavailable('forced orientation')},
 startVoiceRecognition(){return unavailable('native speech recognition')},
 stopVoiceRecognition(){return true},
 speak(text){if(!('speechSynthesis'in window))return unavailable('speech synthesis');const u=new SpeechSynthesisUtterance(String(text||''));u.lang='ru-RU';speechSynthesis.cancel();speechSynthesis.speak(u);return true},
 stopSpeech(){if('speechSynthesis'in window)speechSynthesis.cancel();return true},
 petSpeechStatus(){return JSON.stringify({ready:'speechSynthesis'in window,platform:'web'})},
 petSpeechLastStartedAt(){return 0},
 playIntroMusic(){return unavailable('native intro audio')},
 playFireworkSound(){return unavailable('native sound effects')},
 playUpdateAlertSound(){return unavailable('native sound effects')},
 appName(){return 'BLOODCHAOS Web'},
 appVersionCode(){return 0},
 appVersionName(){return 'Web'}
};
window.BloodChaosWeb=true;
window.addEventListener('online',()=>notify('bc-network-status',{online:true}));
window.addEventListener('offline',()=>notify('bc-network-status',{online:false}));
if('serviceWorker'in navigator&&location.protocol.startsWith('http'))window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(e=>console.warn('[BLOODCHAOS] PWA registration failed',e)));
})();