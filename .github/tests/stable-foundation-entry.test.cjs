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

test('entry overlay and soundtrack both run for 20 seconds using the exact requested track',()=>{
 const html=read('bloodchaos-ban/app/src/main/assets/www/index.html');
 const audio=read('bloodchaos-ban/app/src/main/assets/www/boot-audio.js');
 const manifest=JSON.parse(read('bloodchaos-ban/app/src/main/assets/www/music/manifest.json'));
 assert.equal((html.match(/20000/g)||[]).length,2,'original boot fail-safe and meme timeout must both be 20 seconds');
 assert.ok(html.indexOf('boot-audio.js')<html.indexOf('app.js'),'entry music module must start before the main app');
 assert.match(audio,/encodeURIComponent\('Da_budet_sneg \(1\)\.mp3'\)/);
 assert.match(audio,/setTimeout\(stop,20000\)/);
 assert.match(audio,/20500/);
 assert.ok(manifest.includes('Da_budet_sneg (1).mp3'));
 assert.equal(manifest.includes('Da_budet_sneg.mp3'),false,'do not duplicate the same snow track in the packaged music library');
 assert.equal(manifest.length,171,'preserve the global Tik Blood 171-track library');
});

test('release candidate version advances beyond the 1.7.314 HIKARI candidate',()=>{
 const gradle=read('bloodchaos-ban/app/build.gradle');
 const code=Number(gradle.match(/versionCode (\d+)/)?.[1]||0);
 const name=gradle.match(/versionName '([^']+)'/)?.[1]||'';
 assert.ok(code>430,'Central candidate must install over versionCode 430');
 assert.equal(name,'1.7.315');
});
