-- COMMAND CENTER · server-verified daily department operations
create table if not exists public.bc_command_center_research_events(user_id uuid not null references auth.users(id) on delete cascade,technology_id text not null,completed_at timestamptz not null default clock_timestamp(),primary key(user_id,technology_id));
alter table public.bc_command_center_research_events enable row level security;
revoke all on public.bc_command_center_research_events from public,anon,authenticated;
create or replace function public.bc_command_center_track_research_unlock() returns trigger language plpgsql security definer set search_path='' as $fn$
begin
 insert into public.bc_command_center_research_events(user_id,technology_id)
 select new.user_id,tech from jsonb_array_elements_text(coalesce(new.unlocked_technologies,'[]'::jsonb)) x(tech)
 where not (coalesce(old.unlocked_technologies,'[]'::jsonb) ? tech) on conflict(user_id,technology_id) do nothing;
 return new;
end $fn$;
revoke all on function public.bc_command_center_track_research_unlock() from public,anon,authenticated;
drop trigger if exists bc_cc_track_research_unlock on public.bc_command_center_state;
create trigger bc_cc_track_research_unlock after update of unlocked_technologies on public.bc_command_center_state for each row execute function public.bc_command_center_track_research_unlock();
create table if not exists public.bc_command_center_operations_state(user_id uuid primary key references auth.users(id) on delete cascade,operation_date date not null default current_date,claimed_operations jsonb not null default '[]'::jsonb,commendation_points integer not null default 0 check(commendation_points>=0),updated_at timestamptz not null default clock_timestamp());
alter table public.bc_command_center_operations_state enable row level security;
revoke all on public.bc_command_center_operations_state from public,anon,authenticated;
create or replace function public.bc_command_center_operations_action(p_action text default 'load',p_operation_id text default null) returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
 v_user uuid:=auth.uid(); v_action text:=lower(coalesce(p_action,'load')); v_id text:=lower(coalesce(p_operation_id,''));
 v_state public.bc_command_center_operations_state%rowtype; v_base public.bc_command_center_state%rowtype;
 v_progress integer; v_reward jsonb; v_points integer; v_bonus boolean:=false; v_rows jsonb;
