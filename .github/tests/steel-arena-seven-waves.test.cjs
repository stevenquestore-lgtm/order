'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');

test('arcade mini-games launch locally before server rewards finish syncing',()=>{
 const js=read('bloodchaos-ban/app/src/main/assets/www/arcade-games.js');
 assert.match(js,/active=key==='brick'\?new BrickBlast\(\):new SnappyFrog\(\)/);
 assert.match(js,/startPromise\.then\(result=>/);\n assert.ok(js.includes('active.start?.()'));
 assert.doesNotMatch(js,/if\(result\?\.blocked\).*return/);
 assert.match(js,/this\.gap=Math\.max\(140,Math\.min\(220,this\.h\*\.42\)\)/);
 assert.match(js,/maxTop=Math\.max\(minTop,this\.h-32-this\.gap/);
});

test('Steel Arena survival ends after seven cleared waves and displays a useful enemy map',()=>{
 const html=read('bloodchaos-ban/app/src/main/assets/www/steel-arena.html');
 const js=read('bloodchaos-ban/app/src/main/assets/www/steel-arena.js');
 const css=read('bloodchaos-ban/app/src/main/assets/www/steel-arena.css');
 assert.match(html,/КАРТА ПРОТИВНИКОВ/);
 assert.match(html,/id="tacticalRadar" width="360" height="240"/);
 assert.match(js,/if\(wave>=7\)/);
 assert.match(js,/operationWon=true;await finish\(\)/);\n assert.match(js,/runWaveRewards\\[wave\\]=reward/);\n assert.match(js,/Object\\.values\\(runWaveRewards\\)/);
 assert.match(js,/THREE\.MathUtils\.clamp\(cx\+\(x-px\)\*scale,8,w-8\)/);
 assert.match(css,/max-height:112px/);
 assert.doesNotMatch(html,/НЕОГРАНИЧЕННЫЕ ВОЛНЫ|БЕСКОНЕЧНЫЕ ВОЛНЫ/);
});

test('Steel Arena wave payouts are server-validated and use the shared BCoin wallet',()=>{
 const migration=read('bloodchaos-ban/supabase/migrations/20261222150000_steel_arena_seven_wave_rewards.sql');
 assert.match(migration,/p_wave>7/);
 assert.match(migration,/v_required_kills:=4\+p_wave\*2/);
 assert.match(migration,/v_valid_kills\*3\+case when p_wave=7 then 300 else 0 end/);
 assert.match(migration,/3000-v_daily\.rewarded/);
 assert.match(migration,/count\(\*\)>=7/);
 assert.match(migration,/bc_steel_wave_rewards/);\n assert.match(migration,/when v_i=1 then 18 when v_i=2 then 25 when v_i=3 then 32/);\n assert.match(migration,/case when v_i<7 then 5 else 0 end/);
});
