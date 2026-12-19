'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const www = path.join(__dirname, '../../bloodchaos-ban/app/src/main/assets/www');
const html = fs.readFileSync(path.join(www, 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(www, 'app.js'), 'utf8');
const hikari = fs.readFileSync(path.join(www, 'hikari-ai.js'), 'utf8');
const online = fs.readFileSync(path.join(www, 'online.js'), 'utf8');

test('Hikari remains the visible assistant with chat, voice, avatar and customization', () => {
  assert.match(html, /data-tab="pet"[^>]*>[^<]*<span>✦<\/span>ХИКАРИ/);
  assert.match(html, /id="pet" class="store pet-page hidden"/);
  for (const id of ['hikariVrmCanvas', 'hikariChatForm', 'hikariListenButton', 'petAccessories', 'petSkins']) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }
});

test('legacy companion status and history are hidden without deleting their DOM compatibility hooks', () => {
  assert.match(html, /id="petMood" hidden/);
  assert.match(html, /class="pet-connection-card hidden"/);
  assert.match(html, /class="pet-drawer hidden"><summary><span class="pet-drawer-icon">🏆/);
  assert.match(html, /class="pet-safety-note hidden"/);
  assert.match(app, /STORE='bc_tank_pet_local_v1'/);
  assert.match(app, /BloodChaosPetAPI/);
});

test('standalone Blood AI and Blood Pass screens are retired, while Hikari AI backend remains connected', () => {
  assert.doesNotMatch(html, /<script src="blood-ai\.js"><\/script>/);
  assert.doesNotMatch(html, /<section id="ai"/);
  assert.doesNotMatch(html, /<section id="pass"/);
  assert.match(hikari, /BloodChaosOnline\.askBloodAI/);
  assert.match(online, /async askBloodAI\(/);
  assert.match(app, /BloodSeasonPass\.paintProfile/);
});

test('Hikari voice status is labelled as Hikari, not the retired standalone assistant', () => {
  assert.match(html, /id="hikariVoiceStatus" aria-live="polite">Голосовой ввод · ХИКАРИ/);
});
