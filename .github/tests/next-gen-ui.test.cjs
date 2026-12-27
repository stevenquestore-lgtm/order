const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('next-generation visual layer is loaded after the legacy styles', () => {
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  const legacy = html.lastIndexOf('href="style.css"');
  const next = html.lastIndexOf('href="next-gen-ui.css"');
  assert.ok(legacy >= 0, 'legacy stylesheet remains present');
  assert.ok(next > legacy, 'new visual layer must load after legacy styles');
  assert.match(html, /BLOODCHAOS · NEXT GENERATION/);
});

test('next-generation visual layer is additive and preserves responsive/accessibility behavior', () => {
  const css = read('bloodchaos-ban/app/src/main/assets/www/next-gen-ui.css');
  assert.match(css, /--bc-bg:/);
  assert.match(css, /--bc-cyan:/);
  assert.match(css, /\.tabs\s*\{/);
  assert.match(css, /#homeDashboard/);
  assert.match(css, /\.pet-home-card/);
  assert.match(css, /\.bc-products-page/);
  assert.match(css, /#profile/);
  assert.match(css, /:focus-visible/);
  assert.match(css, /prefers-reduced-motion/);
  assert.doesNotMatch(css, /\.bc-tikblood-page/);
  assert.doesNotMatch(css, /#bcoin-central/);
  assert.doesNotMatch(css, /#bcCommandCenter/);
});

test('visual refresh does not replace existing application controllers or data contracts', () => {
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  const js = read('bloodchaos-ban/app/src/main/assets/www/app.js');
  for (const id of ['homeDashboard','bcCoinHeader','petHomeOpen','products','games','profile']) {
    assert.ok(html.includes('id="' + id + '"'), 'preserve ' + id);
  }
  assert.match(js, /data-tab/);
  assert.match(html, /id="authPanel"/);
});
