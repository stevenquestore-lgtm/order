const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..', '..');
const interiors = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/src/main/assets/www/bc-command-center-interiors.js'), 'utf8');
const commandCenter = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/src/main/assets/www/bc-command-center.js'), 'utf8');
const expansion = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/src/main/assets/www/bc-command-center-expansion.js'), 'utf8');
const campaign = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/src/main/assets/www/bc-project-blood-campaign.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/src/main/assets/www/index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/src/main/assets/www/bcoin-central.css'), 'utf8');
const online = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/src/main/assets/www/online.js'), 'utf8');
const departmentSql = fs.readFileSync(path.join(root, 'bloodchaos-ban/supabase/migrations/20261217170000_bc_command_center_department_operations_v1.sql'), 'utf8');
const researchSql = fs.readFileSync(path.join(root, 'bloodchaos-ban/supabase/migrations/20261217133000_bc_command_center_research_lab_v1.sql'), 'utf8');

test('Logistics room devices route to live supplies, goals and resource stock', () => {
  for (const selector of ['#bcCcMissions', '#bcCcGoals', '#bcCcResources']) {
    assert.ok(interiors.includes(selector), 'Missing Logistics route: ' + selector);
  }
  assert.ok(commandCenter.includes("id:'bcCcGoals'") || commandCenter.includes("n.id='bcCcGoals'"), 'Goals panel must be created by the live Command Center renderer.');
  for (const id of ['bcCcMissions', 'bcCcResources']) {
    assert.ok(html.includes('id="' + id + '"'), 'Missing live target in app markup: ' + id);
  }
});

test('Security room devices route to actual defence modules, alert and overview', () => {
  for (const selector of ['#bcCcDefense .bc-cc-defense-modules', '#bcCcDefense .bc-cc-alert', '#bcCcDefense .bc-cc-defense-overview']) {
    assert.ok(interiors.includes(selector), 'Missing Security route: ' + selector);
  }
  for (const className of ['bc-cc-defense-modules', 'bc-cc-alert', 'bc-cc-defense-overview']) {
    assert.ok(commandCenter.includes(className), 'Missing live defence UI: ' + className);
  }
});

test('All five department interiors retain three equipment routes each', () => {
  for (const id of ['intel', 'laboratory', 'arsenal', 'logistics', 'security']) {
    const start = interiors.indexOf(id + ':[', interiors.indexOf('const deviceTargets='));
    assert.notEqual(start, -1, 'Missing device routes for ' + id);
    const next = interiors.indexOf('],', start);
    assert.ok(next > start, 'Malformed device route list for ' + id);
  }
  const expectedTargets = [
    '#bcUndergroundRoomExplorer',
    '#bcUndergroundSecretCodex',
    '#bcCcDepartmentOps',
    '#bcCcResearch [data-cc-project-card="lab_optimization"]',
    '#bcCcResearch [data-cc-project-card="recycling_matrix"]',
    '#bcCcResearch',
    '#bcCcArmory .bc-cc-blueprints',
    '#bcCcArmory .bc-cc-armory-summary',
    '#bcCcArmory .bc-cc-kits',
    '#bcCcMissions',
    '#bcCcGoals',
    '#bcCcResources',
    '#bcCcDefense .bc-cc-defense-modules',
    '#bcCcDefense .bc-cc-alert',
    '#bcCcDefense .bc-cc-defense-overview'
  ];
  for (const selector of expectedTargets) {
    assert.ok(interiors.includes("['" + selector + "'"), 'Missing live equipment route: ' + selector);
  }
  assert.ok(interiors.includes('Дальнейшие действия подтверждаются сервером.'), 'Room routing must retain server-authority messaging.');
});

