'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../../');
const server = fs.readFileSync(path.join(root, 'bloodchaos-ban/railway-backend/server.js'), 'utf8');
const online = fs.readFileSync(path.join(root, 'bloodchaos-ban/app/src/main/assets/www/online.js'), 'utf8');

test('Railway commander rating is server-authenticated and uses validated game results, not XP', () => {
  const start = server.indexOf('u.pathname==="/api/commander/progress"');
  assert.notEqual(start, -1, 'missing Railway commander progress endpoint');
  const end = server.indexOf('u.pathname==="/api/wallet"', start);
  assert.notEqual(end, -1, 'commander route must end before wallet route');
  const route = server.slice(start, end);
  assert.match(route, /authUser\(req\)/);
  assert.match(route, /bc_arcade_sessions/);
  assert.match(route, /status='completed'/);
  assert.match(route, /bc_steel_rewards/);
  assert.match(route, /steel_score/);
  assert.match(route, /r\.kills\*3/);
  assert.match(route, /r\.wave>=7 then 300/);
  assert.match(route, /s\.status='finished'/);
  assert.match(route, /rating/);
  assert.doesNotMatch(route, /\bxp\b/i, 'commander rating must not depend on XP');
  assert.match(online, /if\(railwaySession&&user\)return railwayRequest\('\/api\/commander\/progress'/);
});

test('Railway commander leaderboard uses the Railway adapter for Railway accounts', () => {
  const start = online.indexOf('async function loadRanking()');
  assert.notEqual(start, -1);
  const end = online.indexOf('\n', start);
  const loader = online.slice(start, end);
  assert.match(loader, /railwaySession\?await window\.BloodChaosCommanderAPI\.action\('load'\)/);
});
