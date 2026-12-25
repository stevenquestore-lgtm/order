'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../../bloodchaos-ban/app/src/main/assets/www');
const app=fs.readFileSync(path.join(root,'app.js'),'utf8');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');

test('casino daily contracts use only existing server-confirmed daily counters',()=>{
 assert.match(html,/id="casinoDailyContracts"/);
 assert.match(app,/function paintDailyContracts\(\)/);
 assert.match(app,/Number\(state\.spins\)/);
 assert.match(app,/Number\(state\.wheelSpins\)/);
 assert.match(app,/Number\(state\.cases\)/);
 assert.match(app,/window\.addEventListener\('bc:network-refresh',[\s\S]{0,120}refreshServerState\(\)/);
 assert.doesNotMatch(app,/casinoDailyContracts[\s\S]{0,1600}casinoAction\(/);
});
