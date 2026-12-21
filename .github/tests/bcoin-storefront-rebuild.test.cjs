'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../../bloodchaos-ban/app/src/main/assets/www');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
const html=read('index.html');
const coins=read('bloodchaos-coins.js');
const css=read('bloodchaos-coins.css');
const app=read('app.js');

test('BCoin storefront exposes searchable, category and ownership filters plus sorting',()=>{
 for(const id of ['bcCoinSearch','bcCoinFilters','bcCoinSort'])assert.ok(html.includes('id="'+id+'"'),id);
 for(const filter of ['all','profile','owned','available'])assert.ok(html.includes('data-coin-filter="'+filter+'"'),filter);
 assert.match(coins,/catalogFilter='all',catalogQuery='',catalogSort='featured'/);
 assert.match(coins,/visibleCatalog=catalog\.filter/);
 assert.match(coins,/catalogSort==='price-low'/);
 assert.match(coins,/catalogSort==='price-high'/);
 assert.match(coins,/data-coin-filter/);
});

test('storefront filtering is presentation-only and the collection still renders from the full server catalog',()=>{
 assert.match(coins,/const catalog=Array\.isArray\(state\.catalog\)\?state\.catalog:\[\]/);
 assert.match(coins,/const collection=\$\('bcCoinCollection'\)/);
 assert.match(coins,/const ownedItems=catalog\.filter/);
 assert.match(coins,/BloodChaosCoinAPI\.action\('load'/);
 assert.doesNotMatch(coins,/localStorage\.setItem\([^\n]*(catalog|inventory|balance)/i);
});

test('case opening remains server-authoritative, idempotent and visibly reports confirmed rewards',()=>{
 assert.match(coins,/pendingRequest\('case:'\+id\)/);
 assert.match(coins,/BloodChaosCoinCasesAPI\.action\('open',id,request\.id\)/);
 assert.match(coins,/if\(!result\?\.data\?\.opened\)throw new Error/);
 assert.match(coins,/showCaseResult\(result\.data\)/);
 assert.match(coins,/await load\(true\)/);
 assert.match(css,/\.bc-case-card\.is-opening/);
 assert.match(css,/\.bc-case-result-card\{animation:bcRewardReveal/);
});

test('profile and games show the authoritative shared wallet snapshot and store shortcut',()=>{
 assert.match(html,/id="profileCoinBalance"/);
 assert.match(html,/id="profileCoinEarned"/);
 assert.match(html,/id="profileCoinSpent"/);
 assert.match(html,/id="gamesOpenCoinStore"/);
 assert.match(app,/window\.BloodChaosCoinSnapshot\?\.\(\)/);
 assert.match(coins,/window\.BloodChaosCoinSnapshot=\(\)=>state\?/);
});

test('games hub shows the server-confirmed daily BCoin activity counter without local reward fabrication',()=>{
 assert.match(html,/id="gamesCoinSessions"/);
 assert.match(html,/id="gamesCoinMissionBar"/);
 assert.match(html,/id="gamesCoinMission"/);
 assert.match(coins,/dailySessions:Number\(state\.dailySessions\)\|\|0/);
 assert.match(coins,/dailyMissionClaimed:!!state\.dailyMissionClaimed/);
 assert.match(app,/function paintGamesCoinSummary\(\)/);
 assert.match(app,/bc:coin-snapshot-updated/);
 assert.match(app,/coin\?\.dailySessions/);
 assert.match(css,/\.bc-game-bcoin-progress/);
});

test('mobile storefront and case animations respect compact layouts and reduced motion',()=>{
 assert.match(css,/@media\(max-width:420px\)/);
 assert.match(css,/\.bc-case-grid\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)\}/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
});
