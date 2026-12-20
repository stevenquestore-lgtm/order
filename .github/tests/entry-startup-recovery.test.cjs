const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('classic login wording and auth element IDs are restored without changing auth handlers', () => {
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  const online = read('bloodchaos-ban/app/src/main/assets/www/online.js');
  const auth = html.slice(html.indexOf('id="authPanel"'), html.indexOf('id="profilePanel"'));
  for (const id of ['authPanel','authEmail','authPassword','authUsername','signUp','signIn','authStatus']) {
    assert.ok(html.includes('id="' + id + '"'), 'missing auth id ' + id);
  }
  assert.match(auth, /АККАУНТ КОМАНДИРА/);
  assert.match(auth, /placeholder="Email"/);
  assert.match(auth, /placeholder="Пароль \(не менее 8 символов\)"/);
  assert.match(auth, /placeholder="Игровой ник \(при регистрации\)"/);
  assert.match(auth, />РЕГИСТРАЦИЯ</);
  assert.match(auth, />ВОЙТИ</);
  assert.match(online, /\$\('signIn'\)\.onclick/);
  assert.match(online, /\$\('signUp'\)\.onclick/);
});

test('boot screen is static, local and no longer waits eight seconds or remote portraits', () => {
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  const intro = read('bloodchaos-ban/app/src/main/assets/www/rapper-intro.js');
  const css = read('bloodchaos-ban/app/src/main/assets/www/blood-empire-world.css');
  assert.match(html, /id="bootScreen"/);
  assert.doesNotMatch(html, /boot-countdown-row|boot-art/);
  assert.match(intro, /BLOODCHAOS/);
  assert.match(intro, /setTimeout\(finish, 1150\)/);
  assert.doesNotMatch(intro, /DOMContentLoaded|https?:\/\/|<img/);
  assert.match(css, /\.bc-classic-boot/);
  assert.match(css, /#bootScreen:before,#bootScreen:after\{display:none!important\}/);
  assert.match(css, /#bootScreen \.boot-art\{display:none!important\}/);
});

test('startup no longer depends on Google Fonts network access', () => {
  const css = read('bloodchaos-ban/app/src/main/assets/www/style.css');
  assert.doesNotMatch(css, /@import\s+url\(['"]https:\/\/fonts\.googleapis\.com/i);
  assert.match(css, /body\{font-family:Rajdhani,"Arial Narrow",Arial,sans-serif\}/);
});

test('classic login presentation uses local CSS and preserves the online view', () => {
  const css = read('bloodchaos-ban/app/src/main/assets/www/blood-empire-world.css');
  assert.match(css, /CLASSIC BLOODCHAOS ENTRY/);
  assert.match(css, /#online \.online-account/);
  assert.match(css, /#online \.online-account input/);
  assert.match(css, /#online \.online-account \.online-buttons button/);
});


test('boot intro cannot intercept taps while its animation is visible', () => {
  const css = read('bloodchaos-ban/app/src/main/assets/www/style.css');
  assert.match(css, /\.boot-screen\{[^}]*pointer-events:none!important/);
  assert.match(css, /\.boot-screen-out\{[^}]*pointer-events:none!important/);
});


test('boot overlay has an independent early fail-safe if the intro script does not run', () => {
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  const early = html.slice(html.indexOf('id="bootScreen"'), html.indexOf('<main>'));
  assert.match(early, /window\.setTimeout\(\(\)=>\{/);
  assert.match(early, /boot\.classList\.add\('boot-screen-out'\)/);
  assert.match(early, /boot\.remove\(\)/);
  assert.match(early, /2200/);
});

test('BCOIN Central does not preload during app startup and remains lazy-loaded on navigation', () => {
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  const loader = html.slice(html.indexOf('const groups='), html.indexOf('</script>', html.indexOf('const groups=')));
  assert.match(loader, /window\.addEventListener\('bc-view-changed',ensureActiveSection\)/);
  assert.ok(loader.includes('activeLoad=loadGroup(group)'),'manual retry must load the failed group');
  assert.match(loader, /window\.setTimeout\(ensureActiveSection,120\)/);
  assert.doesNotMatch(loader, /Central preload/);
  assert.equal((loader.match(/activeLoad=loadGroup\('bcoin-central'\)/g) || []).length, 1, 'the only automatic Central load is triggered by section navigation');
});
