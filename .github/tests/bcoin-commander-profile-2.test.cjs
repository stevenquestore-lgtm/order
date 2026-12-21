const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '../../bloodchaos-ban/app/src/main/assets/www');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const central = fs.readFileSync(path.join(root, 'bcoin-central.js'), 'utf8');
const navigation = fs.readFileSync(path.join(root, 'bcoin-central-navigation.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'bcoin-central.css'), 'utf8');

test('profile entry routes to the authoritative commander dossier', () => {
  assert.match(html, /COMMANDER PROFILE 2\.0/);
  assert.match(html, /id="profileOpenCommanderRecord"/);
  assert.match(app, /data-tab="bcoin-central"/);
  assert.match(app, /window\.BloodChaosOpenCommanderProfile/);
  assert.match(navigation, /getElementById\('bcCommanderRankTree'\)/);
});

test('rank tree covers all 20 existing ranks and their combat-rating thresholds', () => {
  assert.match(html, /id="bcCommanderRankTree"/);
  assert.match(html, /id="bcCommanderRating"/);
  assert.match(central, /const commanderRankThresholds=\[0,100,250,450,700,1000,1400,1850,2350,2900,3500,4200,5000,5900,6900,8000,9200,10500,12000,14000\]/);
  assert.match(central, /const commanderRankNames=\['РЕКРУТ','БОЕЦ','СЕРЖАНТ','ЛЕЙТЕНАНТ','КАПИТАН','МАЙОР','ПОЛКОВНИК','ГЕНЕРАЛ','ЭЛИТА','ВЕТЕРАН','ШТУРМОВИК','КОМАНДОР','ЧЕМПИОН','ЛЕГЕНДА','ПАЛАЧ','ВОЕВОДА','ВЕРХОВНЫЙ','КРОВАВЫЙ','ИМПЕРАТОР','BLOOD EMPEROR'\]/);
  assert.match(central, /function commanderRank\(rating\)/);
  assert.match(central, /Number\(data\.rating\)/);
  assert.match(central, /Number\(p\.rating\)/);
  assert.doesNotMatch(central.slice(central.indexOf(' function commanderRank'), central.indexOf('\n //')), /\bXP\b|data\.xp|p\.xp/);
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

test('update does not replace server rating, achievement or medal state with local values', () => {
  assert.doesNotMatch(app, /localStorage\.setItem\([^\n]*(commanderXp|commanderRank|bcCommander)/i);
  assert.match(central, /loadPanel\('Командир',window\.BloodChaosCommanderAPI,\['load'\]/);
  assert.match(central, /\['Недельный экзамен',window\.BloodChaosCommanderWeeklyExamAPI,\['load',null\]/,'weekly exam is registered in the deferred tasks loader');
  assert.match(central, /window\.BloodChaosCentralLoadDeferred=async group=>/,'deferred tasks loader is account-scoped and explicit');
  assert.match(navigation, /bcCentralTasksFold[\s\S]*?BloodChaosCentralLoadDeferred\?\.\('tasks'\)/,'opening the tasks fold triggers the deferred exam load');
});

test('commander profile keeps rank, achievements, medals and stats readable on narrow screens', () => {
  assert.match(css, /@media\(max-width:560px\)\{[\s\S]*?\.bc-commander-card\{padding:14px/);
  assert.match(css, /\.bc-commander-xp\{align-items:flex-start;flex-direction:column/);
  assert.match(css, /\.bc-rank-tree-summary\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(css, /\.bc-achievement\{grid-template-columns:30px minmax\(0,1fr\)/);
  assert.match(css, /\.bc-medal-card\{gap:7px;padding:9px\}/);
  assert.match(css, /@media\(max-width:380px\)\{[\s\S]*?\.bc-rank-tree-grid\{grid-template-columns:1fr\}/);
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)\{[\s\S]*?\.bc-commander-progress i\{transition:none\}/);
});

test('Commander rating migration is independent of every legacy XP field', () => {
  const migration = fs.readFileSync(path.join(__dirname, '../../bloodchaos-ban/supabase/migrations/20261220120000_bc_commander_rating_replaces_xp.sql'), 'utf8');
  assert.match(migration, /create or replace function public\.bc_commander_progress_action/i);
  assert.match(migration, /'rating', v_rating/);
  assert.match(migration, /'nextRating', v_next/);
  assert.match(migration, /legacy_rating_offset/);
  assert.match(migration, /coalesce\(p\.xp,0\)/);
  const ratingRpc = migration.slice(migration.indexOf('create or replace function public.bc_commander_progress_action'));
  assert.doesNotMatch(ratingRpc, /profiles\.xp|reward_xp|xp_awarded|v_xp/i);
  assert.doesNotMatch(migration, /drop table|delete from public\.bc_commander/i);
});


test('Commander dossier shortcut waits for the lazy profile fold and opens it before scrolling',()=>{
  assert.match(app,/window\.BloodChaosOpenCommanderProfile==='function'&&window\.BloodChaosOpenCommanderProfile\(\)/);
  assert.match(app,/const deadline=Date\.now\(\)\+6000/);
  assert.doesNotMatch(app,/setTimeout\(\(\)=>document\.getElementById\('bcCommanderRankTree'\)\?\.scrollIntoView\(\{behavior:'smooth',block:'start'\}\),180\)/);
  assert.match(navigation,/window\.BloodChaosOpenCommanderProfile=\(\)=>/);
  assert.match(navigation,/target\.scrollIntoView\(\{behavior:'auto',block:'start'\}\)/);
  const openerStart=navigation.indexOf('window.BloodChaosOpenCommanderProfile');
  const openerEnd=navigation.indexOf('navButtons.forEach(button=>',openerStart);
  const opener=navigation.slice(openerStart,openerEnd);
  assert.ok(opener.indexOf('fold.open=true')>=0,'profile details must be expanded');
  assert.ok(opener.indexOf('fold.open=true')<opener.indexOf('target.scrollIntoView'),'scroll must happen only after the hidden fold is opened');
});

test('home profile and BCOIN CENTRAL share one bounded Commander RPC snapshot',()=>{
  assert.match(app,/let commanderRatingRequest=null,commanderRatingRequestUserId=''/);
  assert.match(app,/async function loadCommanderRatingSnapshot\(force=false\)/);
  assert.match(app,/commanderRatingCacheUserId===uid&&now-commanderRatingCacheAt<12000/);
  assert.match(app,/window\.BloodChaosCommanderLoad=loadCommanderRatingSnapshot/);
  assert.match(central,/api===window\.BloodChaosCommanderAPI&&typeof window\.BloodChaosCommanderLoad==='function'/);
  assert.match(central,/window\.BloodChaosCommanderLoad\(false\)/);
});


test('retired season rewards shown in the Commander profile do not refetch on every focus',()=>{
  assert.match(app,/seasonRefreshPromise=null,seasonRefreshUserId='',seasonCacheUserId='',seasonCacheAt=0/);
  assert.match(app,/seasonRefreshPromise&&seasonRefreshUserId===requestedUserId/);
  assert.match(app,/seasonCacheUserId===requestedUserId&&Date\.now\(\)-seasonCacheAt<15000/);
  assert.match(app,/window\.addEventListener\('focus',\(\)=>refresh\(false\)\)/);
  assert.match(app,/window\.addEventListener\('bc:season-action',\(\)=>refresh\(true\)\)/);
});
