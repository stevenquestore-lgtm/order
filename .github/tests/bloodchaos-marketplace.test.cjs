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
