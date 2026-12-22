'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');

test('stable Tik Blood foundation restores original entry, login, tree and Hikari artwork',()=>{
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 const tree=read('bloodchaos-ban/app/src/main/assets/www/tree-3d.js');
 const hikari=read('bloodchaos-ban/app/src/main/assets/www/hikari-ai.js');
 assert.match(html,/<body class="app-booting bc-v14-shell">/);
 assert.match(html,/class="boot-art"/);
 assert.match(html,/class="boot-tanks"/);
 assert.match(html,/class="boot-meme-card"/);
 assert.match(html,/id="authPanel"/);
 assert.match(html,/src="\.\/hikari-snow-goddess\.webp"[^>]*loading="lazy"/);
 assert.doesNotMatch(html,/godot-sanctuary|bc-visual-rebirth|blood-empire-world\.css|blood-empire\.css|hikari-snow-goddess-v2\.svg/);
 assert.doesNotMatch(tree,/Godot|godot-sanctuary|iframe|sanctuary/i);
 assert.match(hikari,/hikari-snow-goddess\.webp/);
 assert.doesNotMatch(hikari,/hikari-snow-goddess-v2\.svg/);
});

test('entry overlay and soundtrack both stop at 17 seconds using the exact requested track',()=>{
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 const audio=read('bloodchaos-ban/app/src/main/assets/www/boot-audio.js');
 const manifest=JSON.parse(read('bloodchaos-ban/app/src/main/assets/www/music/manifest.json'));
 assert.equal((html.match(/17000/g)||[]).length,2,'boot fail-safe and meme timeout must both be 17 seconds');
 assert.ok(html.indexOf('boot-audio.js')<html.indexOf('app.js'),'entry music module must start before the main app');
 assert.match(audio,/encodeURIComponent\('Da_budet_sneg \(1\)\.mp3'\)/);
 assert.match(audio,/setTimeout\(stop,17000\)/);
 assert.doesNotMatch(html,/15000/);
 assert.match(audio,/},17000\)/);
 assert.match(audio,/17000/);
 assert.ok(manifest.includes('Da_budet_sneg (1).mp3'));
 assert.equal(manifest.includes('Da_budet_sneg.mp3'),false,'do not duplicate the same snow track in the packaged music library');
 assert.equal(manifest.length,171,'preserve the global Tik Blood 171-track library');
});

test('release version advances beyond the previous 1.7.312 installation',()=>{
 const gradle=read('bloodchaos-ban/app/build.gradle');
 const code=Number(gradle.match(/versionCode\s+(\d+)/)?.[1]);
 const version=gradle.match(/versionName\s+'(\d+\.\d+\.\d+)'/);
 assert.ok(Number.isInteger(code)&&code>0,'release versionCode must be a positive integer');
 assert.ok(version,'release versionName must use semantic major.minor.patch format');
 const actual=version[1].split('.').map(Number), previous=[1,7,312];
 const advances=actual.some((part,index)=>part>previous[index]&&actual.slice(0,index).every((prior,i)=>prior===previous[i]));
 assert.ok(advances,'release version must advance beyond the previous 1.7.312 installation');
});
