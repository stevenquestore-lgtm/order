(()=>{'use strict';
if(window.__BC_PRODUCTS_MARKET__)return;window.__BC_PRODUCTS_MARKET__=true;
const $=id=>document.getElementById(id);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const BUCKET='bc-market-images';
const state={client:null,products:[],role:null,filter:'all',query:'',busy:false,editing:null,imageFile:null,imageUrl:null,imagePath:null};
const categoryNames={digital:'ЦИФРОВЫЕ ТОВАРЫ',games:'ИГРЫ И КЛЮЧИ',accounts:'АККАУНТЫ',services:'УСЛУГИ',other:'ДРУГОЕ'};
const money=(price,currency)=>{try{return new Intl.NumberFormat('ru-RU',{style:'currency',currency:currency||'EUR',maximumFractionDigits:2}).format(Number(price)||0)}catch(e){return (Number(price)||0).toFixed(2)+' '+(currency||'EUR')}};
function status(message,error=false){const n=$('bcProductsStatus');if(n){n.textContent=message;n.style.color=error?'#ff9da8':'#d7c18d'}}
function context(){return window.BloodChaosStoreContext||null}
function client(){return state.client||context()?.client||null}
function isOwner(){return state.role==='owner'}
function setAdminVisibility(){const box=$('bcProductsAdmin');if(box)box.classList.toggle('hidden',!isOwner())}
function clearForm(){state.editing=null;state.imageFile=null;state.imageUrl=null;state.imagePath=null;$('bcProductForm')?.reset();$('bcProductImagePreview')?.classList.add('hidden');$('bcProductImagePreview')?.removeAttribute('src');const formTitle=$('bcProductFormTitle');if(formTitle)formTitle.textContent='＋ ДОБАВИТЬ ТОВАР';$('bcProductSave').textContent='ОПУБЛИКОВАТЬ ТОВАР';$('bcProductCancel').classList.add('hidden');status('Фото до 8 МБ · JPG, PNG, WEBP или AVIF.')}
function imagePreview(url){const img=$('bcProductImagePreview');if(!img)return;if(url){img.src=url;img.classList.remove('hidden')}else{img.removeAttribute('src');img.classList.add('hidden')}}
function render(){
 const host=$('bcProductsGrid');if(!host)return;
 const q=state.query.trim().toLocaleLowerCase('ru-RU');
 const rows=state.products.filter(p=>(state.filter==='all'||p.category===state.filter)&&(!q||(p.title+' '+p.description+' '+(categoryNames[p.category]||p.category)).toLocaleLowerCase('ru-RU').includes(q)));
 if(!rows.length){host.innerHTML='<div class="bc-products-empty">Пока нет товаров в этой категории.<br>Загляни немного позже — каталог будет пополняться.</div>';return}
 host.innerHTML=rows.map(p=>{
  const image=p.image_url?'<img class="bc-product-image" src="'+esc(p.image_url)+'" alt="'+esc(p.title)+'" loading="lazy">':'<div class="bc-product-image bc-product-image-placeholder" aria-hidden="true">✦</div>';
  const badge=p.is_featured?'<span class="bc-product-badge">ХИТ</span>':'';
  const inactive=!p.is_active?'<span class="bc-product-badge">СКРЫТ</span>':'';
  const text='Здравствуйте! Хочу приобрести товар «'+p.title+'» (ID '+p.id+'), цена '+money(p.price,p.currency)+'. Подскажите, пожалуйста, условия и способ получения.';
  const buy='https://t.me/spsno?text='+encodeURIComponent(text);
  return '<article class="bc-product-card" data-product-id="'+esc(p.id)+'"><div style="position:relative">'+image+'<div class="bc-product-badges">'+badge+inactive+'</div></div><div class="bc-product-copy"><span class="bc-product-category">'+esc(categoryNames[p.category]||p.category)+'</span><h3>'+esc(p.title)+'</h3><p class="bc-product-description">'+esc(p.description||'Подробности уточняются в Telegram.')+'</p><strong class="bc-product-price">'+esc(money(p.price,p.currency))+'</strong>'+(p.is_active?'<a class="bc-product-buy" href="'+esc(buy)+'" target="_blank" rel="noopener">КУПИТЬ В TELEGRAM ↗</a>':'<span class="bc-products-admin-note">ТОВАР НЕ ОПУБЛИКОВАН</span>')+(isOwner()?'<div class="bc-product-admin-actions"><button type="button" data-product-edit="'+esc(p.id)+'">ИЗМЕНИТЬ</button><button type="button" data-product-delete="'+esc(p.id)+'">УДАЛИТЬ</button></div>':'')+'</div></article>';
 }).join('');
}
async function load(){
 const c=client();if(!c){status('Подключаем сервер каталога…');return false}
 state.client=c;
 const uid=window.BloodChaosAuth?.userId||null;
 if(uid){try{const role=await c.rpc('bc_current_admin_role');state.role=!role.error&&role.data==='owner'?'owner':null}catch(e){state.role=null}}else state.role=null;
 setAdminVisibility();
 let query=c.from('bc_market_products').select('*').order('is_featured',{ascending:false}).order('sort_order',{ascending:true}).order('created_at',{ascending:false});
 if(!isOwner())query=query.eq('is_active',true);
 const {data,error}=await query;
 if(error){status('Не удалось загрузить каталог: '+error.message,true);return false}
 state.products=Array.isArray(data)?data:[];
 render();
 status(isOwner()?'Панель владельца активна · изменения сохраняются сразу.':'Каталог обновлён.');
 return true;
}
async function uploadImage(file,productId){
 if(!file)return null;
 if(!/^image\/(jpeg|png|webp|avif)$/.test(file.type))throw new Error('Выбери JPG, PNG, WEBP или AVIF.');
 if(file.size>8*1024*1024)throw new Error('Фото должно быть не больше 8 МБ.');
 const ext=({ 'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/avif':'avif'})[file.type];
 const uid=String(window.BloodChaosAuth?.userId||'');
 if(!uid)throw new Error('Войди в аккаунт владельца для загрузки фото.');
 const path=uid+'/'+productId+'/'+(window.crypto?.randomUUID?.()||String(Date.now())+'-'+Math.random().toString(36).slice(2))+'.'+ext;
 const {error}=await client().storage.from(BUCKET).upload(path,file,{contentType:file.type,cacheControl:'31536000',upsert:false});
 if(error)throw error;
 const {data}=client().storage.from(BUCKET).getPublicUrl(path);
 return {path,url:data.publicUrl};
}
async function saveProduct(event){
 event.preventDefault();if(!isOwner()||state.busy)return;
 const c=client();if(!c)return;
 const title=$('bcProductTitle').value.trim(),description=$('bcProductDescription').value.trim(),price=Number($('bcProductPrice').value),category=$('bcProductCategory').value,currency=$('bcProductCurrency').value;
 if(title.length<2||!Number.isFinite(price)||price<0||!description)return status('Заполни название, описание и корректную цену.',true);
 state.busy=true;state.persisted=false;$('bcProductSave').disabled=true;status('Сохраняем товар…');
 let uploaded=null;
 try{
  const id=state.editing?.id||(window.crypto?.randomUUID?.()||null);
  if(!id)throw new Error('Не удалось создать ID товара. Обнови приложение.');
  if(state.imageFile)uploaded=await uploadImage(state.imageFile,id);
  const old=state.editing;
  const row={title,description,price,currency,category,is_active:$('bcProductActive').checked,is_featured:$('bcProductFeatured').checked,updated_at:new Date().toISOString()};
  if(uploaded){row.image_url=uploaded.url;row.image_path=uploaded.path}
  if(!old){row.id=id;row.created_by=window.BloodChaosAuth.userId}
  const result=old?await c.from('bc_market_products').update(row).eq('id',id).select().single():await c.from('bc_market_products').insert(row).select().single();
  if(result.error)throw result.error;
  if(uploaded&&old?.image_path)await c.storage.from(BUCKET).remove([old.image_path]);
  state.persisted=true;clearForm();await load();status(old?'Товар обновлён и сохранён.':'Товар опубликован в каталоге.');
 }catch(error){
  if(uploaded&&!state.persisted)await c.storage.from(BUCKET).remove([uploaded.path]).catch(()=>{});
  status('Не удалось сохранить: '+(error.message||'ошибка сервера'),true);
 }finally{state.busy=false;$('bcProductSave').disabled=false}
}
function editProduct(id){
 if(!isOwner())return;const p=state.products.find(x=>x.id===id);if(!p)return;
 state.editing=p;state.imageFile=null;state.imageUrl=p.image_url;state.imagePath=p.image_path;
 $('bcProductTitle').value=p.title;$('bcProductDescription').value=p.description||'';$('bcProductPrice').value=p.price;$('bcProductCategory').value=p.category;$('bcProductCurrency').value=p.currency||'EUR';$('bcProductActive').checked=!!p.is_active;$('bcProductFeatured').checked=!!p.is_featured;
 const formTitle=$('bcProductFormTitle');if(formTitle)formTitle.textContent='✎ РЕДАКТИРОВАТЬ ТОВАР';$('bcProductSave').textContent='СОХРАНИТЬ ИЗМЕНЕНИЯ';$('bcProductCancel').classList.remove('hidden');imagePreview(p.image_url);$('bcProductsAdmin').scrollIntoView({behavior:'smooth',block:'start'});status('Режим редактирования · фото можно заменить.');
}
async function deleteProduct(id){
 if(!isOwner()||state.busy)return;const p=state.products.find(x=>x.id===id);if(!p||!confirm('Удалить товар «'+p.title+'»?'))return;
 state.busy=true;try{const {error}=await client().from('bc_market_products').delete().eq('id',id);if(error)throw error;if(p.image_path){const removed=await client().storage.from(BUCKET).remove([p.image_path]);if(removed.error)console.warn('Product image cleanup:',removed.error)}await load();status('Товар удалён.')}catch(e){status('Не удалось удалить товар: '+e.message,true)}finally{state.busy=false}
}
$('bcProductForm')?.addEventListener('submit',saveProduct);
$('bcProductCancel')?.addEventListener('click',clearForm);
$('bcProductImage')?.addEventListener('change',e=>{const f=e.target.files?.[0]||null;state.imageFile=f;if(f){const reader=new FileReader();reader.onload=()=>imagePreview(String(reader.result||''));reader.readAsDataURL(f)}else imagePreview(state.imageUrl)});
$('bcProductsSearch')?.addEventListener('input',e=>{state.query=e.target.value;render()});
document.querySelectorAll('[data-product-filter]').forEach(b=>b.addEventListener('click',()=>{state.filter=b.dataset.productFilter;document.querySelectorAll('[data-product-filter]').forEach(x=>{x.classList.toggle('active',x===b);x.setAttribute('aria-pressed',String(x===b))});render()}));
$('bcProductsGrid')?.addEventListener('click',e=>{const buy=e.target.closest('a.bc-product-buy');if(buy){e.preventDefault();if(window.BloodChaos&&typeof BloodChaos.openUrl==='function')BloodChaos.openUrl(buy.href);else window.open(buy.href,'_blank','noopener');return}const edit=e.target.closest('[data-product-edit]');if(edit){editProduct(edit.dataset.productEdit);return}const del=e.target.closest('[data-product-delete]');if(del)deleteProduct(del.dataset.productDelete)});
window.addEventListener('bc:auth-state',()=>{state.role=null;state.products=[];render();void load()});
window.addEventListener('bc:auth-identity',()=>void load());
window.addEventListener('focus',()=>{if(!document.hidden)void load()});
let tries=0;function boot(){const c=client();if(c){state.client=c;void load()}else if(tries++<40)setTimeout(boot,250);else status('Каталог ожидает подключения к серверу.')}
boot();
})();