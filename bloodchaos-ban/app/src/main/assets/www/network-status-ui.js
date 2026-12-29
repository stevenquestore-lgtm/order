(()=>{'use strict';
 const $=id=>document.getElementById(id);
 const card=$('bcNetworkCard');
 if(!card)return;
 const labels={wifi:'WI-FI',cellular:'МОБИЛЬНАЯ СЕТЬ',vpn:'VPN-МАРШРУТ',ethernet:'ETHERNET',none:'НЕТ СЕТИ'};
 function nativeStatus(){
  try{
   const bridge=window.BloodChaos;
   if(bridge&&typeof bridge.networkStatus==='function'){
    const value=JSON.parse(bridge.networkStatus()||'{}');
    if(value&&typeof value==='object')return value;
   }
  }catch(_){}
  return null;
 }
 function render(){
  const android=window.BCNetworkState||window.BCNetworkDiagnostics?.android||nativeStatus()||{};
  const railway=window.BCNetworkDiagnostics?.railway||{};
  const internet=typeof android.internet==='boolean'?android.internet:
   typeof android.online==='boolean'?android.online:(typeof navigator==='undefined'||navigator.onLine!==false);
  const validated=typeof android.validated==='boolean'?android.validated:null;
  const transport=labels[android.transport]||((internet)?'СЕТЬ':'НЕТ СЕТИ');
  const backend=railway.reachable===true?(railway.databaseReady===true?'API + БД OK':'API ДОСТУПЕН'):
   railway.state==='timeout'?'ТАЙМ-АУТ':railway.state==='connection_error'?'НЕТ СВЯЗИ':
   railway.state==='service_error'?'ОШИБКА СЕРВЕРА':'ОЖИДАНИЕ ПРОВЕРКИ';
  let tone='is-warning',headline='СОЕДИНЕНИЕ НЕ ПОДТВЕРЖДЕНО',detail='Проверь доступ к сети и запусти повторную проверку.';
  if(!internet){tone='is-offline';headline='НЕТ ДОСТУПА К ИНТЕРНЕТУ';detail='Android не видит интернет-маршрут. Проверь Wi-Fi, мобильную сеть или VPN.'}
  else if(validated===false){tone='is-warning';headline='СЕТЬ ЕСТЬ, НО ИНТЕРНЕТ НЕ ПОДТВЕРЖДЁН';detail='Android обнаружил сеть, но проверка доступа ещё не пройдена.'}
  else if(railway.reachable===true&&railway.databaseReady===true){tone='is-online';headline='СЕТЬ И СЕРВЕР РАБОТАЮТ';detail='Интернет доступен, Railway API и база данных отвечают.'}
  else if(railway.reachable===true){tone='is-warning';headline='СЕТЬ ЕСТЬ · СЕРВЕР ЧАСТИЧНО ДОСТУПЕН';detail='Railway отвечает, но готовность базы данных не подтверждена.'}
  else if(internet){tone='is-warning';headline='ИНТЕРНЕТ ДОСТУПЕН · СЕРВЕР НЕ ПРОВЕРЕН';detail='Сетевой маршрут есть. Нажми проверку, чтобы проверить Railway и базу данных.'}
  card.classList.remove('is-online','is-warning','is-offline');card.classList.add(tone);
  const put=(id,value)=>{const node=$(id);if(node)node.textContent=value};
  put('bcNetworkHeadline',headline);put('bcNetworkDetail',detail);
  put('bcNetworkTransport',transport);
  put('bcNetworkInternet',!internet?'НЕТ':validated===true?'ПОДТВЕРЖДЁН':validated===false?'НЕ ПРОВЕРЕН':'ДОСТУПЕН');
  put('bcNetworkBackend',backend);
 }
 window.addEventListener('bc:native-network',render);
 window.addEventListener('bc:network-diagnostics',render);
 window.addEventListener('bc:network-refresh',render);
 window.addEventListener('online',render);
 window.addEventListener('offline',render);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)render()});
 render();
})();