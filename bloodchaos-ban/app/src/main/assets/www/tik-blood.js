/* TIK BLOOD · Dailymotion link-based vertical feed */
(()=>{
 'use strict';
 const $=id=>document.getElementById(id);
 const frame=$('tbPlayer'),input=$('tbVideoUrl'),status=$('tbStatus'),counter=$('tbCounter');
 if(!frame||!input||!status||!counter)return;
 const KEY='bc_tikblood_dm_v1';
 const DEMO='x84sh87';
 let videos=[];
 try{const saved=JSON.parse(localStorage.getItem(KEY)||'[]');if(Array.isArray(saved))videos=saved.filter(v=>typeof v==='string'&&/^[a-zA-Z0-9]+$/.test(v)).slice(0,100)}catch(e){}
 let index=0;
 const getId=value=>{
  const raw=String(value||'').trim();
  if(/^[a-zA-Z0-9]{5,20}$/.test(raw))return raw;
  try{const u=new URL(raw);if(!/(^|\.)dailymotion\.com$/i.test(u.hostname)&&!/(^|\.)dai\.ly$/i.test(u.hostname))return null;
    const parts=u.pathname.split('/').filter(Boolean);const at=parts[0]==='video'?1:(parts[0]==='embed'&&parts[1]==='video'?2:-1);return at>0&&parts[at]?parts[at]:null;
  }catch(e){return null}
 };
 const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(videos))}catch(e){status.textContent='Не удалось сохранить ленту на устройстве.'}};
 const currentList=()=>videos.length?videos:[DEMO];
 function show(next){
  const list=currentList();index=(next+list.length)%list.length;
  const id=list[index];
  frame.src='https://geo.dailymotion.com/player/xpiw2.html?video='+encodeURIComponent(id);
  counter.textContent=(videos.length?'МОЯ ЛЕНТА':'ДЕМО')+' · '+(index+1)+' / '+list.length;
  status.textContent=videos.length?'Видео из твоей локальной подборки. Свайпай вверх/вниз или используй кнопки.':'Демо-плеер Dailymotion. Добавь ссылку на свой ролик, чтобы начать ленту.';
 }
 $('tbAddVideo')?.addEventListener('click',()=>{
  const id=getId(input.value);
  if(!id){status.textContent='Не понял ссылку. Нужна ссылка вида dailymotion.com/video/…';return}
  if(!videos.includes(id))videos.push(id);
  save();input.value='';show(videos.length-1);
 });
 input.addEventListener('keydown',e=>{if(e.key==='Enter')$('tbAddVideo').click()});
 $('tbPrev')?.addEventListener('click',()=>show(index-1));
 $('tbNext')?.addEventListener('click',()=>show(index+1));
 $('tbClear')?.addEventListener('click',()=>{videos=[];index=0;save();show(0)});
 const viewer=$('tbViewer');let startY=0,startX=0;
 viewer?.addEventListener('touchstart',e=>{if(e.touches.length===1){startY=e.touches[0].clientY;startX=e.touches[0].clientX}},{passive:true});
 viewer?.addEventListener('touchend',e=>{if(!startY)return;const dy=e.changedTouches[0].clientY-startY,dx=e.changedTouches[0].clientX-startX;startY=0;if(Math.abs(dy)>65&&Math.abs(dy)>Math.abs(dx)*1.2)show(dy<0?index+1:index-1)},{passive:true});
 viewer?.addEventListener('wheel',e=>{if(Math.abs(e.deltaY)>35){show(e.deltaY>0?index+1:index-1)}},{passive:true});
 const wrap=$('tbPlayerWrap');
 if(wrap){
  ['left','right'].forEach(side=>{
   const edge=document.createElement('div');
   edge.className='tb-swipe-edge tb-swipe-'+side;
   edge.setAttribute('aria-label','Листать видео');
   wrap.appendChild(edge);
   let y=0;
   edge.addEventListener('pointerdown',e=>{y=e.clientY;edge.setPointerCapture(e.pointerId)});
   edge.addEventListener('pointerup',e=>{const dy=e.clientY-y;if(Math.abs(dy)>38)show(dy<0?index+1:index-1);y=0});
   edge.addEventListener('pointercancel',()=>{y=0});
  });
 }
 show(0);
})();
