'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const root=path.join(__dirname,'..','..','bloodchaos-ban','app','src','main','assets','www');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');

test('active BCoin showcase reads the server-owned wallet and inventory',()=>{
 const coins=read('bloodchaos-coins.js');
 const online=read('online.js');
 assert.match(coins,/BloodChaosCoinAPI/);
 assert.match(coins,/BloodChaosCoinCasesAPI/);
 assert.match(online,/railwayRequest\('\/api\/coin\/action'/);
 assert.match(online,/railwayRequest\('\/api\/coin\/cases'/);
 assert.doesNotMatch(coins,/localStorage\.setItem\([^,]*(?:balance|wallet)/i);
});

test('HIKARI guide lists the active BCoin showcase, not the retired Central destination',()=>{
 const guide=read('hikari-guide.js');
 assert.match(guide,/id:'bcoins',label:'Витрина BCoin'/);
 assert.doesNotMatch(guide,/id:'bcoin-central'|id:'command-center'|id:'underground'/);
 assert.match(guide,/Витрина BCoin: единый серверный кошелёк/);
 assert.match(guide,/Баланс и покупки подтверждаются сервером/);
});

test('HIKARI wallet guidance stays read-only and never invents missing account values',()=>{
 const guide=read('hikari-guide.js');
 const ai=read('hikari-ai.js');
 assert.match(guide,/серверный BCoin-кошелёк/i);
 assert.match(ai,/Не придумывай функции, элементы интерфейса, состояние аккаунта или результаты операций/);
 assert.match(ai,/Не выполняй и не обещай покупки, траты BCoin/);
 assert.match(ai,/Не придумывай отсутствующие данные/);
});
