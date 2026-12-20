const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '../../bloodchaos-ban/app/src/main/assets/www');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'blood-empire.css'), 'utf8');

test('BLOOD EMPIRE visual layer is linked and enabled without replacing app structure', () => {
  assert.match(html, /href="blood-empire\.css"/);
  assert.match(html, /<body class="[^"]*bc-visual-rebirth/);
  for (const id of ['bootScreen', 'bcCoinHeader', 'bcNotificationBell', 'moreToggle']) {
    assert.ok(html.includes('id="' + id + '"'), 'preserved existing element #' + id);
  }
  assert.match(css, /--be-void:#050407/);
  assert.match(css, /--be-crimson:#a71935/);
  assert.match(css, /\.boot-screen/);
  assert.match(css, /\.tabs \.tab\.active/);
  assert.match(css, /\.home-commander\{/);
  assert.match(css, /\.pet-home-card\{/);
  assert.match(css, /\.hero\{/);
  assert.match(css, /\.game-card\{/);
  assert.match(css, /input:not/);
  assert.match(css, /role="dialog"/);
  assert.match(css, /\.more-menu \.tab/);
  for (const selector of ['.tabs>.tab.active','.profile-overview','.bc-central-hero','.bc-cc-hero','.bc-underground-hero','.bc-player-card','.tb-viewer','.diagnostic-summary','.hikari-vrm-stage','.hikari-chat-box','.featured-offer','.online-profile','.casino-bj-table','.bc-coin-hero','.bc-underground-battle','.bc-season2-top','.casino-lobby-card','.network-intro','.system-update-card','.profile-season-collection','.daily-challenges']) assert.ok(css.includes(selector), 'missing Empire section style '+selector);
});

test('BLOOD EMPIRE boot treatment removes legacy dancing-tank and meme clutter', () => {
  assert.match(css, /\.boot-tanks,body\.bc-visual-rebirth \.boot-countdown-row/);
  assert.match(css, /display:none!important/);
  assert.match(css, /boot-screen-out/);
  assert.match(css, /\.boot-early-access,body\.bc-visual-rebirth \.boot-snoop-finale/);
  assert.match(css, /\.boot-mark/);
});

test('Empire interaction layer preserves keyboard focus and touch feedback', () => {
  assert.match(css, /:focus-visible/);
  assert.match(css, /::selection/);
  assert.match(css, /prefers-reduced-motion:reduce/);
});

test('visual effects respect reduced-motion accessibility preferences', () => {
  assert.match(css, /prefers-reduced-motion:reduce/);
});
