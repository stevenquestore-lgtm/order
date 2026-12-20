'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..','..','bloodchaos-ban','app','src','main','assets','www');
const central=fs.readFileSync(path.join(root,'bcoin-central.js'),'utf8');
const learning=fs.readFileSync(path.join(root,'hikari-learning.js'),'utf8');

test('COMMANDER PROFILE snapshot exposes only the already-loaded current account state',()=>{
 assert.match(central,/window\.BloodChaosCommanderProfileSnapshot=\(\)=>/);
 assert.match(central,/commanderStateUserId!==currentUserId/);
 assert.match(central,/commanderRankThresholds/);
 assert.match(central,/commanderState\.achievements/);
 assert.match(central,/examState\?\.medals/);
 assert.match(central,/commanderStateUserId=String\(window\.BloodChaosAuth\?\.userId\|\|''\)/);
 assert.match(central,/commanderState=null;commanderStateUserId='';trainingState=null;examState=null/);
 const getter=central.slice(central.indexOf('window.BloodChaosCommanderProfileSnapshot'),central.indexOf('function paintUnderground'));
 assert.doesNotMatch(getter,/\.action\(|\.rpc\(|claim|update|insert|delete/i);
});

function harness(profile){
 const window={
  BloodChaosAuth:{isAuthenticated:true,userId:'account-A'},
  HikariGuide:{sections:[],getCurrentSection:()=>''},
  BloodChaosCommanderProfileSnapshot:()=>profile,
  BloodChaosHikariLearningSnapshotAPI:{load:async()=>({data:{commandCenter:{totalUpgrades:3}}})},
  addEventListener(){},setTimeout
 };
 const document={readyState:'loading',addEventListener(){},getElementById(){return null}};
 const localStorage={getItem(){return null},setItem(){},removeItem(){}};
 vm.runInNewContext(learning,{window,document,localStorage,Date,Math,JSON,String,Array,Object,Set,RegExp,AbortController,setTimeout,clearTimeout,Intl});
 return window;
}

test('HIKARI context explains actual commander rank, all rank thresholds, achievement conditions and medals',async()=>{
 const window=harness({
  rating:260,rank:{number:3,name:'СЕРЖАНТ',nextRating:450,remainingRating:190,max:false},
  ranks:[{number:1,name:'РЕКРУТ',requiredRating:0},{number:2,name:'БОЕЦ',requiredRating:100},{number:3,name:'СЕРЖАНТ',requiredRating:250}],
  stats:{arcade:12,duelWins:4,steel:7},unlockedAchievementCount:1,
  achievements:[{title:'ПЕРВЫЙ БОЙ',description:'Заверши первую аркадную сессию.',unlocked:true},{title:'ДУЭЛЯНТ',description:'Победи в пяти дуэлях.',unlocked:false}],
  medals:[{title:'ЭКЗАМЕН СДАН',description:'Набери минимум 4 правильных ответа.'}],
  weeklyExam:{passed:true,bestScore:4,attempt:1,canRetry:false}
 });
 const context=await window.HikariLearning.getContext();
 assert.match(context,/Рейтинг командира: 260 очков/);
 assert.match(context,/СЕРЖАНТ/);
 assert.match(context,/190 очков рейтинга/);
 assert.match(context,/РЕКРУТ — 0 очков/);
 assert.match(context,/Заверши первую аркадную сессию/);
 assert.match(context,/Победи в пяти дуэлях/);
 assert.match(context,/ЭКЗАМЕН СДАН/);
 assert.match(context,/не подменяй рейтинг командира сезонным прогрессом/i);
});

test('HIKARI answers commander-profile questions from the cached snapshot without calling commander actions',async()=>{
 let commanderActionCalls=0;
 const window=harness({rating:100,rank:{number:2,name:'БОЕЦ',nextRating:250,remainingRating:150},ranks:[],stats:{},achievements:[],medals:[]});
 window.BloodChaosCommanderAPI={action(){commanderActionCalls++;throw Error('must not call')}};
 const result=await window.HikariLearning.handleRequest('Какие у меня достижения командира?');
 assert.equal(result.handled,true);
 assert.match(result.answer,/ДОСТИЖЕНИЯ/);
 assert.equal(commanderActionCalls,0);
});

test('HIKARI does not invent commander data when the profile snapshot is not loaded',async()=>{
 const window=harness(null);
 const context=await window.HikariLearning.getContext();
 assert.match(context,/COMMANDER PROFILE: серверные данные ещё не загружены/);
});
