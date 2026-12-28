'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const gradle=fs.readFileSync(path.resolve(__dirname,'../../bloodchaos-ban/app/build.gradle'),'utf8');
test('pinned BLOOD SPACE asset downloads retry transient HTTP and transport failures',()=>{
 assert.match(gradle,/for \(int attempt = 1; attempt <= 5 && !downloaded; attempt\+\+\)/);
 assert.match(gradle,/code == 408 \|\| code == 425 \|\| code == 429 \|\| code >= 500/);
 assert.match(gradle,/Thread\.sleep\(Math\.min\(15000L, 1000L \* \(1L << \(attempt - 1\)\)\)\)/);
 assert.match(gradle,/connection\.disconnect\(\)/);
});
test('asset integrity checks remain mandatory after retries',()=>{
 assert.match(gradle,/temp\.length\(\) != \(item\.size as long\)/);
 assert.match(gradle,/actualSha != \(item\.sha as String\)/);
 assert.match(gradle,/BLOOD SPACE asset SHA-1 mismatch/);
});
