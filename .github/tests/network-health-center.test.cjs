'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'../..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');

test('Diagnostics exposes live Android transport, internet validation and Railway database health',()=>{
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 const online=read('bloodchaos-ban/app/src/main/assets/www/online.js');
 const ui=read('bloodchaos-ban/app/src/main/assets/www/network-status-ui.js');
 for(const id of ['bcNetworkCard','bcNetworkDot','bcNetworkHeadline','bcNetworkDetail','bcNetworkTransport','bcNetworkInternet','bcNetworkBackend','refreshNetworkButton','networkRefreshStatus'])assert.ok(html.includes('id="'+id+'"'),id);
 assert.ok(html.indexOf('id="refreshNetworkButton"')<html.indexOf('id="system"')+5000);
 assert.ok(html.indexOf('<script src="online.js"></script>')<html.indexOf('<script src="hikari-durak.js"></script>'));
 assert.ok(html.indexOf('<script src="hikari-durak.js"></script>')<html.indexOf('<script src="network-status-ui.js"></script>'));
 assert.match(online,/window\.BloodChaosRefreshNetwork=refreshWholeNetwork/);
 assert.match(online,/getElementById\('refreshNetworkButton'\)\?\.addEventListener/);
 assert.match(ui,/bc:native-network/);
 assert.match(ui,/bc:network-diagnostics/);
 assert.match(ui,/railway\.databaseReady===true/);
 assert.doesNotMatch(ui,/innerHTML|localStorage|userId|access_token|refresh_token/);
});

test('Network panel accurately distinguishes offline, unvalidated, healthy and server-error states',()=>{
 const source=read('bloodchaos-ban/app/src/main/assets/www/network-status-ui.js');
 const nodes=new Map();
 const makeNode=()=>({textContent:'',classList:{values:new Set(),add(v){this.values.add(v)},remove(...v){v.forEach(x=>this.values.delete(x))}}});
 const ids=['bcNetworkCard','bcNetworkHeadline','bcNetworkDetail','bcNetworkTransport','bcNetworkInternet','bcNetworkBackend'];
 ids.forEach(id=>nodes.set(id,makeNode()));
 const listeners={};
 const window={BCNetworkState:{internet:true,online:true,validated:true,transport:'wifi'},BCNetworkDiagnostics:{railway:{reachable:true,databaseReady:true,state:'reachable'}},addEventListener:(name,fn)=>{listeners[name]=fn}};
 const document={hidden:false,getElementById:id=>nodes.get(id),addEventListener:(name,fn)=>{listeners['document:'+name]=fn}};
 vm.runInNewContext(source,{window,document,navigator:{onLine:true}});
 assert.equal(nodes.get('bcNetworkHeadline').textContent,'СЕТЬ И СЕРВЕР РАБОТАЮТ');
 assert.equal(nodes.get('bcNetworkTransport').textContent,'WI-FI');
 assert.equal(nodes.get('bcNetworkBackend').textContent,'API + БД OK');
 window.BCNetworkState={internet:false,online:false,validated:false,transport:'none'};
 listeners['bc:native-network']();
 assert.equal(nodes.get('bcNetworkHeadline').textContent,'НЕТ ДОСТУПА К ИНТЕРНЕТУ');
 assert.ok(nodes.get('bcNetworkCard').classList.values.has('is-offline'));
 window.BCNetworkState={internet:true,online:true,validated:false,transport:'vpn'};
 listeners['bc:native-network']();
 assert.equal(nodes.get('bcNetworkHeadline').textContent,'СЕТЬ ЕСТЬ, НО ИНТЕРНЕТ НЕ ПОДТВЕРЖДЁН');
 assert.equal(nodes.get('bcNetworkTransport').textContent,'VPN-МАРШРУТ');
 window.BCNetworkState={internet:true,online:true,validated:true,transport:'cellular'};
 window.BCNetworkDiagnostics.railway={reachable:false,state:'timeout'};
 listeners['bc:network-diagnostics']();
 assert.equal(nodes.get('bcNetworkHeadline').textContent,'ИНТЕРНЕТ ДОСТУПЕН · СЕРВЕР НЕ ПРОВЕРЕН');
 assert.equal(nodes.get('bcNetworkBackend').textContent,'ТАЙМ-АУТ');
});

test('Network panel is refreshed on foreground and does not alter account or BCoin state',()=>{
 const ui=read('bloodchaos-ban/app/src/main/assets/www/network-status-ui.js');
 assert.match(ui,/document\.addEventListener\('visibilitychange'/);
 assert.match(ui,/if\(!document\.hidden\)render\(\)/);
 assert.doesNotMatch(ui,/localStorage\.(?:clear|removeItem|setItem)|BloodChaosAuth|BloodChaosCoinAPI/);
});

console.log('Network health panel checks passed.');
