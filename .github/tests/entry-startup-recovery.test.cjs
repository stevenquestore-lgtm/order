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

test('classic entry screen restores the original tanks, memes and rapper intro', () => {
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  const intro = read('bloodchaos-ban/app/src/main/assets/www/rapper-intro.js');
  assert.match(html, /class="boot-art"/);
  assert.match(html, /class="boot-tanks"/);
  assert.match(html, /class="boot-meme-card"/);
  assert.match(html, /id="bootMemeText"/);
  assert.match(html, /id="bootSnoopFinale"/);
  assert.match(html, /id="snow"/);
  assert.match(intro, /4 LEGENDS/);
  assert.match(intro, /2100/);
});

test('startup does not depend on Google Fonts network access', () => {
  const css = read('bloodchaos-ban/app/src/main/assets/www/style.css');
  assert.doesNotMatch(css, /@import\s+url\(['"]https:\/\/fonts\.googleapis\.com/i);
  assert.match(css, /font-family:Rajdhani,Arial,sans-serif/);
});

test('classic login presentation uses the original local account styles', () => {
  const css = read('bloodchaos-ban/app/src/main/assets/www/style.css');
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  assert.match(css, /\.online-account/);
  assert.match(css, /\.online-account input/);
  assert.match(css, /\.online-buttons/);
  assert.doesNotMatch(html, /blood-empire-world\.css|blood-empire\.css|bc-visual-rebirth/);
});

test('boot overlay has an independent 17-second fail-safe if intro scripts do not run', () => {
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  const early = html.slice(html.indexOf('<body'), html.indexOf('<main>'));
  assert.match(early, /window\.setTimeout\(function\(\)/);
  assert.match(early, /boot\.classList\.add\("boot-screen-out"\)/);
  assert.match(early, /boot\.remove\(\)/);
  assert.match(early, /17000/);
  assert.doesNotMatch(early, /2200/);
});

test('entry soundtrack uses the requested packaged local track and stops after 17 seconds', () => {
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  const audio = read('bloodchaos-ban/app/src/main/assets/www/boot-audio.js');
  assert.ok(html.indexOf('boot-audio.js') < html.indexOf('app.js'));
  assert.match(audio, /Da_budet_sneg \(1\)\.mp3/);
  assert.match(audio, /setTimeout\(stop,17000\)/);
});

test('BCOIN Central does not preload during app startup and remains lazy-loaded on navigation', () => {
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  const loader = html.slice(html.indexOf('const groups='), html.indexOf('</script>', html.indexOf('const groups=')));
  assert.match(loader, /window\.addEventListener\('bc-view-changed',ensureActiveSection\)/);
  assert.match(loader, /window\.setTimeout\(ensureActiveSection,120\)/);
  assert.doesNotMatch(loader, /Central preload/);
  assert.equal((loader.match(/activeLoad=loadGroup\('bcoin-central'\)/g) || []).length, 2, 'loads remain attached only to explicit retry and section navigation');
});
