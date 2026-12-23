const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

test('logout always clears the local Supabase session and app identity', () => {
  const online = read('bloodchaos-ban/app/src/main/assets/www/online.js');
  const start = online.indexOf("$('signOut').onclick=async()=>");
  const end = online.indexOf("\n$('sendGlobal')", start);
  assert.ok(start >= 0 && end > start);
  const handler = online.slice(start, end);
  assert.match(handler, /client\.auth\.signOut\(\{scope:'local'\}\)/);
  assert.match(handler, /user=null;profile=null;adminRole=null/);
  assert.match(handler, /void bloodAuthChanged\(\);showApp\(\)/);
  assert.doesNotMatch(handler, /if\(!saved[^]*?return/);
});

test('signup, resend and recovery links return to the Android app instead of localhost', () => {
  const online = read('bloodchaos-ban/app/src/main/assets/www/online.js');
  assert.match(online, /emailRedirectTo:'bloodchaos:\/\/auth-callback'/);
  assert.match(online, /resetPasswordForEmail\(email,\{redirectTo:'bloodchaos:\/\/auth-callback'\}\)/);
  assert.match(online, /resend\(\{type:'signup',email,options:\{emailRedirectTo:'bloodchaos:\/\/auth-callback'\}\}\)/);
  assert.match(online, /function handleAuthCallbackUrl\(rawUrl\)/);
  const manifest = read('bloodchaos-ban/app/src/main/AndroidManifest.xml');
  assert.match(manifest, /android:scheme="bloodchaos" android:host="auth-callback"/);
  const activity = read('bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/MainActivity.java');
  assert.match(activity, /boolean appCallback = "bloodchaos"/);
  assert.match(activity, /if \(!supabaseVerify && !appCallback\) return/);
});

test('all chat panels are hidden while the rest of the online account screen remains', () => {
  const html = read('bloodchaos-ban/app/src/main/assets/www/index.html');
  assert.match(html, /id="bc-social-chat-retirement"/);
  assert.match(html, /#onlineApp \.online-tabs,#onlineApp #globalChat,#onlineApp #directChat,#onlineApp \.bc-admin-chat-retired\{display:none!important\}/);
  assert.match(html, /id="signOut"/);
  assert.match(html, /class="bc-admin-chat-retired"/);\n  assert.match(html, /id="profilePanel"/);
});
