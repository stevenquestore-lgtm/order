'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const assets='bloodchaos-ban/app/src/main/assets/www';
const central=read(assets+'/bcoin-central.js');
const navigation=read(assets+'/bcoin-central-navigation.js');
const html=read(assets+'/index.html');
const css=read(assets+'/bcoin-central.css');

test('BCOIN CENTRAL loads the authoritative wallet before optional game panels',()=>{
 const wallet=central.indexOf("await loadPanel('BCoin'");
 const contracts=central.indexOf("const panelJobs=[",wallet);
 assert.ok(wallet>=0&&contracts>wallet,'wallet must finish loading before optional panels begin');
 assert.match(central,/required\)\{const walletStatus=/);
 assert.match(central,/bc-central-wallet-status is-online/);
});

test('wallet status and refresh control are present and recover after request cancellation',()=>{
 assert.match(html,/id="bcCentralWalletStatus"/);
 assert.match(html,/id="bcCentralRefresh"/);
 assert.match(central,/bcCentralRefresh.*disabled=true/);
 assert.match(central,/function cancelPanelRequests\(\)[\s\S]*?refreshButton\.disabled=false/);
 assert.match(central,/window\.BloodChaosCentralReload=load/);
});

test('BCOIN CENTRAL quick navigation uses direct, accessible controls for core sections',()=>{
 for(const id of ['bcCentralWalletPanel','bcCentralLedgerPanel','bcCentralUndergroundFold','bcCentralCommandFold','bcCentralTasksFold','bcCentralProfileFold'])assert.ok(navigation.includes('data-bc-central-jump="'+id+'"'),id);
 for(const label of ['КОШЕЛЁК','ОПЕРАЦИИ','UNDERGROUND','БАЗА','ЗАДАНИЯ','ПРОФИЛЬ'])assert.ok(navigation.includes(label),label);
 assert.match(navigation,/aria-label="Разделы BCOIN CENTRAL"/);
 assert.match(navigation,/scrollIntoView/);
});

test('quick navigation is thumb-friendly, horizontally scrollable and respects reduced motion',()=>{
 assert.match(css,/\.bc-central-nav-links\{display:flex/);
 assert.match(css,/overflow-x:auto/);
 assert.match(css,/scroll-snap-type:x proximity/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
 assert.match(css,/\.bc-central-refresh:disabled/);
});

test('candidate version strictly advances beyond the prior signed candidate',()=>{
 const gradle=read('bloodchaos-ban/app/build.gradle');
 assert.match(gradle,/versionCode 403/);
 assert.match(gradle,/versionName '1\.7\.287'/);
});
