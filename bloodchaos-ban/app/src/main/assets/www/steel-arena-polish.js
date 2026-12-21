(()=>{'use strict';
const $=id=>document.getElementById(id);
const modeCopy={
 survival:{name:'ВЫЖИВАНИЕ',goal:'Уничтожай противников и переживай новые волны.',support:'2 танка сопровождения',enemy:'Бесконечные волны противников',win:'Максимум уничтожений · бой заканчивается при потере машины'},
 capture:{name:'ЗАХВАТ СЕКТОРА',goal:'Займи центральную точку и удерживай её до полного захвата.',support:'2 танка сопровождения',enemy:'Противники оспаривают точку и мешают захвату',win:'Заполнить шкалу захвата до 100%'},
 defense:{name:'ОБОРОНА ПОЗИЦИИ',goal:'Продержись на поле боя до окончания отсчёта.',support:'2 танка сопровождения',enemy:'Подкрепления прибывают по ходу обороны',win:'Выжить в течение 90 секунд'}
};
const maps={depot:'ДЕПО · промышленный сектор с укрытиями',canyon:'КАНЬОН · узкие проходы и простреливаемые коридоры',arctic:'АРКТИКА · открытый холодный сектор'};
const weather={clear:'ЯСНО · чистая видимость',rain:'ДОЖДЬ · дождливая атмосфера',snow:'СНЕГ · зимняя атмосфера',dust:'ПЫЛЬ · пыльная атмосфера'};
let brief=null,observer=null;
function selected(key){return document.querySelector('[data-'+key+'].selected')?.dataset[key]||({mode:'survival',map:'depot',weather:'snow'}[key])}
function ensureBrief(){
 const slot=$('saMissionSlot');if(!slot)return;
 if(brief&&brief.isConnected)return;
 brief=document.createElement('section');brief.id='saMissionBrief';brief.className='sa-operation-brief';brief.setAttribute('aria-live','polite');
 brief.innerHTML='<div class="sa-operation-brief-head"><span>СВОДКА ОПЕРАЦИИ</span><small>ПАРАМЕТРЫ БОЯ</small></div><div class="sa-operation-brief-grid"><article><small>ЗАДАЧА</small><b data-brief="goal"></b></article><article><small>ПОДДЕРЖКА</small><b data-brief="support"></b></article><article><small>ПРОТИВНИКИ</small><b data-brief="enemy"></b></article><article><small>ПОБЕДА</small><b data-brief="win"></b></article></div><div class="sa-operation-brief-meta"><span data-brief="map"></span><span data-brief="weather"></span></div>';
 slot.appendChild(brief);
}
function syncBrief(){
 ensureBrief();if(!brief)return;
 const m=modeCopy[selected('mode')]||modeCopy.survival;
 for(const key of ['goal','support','enemy','win']){const node=brief.querySelector('[data-brief="'+key+'"]');if(node&&node.textContent!==m[key])node.textContent=m[key]}
 const mapNode=brief.querySelector('[data-brief="map"]'),weatherNode=brief.querySelector('[data-brief="weather"]');
 if(mapNode){const value=maps[selected('map')]||maps.depot;if(mapNode.textContent!==value)mapNode.textContent=value}
 if(weatherNode){const value=weather[selected('weather')]||weather.snow;if(weatherNode.textContent!==value)weatherNode.textContent=value}
 const modeLabel=$('briefMode');if(modeLabel)modeLabel.textContent=m.name;
 document.querySelectorAll('[data-mode],[data-map],[data-weather]').forEach(button=>button.setAttribute('aria-pressed',String(button.classList.contains('selected'))));
}
function syncStats(){window.dispatchEvent(new CustomEvent('bc-steel-effective-stats-updated'))}
function sync(){
 ensureBrief();syncBrief();
}
function boot(){
 const root=$('gameRoot');if(!root)return;
 if(observer)observer.disconnect();
 observer=new MutationObserver(records=>{
  if(records.some(r=>r.type==='childList'||r.attributeName==='class'))sync();
 });
 observer.observe(root,{subtree:true,childList:true,attributes:true,attributeFilter:['class']});
 sync();
 document.addEventListener('click',event=>{
  if(event.target.closest('[data-mode],[data-map],[data-weather]'))requestAnimationFrame(syncBrief);
  if(event.target.closest('[data-class]'))requestAnimationFrame(syncStats);
 });
 window.addEventListener('bc-steel-modules-updated',syncStats);
 window.addEventListener('bc-steel-equipment-updated',syncStats);
 window.addEventListener('bc-steel-wallet-updated',syncStats);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();