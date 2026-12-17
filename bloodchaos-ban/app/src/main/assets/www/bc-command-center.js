(()=> {
 const root=document.getElementById('bcCommandCenter');if(!root)return;
 const $=id=>document.getElementById(id);
 let authenticated=!!window.BloodChaosAuth?.isAuthenticated,state=null,busy=false;
 const fmt=n=>new Intl.NumberFormat('ru-RU').format(Math.max(0,Number(n)||0));
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function cost(level,data){const c=data?.upgradeCosts||{};return {alloy:Math.max(10,Number(c.alloy??35)+level*20),data:Math.max(8,Number(c.data??20)+level*15),energy:Math.max(6,Number(c.energy??15)+level*12)}}
 function render(data){
  if(!data)return;state=data;
  const level=Number(data.baseLevel)||1;
  $('bcCcLevel').textContent='УРОВЕНЬ '+String(level).padStart(2,'0')+' / 50';
  $('bcCcXp').textContent=fmt(data.totalUpgrades)+' / 49 улучшений базы';
  $('bcCcProgress').style.width=Math.min(100,(level/50)*100)+'%';
  const r=data.resources||{};
  $('bcCcResources').innerHTML=[['СПЛАВ','alloy','▰'],['ДАННЫЕ','data','⌘'],['ЭНЕРГОЯЧЕЙКИ','energy','ϟ']].map(([label,key,icon])=>'<div class="bc-cc-resource"><span>'+icon+'</span><small>'+label+'</small><b>'+fmt(r[key])+'</b></div>').join('');
  $('bcCcDepartments').innerHTML=(data.departments||[]).map(d=>{
   const lv=Number(d.level)||0,c=cost(lv,data),max=lv>=10;
   return '<article class="bc-cc-dept"><div class="bc-cc-dept-head"><span>'+esc(d.icon)+'</span><div><small>'+esc(d.subtitle)+'</small><b>'+esc(d.name)+'</b></div><strong>LVL '+lv+' / 10</strong></div><p>'+esc(d.description)+'</p><div class="bc-cc-levelbar"><i style="width:'+(lv*10)+'%"></i></div><small class="bc-cc-bonus">'+esc(d.bonus)+'</small><small class="bc-cc-bonus">АКТИВНЫЙ ЭФФЕКТ: '+esc(d.perk||'—')+'</small><div class="bc-cc-cost"><span>▰ '+fmt(c.alloy)+'</span><span>⌘ '+fmt(c.data)+'</span><span>ϟ '+fmt(c.energy)+'</span></div><button type="button" data-cc-upgrade="'+esc(d.id)+'" '+(max?'disabled':'')+'>'+(max?'МАКСИМАЛЬНЫЙ УРОВЕНЬ':'УЛУЧШИТЬ ОТДЕЛ')+'</button></article>';
  }).join('');
  $('bcCcMissions').innerHTML=(data.missions||[]).map(m=>'<article class="bc-cc-mission"><div><small>DAILY COMMAND</small><b>'+esc(m.title)+'</b><p>'+esc(m.description)+'</p><span>НАГРАДА: ▰ '+fmt(m.reward.alloy)+' · ⌘ '+fmt(m.reward.data)+' · ϟ '+fmt(m.reward.energy)+'</span></div><button type="button" data-cc-mission="'+esc(m.id)+'" '+(m.claimed?'disabled':'')+'>'+(m.claimed?'ПОЛУЧЕНО ✓':'ПОЛУЧИТЬ ПОСТАВКУ')+'</button></article>').join('');
  $('bcCcMilestones').innerHTML=(data.milestones||[]).map(m=>'<div class="bc-cc-milestone '+(m.unlocked?'is-open':'')+'"><b>LVL '+m.level+'</b><div><strong>'+esc(m.title)+'</strong><small>'+esc(m.description)+'</small></div><span>'+(m.unlocked?'ОТКРЫТО':'ЗАКРЫТО')+'</span></div>').join('');
  $('bcCcError').classList.add('hidden');
 }
 async function refresh(){
  if(!authenticated||busy)return;
  const api=window.BloodChaosCommandCenterAPI;if(!api?.action)return;
  busy=true;
  try{const r=await api.action('load');if(r?.error)throw r.error;if(!r?.data)throw new Error('Штаб не вернул данные.');render(r.data)}
  catch(e){$('bcCcError').textContent=e?.message||'Не удалось загрузить командный центр.';$('bcCcError').classList.remove('hidden')}
  finally{busy=false}
 }
 async function act(action,id,button){
  if(!authenticated||!button||button.disabled||busy)return;
  button.disabled=true;busy=true;const label=button.textContent;button.textContent='ОБРАБОТКА…';
  try{const api=window.BloodChaosCommandCenterAPI;const r=await api.action(action,action==='upgrade'?id:null,action==='claim_mission'?id:null);if(r?.error)throw r.error;if(!r?.data)throw new Error('Сервер не подтвердил операцию.');render(r.data)}
  catch(e){$('bcCcError').textContent=e?.message||'Операция не выполнена.';$('bcCcError').classList.remove('hidden');button.disabled=false;button.textContent=label}
  finally{busy=false}
 }
 root.addEventListener('click',e=>{const u=e.target.closest('[data-cc-upgrade]');if(u){act('upgrade',u.dataset.ccUpgrade,u);return}const m=e.target.closest('[data-cc-mission]');if(m)act('claim_mission',m.dataset.ccMission,m)});
 window.addEventListener('bc:auth-state',e=>{authenticated=!!e.detail?.authenticated;$('bcCcLogin').classList.toggle('hidden',authenticated);$('bcCcContent').classList.toggle('hidden',!authenticated);if(authenticated)refresh()});
 window.addEventListener('bc-view-changed',()=>{if(!root.classList.contains('hidden'))refresh()});
 window.addEventListener('focus',()=>{if(!root.classList.contains('hidden'))refresh()});
 if(authenticated)refresh();else{$('bcCcLogin').classList.remove('hidden');$('bcCcContent').classList.add('hidden')}
})();