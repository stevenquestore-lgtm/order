(()=>{
 'use strict';
 const ROOT_SELECTORS=['#bcoin-central','#profile','#pass'];
 const CARD_PARTS=/^(?:bc-)?(?:.*-)?(?:card|goal|task|mission|operation|reward|department|room|achievement|medal|node|project)(?:-|$)/i;
 const EXCLUDED_PARTS=/(?:title|heading|header|copy|icon|button|actions|list|nav|tabs|track|progress|status|label|stats|tree|grid|history|section|top|bottom|bar|badge)/i;
 const STATUS_MAP=[
  ['is-claimed','completed'],['is-complete','completed'],['is-done','completed'],
  ['is-ready','ready'],['is-current','current'],['is-next','current'],['is-locked','locked']
 ];
 function decorateElement(el){
  if(!el||el.nodeType!==1)return;
  if(el.hasAttribute('class')&&!el.classList.contains('bc-ud-card')){
   const matching=[...el.classList].some(cls=>CARD_PARTS.test(cls)&&!EXCLUDED_PARTS.test(cls));
   if(matching&&el.children.length)el.classList.add('bc-ud-card');
  }
  if([...el.classList].some(cls=>/icon/i.test(cls)))el.classList.add('bc-ud-icon');
  if(el.classList.contains('bc-ud-card')){
   const state=STATUS_MAP.find(([cls])=>el.classList.contains(cls));
   if(state)el.dataset.bcUdStatus=state[1];
   else delete el.dataset.bcUdStatus;
  }
  if(el.matches('button')&&!el.matches('[data-u2-tab],[role="tab"]')&&!el.closest('.bc-u2-tabs,.bc-central-nav,.bc-cc-nav-buttons')){
   el.classList.add('bc-ud-action');
   if(!el.hasAttribute('title')||el.dataset.bcUdTitle==='1'){
    const label=(el.getAttribute('aria-label')||el.textContent||'').replace(/\s+/g,' ').trim();
    if(label&&label.length<=80){el.setAttribute('title',label);el.dataset.bcUdTitle='1';}
   }
  }
 }
 function decorate(root){
  if(!root||root.nodeType!==1)return;
  root.classList.add('bc-ud-root');
  decorateElement(root);
  for(const el of root.querySelectorAll('[class],button'))decorateElement(el);
 }
 const roots=ROOT_SELECTORS.map(selector=>document.querySelector(selector)).filter(Boolean);
 roots.forEach(decorate);
 if(typeof MutationObserver==='function'){
  const observer=new MutationObserver(records=>{
   for(const record of records){
    if(record.type==='attributes'){decorateElement(record.target);continue;}
    if(record.type==='characterData'){decorateElement(record.target.parentElement);continue;}
    if(record.type==='childList'&&record.target.nodeType===1)decorateElement(record.target);
    for(const node of record.addedNodes){
     if(node.nodeType!==1)continue;
     decorateElement(node);
     for(const el of node.querySelectorAll('[class],button'))decorateElement(el);
    }
   }
  });
  roots.forEach(root=>observer.observe(root,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['class','aria-label']}));
 }
 window.BCUnifiedDesign={version:1,refresh:()=>roots.forEach(decorate)};
})();