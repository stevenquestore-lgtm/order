const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root='bloodchaos-ban/app/src/main/assets/www';
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
test('browser shell loads the web compatibility layer before app runtime',()=>{
 const html=read('index.html');
 assert.match(html,/<link rel="manifest" href="\.\/manifest\.webmanifest">/);
 assert.ok(html.indexOf('browser-compat.js')<html.indexOf('app.js'));
});
test('browser compatibility layer exposes native bridge-safe methods',()=>{
 const js=read('browser-compat.js');
 for(const method of ['start','stop','checkClusterPings','downloadMusicPack','speak','stopSpeech','setGameFullscreen'])assert.match(js,new RegExp(method+'\\s*\\('));
 assert.match(js,/window\.BloodChaosWeb=true/);
});
test('PWA manifest and service worker are present and avoid API caching',()=>{
 const manifest=JSON.parse(read('manifest.webmanifest'));
 assert.equal(manifest.name,'BLOODCHAOS');
 assert.equal(manifest.display,'standalone');
 const sw=read('sw.js');
 assert.match(sw,/r\.method!=='GET'/);
 assert.match(sw,/supabase/);
});
