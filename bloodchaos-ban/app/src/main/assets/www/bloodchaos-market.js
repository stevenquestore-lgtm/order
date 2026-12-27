(()=>{'use strict';
if(window.__BC_PRODUCTS_MARKET__)return;window.__BC_PRODUCTS_MARKET__=true;
const $=id=>document.getElementById(id);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const BUCKET='bc-market-images',MAX_IMAGES=12,MAX_FILE=8*1024*1024;
const state={client:null,products:[],reviews:[],myReview:null,role:null,adminReviewBusy:false,filter:'all',query:'',busy:false,reviewBusy:false,editing:null,gallery:[],persisted:false,detail:null,detailIndex:0};
const categoryNames={digital:'ЦИФРОВЫЕ ТОВАРЫ',games:'ИГРЫ И КЛЮЧИ',accounts:'АККАУНТЫ',services:'УСЛУГИ',other:'ДРУГОЕ'};
const money=(price,currency)=>{try{return new Intl.NumberFormat('ru-RU',{style:'currency',currency:currency||'EUR',maximumFractionDigits:2}).format(Number(price)||0)}catch(e){return (Number(price)||0).toFixed(2)+' '+(currency||'EUR')}};
function status(message,error=false){const n=$('bcProductsStatus');if(n){n.textContent=message;n.style.color=error?'#ff9da8':'#d7c18d'}}
function context(){return window.BloodChaosStoreContext||null}
function client(){return state.client||context()?.client||null}
function railwayMarket(){return window.BloodChaosMarketAPI?.available?.()===true}
function fileBase64(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result||'').split(',')[1]||'');reader.onerror=()=>reject(reader.error||new Error('Не удалось прочитать фото.'));reader.readAsDataURL(file)})}
function isOwner(){return state.role==='owner'}
function setAdminVisibility(){const box=$('bcProductsAdmin');if(box)box.classList.toggle('hidden',!isOwner())}
function normalizeGallery(p){let urls=Array.isArray(p.image_urls)?p.image_urls.filter(x=>typeof x==='string'&&x):[];const paths=Array.isArray(p.image_paths)?p.image_paths:[];if(!urls.length&&p.image_url)urls=[p.image_url];return urls.slice(0,MAX_IMAGES).map((url,i)=>({url,path:typeof paths[i]==='string'?paths[i]:(i===0?p.image_path:null),file:null,preview:url}))}
function productImages(p){return normalizeGallery(p).map(x=>x.url)}
function revokePreview(item){if(item?.file&&item.preview?.startsWith('blob:'))URL.revokeObjectURL(item.preview)}
function renderGalleryEditor(){const host=$('bcProductImagesPreview');if(!host)return;host.innerHTML=state.gallery.map((x,i)=>'<div class="bc-product-image-edit-item"><img src="'+esc(x.preview||x.url)+'" alt="Фото '+(i+1)+'"><span>'+(i===0?'ОБЛОЖКА':'ФОТО '+(i+1))+'</span><div><button type="button" data-image-cover="'+i+'" '+(i===0?'disabled':'')+'>★</button><button type="button" data-image-remove="'+i+'">×</button></div></div>').join('');const n=$('bcProductImagesCount');if(n)n.textContent=state.gallery.length+' / '+MAX_IMAGES+' ФОТО'}
function clearGallery(){state.gallery.forEach(revokePreview);state.gallery=[];renderGalleryEditor()}
function clearForm(){state.editing=null;clearGallery();$('bcProductForm')?.reset();$('bcProductSave').textContent='ОПУБЛИКОВАТЬ ТОВАР';$('bcProductFormTitle').textContent='＋ ДОБАВИТЬ ТОВАР';$('bcProductCancel').classList.add('hidden');status('До 12 фото · JPG, PNG, WEBP или AVIF · до 8 МБ каждое.')}
function render(){const host=$('bcProductsGrid');if(!host)return;const q=state.query.trim().toLocaleLowerCase('ru-RU');const rows=state.products.filter(p=>(state.filter==='all'||p.category===state.filter)&&(!q||(p.title+' '+p.description+' '+(categoryNames[p.category]||p.category)).toLocaleLowerCase('ru-RU').includes(q)));if(!rows.length){host.innerHTML='<div class="bc-products-empty">Пока нет товаров в этой категории.<br>Загляни немного позже — каталог будет пополняться.</div>';return}host.innerHTML=rows.map(p=>{const imgs=productImages(p),image=imgs[0]?'<img class="bc-product-image" src="'+esc(imgs[0])+'" alt="'+esc(p.title)+'" loading="lazy">':'<div class="bc-product-image bc-product-image-placeholder">✦</div>';const text='Здравствуйте! Хочу приобрести товар «'+p.title+'» (ID '+p.id+'), цена '+money(p.price,p.currency)+'. Подскажите, пожалуйста, условия и способ получения.';const buy='https://t.me/spsno?text='+encodeURIComponent(text);return '<article class="bc-product-card" data-product-open="'+esc(p.id)+'" tabindex="0" aria-label="Посмотреть товар '+esc(p.title)+'"><div class="bc-product-card-media">'+image+'<div class="bc-product-badges">'+(p.is_featured?'<span class="bc-product-badge">ХИТ</span>':'')+(!p.is_active?'<span class="bc-product-badge">СКРЫТ</span>':'')+'</div>'+(imgs.length>1?'<span class="bc-product-photo-count">▧ '+imgs.length+' ФОТО</span>':'')+'<span class="bc-product-view-hint">ФОТО И ПОДРОБНОСТИ</span></div><div class="bc-product-copy"><span class="bc-product-category">'+esc(categoryNames[p.category]||p.category)+'</span><h3>'+esc(p.title)+'</h3><p class="bc-product-description">'+esc(p.description||'Условия получения можно уточнить в Telegram.')+'</p><strong class="bc-product-price">'+esc(money(p.price,p.currency))+'</strong>'+(p.is_active?'<a class="bc-product-buy" href="'+esc(buy)+'" target="_blank" rel="noopener">КУПИТЬ В TELEGRAM ↗</a>':'<span class="bc-products-admin-note">ТОВАР НЕ ОПУБЛИКОВАН</span>')+(isOwner()?'<div class="bc-product-admin-actions"><button type="button" data-product-edit="'+esc(p.id)+'">ИЗМЕНИТЬ</button><button type="button" data-product-delete="'+esc(p.id)+'">УДАЛИТЬ</button></div>':'')+'</div></article>'}).join('')}
async function load(){
 if(railwayMarket()){
  const result=await window.BloodChaosMarketAPI.action('load');
  if(result.error){status('Не удалось загрузить каталог: '+result.error.message,true);return false}
  const data=result.data||{};state.role=data.role==='owner'?'owner':null;state.products=Array.isArray(data.products)?data.products:[];
  setAdminVisibility();render();await loadReviews();status(isOwner()?'Панель владельца активна · изменения сохраняются сразу.':'Каталог обновлён.');return true;
 }
 const c=client();if(!c){status('Подключаем сервер каталога…');return false}state.client=c;const uid=window.BloodChaosAuth?.userId||null;
 if(uid){try{const role=await c.rpc('bc_current_admin_role');state.role=!role.error&&role.data==='owner'?'owner':null}catch(e){state.role=null}}else state.role=null;
 setAdminVisibility();let query=c.from('bc_market_products').select('*').order('is_featured',{ascending:false}).order('sort_order',{ascending:true}).order('created_at',{ascending:false});if(!isOwner())query=query.eq('is_active',true);
 const {data,error}=await query;if(error){status('Не удалось загрузить каталог: '+error.message,true);return false}state.products=Array.isArray(data)?data:[];render();await loadReviews();status(isOwner()?'Панель владельца активна · изменения сохраняются сразу.':'Каталог обновлён.');return true
}
function renderReviews(){
 const host=$('bcProductsCommunityReviews');if(!host)return;
 const rows=state.reviews||[];
 host.innerHTML=rows.map((r,i)=>{
  const name=String(r.author_name||'Командир'),body=String(r.body||''),initial=Array.from(name.trim())[0]||'К';
  return '<article class="bc-products-review bc-products-review-community"><span class="bc-review-number">'+String(11+i).padStart(2,'0')+'</span><span class="bc-review-avatar">'+esc(initial.toUpperCase())+'</span><div><b>'+esc(name)+'</b><small>ОТЗЫВ</small><p>«'+esc(body)+'»</p></div>'+(state.myReview?.id===r.id?'<span class="bc-review-mark" title="Твой отзыв">✦</span>':'')+'</article>'
 }).join('');
 const total=10+rows.length;const count=$('bcProductsReviewsCount');if(count)count.textContent=String(total);
 document.querySelectorAll('[data-products-view="reviews"] i').forEach(n=>n.textContent=String(total));
}
async function loadReviews(){
 const uid=window.BloodChaosAuth?.userId||null,login=$('bcProductsReviewLogin'),form=$('bcProductsReviewForm');
 if(login)login.classList.toggle('hidden',!!uid);if(form)form.classList.toggle('hidden',!uid);
 if(railwayMarket()){
  const result=await window.BloodChaosMarketAPI.action('load_reviews');
  if(result.error){const statusNode=$('bcProductsReviewStatus');if(statusNode)statusNode.textContent='Не удалось загрузить отзывы. Проверь подключение и повтори позже.';return}
  const data=result.data||{},customerRows=Array.isArray(data.reviews)?data.reviews:[],adminRows=Array.isArray(data.adminReviews)?data.adminReviews:[];
  state.role=data.role==='owner'?'owner':null;state.reviews=[...customerRows,...adminRows].sort((a,b)=>Date.parse(a.created_at||0)-Date.parse(b.created_at||0)||String(a.id).localeCompare(String(b.id)));
  state.myReview=data.myReview||null;const adminPanel=$('bcProductsAdminReview');if(adminPanel)adminPanel.classList.toggle('hidden',!isOwner());
  const input=$('bcProductsReviewText');if(input)input.value=state.myReview?.body||'';const submit=$('bcProductsReviewSubmit');if(submit)submit.textContent=state.myReview?'ОБНОВИТЬ МОЙ ОТЗЫВ':'ОПУБЛИКОВАТЬ ОТЗЫВ';
  const statusNode=$('bcProductsReviewStatus');if(statusNode)statusNode.textContent=state.myReview?'Ты уже оставил отзыв. Можешь изменить его — останется один отзыв на аккаунт.':'Отзыв будет опубликован под твоим игровым ником.';
  setAdminVisibility();renderReviews();return;
 }
 const c=client();if(!c)return;
 const [customerResult,adminResult]=await Promise.all([
  c.from('bc_market_reviews').select('id,author_id,author_name,body,created_at').order('created_at',{ascending:true}).order('id',{ascending:true}).limit(100),
  c.from('bc_market_admin_reviews').select('id,author_name,body,created_at').order('created_at',{ascending:true}).order('id',{ascending:true}).limit(200)
 ]);
 if(customerResult.error){const statusNode=$('bcProductsReviewStatus');if(statusNode)statusNode.textContent='Не удалось загрузить отзывы. Проверь подключение и повтори позже.';return}
 if(adminResult.error)console.error('BLOODCHAOS admin reviews load failed:',adminResult.error);
 const customerRows=Array.isArray(customerResult.data)?customerResult.data:[],adminRows=Array.isArray(adminResult.data)?adminResult.data:[];
 state.reviews=[...customerRows,...adminRows].sort((a,b)=>Date.parse(a.created_at||0)-Date.parse(b.created_at||0)||String(a.id).localeCompare(String(b.id)));
 state.myReview=uid?customerRows.find(r=>r.author_id===uid)||null:null;
 const adminPanel=$('bcProductsAdminReview');if(adminPanel)adminPanel.classList.toggle('hidden',!isOwner());
 const input=$('bcProductsReviewText');if(input)input.value=state.myReview?.body||'';
 const submit=$('bcProductsReviewSubmit');if(submit)submit.textContent=state.myReview?'ОБНОВИТЬ МОЙ ОТЗЫВ':'ОПУБЛИКОВАТЬ ОТЗЫВ';
 const statusNode=$('bcProductsReviewStatus');if(statusNode)statusNode.textContent=state.myReview?'Ты уже оставил отзыв. Можешь изменить его — останется один отзыв на аккаунт.':'Отзыв будет опубликован под твоим игровым ником.';
 renderReviews();
}
async function saveReview(event){
 event.preventDefault();if(state.reviewBusy)return;const uid=window.BloodChaosAuth?.userId||null;
 if(!uid){const s=$('bcProductsReviewStatus');if(s)s.textContent='Сначала войди в аккаунт BLOODCHAOS.';return}
 const body=$('bcProductsReviewText')?.value.trim()||'';
 if(body.length<3||body.length>500){const s=$('bcProductsReviewStatus');if(s)s.textContent='Напиши от 3 до 500 символов.';return}
 state.reviewBusy=true;const button=$('bcProductsReviewSubmit');if(button){button.disabled=true;button.textContent='СОХРАНЯЕМ…'}
 try{
  if(railwayMarket()){const result=await window.BloodChaosMarketAPI.action('save_review',{body});if(result.error)throw result.error;}
  else{const c=client();if(!c)throw new Error('Сервер каталога не подключён.');const result=state.myReview?await c.from('bc_market_reviews').update({body}).eq('id',state.myReview.id).eq('author_id',uid):await c.from('bc_market_reviews').insert({author_id:uid,body});if(result.error)throw result.error;}
  await loadReviews();const s=$('bcProductsReviewStatus');if(s)s.textContent='Отзыв сохранён. Спасибо, что поделился впечатлением!';
 }catch(error){const s=$('bcProductsReviewStatus');if(s)s.textContent='Не удалось сохранить отзыв: '+(error.message||'ошибка сервера')}
 finally{state.reviewBusy=false;if(button)button.disabled=false}
}
$('bcProductsReviewForm')?.addEventListener('submit',saveReview);
async function saveAdminReview(event){
 event.preventDefault();if(!isOwner()||state.adminReviewBusy)return;
 const c=client(),name=$('bcProductsAdminReviewName')?.value.trim()||'',body=$('bcProductsAdminReviewText')?.value.trim()||'';
 const statusNode=$('bcProductsAdminReviewStatus'),button=$('bcProductsAdminReviewSubmit');
 if((!c&&!railwayMarket())||!window.BloodChaosAuth?.userId){if(statusNode)statusNode.textContent='Войди в аккаунт владельца и подключись к серверу.';return}
 if(name.length<1||name.length>60){if(statusNode)statusNode.textContent='Имя должно содержать от 1 до 60 символов.';return}
 if(body.length<3||body.length>500){if(statusNode)statusNode.textContent='Текст должен содержать от 3 до 500 символов.';return}
 state.adminReviewBusy=true;if(button){button.disabled=true;button.textContent='ДОБАВЛЯЕМ…'}if(statusNode)statusNode.textContent='Сохраняем отзыв…';
 try{
  let data;
  if(railwayMarket()){const result=await window.BloodChaosMarketAPI.action('add_admin_review',{authorName:name,body});if(result.error)throw result.error;data=result.data?.review?.id;}
  else{const result=await c.rpc('bc_market_add_admin_review',{p_author_name:name,p_body:body});if(result.error)throw result.error;data=result.data;}
  if(!data)throw new Error('Сервер не подтвердил добавление отзыва.');
  $('bcProductsAdminReviewForm')?.reset();await loadReviews();if(statusNode)statusNode.textContent='Отзыв добавлен в конец списка.';
 }catch(error){console.error('BLOODCHAOS admin review insert failed:',error);if(statusNode)statusNode.textContent='Не удалось добавить отзыв: '+(error.message||'ошибка сервера')}
 finally{state.adminReviewBusy=false;if(button){button.disabled=false;button.textContent='ДОБАВИТЬ ОТЗЫВ'}}
}
$('bcProductsAdminReviewForm')?.addEventListener('submit',saveAdminReview);
async function uploadImage(file,id){
 if(!/^image\/(jpeg|png|webp|avif)$/.test(file.type))throw new Error('Поддерживаются JPG, PNG, WEBP и AVIF.');
 if(file.size>MAX_FILE)throw new Error('Каждое фото должно быть не больше 8 МБ.');
 const uid=String(window.BloodChaosAuth?.userId||'');if(!uid)throw new Error('Войди в аккаунт владельца для загрузки фото.');
 if(railwayMarket()){const base64=await fileBase64(file),result=await window.BloodChaosMarketAPI.uploadImage({productId:id,contentType:file.type,base64});if(result.error)throw result.error;return result.data;}
 const ext=({'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/avif':'avif'})[file.type],path=uid+'/'+id+'/'+(window.crypto?.randomUUID?.()||String(Date.now())+'-'+Math.random().toString(36).slice(2))+'.'+ext;
 const {error}=await client().storage.from(BUCKET).upload(path,file,{contentType:file.type,cacheControl:'31536000',upsert:false});if(error)throw error;
 const {data}=client().storage.from(BUCKET).getPublicUrl(path);return {path,url:data.publicUrl}
}
async function saveProduct(event){
 event.preventDefault();if(!isOwner()||state.busy)return;const railway=railwayMarket(),c=client();if(!railway&&!c)return;
 const title=$('bcProductTitle').value.trim(),description=$('bcProductDescription').value.trim(),price=Number($('bcProductPrice').value),category=$('bcProductCategory').value,currency=$('bcProductCurrency').value;
 if(title.length<2||!Number.isFinite(price)||price<0||!description)return status('Заполни название, описание и корректную цену.',true);
 if(state.gallery.length>MAX_IMAGES)return status('Можно добавить не больше '+MAX_IMAGES+' фото.',true);
 state.busy=true;state.persisted=false;$('bcProductSave').disabled=true;status('Сохраняем товар и фотографии…');const uploaded=[];let old=null;
 try{
  const id=state.editing?.id||(window.crypto?.randomUUID?.()||null);if(!id)throw new Error('Не удалось создать ID товара. Обнови приложение.');
  old=state.editing;const next=[];
  for(const item of state.gallery){if(item.file){const up=await uploadImage(item.file,id);uploaded.push(up);next.push(up)}else if(item.url)next.push({url:item.url,path:item.path||null})}
  const row={title,description,price,currency,category,is_active:$('bcProductActive').checked,is_featured:$('bcProductFeatured').checked,updated_at:new Date().toISOString(),image_urls:next.map(x=>x.url),image_paths:next.map(x=>x.path)};
  row.image_url=next[0]?.url||null;row.image_path=next[0]?.path||null;
  if(!old){row.id=id;row.created_by=window.BloodChaosAuth.userId}
  if(railway){const result=await window.BloodChaosMarketAPI.action('save_product',{product:row});if(result.error)throw result.error;}
  else{const result=old?await c.from('bc_market_products').update(row).eq('id',id).select().single():await c.from('bc_market_products').insert(row).select().single();if(result.error)throw result.error;}
  state.persisted=true;const keep=new Set(next.map(x=>x.path).filter(Boolean)),obsolete=normalizeGallery(old||{}).map(x=>x.path).filter(x=>x&&!keep.has(x));
  if(obsolete.length){if(railway){const removed=await window.BloodChaosMarketAPI.deleteImages(obsolete);if(removed.error)console.warn('Old marketplace photos cleanup:',removed.error)}else{const removed=await c.storage.from(BUCKET).remove(obsolete);if(removed.error)console.warn('Old marketplace photos cleanup:',removed.error)}}
  clearForm();const loaded=await load();status((old?'Товар обновлён':'Товар опубликован')+(loaded?' · '+next.length+' фото сохранено.':', но список не удалось обновить. Перезайди в каталог.'),!loaded);
 }catch(error){
  if(!state.persisted&&uploaded.length){if(railway)await window.BloodChaosMarketAPI.deleteImages(uploaded.map(x=>x.path)).catch(()=>{});else await c.storage.from(BUCKET).remove(uploaded.map(x=>x.path)).catch(()=>{})}
  status(state.persisted?'Товар сохранён, но обновить каталог не удалось: '+(error.message||'ошибка'):'Не удалось сохранить: '+(error.message||'ошибка сервера'),true)
 }finally{state.busy=false;$('bcProductSave').disabled=false}
}
function editProduct(id){if(!isOwner())return;const p=state.products.find(x=>x.id===id);if(!p)return;state.editing=p;clearGallery();state.gallery=normalizeGallery(p);$('bcProductTitle').value=p.title;$('bcProductDescription').value=p.description||'';$('bcProductPrice').value=p.price;$('bcProductCategory').value=p.category;$('bcProductCurrency').value=p.currency||'EUR';$('bcProductActive').checked=!!p.is_active;$('bcProductFeatured').checked=!!p.is_featured;$('bcProductFormTitle').textContent='✎ РЕДАКТИРОВАТЬ ТОВАР';$('bcProductSave').textContent='СОХРАНИТЬ ИЗМЕНЕНИЯ';$('bcProductCancel').classList.remove('hidden');renderGalleryEditor();$('bcProductsAdmin').scrollIntoView({behavior:'smooth',block:'start'});status('Редактирование · добавляй, удаляй фото или назначай обложку.')}
async function deleteProduct(id){
 if(!isOwner()||state.busy)return;const p=state.products.find(x=>x.id===id);if(!p||!confirm('Удалить товар «'+p.title+'»?'))return;
 state.busy=true;try{
  if(railwayMarket()){const result=await window.BloodChaosMarketAPI.action('delete_product',{id});if(result.error)throw result.error;}
  else{const {error}=await client().from('bc_market_products').delete().eq('id',id);if(error)throw error;const paths=normalizeGallery(p).map(x=>x.path).filter(Boolean);if(paths.length){const removed=await client().storage.from(BUCKET).remove(paths);if(removed.error)console.warn('Product image cleanup:',removed.error)}}
  await load();status('Товар удалён.');
 }catch(e){status('Не удалось удалить товар: '+e.message,true)}finally{state.busy=false}
}
function openDetail(id){const p=state.products.find(x=>x.id===id);if(!p)return;state.detail=p;state.detailIndex=0;const m=$('bcProductDetail');if(!m)return;m.classList.remove('hidden');m.setAttribute('aria-hidden','false');document.body.classList.add('bc-product-detail-open');renderDetail()}
function renderDetail(){const p=state.detail;if(!p)return;const imgs=productImages(p),idx=Math.max(0,Math.min(state.detailIndex,Math.max(0,imgs.length-1)));state.detailIndex=idx;$('bcProductDetailTitle').textContent=p.title;$('bcProductDetailCategory').textContent=categoryNames[p.category]||p.category;$('bcProductDetailDescription').textContent=p.description||'Условия получения можно уточнить в Telegram.';$('bcProductDetailPrice').textContent=money(p.price,p.currency);const img=$('bcProductDetailImage');if(imgs.length){img.src=imgs[idx];img.alt=p.title+' · фото '+(idx+1);img.classList.remove('hidden')}else{img.removeAttribute('src');img.classList.add('hidden')}$('bcProductDetailCounter').textContent=imgs.length?(idx+1)+' / '+imgs.length:'БЕЗ ФОТО';$('bcProductDetailPrev').disabled=imgs.length<2;$('bcProductDetailNext').disabled=imgs.length<2;$('bcProductDetailThumbs').innerHTML=imgs.map((u,i)=>'<button type="button" data-detail-image="'+i+'" class="'+(i===idx?'active':'')+'"><img src="'+esc(u)+'" alt="Фото '+(i+1)+'"></button>').join('');const text='Здравствуйте! Хочу приобрести товар «'+p.title+'» (ID '+p.id+'), цена '+money(p.price,p.currency)+'. Подскажите, пожалуйста, условия и способ получения.';$('bcProductDetailBuy').href='https://t.me/spsno?text='+encodeURIComponent(text);$('bcProductDetailBuy').classList.toggle('hidden',!p.is_active)}
function closeDetail(){const m=$('bcProductDetail');if(!m)return;m.classList.add('hidden');m.setAttribute('aria-hidden','true');document.body.classList.remove('bc-product-detail-open');state.detail=null}
function stepDetail(delta){if(!state.detail)return;const n=productImages(state.detail).length;if(n<2)return;state.detailIndex=(state.detailIndex+delta+n)%n;renderDetail()}
$('bcProductForm')?.addEventListener('submit',saveProduct);$('bcProductCancel')?.addEventListener('click',clearForm);
$('bcProductImages')?.addEventListener('change',e=>{const files=Array.from(e.target.files||[]);e.target.value='';if(!files.length)return;if(state.gallery.length+files.length>MAX_IMAGES){status('Лимит — '+MAX_IMAGES+' фото на один товар.',true);return}for(const file of files){if(!/^image\/(jpeg|png|webp|avif)$/.test(file.type)||file.size>MAX_FILE){status('Пропущен файл '+file.name+': проверь формат и размер до 8 МБ.',true);continue}state.gallery.push({file,url:null,path:null,preview:URL.createObjectURL(file)})}renderGalleryEditor();status('Добавлено фото: '+state.gallery.length+' из '+MAX_IMAGES+'. Нажми «Сохранить».')});
$('bcProductImagesPreview')?.addEventListener('click',e=>{const cover=e.target.closest('[data-image-cover]');if(cover){const i=Number(cover.dataset.imageCover);if(i>0){state.gallery.unshift(state.gallery.splice(i,1)[0]);renderGalleryEditor()}return}const rm=e.target.closest('[data-image-remove]');if(rm){const item=state.gallery.splice(Number(rm.dataset.imageRemove),1)[0];revokePreview(item);renderGalleryEditor()}});
$('bcProductsSearch')?.addEventListener('input',e=>{state.query=e.target.value;render()});
document.querySelectorAll('[data-product-filter]').forEach(b=>b.addEventListener('click',()=>{state.filter=b.dataset.productFilter;document.querySelectorAll('[data-product-filter]').forEach(x=>{x.classList.toggle('active',x===b);x.setAttribute('aria-pressed',String(x===b))});render()}));
document.querySelectorAll('[data-products-view]').forEach(b=>b.addEventListener('click',()=>{const view=b.dataset.productsView;const catalog=view==='catalog';$('bcProductsCatalogView')?.classList.toggle('hidden',!catalog);$('bcProductsReviewsView')?.classList.toggle('hidden',catalog);document.querySelectorAll('[data-products-view]').forEach(x=>{const active=x===b;x.classList.toggle('active',active);x.setAttribute('aria-pressed',String(active))})}));
$('bcProductsGrid')?.addEventListener('click',e=>{const buy=e.target.closest('a.bc-product-buy');if(buy){e.preventDefault();if(window.BloodChaos&&typeof BloodChaos.openUrl==='function')BloodChaos.openUrl(buy.href);else window.open(buy.href,'_blank','noopener');return}const edit=e.target.closest('[data-product-edit]');if(edit){editProduct(edit.dataset.productEdit);return}const del=e.target.closest('[data-product-delete]');if(del){deleteProduct(del.dataset.productDelete);return}const card=e.target.closest('[data-product-open]');if(card)openDetail(card.dataset.productOpen)});
$('bcProductsGrid')?.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('[data-product-open]')){e.preventDefault();openDetail(e.target.dataset.productOpen)}});
$('bcProductDetailBuy')?.addEventListener('click',e=>{const a=e.currentTarget;if(window.BloodChaos&&typeof BloodChaos.openUrl==='function'){e.preventDefault();BloodChaos.openUrl(a.href)}});$('bcProductDetailClose')?.addEventListener('click',closeDetail);$('bcProductDetailBackdrop')?.addEventListener('click',closeDetail);$('bcProductDetailPrev')?.addEventListener('click',()=>stepDetail(-1));$('bcProductDetailNext')?.addEventListener('click',()=>stepDetail(1));$('bcProductDetailThumbs')?.addEventListener('click',e=>{const b=e.target.closest('[data-detail-image]');if(b){state.detailIndex=Number(b.dataset.detailImage);renderDetail()}});
document.addEventListener('keydown',e=>{if(!state.detail)return;if(e.key==='Escape')closeDetail();else if(e.key==='ArrowLeft')stepDetail(-1);else if(e.key==='ArrowRight')stepDetail(1)});
window.addEventListener('bc:supabase-ready',()=>{const readyClient=context()?.client;if(readyClient){state.client=readyClient;void load()}});window.addEventListener('bc:auth-state',()=>{state.role=null;state.products=[];state.reviews=[];state.myReview=null;closeDetail();render();void load()});window.addEventListener('bc:auth-identity',()=>void load());window.addEventListener('bc:market-role-changed',()=>void load());window.addEventListener('focus',()=>{if(!document.hidden)void load()});
let tries=0;function boot(){const c=client();if(c||railwayMarket()){state.client=c;void load()}else if(tries++<40)setTimeout(boot,250);else status('Каталог ожидает подключения к серверу.')}boot();
})();