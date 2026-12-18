'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..','..','bloodchaos-ban','app','src','main','assets','www');
const learning=fs.readFileSync(path.join(root,'hikari-learning.js'),'utf8');
function harness(snapshot){
 const window={
  BloodChaosAuth:{isAuthenticated:true,userId:'account-A'},
  HikariGuide:{sections:[],getCurrentSection:()=>''},
  BloodChaosHikariLearningSnapshotAPI:{load:async()=>({data:snapshot})},
  addEventListener(){},setTimeout
 };
 const document={readyState:'loading',addEventListener(){},getElementById(){return null}};
 const localStorage={getItem(){return null},setItem(){},removeItem(){}};
 vm.runInNewContext(learning,{window,document,localStorage,Date,Math,JSON,String,Array,Object,Set,RegExp,AbortController,setTimeout,clearTimeout,Intl});
 return window;
}
test('HIKARI gives the exact next UNDERGROUND story step from account-scoped server progress',async()=>{
 const window=harness({underground:{
  profile:{difficulty:'hard'},
  story:{difficulty:'hard',currentStage:3,endingId:null,completedAt:null},
  rooms:[
   {difficulty:'hard',roomId:'room01',rewardClaimed:true},
   {difficulty:'hard',roomId:'room02',rewardClaimed:false},
   {difficulty:'normal',roomId:'room03',rewardClaimed:true}
  ]
 }});
 const context=await window.HikariLearning.getContext();
 assert.match(context,/ГЛАВА|СЕРДЦЕ КОМПЛЕКСА/);
 assert.match(context,/нужно забрать награды за 2 секретных комнат/);
 assert.match(context,/Подтверждено сервером: 1 \/ 2/);
 assert.match(context,/открой раздел «Комнаты»/);
 assert.doesNotMatch(context,/Подтверждено сервером: 2 \/ 2/);
});
test('HIKARI reports a completed UNDERGROUND ending without suggesting more room claims',async()=>{
 const window=harness({underground:{
  profile:{difficulty:'nightmare'},
  story:{difficulty:'nightmare',currentStage:4,endingId:'legacy_guardian',completedAt:'2026-12-18T12:00:00Z'},
  rooms:[{difficulty:'nightmare',roomId:'room01',rewardClaimed:true},{difficulty:'nightmare',roomId:'room02',rewardClaimed:true},{difficulty:'nightmare',roomId:'room03',rewardClaimed:true}]
 }});
 const context=await window.HikariLearning.getContext();
 assert.match(context,/сюжетная кампания завершена/);
 assert.match(context,/legacy_guardian/);
 assert.doesNotMatch(context,/чтобы выбрать решение в главе 4/);
});
