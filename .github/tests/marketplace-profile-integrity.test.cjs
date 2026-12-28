'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const www='bloodchaos-ban/app/src/main/assets/www/';
const html=read(www+'index.html');
const market=read(www+'bloodchaos-market.js');
const app=read(www+'app.js');
const coins=read(www+'bloodchaos-coins.js');
const online=read(www+'online.js');
const server=read('bloodchaos-ban/railway-backend/server.js');
const schema=read('bloodchaos-ban/railway-backend/schema.sql');

test('public product catalog and owner-only product mutations use Railway authorization',()=>{
 const route=server.slice(server.indexOf('u.pathname==="/api/market/action"'),server.indexOf('u.pathname==="/api/coin/cases"'));
 assert.match(route,/readOptionalUser\(req\)/);
 assert.match(route,/role==="owner"\?"":"where is_active=true/);
 assert.match(route,/if\(action==="save_product"\)/);
 assert.match(route,/requireMarketOwner\(role\)/);
 assert.match(route,/if\(action==="delete_product"\)/);
 assert.match(route,/created_by=\$14/);
 assert.match(market,/railwayMarket\(\)/);
 assert.match(online,/BloodChaosMarketAPI/);
});

test('product gallery remains capped, account-scoped and stored in durable object storage',()=>{
 assert.match(market,/MAX_IMAGES=12/);
 assert.match(market,/BloodChaosMarketAPI\.uploadImage/);
 assert.match(market,/image_urls:next\.map/);
 assert.match(market,/image_paths:next\.map/);
 assert.match(server,/String\(paths\[i\]\)\.startsWith\(user\.id\+"\/"\+id\+"\/"\)/);
 assert.match(server,/bytes\.length>8\*1024\*1024/);
 assert.match(server,/marketS3Request\("PUT"/);
 assert.match(server,/marketS3Request\("DELETE"/);
 assert.match(schema,/create table if not exists bc_market_products/);
});

test('customer reviews are account-owned and update-in-place instead of duplicating',()=>{
 const route=server.slice(server.indexOf('u.pathname==="/api/market/action"'),server.indexOf('u.pathname==="/api/coin/cases"'));
 assert.match(route,/if\(action==="save_review"\)/);
 assert.match(route,/insert into bc_market_reviews\(author_id,author_name,body\)/);
 assert.match(route,/on conflict\(author_id\) do update/);
 assert.match(schema,/create table if not exists bc_market_reviews/);
 assert.match(schema,/unique\s*\(author_id\)/i);
 assert.match(market,/BloodChaosAuth\?\.userId/);
 assert.match(market,/state\.myReview\?\.id/);
});

test('ten seed reviews stay first and authenticated reviews receive sequential numbers without timestamps',()=>{
 const start=html.indexOf('id="bcProductsReviewsView"');
 const end=html.indexOf('<div class="bc-products-reviews-foot">',start);
 const reviews=html.slice(start,end);
 const names=['Andrey','am33r','Pasha','milka','Poka','Матвей Краснов','Cash Rountime','Soda','Vlone','gustavo'];
 let last=-1;
 for(const name of names){const at=reviews.indexOf('>'+name+'</b>');assert.ok(at>last,'seed review order changed: '+name);last=at}
 assert.match(market,/state\.reviews=\[\.\.\.customerRows,\.\.\.adminRows\]\.sort/);
 assert.match(market,/String\(11\+i\)\.padStart\(2,'0'\)/);
 assert.doesNotMatch(market,/toLocaleDateString\('ru-RU'\)/);
 assert.doesNotMatch(market,/ОТЗЫВ КОМАНДИРА|ОТЗЫВ ПОКУПАТЕЛЯ/);
});

test('owner-authored customer-facing reviews are separate from customer ownership and protected',()=>{
 const route=server.slice(server.indexOf('u.pathname==="/api/market/action"'),server.indexOf('u.pathname==="/api/coin/cases"'));
 assert.match(route,/if\(action==="add_admin_review"\)/);
 assert.match(route,/requireMarketOwner\(role\)/);
 assert.match(route,/insert into bc_market_admin_reviews/);
 assert.match(schema,/create table if not exists bc_market_admin_reviews/);
 assert.match(market,/BloodChaosMarketAPI\.action\('add_admin_review'/);
});

test('profile shows the same server-owned BCoin snapshot and routes directly to the showcase',()=>{
 for(const id of ['profileCoinBalance','profileCoinEarned','profileCoinSpent','profileToStore'])assert.ok(html.includes('id="'+id+'"'),id);
 assert.match(app,/window\.BloodChaosCoinSnapshot\?\.\(\)/);
 assert.match(app,/bc:coin-snapshot-updated/);
 assert.match(app,/profileToStore\.addEventListener\('click',[\s\S]*?data-tab="bcoins"/);
 assert.match(coins,/window\.BloodChaosCoinSnapshot=\(\)=>state\?/);
 assert.match(app,/async function loadCommanderRatingSnapshot\(force=false\)/);
 assert.doesNotMatch(app,/BloodChaosOpenCommanderProfile/);
 const nav=html.slice(html.indexOf('<nav class="tabs"'),html.indexOf('</nav>',html.indexOf('<nav class="tabs"')));\n assert.doesNotMatch(nav,/data-tab="bcoin-central"/);
});
