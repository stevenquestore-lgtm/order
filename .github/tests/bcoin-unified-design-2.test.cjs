'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'../../bloodchaos-ban/app/src/main/assets/www');
const js=fs.readFileSync(path.join(root,'bc-unified-design.js'),'utf8');
const css=fs.readFileSync(path.join(root,'style.css'),'utf8');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');

test('unified layer loads after all existing roadmap modules',()=>{
 const modules=['bcoin-central.js','bc-underground-2.js','bcoin-central-navigation.js','bc-command-center.js','bc-command-center-interiors.js','bc-command-center-expansion.js','bc-command-center-navigation.js'];
 const positions=modules.map(name=>html.indexOf('src="'+name+'"'));
 assert.ok(positions.every(n=>n>=0),'all existing roadmap modules must remain loaded');
 const unified=html.indexOf('src="bc-unified-design.js"');
 assert.ok(unified>Math.max(...positions),'unified design must load after the roadmap modules');
});

test('all roadmap surfaces remain present in the original app shell',()=>{
 for(const id of ['bcoin-central','bcUnderground','bcCommandCenter','bcCcCommandDashboard','bcCentralContracts','bcSeasonTrackSummary','bcCentralRewardHistory','bcCommanderTraining','bcCommanderWeeklyExam','profile','pass']){
  assert.match(html,new RegExp('id="'+id+'"'),'missing roadmap surface: '+id);
 }
});

test('roadmap shell has no duplicate IDs or repeated module script tags',()=>{
 const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(match=>match[1]);
 assert.equal(ids.length,new Set(ids).size,'static HTML IDs must be unique');
 const scriptRefs=[...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map(match=>match[1]);
 const modules=['bcoin-central.js','bc-underground-2.js','bcoin-central-navigation.js','bc-command-center.js','bc-command-center-interiors.js','bc-command-center-expansion.js','bc-command-center-navigation.js','bc-unified-design.js'];
 for(const module of modules)assert.equal(scriptRefs.filter(src=>src===module).length,1,module+' must load exactly once');
});

test('shared layer decorates only existing cards and action buttons',()=>{
 assert.match(js,/ROOT_SELECTORS=\['#bcoin-central','#profile','#pass'\]/);
 assert.match(js,/bc-ud-card/);
 assert.match(js,/bc-ud-action/);
 assert.match(js,/bc-ud-icon/);
 assert.ok(css.includes('.bc-ud-root .bc-ud-icon'));
 assert.match(js,/setAttribute\('title'/);
 assert.ok(js.includes(".replace(/\\s+/g,' ').trim()"),'action tooltip labels must collapse whitespace correctly');
 assert.match(js,/dataset\.bcUdTitle==='1'/,'generated tooltips must refresh when dynamic button labels change');
 assert.match(js,/!el\.hasAttribute\('title'\)\|\|el\.dataset\.bcUdTitle==='1'/,'authored tooltips must not be overwritten');
 assert.match(js,/MutationObserver/);
 assert.ok(js.includes("record.type==='characterData'"),'dynamic text updates must refresh button hints');
 assert.match(js,/characterData:true/);
 assert.ok(js.includes("attributeFilter:['class','aria-label']"),'aria-label changes must refresh generated hints');
 assert.doesNotMatch(js,/\.innerHTML\s*=|\.remove\(|localStorage|sessionStorage|fetch\s*\(/);
});

test('ready, current, completed and locked states share one visual language',()=>{
 for(const status of ['ready','current','completed','locked'])assert.ok(css.includes('data-bc-ud-status="'+status+'"'),status+' style missing');
 assert.match(js,/\['is-ready','ready'\]/);
 assert.match(js,/\['is-next','current'\]/);
 assert.match(js,/\['is-claimed','completed'\]/);
 assert.match(js,/\['is-locked','locked'\]/);
});

test('mobile and accessibility refinements cover compact screens and focus states',()=>{
 assert.match(css,/@media\(max-width:560px\)/);
 assert.match(css,/@media\(max-width:360px\)/);
 assert.match(css,/focus-visible/);
 assert.match(css,/touch-action:manipulation/);
});

test('unified layer does not own or rewrite progression, balances or rewards',()=>{
 assert.doesNotMatch(js,/\.innerHTML\s*=|\.textContent\s*=|\.remove\(|fetch\s*\(|supabase|\.rpc\s*\(/i);
 assert.doesNotMatch(js,/localStorage|sessionStorage|indexedDB|document\.cookie/);
});
