const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('New Year contest is wired into the Android app shell', () => {
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  assert.match(html, /new-year-contest\.css/);
  assert.match(html, /new-year-contest\.js/);
  assert.match(html, /id="bcHomeContestShortcut"/, 'standalone contest shortcut is present in the home dashboard');
  const contestJs = read('bloodchaos-ban/app/src/main/assets/www/new-year-contest.js');
  assert.match(contestJs, /function ensureHomeContestShortcut\(\)/);
  assert.match(contestJs, /button\.addEventListener\('click',openContest\)/, 'home shortcut opens the existing contest flow');
  assert.match(contestJs, /window\.BCOpenWinterAuthGate\('contest'\)/, 'guests are routed to the contest-specific registration prompt');
  const authGate = read('bloodchaos-ban/app/src/main/assets/www/new-year-events.js');
  assert.match(authGate, /УЧАСТИЕ ТОЛЬКО ДЛЯ ЗАРЕГИСТРИРОВАННЫХ/);
  assert.match(authGate, /сначала зарегистрируй аккаунт\. Уже есть аккаунт\? Просто войди/);
  assert.match(contestJs, /ensureHomeContestShortcut\(\)/);
  const contestCss = read('bloodchaos-ban/app/src/main/assets/www/new-year-contest.css');
  assert.match(contestCss, /#bcHomeContestShortcut\{[\s\S]*?display:flex!important[\s\S]*?visibility:visible!important/);
  const online = read('bloodchaos-ban/app/src/main/assets/www/online.js');
  assert.match(online, /BloodChaosNewYearContestAPI/);
  assert.match(online, /bc_new_year_contest_action/);
});

test('Contest shows five equal prizes, countdown, joined CTA and festive join sound without participant counter or list', () => {
  const js = read('bloodchaos-ban/app/src/main/assets/www/new-year-contest.js');
  const prizeDefinitions = js.match(/const prizes=\[([\s\S]*?)\];/);
  assert.ok(prizeDefinitions, 'five contest prize definitions are present');
  assert.equal((prizeDefinitions[1].match(/1 000 ₽ \\+ 7 777 BSCoin/g) || []).length, 5, 'all five places receive 1,000 rubles plus 7,777 BSCoin');
  assert.match(js, /2027-01-01T00:00:00\+03:00/);
  assert.match(js, /УЧАСТВОВАТЬ/);
  assert.doesNotMatch(js, /СЧЁТЧИК КОНКУРСА|bcContestDisplayCount/);
  assert.match(js, /playJoinJingle\(\)/);
  assert.match(js, /ТЫ УЖЕ УЧАСТВУЕШЬ/);
  assert.doesNotMatch(js, /bcContestEntries|bcContestRealCount|bcContestListCount|75 стартовых единиц/);
  assert.match(js, /bcContestWinners/);
  assert.match(js, /1 000 ₽ \+ 7 777 BSCoin/);
  assert.match(js, /nextFinalizeAttempt=Date\.now\(\)\+15000/);
});

test('Contest backend accepts one real entry per authenticated account and draws once after deadline', () => {
  const sql = read('bloodchaos-ban/supabase/migrations/20261223225808_bc_new_year_contest_2027.sql');
  assert.match(sql, /unique \(user_id\)/i);
  assert.match(sql, /auth\.uid\(\)/);
  assert.match(sql, /clock_timestamp\(\) >= v_meta\.ends_at/);
  assert.match(sql, /row_number\(\) over \(order by random\(\)\)/);
  assert.match(sql, /place smallint not null unique/i);
  assert.match(sql, /75 \+ v_registered/);
  assert.match(sql, /revoke all on function public\.bc_new_year_contest_action\(text\) from public, anon/i);
  assert.doesNotMatch(sql, /insert into public\.bc_new_year_contest_entries[\s\S]{0,300}values\s*\(\s*['"](?:fake|bot|demo)/i);
});
