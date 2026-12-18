const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '../../bloodchaos-ban/app/src/main/assets/www');
const central = fs.readFileSync(path.join(root, 'bcoin-central.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'style.css'), 'utf8');
const centralCss = fs.readFileSync(path.join(root, 'bcoin-central.css'), 'utf8');
const sql = fs.readFileSync(path.join(__dirname, '../../bloodchaos-ban/supabase/migrations/20261217060000_bc_coin_contracts_v1.sql'), 'utf8');
const centralCss = fs.readFileSync(path.join(__dirname, '../../bloodchaos-ban/app/src/main/assets/www/bcoin-central.css'), 'utf8');
const navigation = fs.readFileSync(path.join(__dirname, '../../bloodchaos-ban/app/src/main/assets/www/bcoin-central-navigation.js'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '../../bloodchaos-ban/app/src/main/assets/www/index.html'), 'utf8');

test('contracts remain loaded from the authenticated server API', () => {
  assert.match(central, /loadPanel\('Контракты',window\.BloodChaosCoinContractsAPI,\['load',null\]/);
  assert.match(central, /BloodChaosCoinContractsAPI\.action\('claim',id,\{signal:controller\.signal\}\)/);
  assert.match(sql, /create or replace function public\.bc_coin_contracts_action/);
  assert.match(sql, /grant execute on function public\.bc_coin_contracts_action\(text,text\) to authenticated/);
});

test('daily and weekly contracts are separated and show reset countdowns', () => {
  assert.match(central, /ЕЖЕДНЕВНЫЙ КОНТРАКТ/);
  assert.match(central, /ЕЖЕНЕДЕЛЬНЫЕ КОНТРАКТЫ/);
  assert.match(central, /bcContractsDailyReset/);
  assert.match(central, /bcContractsWeeklyReset/);
  assert.match(central, /contractClock\(dailyReset-now\)/);
  assert.match(central, /contractClock\(weeklyReset-now\)/);
});

test('every existing contract has a real destination route', () => {
  for (const id of ['daily_two_modes','weekly_duel_wins','weekly_steel_ops']) assert.ok(central.includes(id));
  assert.match(central, /data-contract-go="range"/);
  assert.match(central, /data-contract-go="quiz"/);
  assert.match(central, /data-contract-go="duel"/);
  assert.match(central, /data-contract-go="steel"/);
  assert.match(html, /id="arcadeBoard"/);
  assert.match(html, /id="quizStart"/);
  assert.match(html, /id="launchSteelArena"/);
  assert.match(html, /data-tab="online"/);
});

test('contract cards explain task location, progress, reward and claim state', () => {
  for (const required of ['ГДЕ ВЫПОЛНЯТЬ','ОСТАЛОСЬ:','ЗАБРАТЬ +','НАГРАДЫ ДОСТУПНЫ','АКТИВНЫЕ ЗАДАЧИ']) assert.ok(central.includes(required));
  assert.match(central, /data-contract-id=/);
});

test('contracts redesign is responsive and preserves existing server reward ledger', () => {
  assert.match(css, /\.bc-contracts-grid\{display:grid;grid-template-columns:repeat\(2/);
  assert.match(css, /@media\(max-width:560px\)/);
  assert.match(sql, /insert into public\.bc_coin_contract_claims/);
  assert.match(sql, /on conflict\(user_id,contract_id,period_key\) do nothing/);
  assert.doesNotMatch(central, /localStorage\.setItem\([^\n]*contract/i);
});

test('each contract offers contextual HIKARI guidance without claiming the reward', () => {
  assert.match(central, /data-contract-hikari=/);
  assert.match(central, /window\.HikariAI\?\.ask/);
  assert.match(central, /Не забирай награду вместо меня/);
  assert.match(central, /bc-contract-hikari/);
  assert.match(centralCss, /\.bc-contract-hikari\{/);
});


test('contract claims are abortable, account-scoped and safe to retry after a timeout', () => {
  const start = central.indexOf('async function claimContract(id,button)');
  const end = central.indexOf("$('bcUndergroundBossSection')", start);
  const claim = central.slice(start, end);
  assert.match(claim, /new AbortController\(\)/);
  assert.match(claim, /setTimeout\(\(\)=>controller\.abort\(\),12000\)/);
  assert.match(claim, /BloodChaosCoinContractsAPI\.action\('claim',id,\{signal:controller\.signal\}\)/);
  assert.match(claim, /controller\.signal\.aborted/);
  assert.match(claim, /already_claimed/);
  assert.match(claim, /onAuthChange/);
  assert.match(sql, /primary key\(user_id,contract_id,period_key\)/);
  assert.match(sql, /on conflict\(user_id,contract_id,period_key\) do nothing/);
});

test('contract errors are shown on the card and claim buttons are easy to tap', () => {
  assert.match(central, /bc-contract-feedback/);
  assert.match(centralCss, /\.bc-contract-claim\{min-height:44px/);
  assert.match(centralCss, /\.bc-contract-claim:focus-visible/);
  assert.match(centralCss, /\.bc-contract-feedback/);
});

test('BCOIN CENTRAL loads the authoritative wallet before optional game panels', () => {
  const wallet = central.indexOf("await loadPanel('BCoin'");
  const contracts = central.indexOf("const panelJobs=[", wallet);
  assert.ok(wallet >= 0 && contracts > wallet, 'wallet must finish loading before optional panels begin');
  assert.match(central, /required\)\{const walletStatus=/);
  assert.match(central, /bc-central-wallet-status is-online/);
});

test('wallet status and refresh control recover after request cancellation', () => {
  assert.match(html, /id="bcCentralWalletStatus"/);
  assert.match(html, /id="bcCentralRefresh"/);
  assert.match(central, /bcCentralRefresh.*disabled=true/);
  assert.match(central, /function cancelPanelRequests\(\)[\s\S]*?refreshButton\.disabled=false/);
  assert.match(central, /window\.BloodChaosCentralReload=load/);
  assert.match(centralCss, /\.bc-central-refresh:disabled/);
});

test('BCOIN CENTRAL quick navigation covers wallet, operations and core sections', () => {
  for (const id of ['bcCentralWalletPanel','bcCentralLedgerPanel','bcCentralUndergroundFold','bcCentralCommandFold','bcCentralTasksFold','bcCentralProfileFold']) {
    assert.ok(navigation.includes('data-bc-central-jump="'+id+'"'), id);
  }
  for (const label of ['КОШЕЛЁК','ОПЕРАЦИИ','UNDERGROUND','БАЗА','ЗАДАНИЯ','ПРОФИЛЬ']) assert.ok(navigation.includes(label), label);
  assert.match(navigation, /data-bc-central-ask-hikari="progress"/);
  assert.match(navigation, /scrollIntoView/);
  assert.match(centralCss, /scroll-snap-type:x proximity/);
});
