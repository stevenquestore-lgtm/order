(()=> {
 const root=document.getElementById('bcoin-central');if(!root)return;
 const $=id=>document.getElementById(id);
 let busy=false,authenticated=!!window.BloodChaosAuth?.isAuthenticated,state=null,seq=0;
 const money=n=>new Intl.NumberFormat('ru-RU').format(Math.max(0,Number(n)||0));
 function locked(){ $('bcCentralLogin').classList.remove('hidden');$('bcCentralDashboard').classList.add('hidden');$('bcCentralError').classList.add('hidden'); }
 function paint(){
  if(!state)return;
  $('bcCentralLogin').classList.toggle('hidden',authenticated);
  $('bcCentralDashboard').classList.toggle('hidden',!authenticated);
  $('bcCentralError').classList.add('hidden');
  const level=Math.min(30,Number(state.level)||0),xp=Math.max(0,Number(state.xp)||0),within=Number(state.xpIntoLevel)||0;
  $('bcCentralLevel').innerHTML=level+' <i>/ 30</i>';
  $('bcCentralXp').textContent=money(xp)+' / 3 000';
  $('bcCentralBalance').textContent=money(state.balance);
  $('bcCentralProgressBar').style.width=(xp>=3000?100:within)+'%';
  $('bcCentralNext').textContent=level>=30?'ВСЕ 30 УРОВНЕЙ ОТКРЫТЫ':('До следующего уровня: '+(100-within)+' XP');
  $('bcCentralDaily').textContent=money(state.dailyXp)+' / '+money(state.dailyXpCap)+' XP сегодня';
  const rewards=Array.isArray(state.rewards)?state.rewards:[];
  $('bcCentralRewards').innerHTML=rewards.map(r=>{
   const n=Number(r.level)||0,amount=Number(r.amount)||0,unlocked=!!r.unlocked,current=n===level+1;
   const itemTitle=String(r.itemTitle||'').replace(/[&<>"]/g,'');return '<article class="bc-central-reward '+(unlocked?'is-unlocked':'')+(current?'is-current':'')+'"><span class="bc-central-level">УРОВЕНЬ '+String(n).padStart(2,'0')+'</span><div class="bc-central-coin">◈</div><b>+'+money(amount)+' BC</b>'+(itemTitle?'<small class="bc-central-item">🎁 '+itemTitle+'</small>':'')+'<small>'+money(r.xpRequired)+' XP</small><em>'+(unlocked?'НАГРАДА ПОЛУЧЕНА':current?'СЛЕДУЮЩАЯ НАГРАДА':'ЗАКРЫТО')+'</em></article>';
  }).join('');
 }
 async function load(){
  if(busy)return;
  if(!authenticated){locked();return}
  const request=++seq;busy=true;
  try{
   const api=window.BloodChaosCoinSeasonAPI;
   if(!api?.action)throw new Error('Сезонный сервис пока недоступен.');
   const [result,contracts]=await Promise.all([
    api.action('load'),
    window.BloodChaosCoinContractsAPI?.action('load')||Promise.resolve({data:null,error:{message:'Контракты пока недоступны.'}})
   ]);
   if(request!==seq)return;
   if(result?.error)throw result.error;
   if(!result?.data)throw new Error('Сервер не вернул данные сезона.');
   state=result.data;paint();
   if(contracts?.error)throw contracts.error;
   if(!contracts?.data)throw new Error('Сервер не вернул список контрактов.');
   paintContracts(contracts.data);
  }catch(error){
   if(request===seq){$('bcCentralDashboard').classList.remove('hidden');$('bcCentralLogin').classList.toggle('hidden',authenticated);$('bcCentralError').textContent=error?.message||'Не удалось загрузить данные BCOIN CENTRAL.';$('bcCentralError').classList.remove('hidden')}
  }finally{busy=false}
 }
 function escapeText(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
 function paintContracts(data){
  const host=$('bcCentralContracts');if(!host)return;
  const items=Array.isArray(data.contracts)?data.contracts:[];
  host.innerHTML=items.map(c=>{
   const progress=Math.max(0,Number(c.progress)||0),target=Math.max(1,Number(c.target)||1),pct=Math.min(100,Math.round(progress/target*100));
   const claimed=!!c.claimed,available=!!c.available;
   const status=claimed?'НАГРАДА ПОЛУЧЕНА':available?'КОНТРАКТ ВЫПОЛНЕН':'В ПРОЦЕССЕ';
   const button=claimed?'<button type="button" disabled class="bc-contract-claim is-claimed">ПОЛУЧЕНО ✓</button>':available?'<button type="button" class="bc-contract-claim" data-contract-claim="'+escapeText(c.id)+'">ЗАБРАТЬ +'+money(c.reward)+' BC</button>':'<button type="button" disabled class="bc-contract-claim is-locked">ЕЩЁ '+Math.max(0,target-progress)+' ДО ВЫПОЛНЕНИЯ</button>';
   return '<article class="bc-contract-card '+(claimed?'is-claimed':'')+(available?'is-ready':'')+'"><div class="bc-contract-top"><span>'+escapeText(c.period||'ОПЕРАЦИЯ')+'</span><b>'+escapeText(status)+'</b></div><h4>'+escapeText(c.title)+'</h4><p>'+escapeText(c.description)+'</p><div class="bc-contract-progress"><i style="width:'+pct+'%"></i></div><div class="bc-contract-bottom"><span>'+progress+' / '+target+'</span><strong>◈ +'+money(c.reward)+' BC</strong></div>'+button+'</article>';
  }).join('')||'<div class="bc-central-loading">НОВЫХ КОНТРАКТОВ ПОКА НЕТ</div>';
 }
 async function claimContract(id,button){
  if(!authenticated||!id||button.disabled)return;
  button.disabled=true;button.textContent='ПРОВЕРЯЕМ…';
  try{
   const result=await window.BloodChaosCoinContractsAPI.action('claim',id);
   if(result?.error)throw result.error;
   if(!result?.data?.claimed&&result?.data?.reason!=='already_claimed')throw new Error('Контракт пока нельзя забрать.');
   window.dispatchEvent(new Event('bc:coins-updated'));
   await load();
  }catch(error){
   button.disabled=false;button.textContent='ПОВТОРИТЬ';
   const host=$('bcCentralError');host.textContent=error?.message||'Не удалось получить награду.';host.classList.remove('hidden');
  }
 }
 $('bcCentralContracts')?.addEventListener('click',event=>{
  const button=event.target.closest('[data-contract-claim]');if(button)claimContract(button.getAttribute('data-contract-claim'),button);
 });
 $('bcCentralOpenOnline')?.addEventListener('click',()=>document.querySelector('[data-tab="online"]')?.click());
 $('bcCentralOpenStore')?.addEventListener('click',()=>document.querySelector('[data-tab="bcoins"]')?.click());
 window.addEventListener('bc:auth-state',e=>{authenticated=!!e.detail?.authenticated;state=null;if(authenticated)load();else locked()});
 window.addEventListener('bc:coins-updated',load);
 window.addEventListener('bc-view-changed',()=>{if(!root.classList.contains('hidden'))load()});
 window.addEventListener('focus',()=>{if(!root.classList.contains('hidden'))load()});
 if(authenticated)load();else locked();
})();