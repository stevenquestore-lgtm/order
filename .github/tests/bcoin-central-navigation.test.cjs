'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const app=fs.readFileSync(path.resolve(__dirname,'../../bloodchaos-ban/app/src/main/assets/www/app.js'),'utf8');

test('switching to BCOIN CENTRAL resets the old home-page scroll position',()=>{
 const start=app.indexOf('function switchView(target,btn){');
 const end=app.indexOf('\n}',start);
 assert.ok(start>=0&&end>start,'switchView must exist');
 const body=app.slice(start,end);
 const activate=body.indexOf('activeView=target;');
 const reset=body.indexOf('window.scrollTo(0,0)');
 const dispatch=body.indexOf("window.dispatchEvent(new Event('bc-view-changed'))");
 assert.ok(activate>=0&&reset>activate&&dispatch>reset,'reset must happen after target activation and before lazy section loading');
 assert.match(body,/document\.documentElement\.scrollTop=0;document\.body\.scrollTop=0;/);
});

test('BCOIN CENTRAL remains a real top-level screen and keeps lazy module loading',()=>{
 const html=fs.readFileSync(path.resolve(__dirname,'../../bloodchaos-ban/app/src/main/assets/www/index.html'),'utf8');
 assert.match(html,/<section id="bcoin-central" class="store hidden bc-central">/);
 assert.match(html,/data-tab="bcoin-central"/);
 assert.match(html,/window\.addEventListener\('bc-view-changed',ensureActiveSection\)/);
});

test('BCOIN CENTRAL navigation avoids reparenting large dashboard sections during first open',()=>{
 const navigation=fs.readFileSync(path.resolve(__dirname,'../../bloodchaos-ban/app/src/main/assets/www/bcoin-central-navigation.js'),'utf8');
 assert.doesNotMatch(navigation,/function foldRange|foldRange\(/);
 assert.match(navigation,/data-bc-central-jump="bcCommandCenter"/);
 assert.match(navigation,/data-bc-central-jump="bcCommanderWeeklyExam"/);
 assert.match(navigation,/data-bc-central-jump="bcCommanderRankTree"/);
 assert.match(navigation,/targetId==='bcCcCommandDashboard'[\s\S]*?BloodChaosLoadCentralModules/);
 assert.match(navigation,/if\(target\.id==='bcCommanderWeeklyExam'\)window\.BloodChaosCentralLoadDeferred/);
});
