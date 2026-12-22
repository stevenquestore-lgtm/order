const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const htmlPath = path.join(__dirname, '../../bloodchaos-ban/app/src/main/assets/www/index.html');
const html = fs.readFileSync(htmlPath, 'utf8');

assert.match(html, /boot\.classList\.add\("boot-screen-out"\)[\s\S]*?\},17000\)\}\)\(\);/,
  'The startup screen must remain visible for 17 seconds before its scheduled exit.');
assert.match(html, /stopTimer=setTimeout\(\(\)=>\{stopped=true;window\.BC_BOOT_MEME_ACTIVE=false\},17000\);/,
  'Boot meme rotation must use the same 17-second startup window.');
assert.doesNotMatch(html, /\},15000\)\}\)\(\);|stopTimer=setTimeout\(\(\)=>\{stopped=true;window\.BC_BOOT_MEME_ACTIVE=false\},15000\);/,
  'No stale 15-second startup timer may remain.');

console.log('Startup screen timing: 17 seconds verified.');