test('Command Center 2.0 overview exposes goals, resources, advisor and five departments', () => {
  for (const required of [
    'bc-cc-base-map',
    'data-cc-dept-select',
    'bcCcGoals',
    'bcCcResourceGuide',
    'data-cc-advisor-upgrade',
    'РАЗВЕДКА',
    'ЛАБОРАТОРИЯ',
    'АРСЕНАЛ',
    'ЛОГИСТИКА',
    'БЕЗОПАСНОСТЬ',
    'СПЛАВ',
    'ДАННЫЕ',
    'ЭНЕРГОЯЧЕЙКИ'
  ]) {
    assert.ok(commandCenter.includes(required), 'Missing Command Center 2.0 feature: ' + required);
  }
  assert.ok(commandCenter.indexOf('appendDepartmentOpsGoal(goalsHost);') < commandCenter.indexOf('appendDefenseGoal(goalsHost);', commandCenter.indexOf('appendDepartmentOpsGoal(goalsHost);')), 'Defense goal must be restored after every base render.');
  assert.ok(commandCenter.includes("resetCommandCenterAccount=()=>{refreshGeneration++;busy=false;defenseBusy=false;opsBusy=false;selectedDepartment='intel';state=null;stateUserId='';departmentOpsData=null;defenseData=null;"), 'All account-specific command center state must reset on logout or identity change.');
  assert.ok(commandCenter.includes('За все оставшиеся поручения предусмотрено:'), 'Unified department goal must show exact remaining reward totals.');
  for (const action of ['Ближайшие действия:', 'найди секретную находку в BCOIN UNDERGROUND', 'заверши исследование и забери технологию в COMMAND CENTER', 'победи босса в BCOIN UNDERGROUND', 'заверши операцию UNDERGROUND и забери награду', 'отрази ежедневную тревогу в обороне COMMAND CENTER']) {
    assert.ok(commandCenter.includes(action), 'Unified department goals must show the next concrete action: ' + action);
  }
  for (const required of ['appendDefenseGoal', 'data-cc-defense-goal', 'ЕЖЕДНЕВНАЯ ЦЕЛЬ · БЕЗОПАСНОСТЬ', 'data-cc-department-ops-goal']) {
    assert.ok(commandCenter.includes(required), 'Missing unified live goal: ' + required);
  }
  for (const required of ['.bc-cc-goals', '.bc-cc-resource-guide', '.bc-cc-base-map', '.bc-cc-map-grid', '.bc-room-equipment-grid']) {
    assert.ok(css.includes(required), 'Missing responsive Command Center styling: ' + required);
  }
  assert.ok(/@media\s*\(max-width:\s*(360|380|390|420|480|560|650)px\)/.test(css), 'Mobile breakpoints must remain present.');
  assert.ok(css.includes('.bc-cc-map-grid{grid-template-columns:1fr}'), 'Narrow phones must use a readable single-column base map.');
});

test('Command Center home dashboard aggregates daily tasks and routes to existing activities', () => {
  assert.ok(html.includes('id="bcCcCommandDashboard"'), 'Daily dashboard mount point must remain in the app markup.');
  for (const required of ['ДЕНЬ КОМАНДИРА', 'bcCcDailyPlan', 'function renderDailyPlan', 'data-cc-daily-target', 'data-cc-dashboard-target', 'ЗАРАБОТАНО BC СЕГОДНЯ', 'ЦЕЛЬ БАЗЫ', 'BloodChaosCentralDailySnapshot']) {
    assert.ok(commandCenter.includes(required), 'Daily dashboard must use live commander data: ' + required);
  }
  assert.ok(commandCenter.includes("const dailyAction=e.target.closest('[data-cc-daily-target]')"), 'Daily actions must route to their real existing sections.');
  assert.ok(commandCenter.includes("const dashboardAction=e.target.closest('[data-cc-dashboard-target]')"), 'The strategic goal must retain its live destination.');
  assert.ok(commandCenter.includes("target.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'"), 'Daily navigation must respect reduced-motion settings.');
  assert.ok(commandCenter.includes("nav.insertAdjacentElement('afterend',dashboard)"), 'The daily dashboard must be promoted to the BCOIN CENTRAL home.');
  assert.ok(commandCenter.includes("centralRoot.addEventListener('click'"), 'Promoted dashboard actions must remain delegated from the central page.');
  for (const required of ['.bc-cc-day-tasks{', '.bc-cc-day-progress{', '.bc-cc-day-task', '@media(max-width:360px)']) {
    assert.ok(css.includes(required), 'Missing responsive daily dashboard style: ' + required);
  }
});

