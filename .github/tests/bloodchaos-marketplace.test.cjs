'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'../../bloodchaos-ban');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
test('BLOODCHAOS marketplace is wired into navigation and its own section',()=>{
 const html=read('app/src/main/assets/www/index.html');
 assert.match(html,/data-tab="products"/);
 assert.match(html,/<section id="products"/);
 assert.match(html,/bloodchaos-market\.js/);
 assert.match(html,/bloodchaos-market\.css/);
});
test('product catalog uses owner-only server permissions and Telegram checkout',()=>{
 const js=read('app/src/main/assets/www/bloodchaos-market.js');
 const migration=fs.readFileSync(path.join(root,'supabase/migrations/20261223010000_bc_marketplace_catalog_owner_admin.sql'),'utf8');
 assert.match(js,/bc_current_admin_role/);
 assert.match(js,/bc-market-images/);
 assert.match(js,/https:\/\/t\.me\/spsno\?text=/);
 assert.match(js,/data-product-edit/);
 assert.match(js,/data-product-delete/);
 assert.match(migration,/enable row level security/i);
 assert.match(migration,/bc_current_admin_role\(\).*owner/s);
 assert.match(migration,/bc-market-images/);
 assert.match(migration,/storage\.objects/);
});

test('Android WebView supports secure image picker flow for product photos',()=>{
 const java=read('app/src/main/java/com/bloodchaos/ban/MainActivity.java');
 assert.match(java,/setWebChromeClient\(new WebChromeClient/);
 assert.match(java,/onShowFileChooser/);
 assert.match(java,/picker\.setType\("image\/\*"\)/);
 assert.match(java,/Intent\.EXTRA_ALLOW_MULTIPLE, fileChooserParams\.getMode\(\) == FileChooserParams\.MODE_OPEN_MULTIPLE/);
 assert.match(java,/setAllowContentAccess\(true\)/);
 assert.match(java,/setAllowFileAccess\(false\)/);
 assert.match(java,/WEB_FILE_CHOOSER_REQUEST/);
 assert.match(java,/callback\.onReceiveValue\(selected\)/);
});

test('marketplace edit and save flows have a real form title and guard post-save cleanup',()=>{
 const html=read('app/src/main/assets/www/index.html');
 const js=read('app/src/main/assets/www/bloodchaos-market.js');
 assert.match(html,/id="bcProductFormTitle"/);
 assert.match(js,/\$\('bcProductFormTitle'\)\.textContent/);
 assert.match(js,/!state\.persisted&&uploaded\.length/);
});

test('marketplace supports multi-photo products and an accessible detail gallery',()=>{
 const html=read('app/src/main/assets/www/index.html');const js=read('app/src/main/assets/www/bloodchaos-market.js');const css=read('app/src/main/assets/www/bloodchaos-market.css');const migration=read('supabase/migrations/20261222210039_bc_marketplace_multi_image_gallery.sql');
 assert.match(html,/id="bcProductImages"[^>]*multiple/);assert.match(html,/id="bcProductDetail"[^>]*aria-hidden/);assert.match(js,/MAX_IMAGES=12/);assert.match(js,/image_urls:next\.map/);assert.match(js,/image_paths:next\.map/);assert.match(js,/data-detail-image/);assert.match(js,/data-image-cover/);assert.match(js,/bcProductDetailBuy.*BloodChaos\.openUrl/);assert.match(css,/bc-product-detail-panel/);assert.match(migration,/image_urls jsonb/i);assert.match(migration,/image_paths jsonb/i);
});

test('main navigation promotes products, moves BCOIN showcase into More, and removes the legacy Market page',()=>{
 const html=read('app/src/main/assets/www/index.html');
 const nav=html.slice(html.indexOf('<nav class="tabs"'),html.indexOf('</nav>',html.indexOf('<nav class="tabs"')));
 assert.match(nav,/data-tab="products"[^>]*>.*?ТОВАРЫ/s);
 assert.match(nav,/data-tab="bcoins"[^>]*>.*?ВИТРИНА BCOIN/s);
 assert.doesNotMatch(nav,/data-tab="market"/);
 assert.doesNotMatch(html,/<section id="market"/);
});
test('products include an ordered customer reviews subpage with all ten supplied reviewers',()=>{
 const html=read('app/src/main/assets/www/index.html');
 const js=read('app/src/main/assets/www/bloodchaos-market.js');
 const names=['Andrey','am33r','Pasha','milka','Poka','Матвей Краснов','Cash Rountime','Soda','Vlone','gustavo'];
 const start=html.indexOf('id="bcProductsReviewsView"');
 const end=html.indexOf('<div class="bc-products-reviews-foot">',start);
 const reviews=html.slice(start,end);
 assert.match(html,/data-products-view="catalog"/);
 assert.match(html,/data-products-view="reviews"/);
 assert.match(reviews,/<b[^>]*>10<\/b><small>ОТЗЫВОВ<\/small>/);
 let previous=-1;
 for(const name of names){const at=reviews.indexOf('>'+name+'</b>');assert.ok(at>previous,'review order/name missing: '+name);previous=at}
 assert.match(js,/data-products-view/);
 assert.match(js,/bcProductsReviewsView/);
});

test('community reviews require an authenticated account and use per-account ownership',()=>{
 const html=read('app/src/main/assets/www/index.html');
 const js=read('app/src/main/assets/www/bloodchaos-market.js');
 const migration=read('supabase/migrations/20261223020000_bc_marketplace_customer_reviews.sql');
 assert.match(html,/id="bcProductsReviewForm"/);
 assert.match(html,/id="bcProductsCommunityReviews"/);
 assert.match(js,/from\('bc_market_reviews'\)/);
 assert.match(js,/BloodChaosAuth\?\.userId/);
 assert.match(js,/state\.myReview\?\.id/);
 assert.match(migration,/enable row level security/i);
 assert.match(migration,/auth\.uid\(\)/i);
 assert.match(migration,/unique\s*\(\s*author_id\s*\)/i);
 assert.match(migration,/profiles/i);
});
test('products page removes the legacy Telegram payment disclaimer and retains naturalized seed reviews',()=>{
 const html=read('app/src/main/assets/www/index.html');
 assert.doesNotMatch(html,/Все заказы подтверждаются лично в Telegram/);
 assert.match(html,/сначала очковал/);
 assert.ok(html.includes('+реп не кину'));
});


test('new customer reviews follow the ten originals, start at 11 and show no timestamps',()=>{
 const html=read('app/src/main/assets/www/index.html');
 const js=read('app/src/main/assets/www/bloodchaos-market.js');
 const originals=html.indexOf('<div class="bc-products-review-list">');
 const community=html.indexOf('id="bcProductsCommunityReviews"');
 assert.ok(originals>=0&&community>originals,'community reviews must follow the ten original reviews');
 assert.match(js,/String\(11\+i\)\.padStart\(2,'0'\)/);
 assert.match(js,/order\('created_at',\{ascending:true\}\)\.order\('id',\{ascending:true\}\)/);
 assert.match(js,/ОТЗЫВ/);
 assert.doesNotMatch(js,/ОТЗЫВ КОМАНДИРА|ОТЗЫВ ПОКУПАТЕЛЯ/);
 assert.doesNotMatch(html,/ОТЗЫВ ПОКУПАТЕЛЯ/);
 assert.doesNotMatch(js,/toLocaleDateString\('ru-RU'\)/);
});

test('owner can publish customer-facing reviews with a chosen name through a protected server RPC',()=>{
 const html=read('app/src/main/assets/www/index.html');
 const js=read('app/src/main/assets/www/bloodchaos-market.js');
 const migration=read('supabase/migrations/20261223004837_bc_market_admin_authored_reviews.sql');
 assert.match(html,/id="bcProductsAdminReview"[^>]*hidden/);
 assert.match(html,/id="bcProductsAdminReviewName"/);
 assert.match(html,/id="bcProductsAdminReviewText"/);
 assert.match(js,/bc_market_admin_reviews/);
 assert.match(js,/bc_market_add_admin_review/);
 assert.match(js,/state\.reviews=\[\.\.\.customerRows,\.\.\.adminRows\]\.sort/);
 assert.match(js,/adminPanel\.classList\.toggle\('hidden',!isOwner\(\)\)/);
 assert.match(migration,/enable row level security/i);
 assert.match(migration,/bc_current_admin_role\(\) is distinct from 'owner'/i);
 assert.match(migration,/revoke all on function public\.bc_market_add_admin_review/i);
 assert.match(migration,/grant execute on function public\.bc_market_add_admin_review\(text, text\) to authenticated/i);
 assert.match(migration,/revoke insert, update, delete on public\.bc_market_admin_reviews from anon, authenticated/i);
});


test('guest storefront loads public products and every public review as soon as Supabase is ready',()=>{
 const js=read('app/src/main/assets/www/bloodchaos-market.js');
 const products=fs.readFileSync(path.join(root,'supabase/migrations/20261223010000_bc_marketplace_catalog_owner_admin.sql'),'utf8');
 const reviews=fs.readFileSync(path.join(root,'supabase/migrations/20261223020000_bc_marketplace_customer_reviews.sql'),'utf8');
 assert.match(js,/bc:supabase-ready/);
 assert.match(js,/from\('bc_market_products'\)\.select/);
 assert.match(js,/from\('bc_market_reviews'\)\.select/);
 assert.match(js,/from\('bc_market_admin_reviews'\)\.select/);
 assert.match(js,/if\(!isOwner\(\)\)query=query\.eq\('is_active',true\)/);
 assert.match(products,/for select to anon\s+using \(is_active\)/i);
 assert.match(reviews,/grant select on public\.bc_market_reviews to anon, authenticated/i);
 assert.match(reviews,/for select to anon, authenticated\s+using \(true\)/i);
});

test('Railway marketplace uses authenticated catalog APIs and durable Railway object storage',()=>{
 const schema=read('railway-backend/schema.sql');
 const server=read('railway-backend/server.js');
 const online=read('app/src/main/assets/www/online.js');
 const js=read('app/src/main/assets/www/bloodchaos-market.js');
 for(const table of ['bc_admin_roles','bc_market_products','bc_market_reviews','bc_market_admin_reviews'])assert.match(schema,new RegExp('create table if not exists '+table));
 assert.match(server,/\/api\/market\/action/);
 assert.match(server,/\/api\/market\/image-upload/);
 assert.match(server,/\/api\/market\/image-delete/);
 assert.match(server,/function marketS3Config\(/);
 assert.match(server,/marketS3Request\("PUT"/);
 assert.match(server,/delete requestHeaders\.host/);
 assert.match(online,/window\.BloodChaosMarketAPI=/);
 assert.match(online,/\/api\/market\/action/);
 assert.match(js,/railwayMarket\(\)/);
 assert.match(js,/BloodChaosMarketAPI\.uploadImage/);
 assert.match(js,/BloodChaosMarketAPI\.action\('save_product'/);
});
