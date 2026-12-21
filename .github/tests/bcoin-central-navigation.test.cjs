'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../../bloodchaos-ban/app/src/main/assets/www');
const app=fs.readFileSync(path.join(root,'app.js'),'utf8');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const css=fs.readFileSync(path.join(root,'bloodchaos-coins.css'),'utf8');

test('BCOIN CENTRAL is retired from navigation and cannot be opened through the view router',()=>{
 assert.doesNotMatch(html,/<button[^>]*data-tab="bcoin-central"/);
 assert.match(html,/data-tab="bcoins"/);
 assert.match(app,/if\(!target\|\|target==='bcoin-central'\|\|target===activeView\)return/);
 assert.match(css,/#bcoin-central\{display:none!important/);
});

test('the legacy Central payload remains dormant and preserves its data contracts without being exposed',()=>{
 assert.match(html,/<section id="bcoin-central" class="store hidden bc-central">/);
 assert.match(html,/window\.addEventListener\('bc-view-changed',ensureActiveSection\)/);
 assert.match(css,/#bcoin-central\{display:none!important;visibility:hidden!important;pointer-events:none!important\}/);
 assert.doesNotMatch(app,/profileOpenCommanderRecord|BloodChaosOpenCommanderProfile/);
});

test('the primary storefront is a top-level screen and More no longer routes to retired Central',()=>{
 assert.match(html,/data-tab="home"/);
 assert.match(html,/data-tab="games"/);
 assert.match(html,/data-tab="bcoins"/);
 assert.match(html,/data-tab="profile"/);
 assert.doesNotMatch(html,/<button[^>]*data-tab="bcoin-central"/);
 assert.match(app,/!\['home','games','bcoins','market','profile'\]\.includes\(target\)/);
});
