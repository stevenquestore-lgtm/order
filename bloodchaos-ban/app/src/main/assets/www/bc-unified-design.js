(()=>{
 'use strict';
 const ROOT_SELECTORS=['#bcoin-central','#profile','#pass'];
 const CARD_PARTS=/^(?:bc-)?(?:.*-)?(?:card|goal|task|mission|operation|reward|department|room|achievement|medal|node|project)(?:-|$)/i;
 const EXCLUDED_PARTS=/(?:title|heading|header|copy|icon|button|actions|list|nav|tabs|track|progress|status|label|stats|tree|grid|history|section|top|bottom|bar|badge)/i;
 const STATUS_MAP=[
  ['is-claimed','completed'],['is-complete','completed'],['is-done','completed'],
  ['is-ready','ready'],['is-current','current'],['is-next','current'],['is-locked','locked']
 ];
 function statusFor(el){
  for(const [cls,status] of STATUS_MAP)if(el.classList.contains(cls))return status;
  return '';
 }
 function decorate(root){
  if(!root||root.nodeType!==1)return;
  root.classList.add('bc-ud-root');
  const candidates=root.querySelectorAll('[class]');
  for(const el of candidates){
   if(el.classList.contains('bc-ud-card'))continue;
   const matching=[...el.classList].some(cls=>CARD_PARTS.test(cls)&&!EXCLUDED_PARTS.test(cls));
   if(!matching||!el.children.length)continue;
   el.classList.add('bc-ud-card');
   const status=statusFor(el);
   if(status)el.dataset.bcUdStatus=status;
   else delete el.dataset.bcUdStatus;
  }
  for(const button of root.querySelectorAll('button:not([data-u2-tab]):not([role="tab"])')){
   if(button.closest('.bc-u2-tabs,.bc-central-nav,.bc-cc-nav-buttons'))continue;
   button.classList.add('bc-ud-action');
   if(!button.hasAttribute('title')){
    const label=(button.getAttribute('aria-label')||button.textContent||'').replace(/\\s+/g,' ').trim();
    if(label&&label.length<=80)button.setAttribute('title',label);
   }
  }
 }
 const roots=ROOT_SELECTORS.map(selector=>document.querySelector(selector)).filter(Boolean);
 roots.forEach(decorate);
 if(typeof MutationObserver==='function'){
  const observer=new MutationObserver(records=>{
   for(const record of records){
    for(const node of record.addedNodes){
     if(node.nodeType!==1)continue;
     for(const root of roots)if(root===node||root.contains(node)){decorate(root);break;}
    }
    if(record.type==='attributes'&&record.target.nodeType===1){
     const root=roots.find(item=>item===record.target||item.contains(record.target));
     if(root)decorate(root);
    }
   }
  });
  roots.forEach(root=>observer.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['class']}));
 }
 window.BCUnifiedDesign={version:1,refresh:()=>roots.forEach(decorate)};
})();