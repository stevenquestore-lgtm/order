const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '../../bloodchaos-ban/app/src/main/assets/www');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'blood-empire.css'), 'utf8');
const world = fs.readFileSync(path.join(root, 'blood-empire-world.css'), 'utf8');

test('BLOOD EMPIRE shell uses the structural redesign without the old splash overlay', () => {
  assert.match(html, /href="blood-empire\.css"/);
  assert.match(html, /href="blood-empire-world\.css"/);
  assert.match(html, /<body class="[^"]*bc-visual-rebirth/);
  for (const id of ['bcCoinHeader', 'bcNotificationBell', 'moreToggle', 'tree', 'tree3dToggle', 'authPanel', 'bcCentralDashboard']) {
    assert.ok(html.includes('id="' + id + '"'), 'preserved existing element #' + id);
  }
  assert.doesNotMatch(html, /id="bootScreen"|app-booting|ЗВУК АТМОСФЕРЫ|СЕЗОННЫЙ АРХИВ/);
  assert.match(world, /--be-panel/);
  assert.match(world, /\.home-commander\{/);
  assert.match(world, /\.online-account/);
  assert.match(world, /\.bc-central-hero/);
  assert.match(world, /\.bc-central-nav-links/);
  assert.match(css, /\.tabs \.tab\.active/);
  assert.match(css, /\.home-commander\{/);
  assert.match(css, /\.pet-home-card\{/);
  assert.match(css, /\.store-head h2/);
});

test('BLOOD EMPIRE removes the dancing-tank and meme-heavy boot treatment', () => {
  assert.doesNotMatch(html, /boot-tanks|bootMemeText|boot-early-access|boot-screen/);
});

test('Empire interaction layer preserves keyboard focus and touch feedback', () => {
  assert.match(world, /:focus-visible|focus-visible/);
  assert.match(world, /prefers-reduced-motion/);
});

test('visual effects respect reduced-motion accessibility preferences', () => {
  assert.match(css, /prefers-reduced-motion:reduce/);
});