begin
 if v_user is null then raise exception 'Войди в аккаунт командира.' using errcode='42501'; end if;
 perform 1 from public.profiles p where p.id=v_user for update;
 if not found then raise exception 'Профиль командира не найден.'; end if;
 if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
 insert into public.bc_command_center_state(user_id) values(v_user) on conflict(user_id) do nothing;
 select * into v_base from public.bc_command_center_state where user_id=v_user for update;
 insert into public.bc_command_center_operations_state(user_id) values(v_user) on conflict(user_id) do nothing;
 select * into v_state from public.bc_command_center_operations_state where user_id=v_user for update;
 if v_state.operation_date<>current_date then update public.bc_command_center_operations_state set operation_date=current_date,claimed_operations='[]'::jsonb,updated_at=clock_timestamp() where user_id=v_user returning * into v_state; end if;
 if v_action not in ('load','claim') then raise exception 'Неизвестное действие отдела.'; end if;
 if v_action='claim' then
  if v_id not in ('intel','laboratory','arsenal','logistics','security') then raise exception 'Неизвестная операция отдела.'; end if;
  if v_state.claimed_operations ? v_id then raise exception 'Награда за эту операцию уже получена сегодня.'; end if;
  v_progress:=case v_id
   when 'intel' then (select count(*)::integer from public.bc_underground_collection x where x.user_id=v_user and x.found_at>=current_date::timestamptz)
   when 'laboratory' then (select count(*)::integer from public.bc_command_center_research_events x where x.user_id=v_user and x.completed_at>=current_date::timestamptz)
   when 'arsenal' then (select count(*)::integer from public.bc_underground_boss_battles x where x.user_id=v_user and x.state='won' and x.finished_at>=current_date::timestamptz)
   when 'logistics' then (select count(*)::integer from public.bc_underground_claims x where x.user_id=v_user and x.claimed_at>=current_date::timestamptz)
   when 'security' then (select case when x.last_alert_date=current_date and coalesce(x.last_alert_result->>'success','false')='true' then 1 else 0 end from public.bc_command_center_defense_state x where x.user_id=v_user)
   else 0 end;
  if coalesce(v_progress,0)<1 then raise exception 'Сначала выполни реальное задание этого отдела в игре.'; end if;
  v_reward:=case v_id when 'intel' then jsonb_build_object('alloy',35,'data',45,'energy',15) when 'laboratory' then jsonb_build_object('alloy',25,'data',55,'energy',20) when 'arsenal' then jsonb_build_object('alloy',55,'data',20,'energy',20) when 'logistics' then jsonb_build_object('alloy',65,'data',15,'energy',15) else jsonb_build_object('alloy',25,'data',25,'energy',45) end;
  v_points:=v_state.commendation_points+1; v_bonus:=v_points%5=0;
  if v_bonus then v_reward:=jsonb_build_object('alloy',(v_reward->>'alloy')::integer+100,'data',(v_reward->>'data')::integer+50,'energy',(v_reward->>'energy')::integer+50); end if;
  update public.bc_command_center_state set alloy=alloy+(v_reward->>'alloy')::integer,data_cores=data_cores+(v_reward->>'data')::integer,energy_cells=energy_cells+(v_reward->>'energy')::integer,updated_at=clock_timestamp() where user_id=v_user returning * into v_base;
  update public.bc_command_center_operations_state set claimed_operations=claimed_operations||jsonb_build_array(v_id),commendation_points=v_points,updated_at=clock_timestamp() where user_id=v_user returning * into v_state;
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'department',m.department,'title',m.title,'description',m.description,'progress',m.progress,'target',1,'completed',m.progress>=1,'claimed',v_state.claimed_operations ? m.id,'reward',m.reward) order by m.sort),'[]'::jsonb) into v_rows
 from (
  select 'intel'::text id,'РАЗВЕДКА'::text department,'СЛЕД В ТЕМНОТЕ'::text title,'Найди секретный предмет в комнатах UNDERGROUND.'::text description,(select count(*)::integer from public.bc_underground_collection x where x.user_id=v_user and x.found_at>=current_date::timestamptz) progress,jsonb_build_object('alloy',35,'data',45,'energy',15) reward,1 sort
  union all select 'laboratory','ЛАБОРАТОРИЯ','НОВОЕ ОТКРЫТИЕ','Заверши исследование и забери новую технологию.',(select count(*)::integer from public.bc_command_center_research_events x where x.user_id=v_user and x.completed_at>=current_date::timestamptz),jsonb_build_object('alloy',25,'data',55,'energy',20),2
  union all select 'arsenal','АРСЕНАЛ','ОПАСНАЯ ЦЕЛЬ','Победи одного из боссов BCOIN UNDERGROUND.',(select count(*)::integer from public.bc_underground_boss_battles x where x.user_id=v_user and x.state='won' and x.finished_at>=current_date::timestamptz),jsonb_build_object('alloy',55,'data',20,'energy',20),3
  union all select 'logistics','ЛОГИСТИКА','ЗАВЕРШЁННЫЙ МАРШРУТ','Заверши операцию кампании UNDERGROUND и подтверди награду.',(select count(*)::integer from public.bc_underground_claims x where x.user_id=v_user and x.claimed_at>=current_date::timestamptz),jsonb_build_object('alloy',65,'data',15,'energy',15),4
  union all select 'security','БЕЗОПАСНОСТЬ','ПЕРИМЕТР УДЕРЖАН','Успешно отрази ежедневную тревогу COMMAND CENTER.',(select case when x.last_alert_date=current_date and coalesce(x.last_alert_result->>'success','false')='true' then 1 else 0 end from public.bc_command_center_defense_state x where x.user_id=v_user),jsonb_build_object('alloy',25,'data',25,'energy',45),5
 ) m;
 return jsonb_build_object('date',v_state.operation_date,'operations',v_rows,'commendationPoints',v_state.commendation_points,'nextCommendation',5-(v_state.commendation_points%5),'claimed',v_state.claimed_operations,'claimResult',case when v_action='claim' then jsonb_build_object('id',v_id,'reward',v_reward,'bonus',v_bonus,'commendationPoints',v_points) else null end);
end $fn$;
revoke all on function public.bc_command_center_operations_action(text,text) from public,anon;
grant execute on function public.bc_command_center_operations_action(text,text) to authenticated;