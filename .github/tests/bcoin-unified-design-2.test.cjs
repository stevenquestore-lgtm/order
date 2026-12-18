'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'../../bloodchaos-ban/app/src/main/assets/www');
const js=fs.readFileSync(path.join(root,'bc-unified-design.js'),'utf8');
const css=fs.readFileSync(path.join(root,'style.css'),'utf8');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');

test('unified layer keeps roadmap modules in the lazy loader dependency order',()=>{
 const modules=['bc-underground-2.js','bcoin-central-navigation.js','bc-command-center.js','bc-command-center-interiors.js','bc-command-center-expansion.js','bc-command-center-navigation.js','bc-project-blood-campaign.js','bc-project-blood-investigation.js','bc-project-blood-board.js','bcoin-central.js'];
 const positions=modules.map(name=>html.indexOf("'"+name+"'"));
 assert.ok(positions.every(n=>n>=0),'all roadmap modules must remain registered in the lazy loader');
 assert.ok(positions.every((n,i)=>i===0||n>positions[i-1]),'roadmap module dependency order must remain stable');
 assert.ok(html.includes("window.addEventListener('bc-view-changed',ensureActiveSection)"),'opening BCOIN CENTRAL must trigger lazy loading');
 assert.ok(html.indexOf('src="bc-unified-design.js"')>=0,'unified design remains eager');
});

test('all roadmap surfaces remain present in the original app shell',()=>{
 for(const id of ['bcoin-central','bcUnderground','bcCommandCenter','bcCcCommandDashboard','bcCentralContracts','bcCentralLedger','bcCentralEarned','bcCentralSpent','bcCommanderTraining','bcCommanderWeeklyExam','profile','pass']){
  assert.match(html,new RegExp('id="'+id+'"'),'missing roadmap surface: '+id);
 }
});

test('roadmap shell has no duplicate IDs or repeated module script tags',()=>{
 const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(match=>match[1]);
 assert.equal(ids.length,new Set(ids).size,'static HTML IDs must be unique');
 const scriptRefs=[...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map(match=>match[1]);
 const modules=['bcoin-central.js','bc-underground-2.js','bcoin-central-navigation.js','bc-command-center.js','bc-command-center-interiors.js','bc-command-center-expansion.js','bc-command-center-navigation.js','bc-unified-design.js'];
 for(const module of modules.slice(0,-1))assert.equal(html.split("'"+module+"'").length-1,1,module+' must be registered exactly once in the lazy loader');
 assert.equal(scriptRefs.filter(src=>src==='bc-unified-design.js').length,1,'unified design must load exactly once');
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


test('UNDERGROUND navigation stays readable and swipeable on narrow phones',()=>{
 assert.match(css,/@media\(max-width:520px\)\{[^}]*\.bc-u2-tabs\{[^}]*display:flex;[^}]*overflow-x:auto;[^}]*scroll-snap-type:x proximity/s);
 assert.match(css,/\.bc-u2-tabs button\{[^}]*flex:0 0 72px;[^}]*min-height:48px/s);
 assert.match(css,/\.bc-u2-tabs::-webkit-scrollbar\{display:none\}/);
});


test('BCOIN roadmap cards are compact on mobile and actions keep consistent touch targets',()=>{
 assert.match(css,/@media\(max-width:560px\)\{[^}]*\.bc-ud-root \.bc-contract-card\.bc-contract-v2\{[^}]*padding:11px/s);
 assert.match(css,/\.bc-ud-root \.bc-contract-routes button\{[^}]*min-width:0;[^}]*min-height:42px/s);
 assert.match(css,/\.bc-ud-root \.bc-contract-v2 \.bc-contract-claim\{min-height:42px\}/);
 assert.match(css,/\.bc-ud-root \.bc-season-node\{[^}]*min-height:80px/s);
 assert.match(css,/\.bc-ud-root :is\(\.bc-contract-routes button,\.bc-contract-claim,\.bc-u2-tabs button\):focus-visible/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)\{[^}]*\.bc-ud-root \.bc-u2-panel\{animation:none\}/s);
});

test('unified layer does not own or rewrite progression, balances or rewards',()=>{
 assert.doesNotMatch(js,/\.innerHTML\s*=|\.textContent\s*=|\.remove\(|fetch\s*\(|supabase|\.rpc\s*\(/i);
 assert.doesNotMatch(js,/localStorage|sessionStorage|indexedDB|document\.cookie/);
});
