const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..', '..');
const interiors = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/src/main/assets/www/bc-command-center-interiors.js'), 'utf8');
const commandCenter = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/src/main/assets/www/bc-command-center.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/src/main/assets/www/index.html'), 'utf8');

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
