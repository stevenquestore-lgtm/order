'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../../bloodchaos-ban/app/src/main/assets/www');
const app=fs.readFileSync(path.join(root,'app.js'),'utf8');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const css=fs.readFileSync(path.join(root,'style.css'),'utf8');

test('priority range targets are visually distinct, armored and worth a tactical bonus',()=>{
 assert.match(app,/priority=!decoy&&roll>\.92/);
 assert.match(app,/priority\?'range-priority'/);
 assert.match(app,/t\.dataset\.hp=heavy\|\|priority\?'2':'1'/);
 assert.match(app,/if\(priority\)arcadePriorityKills\+\+/);
 assert.match(app,/const base=priority\?50/);
 assert.match(app,/arcadePriorityKills/);
 assert.match(html,/id="arcadePriorityKills"/);
 assert.match(html,/id="arcadeObjective"/);
 assert.match(css,/\.range-target\.range-priority/);
});

test('tactical class quiz now selects seven scenarios and reports the 140-point maximum',()=>{
 assert.match(app,/quizSet=\[\.\.\.quizBank\][\s\S]{0,100}\.slice\(0,7\)/);
 assert.match(app,/quizIndex>=7/);
 assert.match(app,/\+\(quizIndex\+1\)\+'\/7/);
 assert.match(app,/quizPoints\+' \/ 140 ОЧКОВ'/);
 assert.match(html,/Семь сложных боевых сценариев/);
});