test('Department screens show live technology unlock state and route to the exact research project', () => {
  for (const required of ['deptResearchProjects.filter(p=>p.department===d.id)', 'techUnlocked', 'techNext.status', 'data-cc-dept-tech', 'data-cc-project-card=']) {
    assert.ok(commandCenter.includes(required), 'Department technology progression must use live research data: ' + required);
  }
  assert.ok(commandCenter.includes("const deptTech=e.target.closest('[data-cc-dept-tech]')"), 'Department technology action must be delegated.');
  assert.ok(commandCenter.includes("root.querySelector('[data-cc-project-card=\"'+CSS.escape(deptTech.dataset.ccDeptTech)+'\"]')"), 'Department technology action must target the exact project card.');
  for (const required of ['.bc-cc-dept-tech{', '.bc-cc-dept-tech>button', '@media(max-width:360px){.bc-cc-dept-tech']) {
    assert.ok(css.includes(required), 'Missing department technology responsive style: ' + required);
  }
});

test('Department device route selectors survive HTML attribute parsing', () => {
  assert.ok(interiors.includes('const attr=value=>String(value??\'\').replace(/[&<>"\']/g'), 'Room navigation must escape attribute values.');
  assert.ok(interiors.includes("data-room-target=\"'+attr(route[0])+'\""), 'Exact selectors containing quoted data attributes must be HTML-escaped.');
  assert.ok(interiors.includes("data-room-description=\"'+attr(route[1])+'\""), 'Device descriptions must be safely escaped in HTML attributes.');
  assert.ok(interiors.includes("target=selector&&document.querySelector(selector)"), 'Navigation must resolve the exact target selector.');
});

test('All department device destinations resolve to existing Command Center or Underground UI', () => {
  for (const id of ['bcUndergroundRoomExplorer', 'bcUndergroundSecretCodex', 'bcCcDepartmentOps', 'bcCcResearch', 'bcCcArmory', 'bcCcMissions', 'bcCcResources', 'bcCcDefense']) {
    assert.ok(html.includes('id="' + id + '"') || commandCenter.includes("n.id='" + id + "'"), 'Missing actual destination element: ' + id);
  }
  assert.ok(commandCenter.includes("id='bcCcGoals'") || commandCenter.includes("n.id='bcCcGoals'"), 'Unified goals must have a live destination.');
  for (const required of ['bc-cc-blueprints', 'bc-cc-armory-summary', 'bc-cc-kits', 'bc-cc-defense-modules', 'bc-cc-alert', 'bc-cc-defense-overview', 'data-cc-project-card']) {
    assert.ok(commandCenter.includes(required), 'Missing dynamically rendered route destination: ' + required);
  }
  assert.ok(interiors.includes("document.querySelector('.tab[data-tab=\"bcoin-central\"]')?.click()"), 'Cross-section routes must activate the BCOIN CENTRAL tab before scrolling.');
});

test('Department technology shortcut prioritizes active research and never pretends to start it automatically', () => {
  assert.ok(commandCenter.includes("techList.find(p=>p.status==='researching')||techList.find(p=>p.status==='available')"), 'Active research must take priority over later locked projects.');
  assert.ok(commandCenter.includes("'ОТКРЫТЬ КАРТОЧКУ ТЕХНОЛОГИИ'"), 'Department shortcut must describe navigation, not claim to start research.');
  assert.ok(commandCenter.includes("const actionButton=card.querySelector('[data-cc-research]');if(actionButton&&!actionButton.disabled)actionButton.focus({preventScroll:true})"), 'Shortcut must focus the actual research action after navigating.');
});

test('Command Center progression remains server-authoritative across refresh and account changes', () => {
  assert.ok(commandCenter.includes("api.action('load',null,null,{signal:guard.controller.signal})"), 'Base state must be reloaded from the server with a bounded abort signal.');
  assert.ok(commandCenter.includes("window.addEventListener('bc:auth-state'"), 'Account changes must trigger the authenticated state flow.');
  assert.ok(commandCenter.includes("else if(isCommandCenterActive()){startResearchTimer();refresh()}"), 'A newly authenticated account must load its own base state when BCOIN CENTRAL is active; otherwise it waits until the page is opened.');
  assert.ok(commandCenter.includes('departmentOpsData=null;defenseData=null'), 'Account-specific auxiliary state must be cleared on logout.');
  assert.ok(!commandCenter.includes('localStorage.setItem') && !commandCenter.includes('sessionStorage.setItem'), 'Progress and rewards must not be persisted in browser-only storage.');
});

