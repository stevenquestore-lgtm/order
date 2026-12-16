(()=> {
 const root=document.getElementById('bcoin-central');if(!root)return;
 const $=id=>document.getElementById(id);
 let busy=false,authenticated=!!window.BloodChaosAuth?.isAuthenticated,state=null,seq=0,commanderState=null;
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
   const [result,contracts,commander]=await Promise.all([
    api.action('load'),
    window.BloodChaosCoinContractsAPI?.action('load')||Promise.resolve({data:null,error:{message:'Контракты пока недоступны.'}}),
    window.BloodChaosCommanderAPI?.action('load')||Promise.resolve({data:null,error:{message:'Ранг командира пока недоступен.'}})
   ]);
   if(request!==seq)return;
   if(result?.error)throw result.error;
   if(!result?.data)throw new Error('Сервер не вернул данные сезона.');
   state=result.data;paint();
   if(contracts?.error)throw contracts.error;
   if(!contracts?.data)throw new Error('Сервер не вернул список контрактов.');
   paintContracts(contracts.data);
   if(commander?.error)throw commander.error;
   if(!commander?.data)throw new Error('Сервер не вернул прогресс командира.');
   commanderState=commander.data;paintCommander(commanderState);
  }catch(error){
   if(request===seq){$('bcCentralDashboard').classList.remove('hidden');$('bcCentralLogin').classList.toggle('hidden',authenticated);$('bcCentralError').textContent=error?.message||'Не удалось загрузить данные BCOIN CENTRAL.';$('bcCentralError').classList.remove('hidden')}
  }finally{busy=false}
 }
 function escapeText(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
 function commanderRank(xp){
  const thresholds=[0,100,250,450,700,1000,1400,1850,2350,2900,3500,4200,5000,5900,6900,8000,9200,10500,12000,14000];
  const names=['РЕКРУТ','БОЕЦ','СЕРЖАНТ','ЛЕЙТЕНАНТ','КАПИТАН','МАЙОР','ПОЛКОВНИК','ГЕНЕРАЛ','ЭЛИТА','ВЕТЕРАН','ШТУРМОВИК','КОМАНДОР','ЧЕМПИОН','ЛЕГЕНДА','ПАЛАЧ','ВОЕВОДА','ВЕРХОВНЫЙ','КРОВАВЫЙ','ИМПЕРАТОР','BLOOD EMPEROR'];
  let rank=1;for(let i=1;i<thresholds.length;i++)if(xp>=thresholds[i])rank=i+1;
  return {rank,name:names[rank-1],current:thresholds[rank-1],next:thresholds[rank]||thresholds[19]};
 }
 function paintCommander(data){
  const xp=Math.max(0,Number(data.xp)||0),r=commanderRank(xp),max=r.rank===20;
  $('bcCommanderRankNo').textContent='RANK '+String(r.rank).padStart(2,'0')+' / 20';
  $('bcCommanderRankName').textContent=r.name;
  $('bcCommanderXp').textContent=money(xp)+' XP';
  $('bcCommanderNext').textContent=max?'МАКСИМАЛЬНЫЙ РАНГ ДОСТИГНУТ':'До следующего ранга: '+money(Math.max(0,r.next-xp))+' XP';
  $('bcCommanderProgressBar').style.width=(max?100:Math.max(0,Math.min(100,(xp-r.current)/Math.max(1,r.next-r.current)*100)))+'%';
  $('bcCommanderArcade').textContent=money(data.stats?.arcade||0);
  $('bcCommanderDuels').textContent=money(data.stats?.duelWins||0);
  $('bcCommanderSteel').textContent=money(data.stats?.steel||0);
  const achievements=Array.isArray(data.achievements)?data.achievements:[];
  const unlocked=achievements.filter(a=>a.unlocked).length;
  $('bcCommanderAchievementCount').textContent=unlocked+' / '+achievements.length+' открыто';
  $('bcCommanderAchievements').innerHTML=achievements.map(a=>'<article class="bc-achievement '+(a.unlocked?'is-unlocked':'')+' rarity-'+escapeText(a.rarity)+'"><span class="bc-achievement-icon">'+(a.unlocked?'✦':a.secret?'?':'◇')+'</span><div><b>'+escapeText(a.title)+'</b><small>'+escapeText(a.description)+'</small></div><em>'+(a.unlocked?'ОТКРЫТО':a.secret?'СЕКРЕТ':'ЗАКРЫТО')+'</em></article>').join('');
  const leaders=Array.isArray(data.leaderboard)?data.leaderboard:[];
  $('bcCommanderLeaderboard').innerHTML=leaders.length?leaders.map((p,i)=>{const lr=commanderRank(Number(p.xp)||0);return '<div class="bc-leader-row"><span class="bc-leader-place">'+(i+1)+'</span><div><b>'+escapeText(p.username||'Командир')+'</b><small>'+escapeText(lr.name)+'</small></div><strong>'+money(p.xp)+' XP</strong></div>'}).join(''):'<div class="bc-central-loading">ПОКА НЕТ ДАННЫХ ДЛЯ РЕЙТИНГА</div>';
 }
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