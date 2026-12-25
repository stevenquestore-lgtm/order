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
  assert.ok(arena.includes("spawnPlayer(true);setGarageCamera();$('loadingScreen').classList.add('hidden');$('menuScreen').classList.remove('hidden');animate();loadGarage().catch"));
  assert.ok(!arena.includes('await loadGarage();spawnPlayer(true)'));
  assert.ok(arena.includes('const THREE=window.THREE'));
  assert.equal(arena.split('const THREE=window.THREE').length-1,1);
  assert.ok(arena.includes('camera.fov=compact?48:64'));
  assert.ok(arena.includes('camera.position.set(compact?13.1:13.5,compact?4.2:6.6,compact?7.4:10.5)'));
});

test('Steel Arena uses the packaged Three.js module and does not depend on a CDN', () => {
  assert.ok(html.includes('vendor/three.module.min.js'));
  assert.ok(html.includes('window.THREE=THREE'));
  assert.ok(!html.includes('cdn.jsdelivr.net/npm/three'));
});

test('Hangar uses the full-screen 3D stage without a minimize/restore picture-in-picture control', () => {
  assert.ok(hangar.includes('sa-hangar-open'));
  assert.ok(!hangar.includes('saHangarRestore'));
  assert.ok(!hangar.includes('data-sa-minimize'));
  assert.ok(css.includes('#gameRoot.sa-hangar-open #gameViewport'));
  assert.ok(css.includes('inset:0!important;width:100%!important;height:100%!important'));
  assert.ok(css.includes('.sa-hangar[hidden]{display:none!important}'));
  assert.ok(css.includes('sa-panel[data-sa-panel="garage"]'));
  assert.ok(hangar.includes('showHangar'));
  assert.ok(hangar.includes('сервер ангара не ответил'));
  assert.ok(hangar.includes('hideHangar()'));
});
