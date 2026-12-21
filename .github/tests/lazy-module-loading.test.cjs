'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../../bloodchaos-ban/app/src/main/assets/www');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

test('BCOIN CENTRAL core loads on navigation while feature modules stay deferred',()=>{
 const groups={
  'bcoin-central':['bcoin-central-navigation.js','bcoin-central.js'],
  'bc-underground':['bc-underground-2.js'],
  'bc-command-center':['bc-command-center.js','bc-command-center-interiors.js','bc-command-center-expansion.js','bc-command-center-navigation.js','bc-project-blood-campaign.js','bc-project-blood-investigation.js','bc-project-blood-board.js']
 };
 for(const [group,modules] of Object.entries(groups)){
  assert.ok(html.includes("'"+group+"'"),'missing lazy group '+group);
  for(const name of modules){
   assert.equal(html.includes('<script src="'+name+'"></script>'),false,name+' must not be eagerly loaded');
   assert.ok(html.includes("'"+name+"'"),name+' must be registered in a lazy group');
  }
 }
 const core=html.slice(html.indexOf("'bcoin-central':"),html.indexOf("'bc-underground':"));
 assert.ok(core.indexOf('bcoin-central-navigation.js')<core.indexOf('bcoin-central.js'),'navigation loads before central controller');
 assert.ok(html.includes("window.addEventListener('bc-view-changed',ensureActiveSection)"));
 assert.equal(html.split("activeLoad=loadGroup('bcoin-central')").length-1,1,'BCOIN CENTRAL auto-load remains attached only to section navigation; manual retries are group-scoped');
 assert.ok(html.includes("window.addEventListener('bc-view-changed',ensureActiveSection)"),'BCOIN CENTRAL modules load when the section is opened');
 assert.ok(html.includes("window.BloodChaosLoadCentralModules=async name=>"));
});

test('core auth, coin and Hikari voice modules remain eager', () => {
  for (const name of ['online.js', 'bloodchaos-coins.js', 'hikari-voice.js']) {
    assert.ok(html.includes('<script src="' + name + '"></script>'), name + ' must remain eager');
  }
});

test('lazy loader preserves dependencies and supports deferred module retries',()=>{
 const core=['bcoin-central-navigation.js','bcoin-central.js'];
 const underground=['bc-underground-2.js'];
 const command=['bc-command-center.js','bc-command-center-interiors.js','bc-command-center-expansion.js','bc-command-center-navigation.js','bc-project-blood-campaign.js','bc-project-blood-investigation.js','bc-project-blood-board.js'];
 for(const group of [core,underground,command]){
  const positions=group.map(name=>html.indexOf("'"+name+"'"));
  assert.ok(positions.every(n=>n>=0),'all lazy modules must be registered');
  assert.ok(positions.every((n,i)=>i===0||n>positions[i-1]),'module dependency order must remain stable within each group');
 }
 assert.ok(html.includes('script.onerror=()=>finish(new Error('));
 assert.ok(html.includes('Тайм-аут загрузки модуля'));
 assert.ok(html.includes('catch(error){report.failed.push(file)'));
 assert.ok(html.includes('bc:lazy-modules-loaded'));
 assert.ok(html.includes('task.then(()=>pending.delete(src),()=>pending.delete(src))'));
 assert.ok(html.includes('activeLoad=null'));
 assert.ok(html.includes('retry.dataset.bcCentralRetryGroup=group'),'module retry must remember which department failed');
 assert.ok(html.includes("retryCentralModules(retry.dataset.bcCentralRetryGroup||'bcoin-central')"),'retry must target the failed lazy group');
 assert.ok(html.includes("if(group!=='bcoin-central'){window.BloodChaosLoadCentralModules?.(group);return}"),'retrying an optional department must not reload only the wallet group');
});

