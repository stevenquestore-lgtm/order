'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const www = path.join(root, 'bloodchaos-ban/app/src/main/assets/www');
const read = file => fs.readFileSync(path.join(www, file), 'utf8');

test('Online no longer exposes or initializes general chat and direct messages', () => {
 const html=read('index.html'),online=read('online.js');
 assert.match(html,/<section id="online"/);
 assert.match(html,/Аккаунт командира, танковая дуэль и инструменты администрации/);
 assert.doesNotMatch(html,/Общий чат и личные сообщения командиров|id="globalMessages"|id="directMessages"/i);
 assert.doesNotMatch(online,/globalChannel|presenceChannel|dmChannel|dmUser|activeRoom|chatMuted|setChatMuted|globalMessages|directMessages/);
});

test('Online keeps its account, notification and admin controls after chat removal', () => {
 const html=read('index.html'),online=read('online.js');
 for(const id of ['authPanel','profilePanel','bcAdminEntry','bcAdminPanel','bcAdminSendNotice']) assert.match(html,new RegExp('id="'+id+'"'));
 assert.match(online,/window\.BloodChaosAdminAPI/);
 assert.match(online,/window\.BloodChaosNotificationAPI/);
 assert.match(online,/notificationChannel/);
});

test('Online does not register unused Supabase shims for retired legacy systems', () => {
 const online=read('online.js');
 for(const api of [
  'BloodChaosCoinSeason2API','BloodChaosCoinContractsAPI','BloodChaosCommandCenterAPI',
  'BloodChaosDefenseAPI','BloodChaosDepartmentOperationsAPI','BloodChaosWeeklyContractsAPI',
  'BloodChaosMasteryAPI','BloodChaosProjectBloodCampaignAPI','BloodChaosProjectBloodInvestigationAPI',
  'BloodChaosProjectBloodBoardAPI','BloodChaosArmoryAPI','BloodChaosCommanderTrainingAPI',
  'BloodChaosCommanderWeeklyExamAPI','BloodChaosUndergroundAPI','BloodChaosUndergroundStoryAPI',
  'BloodChaosUndergroundCodexAPI','BloodChaosUndergroundRoomsAPI','BloodChaosUndergroundBossAPI'
 ]) assert.doesNotMatch(online,new RegExp('window\\.'+api+'\\s*='));
});