test('Command Center strategic goals retain department and defense objectives beside the daily plan', () => {
  assert.ok(commandCenter.includes('appendDepartmentOpsGoal(goalsHost);'), 'Department operations must remain in the live strategic goal list.');
  assert.ok(commandCenter.includes('appendDefenseGoal(goalsHost);'), 'Defense objectives must remain in the live strategic goal list.');
  assert.ok(commandCenter.includes("find(goal=>goal.kind!=='mission')||goals[0]"), 'The home panel must keep a non-daily strategic objective separate from daily actions.');
});

test('Blood Central and Command Center offer one-tap contextual HIKARI help', () => {
  const assets = path.join(__dirname, '..', '..', 'bloodchaos-ban', 'app', 'src', 'main', 'assets', 'www');
  const hikari = fs.readFileSync(path.join(assets, 'hikari-ai.js'), 'utf8');
  const centralNav = fs.readFileSync(path.join(assets, 'bcoin-central-navigation.js'), 'utf8');
  const commandNav = fs.readFileSync(path.join(assets, 'bc-command-center-navigation.js'), 'utf8');
  const css = fs.readFileSync(path.join(assets, 'bcoin-central.css'), 'utf8');
  assert.match(hikari, /window\.HikariAI=Object\.freeze\(\{ask:askHikari\}\)/);
  assert.match(centralNav, /data-bc-central-ask-hikari/);
  assert.match(centralNav, /window\.HikariAI\?\.ask/);
  assert.match(commandNav, /bc-cc-nav-hikari/);
  assert.match(commandNav, /window\.HikariAI\?\.ask/);
  assert.match(css, /button\[data-bc-central-ask-hikari\]/);
  assert.match(css, /button\.bc-cc-nav-hikari/);
});