test('BCOIN CENTRAL loads only essential panels on entry and defers heavy panels',()=>{
 const central=fs.readFileSync(path.join(root,'bcoin-central.js'),'utf8');
 const nav=fs.readFileSync(path.join(root,'bcoin-central-navigation.js'),'utf8');
 const panelStart=central.indexOf('const panelJobs=['); const initial=central.slice(panelStart,central.indexOf('// UNDERGROUND remains lazy',panelStart));
 assert.match(initial,/BloodChaosCoinContractsAPI/);
 assert.match(initial,/BloodChaosCommanderAPI/);
 assert.doesNotMatch(initial,/BloodChaosUndergroundAPI|BloodChaosUndergroundBossAPI|BloodChaosUndergroundRoomsAPI|BloodChaosUndergroundCodexAPI|BloodChaosUndergroundStoryAPI|BloodChaosCommanderTrainingAPI|BloodChaosCommanderWeeklyExamAPI/);
 const deferred=central.slice(central.indexOf("const jobs=group==='underground'?"),central.indexOf('const pending=(async()=>{'));
 assert.match(deferred,/BloodChaosUndergroundAPI/);
 assert.match(deferred,/BloodChaosUndergroundBossAPI/);
 assert.match(central,/Array\.from\(\{length:Math\.min\(2,jobs\.length\)\}/,'deferred sections must cap concurrent RPCs at two');
 assert.match(central,/window\.BloodChaosCentralLoadDeferred=async group=>/);
 assert.match(nav,/BloodChaosCentralLoadDeferred\?\.\('underground'\)/);
 assert.match(nav,/BloodChaosCentralLoadDeferred\?\.\('tasks'\)/);
});

test('BCOIN CENTRAL does not refresh its ten-panel dashboard while hidden', () => {
  const central = fs.readFileSync(path.join(root, 'bcoin-central.js'), 'utf8');
  assert.match(central, /if\(!authenticated\)locked\(\);else if\(!root\.classList\.contains\('hidden'\)\)load\(true\)/);
  assert.match(central, /bc:coins-updated',[\s\S]*cancelPanelRequests\(\);load\(true\)/);
  assert.match(central, /bc-view-changed',[\s\S]*if\(root\.classList\.contains\('hidden'\)\)\{cancelPanelRequests\(\);stopContractClock\(\)\}else\{startContractClock\(\);load\(\)\}/);
});


test('BCOIN CENTRAL reuses a fresh same-account dashboard and refreshes only on explicit invalidation',()=>{
 const central=fs.readFileSync(path.join(root,'bcoin-central.js'),'utf8');
 assert.match(central,/Date\.now\(\)-lastLoadedAt<45000/);
 assert.match(central,/if\(!force&&state&&stateUserId===requestUserId&&lastLoadedUserId===requestUserId/);
 assert.match(central,/bcCentralRefresh'\)\?\.addEventListener\('click',\(\)=>load\(true\)\)/);
 assert.match(central,/bc:coins-updated',[\s\S]*lastLoadedAt=0;lastLoadedUserId='';[\s\S]*load\(true\)/);
 assert.match(central,/bc-view-changed',[\s\S]*else\{startContractClock\(\);load\(\)\}/);
 assert.match(central,/visibilitychange',[\s\S]*stopContractClock\(\)/);
});

test('BCOIN CENTRAL hides the previous account dashboard until the new account data is loaded',()=>{
 const central=fs.readFileSync(path.join(root,'bcoin-central.js'),'utf8');
 assert.match(central,/function resetAccountState\(\)[\s\S]*undergroundState=null;roomState=null;trainingState=null;examState=null/);
 assert.match(central,/if\(hasCurrentWallet\)\{dashboard\.classList\.remove\('hidden'\)/);
 assert.match(central,/if\(!walletReady\)\{[\s\S]*?dashboard\.classList\.remove\('hidden'\)/,'wallet failure must keep the dashboard visible because the retry message is nested inside it');
 assert.match(central,/bcCentralRetryWallet/);
});

test('command center network refreshes are gated by the actual BCOIN CENTRAL page visibility', () => {
  const files = [
    'bc-command-center.js',
    'bc-command-center-expansion.js',
    'bc-project-blood-campaign.js',
    'bc-project-blood-investigation.js',
    'bc-project-blood-board.js'
  ];
  for (const name of files) {
    const source = fs.readFileSync(path.join(root, name), 'utf8');
    assert.ok(source.includes("const page=$('bcoin-central')") || source.includes("const page=document.getElementById('bcoin-central')"), name + ' must resolve the parent page');
    assert.ok(source.includes("!page.classList.contains('hidden')"), name + ' must check the parent page visibility, not only an always-visible child');
  }
  const center = fs.readFileSync(path.join(root, 'bc-command-center.js'), 'utf8');
  assert.match(center, /if\(authenticated&&isCommandCenterActive\(\)\)\{startResearchTimer\(\);refresh\(true\)\}else/);
  assert.doesNotMatch(center, /if\(authenticated\)\{refresh\(\);refreshArmory\(\);refreshDefense\(\)\}/, 'initial refresh must not launch armory and defense twice');
  const expansion = fs.readFileSync(path.join(root, 'bc-command-center-expansion.js'), 'utf8');
  assert.match(expansion, /if\(refreshPromise&&!force\)return refreshPromise/);
});

test('COMMAND CENTER panels cache account data and stop background timers',()=>{
 const center=fs.readFileSync(path.join(root,'bc-command-center.js'),'utf8');
 assert.match(center,/Date\.now\(\)-lastRefreshAt<45000/);
 assert.match(center,/bc:command-center-updated',[\s\S]*refresh\(true\)/);
 assert.match(center,/resetCommandCenterAccount=\(\)=>\{refreshGeneration\+\+;busy=false;defenseBusy=false;opsBusy=false;selectedDepartment='intel';state=null/);
 assert.match(center,/function startResearchTimer\(\)[\s\S]*function stopResearchTimer\(\)/);
 const expansion=fs.readFileSync(path.join(root,'bc-command-center-expansion.js'),'utf8');
 assert.match(expansion,/Date\.now\(\)-lastLoadedAt<45000/);
 assert.match(expansion,/function makeRpcGuard/);
 assert.match(expansion,/function startProjectTimer\(\)[\s\S]*function stopProjectTimer\(\)/);
 assert.match(expansion,/data-project-deadline/);
 assert.match(expansion,/Math\.ceil\(\(deadline-Date\.now\(\)\)\/1000\)/,'Project timer must use an absolute deadline after the page resumes.');
 const campaign=fs.readFileSync(path.join(root,'bc-project-blood-campaign.js'),'utf8');
 assert.match(campaign,/Date\.now\(\)-lastLoadedAt<45000/);
 assert.match(campaign,/generation!==refreshGeneration/);
 assert.match(campaign,/function resetCampaignAccount\(\)/);
 assert.match(campaign,/bc:command-center-updated/);
});

test('BLOOD CENTRAL feature APIs accept abort signals for account-safe cancellation',()=>{
 const online=fs.readFileSync(path.join(root,'online.js'),'utf8');
 assert.match(online,/BloodChaosWeeklyContractsAPI=\{action:\(action='load',contractId=null,options=\{\}\)=>[\s\S]*withAbortSignal\(client\.rpc\('bc_command_center_weekly_action'/);
 assert.match(online,/BloodChaosMasteryAPI=\{action:\(action='load',options=\{\}\)=>[\s\S]*withAbortSignal\(client\.rpc\('bc_command_center_mastery_action'/);
 assert.match(online,/BloodChaosProjectBloodCampaignAPI=\{action:\(action='load',choice=null,combatAction=null,options=\{\}\)=>[\s\S]*withAbortSignal\(client\.rpc\('bc_command_center_project_blood_campaign_action'/);
});

test('BCOIN CENTRAL navigation stays compact and follows the section in view',()=>{
 const centralNav=fs.readFileSync(path.join(root,'bcoin-central-navigation.js'),'utf8');
 const commandNav=fs.readFileSync(path.join(root,'bc-command-center-navigation.js'),'utf8');
 const css=fs.readFileSync(path.join(root,'bcoin-central.css'),'utf8');
 assert.match(centralNav,/IntersectionObserver/);
 assert.match(centralNav,/topFolds\.forEach/,'Top-level BCOIN CENTRAL sections should stay compact as an accordion.');
 assert.match(centralNav,/aria-current/);
 assert.match(centralNav,/prefers-reduced-motion/);
 assert.match(centralNav,/БЫСТРЫЙ ПЕРЕХОД/);
 assert.match(commandNav,/IntersectionObserver/);
 assert.match(commandNav,/groups\.forEach\(other=>\{if\(other!==g\)other\.open=false\}\)/,'Only the selected command center section should stay expanded.');
 assert.match(commandNav,/navLabels=\['ОБЗОР','ОПЕРАЦИИ','ОТДЕЛЫ','ЛАБОРАТОРИЯ'/);
 assert.match(commandNav,/Поставки → операции → улучшения → новые рубежи/);
 assert.match(commandNav,/prefers-reduced-motion/);
 assert.match(css,/\.bc-central-nav-links\{display:flex;flex-wrap:nowrap;gap:6px;overflow-x:auto/);
 assert.match(css,/\.bc-cc-start-guide span\{display:block/);
});

test('COMMAND CENTER daily plan aggregates existing tasks without new requests',()=>{
 const central=fs.readFileSync(path.join(root,'bcoin-central.js'),'utf8');
 const command=fs.readFileSync(path.join(root,'bc-command-center.js'),'utf8');
 const index=fs.readFileSync(path.join(root,'index.html'),'utf8');
 const css=fs.readFileSync(path.join(root,'bcoin-central.css'),'utf8');
 assert.match(central,/window\.BloodChaosCentralDailySnapshot=\(\)=>/);
 assert.match(central,/contractsUserId===uid[\s\S]*trainingUserId===uid/);
 assert.match(central,/stateUserId!==uid/);
 assert.match(central,/stateLoadedAt=0;contractsLoadedAt=0;trainingLoadedAt=0/,'Daily task snapshots must not mix fresh wallet data with stale contract or training data.');
 assert.match(central,/bc:central-daily-ready/);
 assert.match(command,/function renderDailyPlan\(\)/);
 assert.match(command,/window\.BloodChaosCentralDailySnapshot\?\.\(\)/);
 assert.match(command,/departmentOpsData\?\.operations/);
 assert.match(command,/data-cc-daily-target/);
 assert.match(command,/promoteDailyDashboard\(\)/);
 assert.match(command,/nav\.insertAdjacentElement\('afterend',dashboard\)/);
 assert.match(command,/centralRoot\.addEventListener\('click'/);
 const centralNav=fs.readFileSync(path.join(root,'bcoin-central-navigation.js'),'utf8');
 assert.match(centralNav,/data-bc-central-jump="bcCcCommandDashboard"/);
 assert.match(centralNav,/bc:central-navigation-ready/);
 assert.match(command,/bc:central-daily-ready/);
 const daily=command.slice(command.indexOf('function renderDailyPlan'),command.indexOf('function render(data)'));
 assert.doesNotMatch(daily,/\.action\(/,'The daily plan must reuse loaded state instead of adding Supabase requests.');
 for(const id of ['bcCcMissions','bcCcDepartmentOps','bcCentralContracts','bcCommanderTraining'])assert.ok(index.includes('id="'+id+'"'),'Missing existing daily action target '+id);
 assert.match(css,/\.bc-cc-day-tasks\{display:grid/);
 assert.match(css,/\.bc-cc-day-progress\{height:6px/);
});

test('HIKARI reacts to verified game progress and carries the latest event into conversation',()=>{
 const personality=fs.readFileSync(path.join(root,'hikari-personality.js'),'utf8');
 const ai=fs.readFileSync(path.join(root,'hikari-ai.js'),'utf8');
 const central=fs.readFileSync(path.join(root,'bcoin-central.js'),'utf8');
 const command=fs.readFileSync(path.join(root,'bc-command-center.js'),'utf8');
 const campaign=fs.readFileSync(path.join(root,'bc-project-blood-campaign.js'),'utf8');
 const winter=fs.readFileSync(path.join(root,'new-year-events.js'),'utf8');
 for(const type of ['base_upgrade','mission_claimed','research_started','research_completed','department_operation_claimed','campaign_progress','secret_room_opened','underground_operation_claimed','boss_victory','contract_claimed','training_completed','underground_story_choice','winter_gift_claimed'])assert.ok(personality.includes(type),'Missing HIKARI reaction for '+type);
 assert.match(personality,/window\.addEventListener\('bc:game-event'/);
 assert.match(personality,/window\.addEventListener\('bc:command-center-updated'/);
 assert.doesNotMatch(personality,/HikariVRM|greetedAt|setInterval|speakDynamic/,'quest event capture must not control animations or autonomous voice');
 assert.match(personality,/lastGameEvent/);
 assert.match(personality,/bc:hikari-companion-update/);
 assert.match(ai,/companionEvent=window\.HikariPersonality\?\.state\?\.lastGameEvent/);
 assert.match(central,/type:'secret_room_opened'/);
 assert.match(central,/type:'underground_operation_claimed'/);
 assert.match(central,/type:'boss_victory'/);
 assert.match(central,/type:'contract_claimed'/);
 assert.match(central,/type:'training_completed'/);
 assert.match(central,/type:'underground_story_choice'/);
 assert.match(command,/type:gameEventType/);
 assert.match(command,/type:'department_operation_claimed'/);
 assert.match(campaign,/source:'campaign'/);
 assert.match(winter,/type:'winter_gift_claimed'/);
 assert.match(command,/bc:hikari-companion-update/);
 assert.match(command,/bc-cc-day-hikari/);
});

test('BCoin header balance stays current while cases and equipment load on demand', () => {
  const coins = fs.readFileSync(path.join(root, 'bloodchaos-coins.js'), 'utf8');
  assert.match(coins, /function isCoinPageActive\(\)/);
  assert.match(coins, /if\(e\.detail\?\.authenticated\)\s*\{\s*loadedUserId=null;extrasLoadedUserId=null;load\(false,false\)\s*\}/);
  assert.match(coins, /if\(includeExtras\)\{/);
  assert.match(coins, /BloodChaosCoinCasesAPI\?\.action\('load'\)/);
  assert.match(coins, /BloodChaosEquipmentAPI\?\.action\('load'\)/);
  assert.match(coins, /bc-view-changed',[\s\S]*if\(isCoinPageActive\(\)\)load\(false,true\)/);
  assert.match(coins, /bc:coins-updated',[\s\S]*if\(isCoinPageActive\(\)\)load\(true,true\);else load\(true,false\)/);
  assert.match(coins, /if\(loadPromise\)\{/);
  assert.match(coins, /if\(force\|\|\(includeExtras&&extrasLoadedUserId!==uid\)\)\{/);
  assert.match(coins, /generation!==loadGeneration/);
});

test('Arcade dashboard reads wait for its page while pending sessions still recover after login', () => {
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  assert.match(app, /function isArcadePageActive\(\)/);
  assert.match(app, /if\(pending&&pending\.userId===uid\)\{/);
  assert.match(app, /const recovered=await withServerDeadline\(api\.action\(action,\{session_id:pending\.sessionId\},requestId\)/);
  assert.match(app, /if\(!isArcadePageActive\(\)\)return;[\s\S]*const loaded=await withServerDeadline\(api\.action\('load',\{\},null\)/);
  assert.match(app, /bc-view-changed',[\s\S]*if\(isArcadePageActive\(\)\)loadArcadeServer\(\)/);
  assert.match(app, /if\(arcadeServerLoadBusy\)\{if\(isArcadePageActive\(\)\)arcadeServerLoadQueued=true;return\}/);
  assert.match(app, /if\(arcadeServerLoadQueued&&isArcadePageActive\(\)\)/);
});


test('Project Blood investigation and board do not fetch while BCOIN CENTRAL is hidden', () => {
  const investigation = fs.readFileSync(path.join(root, 'bc-project-blood-investigation.js'), 'utf8');
  const board = fs.readFileSync(path.join(root, 'bc-project-blood-board.js'), 'utf8');
  assert.match(investigation, /insertAdjacentHTML\('afterend',[\s\S]*if\(isCommandCenterActive\(\)\)load\(\)/);
  assert.match(board, /render\(\);\s*if\(isCommandCenterActive\(\)&&!state&&!loading\)load\(\)/);
  assert.match(investigation, /bc-view-changed',\(\)=>\{const h=host\(\);if\(isCommandCenterActive\(\)&&h\?\.querySelector\('\.bc-pbc-secret'\)\)load\(\)\}/);
  assert.match(board, /bc-view-changed',\(\)=>\{if\(isCommandCenterActive\(\)&&host\(\)\?\.querySelector\('\.bc-pbc-secret'\)\)load\(\)\}/);
});

test('BCOIN CENTRAL loads only core panels first and bounds deferred requests',()=>{
 const central=fs.readFileSync(path.join(root,'bcoin-central.js'),'utf8');
 assert.match(central,/const withTimeout=\(promise,label,controller\)/);
 assert.match(central,/const loadPanel=async/);
 assert.match(central,/12000/);
 const panelStart=central.indexOf('const panelJobs=['); const initial=central.slice(panelStart,central.indexOf('// UNDERGROUND remains lazy',panelStart));
 assert.match(initial,/BloodChaosCoinContractsAPI/);
 assert.match(initial,/BloodChaosCommanderAPI/);
 assert.doesNotMatch(initial,/BloodChaosUndergroundAPI|BloodChaosCommanderTrainingAPI|BloodChaosCommanderWeeklyExamAPI/);
 assert.match(central,/void Promise\.all\(panelJobs\.map\(job=>job\(\)\)\)/);
 assert.match(central,/Array\.from\(\{length:Math\.min\(2,jobs\.length\)\}/);
 assert.match(central,/Не удалось загрузить некоторые блоки/);
 assert.match(central,/if\(request===seq\)busy=false/);
});

test('BCOIN CENTRAL invalidates in-flight panel responses on account changes', () => {
  const central = fs.readFileSync(path.join(root, 'bcoin-central.js'), 'utf8');
  assert.match(central, /bc:auth-state',e=>\{cancelPanelRequests\(\);authenticated=/);
  assert.match(central, /if\(request!==seq\)return null/);
  assert.match(central, /api\.action\(\.\.\.args,\{signal:controller\.signal\}\)/);
  assert.match(central, /function cancelPanelRequests\(\)\{seq\+\+;[\s\S]*?controller\.abort\(\)/);
  assert.match(central, /String\(window\.BloodChaosAuth\?\.userId\|\|''\)!==uid\|\|uid!==activeUserId/,'deferred responses must be discarded after account changes');
});
