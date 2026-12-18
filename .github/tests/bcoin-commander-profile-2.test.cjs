const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '../../bloodchaos-ban/app/src/main/assets/www');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const central = fs.readFileSync(path.join(root, 'bcoin-central.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'bcoin-central.css'), 'utf8');

test('profile entry routes to the authoritative commander dossier', () => {
  assert.match(html, /COMMANDER PROFILE 2\.0/);
  assert.match(html, /id="profileOpenCommanderRecord"/);
  assert.match(app, /data-tab="bcoin-central"/);
  assert.match(app, /bcCommanderRankTree/);
});

test('rank tree covers all 20 existing ranks and their exact XP thresholds', () => {
  assert.match(html, /id="bcCommanderRankTree"/);
  assert.match(central, /const commanderRankThresholds=\[0,100,250,450,700,1000,1400,1850,2350,2900,3500,4200,5000,5900,6900,8000,9200,10500,12000,14000\]/);
  assert.match(central, /const commanderRankNames=\['РЕКРУТ','БОЕЦ','СЕРЖАНТ','ЛЕЙТЕНАНТ','КАПИТАН','МАЙОР','ПОЛКОВНИК','ГЕНЕРАЛ','ЭЛИТА','ВЕТЕРАН','ШТУРМОВИК','КОМАНДОР','ЧЕМПИОН','ЛЕГЕНДА','ПАЛАЧ','ВОЕВОДА','ВЕРХОВНЫЙ','КРОВАВЫЙ','ИМПЕРАТОР','BLOOD EMPEROR'\]/);
  assert.match(central, /ТЕКУЩИЙ РАНГ/);
  assert.match(central, /ОТКРЫТО/);
  assert.match(central, /ЗАКРЫТО/);
});

test('achievements, medals and leaderboard remain rendered from server data', () => {
  assert.match(central, /Array\.isArray\(data\.achievements\)/);
  assert.match(central, /data\.leaderboard/);
  assert.match(central, /bcCommanderMedals/);
  assert.match(central, /escapeText\(a\.description\)/);
  assert.match(central, /escapeText\(m\.description\)/);
});

test('rank tree and profile shortcut have responsive styling', () => {
  assert.match(css, /\.bc-commander-rank-tree/);
  assert.match(css, /\.bc-rank-tree-grid/);
  assert.match(css, /\.profile-commander-record/);
  assert.match(css, /@media\(max-width:380px\)/);
});

test('update does not replace server XP, achievement or medal state with local values', () => {
  assert.doesNotMatch(app, /localStorage\.setItem\([^\n]*(commanderXp|commanderRank|bcCommander)/i);
  assert.match(central, /loadPanel\('Командир',window\.BloodChaosCommanderAPI,\['load'\]/);
  assert.match(central, /loadPanel\('Недельный экзамен',window\.BloodChaosCommanderWeeklyExamAPI,\['load',null\]/);
});