test('research cards expose contextual HIKARI guidance without starting or spending', () => {
  assert.match(commandCenter, /data-cc-hikari-research=/);
  assert.match(commandCenter, /window\.HikariAI\?\.ask/);
  assert.match(commandCenter, /Не запускай исследование и не трать ресурсы/);
  assert.match(css, /\.bc-cc-research-hikari\{/);
});

test('department operations provide HIKARI guidance without claiming rewards', () => {
  assert.match(commandCenter, /data-cc-operation-hikari=/);
  assert.match(commandCenter, /window\.HikariAI\?\.ask/);
  assert.match(commandCenter, /Не забирай награду вместо меня/);
  assert.match(css, /\.bc-cc-operation-hikari\{/);
});

test('department operations use bounded, account-scoped RPCs and safe status verification', () => {
  const guard = commandCenter.slice(commandCenter.indexOf('function makeRpcGuard'), commandCenter.indexOf('const fmt='));
  assert.match(guard, /new AbortController\(\)/);
  assert.match(guard, /const timeout=setTimeout\(\(\)=>\{timedOut=true;controller\.abort\(\)\},ms\)/);
  assert.match(guard, /wait:promise=>Promise\.race\(\[Promise\.resolve\(promise\),aborted\]\)/);
  assert.match(guard, /wait:promise=>Promise\.race\(\[Promise\.resolve\(promise\),aborted\]\)/);
  assert.match(guard, /bc:auth-identity/);
  const claim = commandCenter.slice(commandCenter.indexOf('async function claimDepartmentOperation'), commandCenter.indexOf('async function refreshArmory'));
  assert.match(claim, /BloodChaosDepartmentOperationsAPI\.action\('claim',id,\{signal:guard\.controller\.signal\}\)/);
  assert.match(claim, /verifyDepartmentOperation\(id,accountId\)/);
  assert.match(claim, /ПОВТОРИТЬ ПРОВЕРКУ/);
  assert.match(commandCenter, /async function verifyDepartmentOperation/);
  assert.match(commandCenter, /Promise\.allSettled\(\[refreshArmory\(\),refreshDefense\(\),refreshDepartmentOps\(\)\]\)/);
  assert.match(online, /BloodChaosDepartmentOperationsAPI=\{action:\(action='load',operationId=null,options=\{\}\).*withAbortSignal/);
  assert.match(departmentSql, /perform 1 from public\.profiles p where p\.id=v_user for update/);
  assert.match(departmentSql, /if v_state\.claimed_operations \? v_id then raise exception/);
});

test('department operations show visible retry and thumb-friendly action controls', () => {
  assert.match(commandCenter, /data-cc-ops-refresh/);
  assert.match(commandCenter, /bc-cc-operation-feedback/);
  assert.match(css, /\.bc-cc-operation button\{min-height:44px/);
  assert.match(css, /\.bc-cc-ops-refresh/);
  assert.match(css, /\.bc-cc-operation-feedback/);
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)/);
});

test('department upgrades and research actions verify server state before any retry', () => {
  const start = commandCenter.indexOf('function getActiveResearchId');
  const end = commandCenter.indexOf("centralRoot.addEventListener('click'", start);
  const actions = commandCenter.slice(start, end);
  assert.match(commandCenter, /const pendingActionChecks=new WeakMap\(\)/);
  assert.match(commandCenter, /function makeRpcGuard\(ms=12000\)/);
  assert.match(actions, /api\.action\(action,action==='upgrade'\?id:null,\['claim_mission','start_research'\]\.includes\(action\)\?id:null,\{signal:guard\.controller\.signal\}\)/);
  assert.match(actions, /function commandActionCommitted/);
  assert.match(actions, /data\?\.departments/);
  assert.match(actions, /data\?\.claimedMissions/);
  assert.match(actions, /data\?\.unlockedTechnologies/);
  assert.match(actions, /getActiveResearchId\(data\)/);
  assert.match(researchSql, /perform 1 from public\.profiles p where p\.id=v_user for update/);
  assert.match(actions, /verifyCommandCenterAction\(action,id,before,accountId\)/);
  assert.match(actions, /ПРОВЕРИТЬ СТАТУС/);
  assert.match(actions, /Не повторяй действие/);
  assert.match(online, /BloodChaosCommandCenterAPI=\{action:\(action='load',department=null,missionId=null,options=\{\}\).*withAbortSignal/);
});

test('armory and defense mutations are account-scoped and carry hard request cancellation signals',()=>{
 const armory=commandCenter.slice(commandCenter.indexOf('async function armoryAction'),commandCenter.indexOf('async function refreshDefense'));
 const defense=commandCenter.slice(commandCenter.indexOf('async function defenseAction'),commandCenter.indexOf('function updateResearchTimers'));
 assert.match(armory,/const guard=makeRpcGuard\(\)/);
 assert.match(armory,/BloodChaosArmoryAPI\.action\(action,kitId\|\|null,\{signal:guard\.controller\.signal\}\)/);
 assert.match(armory,/guard\.controller\.signal\.aborted/);
 assert.match(armory,/finally\{guard\.finish\(\)\}/);
 assert.match(defense,/const guard=makeRpcGuard\(\)/);
 assert.match(defense,/BloodChaosDefenseAPI\.action\(action,module\|\|null,\{signal:guard\.controller\.signal\}\)/);
 assert.match(defense,/BloodChaosCommandCenterAPI\.action\('load',null,null,\{signal:guard\.controller\.signal\}\)/);
 assert.match(defense,/guard\.accountChanged\(\)/);
 assert.match(defense,/finally\{guard\.finish\(\);defenseBusy=false\}/);
 assert.doesNotMatch(armory,/BloodChaosArmoryAPI\.action\(action,kitId\|\|null\)/);
 assert.doesNotMatch(defense,/BloodChaosDefenseAPI\.action\(action,module\|\|null\)\)/);
});

test('all Command Center RPC paths have hard deadlines even if Supabase ignores AbortSignal',()=>{
 for(const [name,source] of [['base',commandCenter],['expansion',expansion],['PROJECT BLOOD',campaign]]){
  assert.match(source,/wait:promise=>Promise\.race\(\[Promise\.resolve\(promise\),aborted\]\)/,name+' must race RPCs against the abort deadline');
  assert.match(source,/const timeout=setTimeout\(\(\)=>\{timedOut=true;controller\.abort\(\)\},ms\)/,name+' must abort on deadline');
  const actionLines=source.split('\n').filter(line=>line.includes('.action(')&&line.includes('guard.controller.signal'));
  assert.ok(actionLines.length>0,name+' must contain guarded API calls');
  assert.ok(actionLines.every(line=>line.includes('guard.wait(')),name+' must settle every guarded API call with Promise.race');
 }
});

test('transaction status controls have visible feedback and accessible touch targets', () => {
  assert.match(commandCenter, /data-cc-check-action/);
  assert.match(css, /\[data-cc-check-action\]/);
  assert.match(css, /\.bc-cc-action-feedback/);
  assert.match(css, /\[data-cc-upgrade\].*min-height:44px/);
  assert.match(css, /prefers-reduced-motion:reduce/);
});
