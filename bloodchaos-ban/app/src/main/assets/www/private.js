/* BLOODCHAOS PRIVATE — local test gate and Google Drive catalogue.
   This client-side passcode is only a prototype, not secure paid-content access control. */
(()=>{
 'use strict';
 const TEST_CODE='BC2027';
 window.BloodChaosPrivateIsUnlocked=()=>{try{return sessionStorage.getItem('bc_private_open')==='1'}catch(_){return false}};
 const STORE='bc_private_drive_videos_v1';
 const $=id=>document.getElementById(id);
 const read=()=>{try{const value=JSON.parse(localStorage.getItem(STORE)||'[]');return Array.isArray(value)?value.filter(v=>v&&typeof v.title==='string'&&typeof v.id==='string'):[]}catch(_){return[]}};
 const write=items=>{try{localStorage.setItem(STORE,JSON.stringify(items));return true}catch(_){return false}};
 const driveId=raw=>{try{const url=new URL(raw);if(url.hostname!=='drive.google.com'&&!url.hostname.endsWith('.drive.google.com'))return'';const match=url.pathname.match(/\/file\/d\/([\w-]+)/);return(match&&match[1])||url.searchParams.get('id')||''}catch(_){return''}};
 const text=(tag,className,value)=>{const node=document.createElement(tag);if(className)node.className=className;if(value!==undefined)node.textContent=value;return node};
 function addHomeCard(){
  const home=$('homeDashboard');if(!home||$('privateHomeCard'))return;
  const card=text('button','private-home-card');card.type='button';card.id='privateHomeCard';
  const emblem=text('span','private-home-emblem','✦');emblem.setAttribute('aria-hidden','true');
  const copy=text('span','private-home-copy');copy.append(text('small','', 'EXCLUSIVE ACCESS · BLOODCHAOS'),text('b','', 'П Р И В А Т'),text('span','', 'ЗАКРЫТАЯ КОЛЛЕКЦИЯ · PRIVATE ROOM'));
  const arrow=text('span','private-home-arrow','›');arrow.setAttribute('aria-hidden','true');
  card.append(emblem,copy,arrow);card.addEventListener('click',open);
  const pet=$('petHomeOpen');if(pet&&pet.parentNode)pet.insertAdjacentElement('afterend',card);else home.prepend(card);
 }
 function open(){const overlay=$('privateOverlay');if(!overlay)return;overlay.classList.remove('hidden');overlay.setAttribute('aria-hidden','false');if(sessionStorage.getItem('bc_private_open')==='1')showLibrary();else showLock()}
 function close(){const overlay=$('privateOverlay');if(!overlay)return;overlay.classList.add('hidden');overlay.setAttribute('aria-hidden','true')}
 function showLock(){$('privatePasswordForm')?.classList.remove('hidden');$('privateLibrary')?.classList.add('hidden');$('privatePassword').value='';$('privateError').textContent='';setTimeout(()=>$('privatePassword')?.focus(),80)}
 function showLibrary(){$('privatePasswordForm')?.classList.add('hidden');$('privateLibrary')?.classList.remove('hidden');$('privateLibraryHome')?.classList.remove('hidden');$('cluster-ban')?.classList.add('hidden');render()}
 function showCluster(){if(!window.BloodChaosPrivateIsUnlocked())return;$('privateLibraryHome')?.classList.add('hidden');$('cluster-ban')?.classList.remove('hidden')}
 function showPrivateHome(){$('cluster-ban')?.classList.add('hidden');$('privateLibraryHome')?.classList.remove('hidden')}
 function render(){
  const root=$('privateVideoList');if(!root)return;root.replaceChildren();const items=read();
  if(!items.length){root.append(text('div','private-empty','ПОКА ЗДЕСЬ ТИХО · ДОБАВЬ ПЕРВОЕ ВИДЕО НИЖЕ'));return}
  items.forEach((item,index)=>{
   const card=text('article','private-video-item');card.append(text('b','',item.title));
   const frame=document.createElement('iframe');frame.src='https://drive.google.com/file/d/'+encodeURIComponent(item.id)+'/preview';frame.title=item.title;frame.allow='autoplay; encrypted-media; picture-in-picture';frame.allowFullscreen=true;frame.loading='lazy';
   const remove=text('button','', 'УДАЛИТЬ ИЗ КАТАЛОГА');remove.type='button';remove.addEventListener('click',()=>{const current=read();current.splice(index,1);write(current);render()});
   card.append(frame,remove);root.append(card);
  });
 }
 function init(){
  addHomeCard();
  $('privateClose')?.addEventListener('click',close);
  $('privateClusterOpen')?.addEventListener('click',showCluster);
  $('privateClusterBack')?.addEventListener('click',showPrivateHome);
  $('privateOverlay')?.addEventListener('click',event=>{if(event.target===$('privateOverlay'))close()});
  $('privatePasswordForm')?.addEventListener('submit',event=>{event.preventDefault();if($('privatePassword').value===TEST_CODE){sessionStorage.setItem('bc_private_open','1');showLibrary()}else $('privateError').textContent='НЕВЕРНЫЙ ПАРОЛЬ · ДОСТУП ЗАКРЫТ'});
  $('privateAddForm')?.addEventListener('submit',event=>{
   event.preventDefault();const title=$('privateVideoTitle').value.trim(),id=driveId($('privateDriveUrl').value.trim());
   if(!title){$('privateAddStatus').textContent='Укажи название видео.';return}
   if(!id){$('privateAddStatus').textContent='Вставь ссылку Google Drive формата drive.google.com/file/d/.../view';return}
   const items=read();items.push({title,id});if(!write(items)){$('privateAddStatus').textContent='Не удалось сохранить каталог на этом устройстве.';return}
   $('privateVideoTitle').value='';$('privateDriveUrl').value='';$('privateAddStatus').textContent='Видео добавлено в каталог.';render();
  });
  document.addEventListener('keydown',event=>{if(event.key==='Escape')close()});
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
