'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

test('cluster selection restarts the native filter and unlock-all stops it', () => {
  const app = read('bloodchaos-ban/app/src/main/assets/www/app.js');
  assert.match(app, /if\(active\)applyCurrentFilter/);
  assert.match(app, /stopCurrentFilter\('Все 6 кластеров открыты/);
  assert.match(app, /Array\.from\(blocked\)\.sort/);
  assert.match(app, /s==='active'/);
  assert.doesNotMatch(app, /ПРОФИЛЬ ПЕРЕДАН В HAPP|HAPP-ФИЛЬТР АКТИВЕН/);
});
