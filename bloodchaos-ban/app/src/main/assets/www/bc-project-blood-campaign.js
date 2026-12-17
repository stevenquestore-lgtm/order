(()=>{'use strict';
const $=id=>document.getElementById(id),fmt=n=>new Intl.NumberFormat('ru-RU').format(Math.max(0,Number(n)||0)),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let authenticated=!!window.BloodChaosAuth?.isAuthenticated,busy=false,data=null;
const phases=[
 {n:1,title:'МЁРТВЫЙ СИГНАЛ',short:'СИГНАЛ',desc:'Три уникальных фрагмента сигнала в UNDERGROUND',target:'3 ФРАГМЕНТА'},
 {n:2,title:'ЧЁРНЫЙ АРХИВ',short:'АРХИВ',desc:'Заверши три исследования COMMAND CENTER',target:'3 ИССЛЕДОВАНИЯ'},
 {n:3,title:'ПРОТОКОЛ ПЯТИ',short:'ПЯТЬ ОТДЕЛОВ',desc:'Выполни операции всех пяти отделов',target:'5 ОТДЕЛОВ'},
 {n:4,title:'ПОСЛЕДНИЙ РУБЕЖ',short:'БОССЫ',desc:'Победи всех трёх боссов UNDERGROUND',target:'3 БОССА'},
 {n:5,title:'КРОВЬ И СТАЛЬ',short:'ФИНАЛ',desc:'Заверши PROJECT BLOOD и уничтожь источник сигнала',target:'ФИНАЛЬНАЯ ОПЕРАЦИЯ'}
];
const choices={
 1:[['follow_signal','ПРОСЛЕДИТЬ СИГНАЛ','Идти по следу неизвестного передатчика.'],['erase_trace','СТЕРЕТЬ СЛЕД','Скрыть координаты объекта от внешнего наблюдения.']],
 2:[['copy_archive','СКОПИРОВАТЬ АРХИВ','Сохранить данные, даже если это опасно.'],['purge_archive','УНИЧТОЖИТЬ АРХИВ','Лишить противника доступа к секретам.']],
 3:[['unify_departments','ОБЪЕДИНИТЬ ОТДЕЛЫ','Свести ресурсы пяти отделов в единый протокол.'],['isolate_departments','ИЗОЛИРОВАТЬ ОТДЕЛЫ','Оставить каждый отдел автономным.']],
 4:[['evacuate_squad','ЭВАКУИРОВАТЬ ГРУППУ','Сохранить команду и отдать противнику часть периметра.'],['hold_position','УДЕРЖАТЬ ПОЗИЦИЮ','Рискнуть всем ради контроля над объектом.']],
 5:[['contain_core','ЗАПЕЧАТАТЬ ЯДРО','Изолировать источник и сохранить его внутри комплекса.'],['destroy_core','УНИЧТОЖИТЬ ЯДРО','Полностью стереть источник сигнала.']]
};
const choiceNames={follow_signal:'ПРОСЛЕДИТЬ СИГНАЛ',erase_trace:'СТЕРЕТЬ СЛЕД',copy_archive:'СКОПИРОВАТЬ АРХИВ',purge_archive:'УНИЧТОЖИТЬ АРХИВ',unify_departments:'ОБЪЕДИНИТЬ ОТДЕЛЫ',isolate_departments:'ИЗОЛИРОВАТЬ ОТДЕЛЫ',evacuate_squad:'ЭВАКУИРОВАТЬ ГРУППУ',hold_position:'УДЕРЖАТЬ ПОЗИЦИЮ',contain_core:'ЗАПЕЧАТАТЬ ЯДРО',destroy_core:'УНИЧТОЖИТЬ ЯДРО'};
function error(message){const node=$('bcCcCampaignError');if(node){node.textContent=message;node.hidden=false}}
function render(){
 const host=$('bcCcProjectBloodCampaign');if(!host||!data)return;
 const phase=Math.max(1,Math.min(5,Number(data.phase)||1)),p=phases[phase-1],progress=Math.max(0,Number(data.progress)||0),target=Math.max(1,Number(data.target)||1),pct=Math.min(100,Math.round(progress/target*100));
 const steps=phases.map(x=>'<div class="bc-pbc-step '+(x.n<phase?'is-done':x.n===phase?'is-current':'')+'"><span>'+(x.n<phase?'✓':String(x.n).padStart(2,'0'))+'</span><small>'+x.short+'</small></div>').join('');
 const details=(data.details||[]).map(x=>'<div class="bc-pbc-detail '+(x.complete||x.defeated?'is-done':'')+'"><span>'+(x.complete||x.defeated?'✓':'○')+'</span><b>'+esc(x.name)+'</b></div>').join('');
 const selected=data.selectedChoice,opts=(choices[phase]||[]).map(([id,name,desc])=>'<button type="button" class="bc-pbc-choice '+(selected===id?'is-selected':'')+'" data-pbc-choice="'+id+'" '+(selected||busy?'disabled':'')+'><b>'+name+'</b><small>'+desc+'</small></button>').join('');
 const choiceBlock=selected?'<div class="bc-pbc-choice-locked"><span>РЕШЕНИЕ ЗАФИКСИРОВАНО</span><b>'+esc(choiceNames[selected]||selected)+'</b></div>':'<div class="bc-pbc-choices"><small>РЕШЕНИЕ КОМАНДИРА · ВЫБОР СОХРАНИТСЯ НАВСЕГДА</small>'+opts+'</div>';
 const reward=data.phaseReward?'<div class="bc-pbc-phase-reward">НАГРАДА ЗА ФАЗУ · ▰ '+fmt(data.phaseReward.alloy)+'　⌘ '+fmt(data.phaseReward.data)+'　ϟ '+fmt(data.phaseReward.energy)+'</div>':'';
 let action='';
 if(phase<5) action='<button class="bc-pbc-primary" type="button" data-pbc-action="advance" '+(!data.canAdvance||busy?'disabled':'')+'>ПОДТВЕРДИТЬ ЗАВЕРШЕНИЕ ФАЗЫ</button>';
 else if(data.campaignCompleted) action='<div class="bc-pbc-complete"><b>ОПЕРАЦИЯ ЗАВЕРШЕНА · CLASSIFIED</b><span>'+((selected==='contain_core')?'ЯДРО ЗАПЕЧАТАНО. СИГНАЛ БОЛЬШЕ НЕ ПРОЙДЁТ.':'ИСТОЧНИК УНИЧТОЖЕН. ПРОТОКОЛ BLOOD ЗАКРЫТ.')+'</span><small>МЕДАЛЬ: BLOOD PROTOCOL MASTER · ЧЕРТЁЖ BP12 ПОЛУЧЕН</small></div>';
 else if(data.battle?.state==='active') action=renderBattle();
 else if(data.battle?.state==='lost') action='<div class="bc-pbc-battle-lost"><b>СВЯЗЬ С КОМАНДИРОМ ПОТЕРЯНА</b><span>Ядро восстановило защиту. Перезапусти финальное столкновение.</span><button type="button" data-pbc-action="restart_final">ПОВТОРИТЬ ФИНАЛЬНЫЙ БОЙ</button></div>';
 else action='<button class="bc-pbc-primary" type="button" data-pbc-action="start_final" '+(!data.projectCompleted||!selected||busy?'disabled':'')+'>НАЧАТЬ ФИНАЛЬНУЮ ОПЕРАЦИЮ</button>';
 const decisionLog=phases.map(x=>{const id=data.choices?.[String(x.n)];return id?'<div class="bc-pbc-decision"><span>ФАЗА '+String(x.n).padStart(2,'0')+'</span><b>'+esc(choiceNames[id]||id)+'</b></div>':''}).filter(Boolean).join('');
 const decisionPanel=decisionLog?'<div class="bc-pbc-decision-log"><small>АРХИВ РЕШЕНИЙ КОМАНДИРА</small>'+decisionLog+'</div>':'';
 const title=phase===5?'PROJECT BLOOD · OMEGA':p.title;
 host.innerHTML='<div class="bc-pbc-hero"><div class="bc-pbc-classified"><span>TOP SECRET · OMEGA CLEARANCE</span><b>CAMPAIGN 01 / 05</b></div><h3>PROJECT <em>BLOOD</em></h3><p>СЕКРЕТНАЯ ОПЕРАЦИЯ · ЛИЧНОЕ ДЕЛО КОМАНДИРА</p><div class="bc-pbc-steps">'+steps+'</div></div>'+
 '<section class="bc-pbc-mission"><div class="bc-pbc-phase-label">ФАЗА '+String(phase).padStart(2,'0')+' / 05 <span>'+(data.campaignCompleted?'ЗАВЕРШЕНО':data.objectiveComplete?'ЦЕЛЬ ДОСТИГНУТА':'ОПЕРАЦИЯ АКТИВНА')+'</span></div><h4>'+esc(title)+'</h4><p>'+esc(data.story||p.desc)+'</p>'+
 (phase<5?'<div class="bc-pbc-progress"><i style="width:'+pct+'%"></i></div><div class="bc-pbc-progress-meta"><span>ПРОГРЕСС '+fmt(Math.min(progress,target))+' / '+fmt(target)+'</span><b>'+p.target+'</b></div>':'<div class="bc-pbc-project-gate '+(data.projectCompleted?'is-done':'')+'">'+(data.projectCompleted?'✓ 24-ЧАСОВАЯ СБОРКА PROJECT BLOOD ПОДТВЕРЖДЕНА':'○ СНАЧАЛА ЗАВЕРШИ 24-ЧАСОВУЮ СБОРКУ PROJECT BLOOD')+'</div>')+
 (details?'<div class="bc-pbc-details">'+details+'</div>':'')+choiceBlock+reward+action+'</section>'+decisionPanel+
 (data.battle?.state==='won'?'<div class="bc-pbc-victory"><b>ЯДРО НЕЙТРАЛИЗОВАНО</b><p>Финальная награда зачислена автоматически.</p><div>▰ 3 000　⌘ 2 000　ϟ 2 000</div><small>ЭКСКЛЮЗИВНЫЙ ЧЕРТЁЖ · BLOOD CORE RELIC</small></div>':'')+
 '<div class="bc-pbc-foot">ВСЕ РЕЗУЛЬТАТЫ ПРОВЕРЯЮТСЯ СЕРВЕРОМ · ПРОГРЕСС СОХРАНЯЕТСЯ</div>';
}
function renderBattle(){
 const b=data.battle||{},boss=Math.max(0,Number(b.bossHp)||0),player=Math.max(0,Number(b.commanderHp)||0),energy=Math.max(0,Number(b.energy)||0);
 return '<div class="bc-pbc-battle"><div class="bc-pbc-battle-title"><b>ФИНАЛЬНЫЙ ПРОТИВНИК · BLOOD CORE</b><span>ХОД '+fmt(b.turn)+'</span></div><div class="bc-pbc-health"><div><span>ЯДРО · '+fmt(boss)+' / 1 100 HP</span><i><em style="width:'+Math.round(boss/1100*100)+'%"></em></i></div><div><span>КОМАНДИР · '+fmt(player)+' / 700 HP</span><i><em style="width:'+Math.round(player/700*100)+'%"></em></i></div><div><span>ЭНЕРГИЯ · '+fmt(energy)+' / 100</span><i><em style="width:'+energy+'%"></em></i></div></div><p>Ядро усиливает контратаку при падении прочности ниже 50%. Используй защиту, чтобы пережить тяжёлые импульсы.</p><div class="bc-pbc-combat-actions"><button type="button" data-pbc-combat="strike" '+(energy<10||busy?'disabled':'')+'>ТОЧНЫЙ УДАР<small>−10 ЭНЕРГИИ · 125 УРОНА</small></button><button type="button" data-pbc-combat="heavy" '+(energy<35||busy?'disabled':'')+'>ТЯЖЁЛЫЙ УДАР<small>−35 ЭНЕРГИИ · 230 УРОНА</small></button><button type="button" data-pbc-combat="guard" '+(energy<5||busy?'disabled':'')+'>ЗАЩИТА<small>−5 ЭНЕРГИИ · −70% ВХОДЯЩЕГО УРОНА</small></button></div></div>';
}
async function run(action,choice=null,combat=null){
 if(busy||!authenticated)return;busy=true;const host=$('bcCcProjectBloodCampaign');if(host)host.classList.add('is-busy');
 try{const r=await window.BloodChaosProjectBloodCampaignAPI.action(action,choice,combat);if(r?.error)throw r.error;if(!r?.data)throw new Error('Сервер не подтвердил действие.');data=r.data;const err=$('bcCcCampaignError');if(err)err.hidden=true;render();window.dispatchEvent(new Event('bc-view-changed'))}
 catch(e){error(e?.message||'Операция не выполнена.');}
 finally{busy=false;if(host)host.classList.remove('is-busy');if(data)render()}
}
async function refresh(){authenticated=!!window.BloodChaosAuth?.isAuthenticated;if(!authenticated)return;const host=$('bcCcProjectBloodCampaign');if(!host)return;try{const r=await window.BloodChaosProjectBloodCampaignAPI.action('load');if(r?.error)throw r.error;if(!r?.data)throw new Error('Секретная операция недоступна.');data=r.data;render()}catch(e){host.innerHTML='<div class="bc-cc-exp-error">'+esc(e?.message||'Ошибка загрузки PROJECT BLOOD.')+'</div>'}}
document.addEventListener('click',e=>{const c=e.target.closest('[data-pbc-choice]');if(c){run('choose',c.dataset.pbcChoice);return}const a=e.target.closest('[data-pbc-action]');if(a){run(a.dataset.pbcAction);return}const b=e.target.closest('[data-pbc-combat]');if(b)run('combat',null,b.dataset.pbcCombat)});
window.addEventListener('bc:auth-state',e=>{authenticated=!!e.detail?.authenticated;if(authenticated)refresh()});
window.addEventListener('bc-view-changed',()=>{if(!$('bcCommandCenter')?.classList.contains('hidden'))refresh()});
window.addEventListener('focus',()=>{if(!$('bcCommandCenter')?.classList.contains('hidden'))refresh()});
if(authenticated)refresh();
})();