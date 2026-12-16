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
   const result=await api.action('load');
   if(request!==seq)return;
   if(result?.error)throw result.error;
   if(!result?.data)throw new Error('Сервер не вернул данные сезона.');
   state=result.data;paint();
  }catch(error){
   if(request===seq){$('bcCentralDashboard').classList.add('hidden');$('bcCentralLogin').classList.toggle('hidden',authenticated);$('bcCentralError').textContent=error?.message||'Не удалось загрузить сезон.';$('bcCentralError').classList.remove('hidden')}
  }finally{busy=false}
 }
 $('bcCentralOpenOnline')?.addEventListener('click',()=>document.querySelector('[data-tab="online"]')?.click());
 $('bcCentralOpenStore')?.addEventListener('click',()=>document.querySelector('[data-tab="bcoins"]')?.click());
 window.addEventListener('bc:auth-state',e=>{authenticated=!!e.detail?.authenticated;state=null;if(authenticated)load();else locked()});
 window.addEventListener('bc:coins-updated',load);
 window.addEventListener('bc-view-changed',()=>{if(!root.classList.contains('hidden'))load()});
 window.addEventListener('focus',()=>{if(!root.classList.contains('hidden'))load()});
 if(authenticated)load();else locked();
})();