const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '../../bloodchaos-ban/app/src/main/assets/www');
const central = fs.readFileSync(path.join(root, 'bcoin-central.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'style.css'), 'utf8');
const migration = fs.readFileSync(path.join(__dirname, '../../bloodchaos-ban/supabase/migrations/20261217050000_bc_coin_season_cosmetic_milestones.sql'), 'utf8');

test('season 2.0 keeps the existing 30-level server-authoritative progression', () => {
  assert.match(migration, /xp=least\(3000,xp\+v_xp\)/);
  assert.match(migration, /v_xp := least\(60, new\.amount \* 2\)/);
  assert.match(migration, /greatest\(0,300-v_account\.daily_xp\)/);
  assert.match(migration, /generate_series\(1,30\)/);
  assert.match(migration, /grant execute on function public\.bc_coin_season_action\(text\) to authenticated/);
  assert.match(central, /BloodChaosCoinSeasonAPI/);
});

test('season track renders all 30 future and unlocked reward levels', () => {
  assert.match(html, /id="bcCentralSeasonTrack"/);
  assert.match(html, /id="bcSeasonTrackSummary"/);
  assert.match(central, /bcCentralSeasonTrack/);
  assert.match(central, /УРОВЕНЬ/);
  assert.match(central, /ТЕКУЩИЙ РУБЕЖ/);
  assert.match(central, /ЗАКРЫТО/);
  assert.match(central, /ПОЛУЧЕНО/);
  assert.match(central, /rewards\.map\(r=>/);
});

test('season reward history is derived only from server unlocked flags', () => {
  assert.match(html, /id="bcCentralRewardHistory"/);
  assert.match(html, /id="bcSeasonHistoryCount"/);
  assert.match(central, /rewards\.filter\(r=>!!r\.unlocked\)/);
  assert.match(central, /ИСТОРИЯ СЕЗОНА/);
  assert.match(central, /НАГРАДА ОТКРЫТА/);
  assert.match(central, /ПОКА НЕТ ОТКРЫТЫХ НАГРАД/);
});

test('season XP rules are explained and the track is responsive', () => {
  assert.match(html, /За каждые заработанные 1 BC начисляется 2 XP/);
  assert.match(html, /дневной лимит — 300 XP/i);
  assert.match(css, /\.bc-season-track\{display:grid;grid-template-columns:repeat\(5/);
  assert.match(css, /@media\(max-width:420px\)/);
  assert.match(css, /\.bc-season-node\.is-current/);
  assert.match(css, /\.bc-season-node\.is-unlocked/);
});

test('season redesign does not introduce local XP or reward persistence', () => {
  assert.doesNotMatch(central, /localStorage\.setItem\([^\n]*(season|xp|reward)/i);
  assert.doesNotMatch(central, /state\.xp\s*\+=/);
});
