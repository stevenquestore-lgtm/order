'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const root=path.join(__dirname,'..','..','bloodchaos-ban','app','src','main','assets','www');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');

test('BCOIN CENTRAL does not render or transfer the retired transaction ledger',()=>{
 const html=read('index.html');
 const central=read('bcoin-central.js');
 const css=read('bcoin-central.css');
 assert.doesNotMatch(html,/bcCentralLedgerPanel|id="bcCentralLedger"/);
 assert.doesNotMatch(central,/BloodChaosCentralSnapshot|recentLedger|state\.ledger/);
 assert.doesNotMatch(css,/bc-central-ledger/);
 assert.match(central,/BloodChaosCoinAPI,\['load',\{\},null\]/,'the existing wallet totals still load from the authenticated wallet RPC');
});

test('HIKARI reads only visible wallet totals and inventory from the active screen',()=>{
 const guide=read('hikari-guide.js');
 const ai=read('hikari-ai.js');
 assert.match(guide,/bcCentralWalletStatus','bcCentralBalance','bcCentralEarned','bcCentralSpent','bcCentralDaily','bcCentralInventoryCount/);
 assert.doesNotMatch(guide,/bcCentralLedger|recentLedger|историю операций|операции bcoin/);
 assert.match(ai,/подтверждённые данные кошелька BCoin, используй только показанные значения/);
 assert.doesNotMatch(ai,/recentLedger|снимок BCOIN CENTRAL/);
});

test('HIKARI wallet guidance stays read-only and never invents missing account values',()=>{
 const guide=read('hikari-guide.js');
 const ai=read('hikari-ai.js');
 assert.match(guide,/bcCentralBalance/);
 assert.match(guide,/Кошелёк BCoin/);
 assert.match(ai,/Не придумывай функции, элементы интерфейса, состояние аккаунта или результаты операций/);
 assert.match(ai,/Не выполняй и не обещай покупки, траты BCoin/);
 assert.match(ai,/Не придумывай отсутствующие данные/);
});
