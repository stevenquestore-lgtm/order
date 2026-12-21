'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'../../bloodchaos-ban/app/src/main/assets/www');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const app=fs.readFileSync(path.join(root,'app.js'),'utf8');
const coins=fs.readFileSync(path.join(root,'bloodchaos-coins.js'),'utf8');

test('profile keeps commander identity, server rating and local game statistics',()=>{
 for(const id of ['commanderAvatar','commanderName','commanderRank','commanderLevel','commanderRatingBar','profileRating','profilePlayed','profileBest','profileWins'])assert.ok(html.includes('id="'+id+'"'),id);
 assert.match(app,/async function loadCommanderRatingSnapshot\(force=false\)/);
 assert.match(app,/api\.action\('load'\)/);
 assert.match(app,/commanderRatingState=\{rating:Math\.max\(0,Number\(result\.data\.rating\)/);
});

test('profile reads the same server-owned BCoin snapshot as the storefront',()=>{
 for(const id of ['profileCoinBalance','profileCoinEarned','profileCoinSpent','profileToStore'])assert.ok(html.includes('id="'+id+'"'),id);
 assert.match(app,/window\.BloodChaosCoinSnapshot\?\.\(\)/);
 assert.match(app,/bc:coin-snapshot-updated/);
 assert.match(app,/data-tab="bcoins"/);
 assert.match(coins,/window\.BloodChaosCoinSnapshot=\(\)=>state\?/);
 assert.match(coins,/publishCoinSnapshot\(\)/);
});

test('profile and games provide direct access to the primary storefront without Central routing',()=>{
 assert.match(html,/id="gamesOpenCoinStore"/);
 assert.match(app,/profileToStore\.addEventListener\('click',[\s\S]*?data-tab="bcoins"/);
 assert.match(app,/gamesOpenCoinStore\.addEventListener\('click',[\s\S]*?data-tab="bcoins"/);
 assert.doesNotMatch(html,/id="profileOpenCommanderRecord"/);
 assert.doesNotMatch(app,/BloodChaosOpenCommanderProfile/);
});

test('storefront wallet snapshot is read-only and does not alter account progress or inventory',()=>{
 assert.match(coins,/window\.BloodChaosCoinSnapshot=\(\)=>state\?\{balance:Number\(state\.balance\)/);
 assert.doesNotMatch(coins,/window\.BloodChaosCoinSnapshot=\(\)=>\{[^}]*state\.balance\s*=/);
 assert.match(coins,/const owned=new Set\(Array\.isArray\(state\.inventory\)/);
});
