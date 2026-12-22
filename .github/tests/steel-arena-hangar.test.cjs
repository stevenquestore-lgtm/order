'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../../bloodchaos-ban/app/src/main/assets/www');
const html = fs.readFileSync(path.join(root, 'steel-arena.html'), 'utf8');
const hangar = fs.readFileSync(path.join(root, 'steel-arena-hangar.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'steel-arena.css'), 'utf8') + fs.readFileSync(path.join(root, 'steel-arena-polish.css'), 'utf8');
const arena = fs.readFileSync(path.join(root, 'steel-arena.js'), 'utf8');

test('Steel Arena loads the hangar enhancement after the combat runtime', () => {
  assert.match(html, /steel-arena\.js/);
  assert.match(html, /steel-arena-hangar\.js/);
  assert.ok(html.indexOf('steel-arena.js') < html.indexOf('steel-arena-hangar.js'));
});

test('Reforged hangar exposes all four functional navigation sections', () => {
  for (const tab of ['garage', 'upgrades', 'appearance', 'mission']) {
    assert.ok(hangar.includes('data-sa-tab="' + tab + '"'));
    assert.ok(hangar.includes('data-sa-panel="' + tab + '"'));
  }
});

test('Hangar reuses the existing authoritative garage and battle controls', () => {
  for (const selector of ['.tank-choice', '.garage-balance', '.workshop-entry', '.workshop-panel', '.paint-choice', '.arena-select', '.menu-actions']) {
    assert.ok(hangar.includes(selector), 'Missing integration selector: ' + selector);
  }
  assert.match(hangar, /startGame/);
  assert.match(hangar, /backToMenu/);
  assert.match(hangar, /steelOnline|СИНХРОНИЗАЦИЯ/);
});

test('Hangar has responsive mobile and landscape layouts', () => {
  assert.match(css, /\.sa-hangar/);
  assert.match(css, /@media\(max-width:680px\)/);
  assert.match(css, /@media\(max-height:520px\) and \(orientation:landscape\)/);
});


test('Steel Arena opens its hangar before remote wallet and garage synchronization finishes', () => {
  assert.match(arena, /spawnPlayer\\(true\\);setGarageCamera\\(\\);/);
  assert.doesNotMatch(arena, /await loadGarage\\(\\);spawnPlayer\\(true\\)/);
});

test('Steel Arena uses the packaged Three.js module and does not depend on a CDN', () => {
  assert.match(html, /vendor\\/three\\.module\\.min\\.js/);
  assert.match(html, /window\\.THREE=THREE/);
  assert.doesNotMatch(html, /cdn\\.jsdelivr\\.net\\/npm\\/three/);
});

test('Hangar exposes the live tank preview and minimize/restore control', () => {
  assert.match(hangar, /sa-hangar-open/);
  assert.match(hangar, /saHangarRestore/);
  assert.match(hangar, /data-sa-minimize/);
  assert.match(css, /#gameRoot\\.sa-hangar-open #gameViewport/);
  assert.match(css, /sa-panel\\[data-sa-panel="garage"\\]/);
  assert.match(hangar, /showHangar/);
});
