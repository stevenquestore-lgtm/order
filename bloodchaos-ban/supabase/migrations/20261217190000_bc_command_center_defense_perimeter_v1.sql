create table if not exists public.bc_command_center_defense_state (
 user_id uuid primary key references auth.users(id) on delete cascade,
 turret_level integer not null default 0 check (turret_level between 0 and 5),
 shield_level integer not null default 0 check (shield_level between 0 and 5),
 sensor_level integer not null default 0 check (sensor_level between 0 and 5),
 last_alert_date date,
 last_alert_result jsonb not null default '{}'::jsonb,
 updated_at timestamptz not null default clock_timestamp()
);
alter table public.bc_command_center_defense_state enable row level security;
revoke all on public.bc_command_center_defense_state from public, anon, authenticated;
create or replace function public.bc_command_center_defense_action(p_action text default 'load', p_module text default null)
returns jsonb language plpgsql security definer set search_path='' as $function$
declare v_user uuid:=auth.uid(); v_action text:=lower(coalesce(p_action,'load')); v_module text:=lower(coalesce(p_module,'')); v_base public.bc_command_center_state%rowtype; v_def public.bc_command_center_defense_state%rowtype; v_level integer; v_alloy integer; v_data integer; v_energy integer; v_security integer; v_power integer; v_threat integer; v_success boolean; v_reward jsonb; v_result jsonb;
begin
 if v_user is null then raise exception 'Войди в аккаунт командира.' using errcode='42501'; end if;
 perform 1 from public.profiles p where p.id=v_user for update; if not found then raise exception 'Профиль командира не найден.'; end if;
 if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
 insert into public.bc_command_center_state(user_id) values(v_user) on conflict(user_id) do nothing;
 select * into v_base from public.bc_command_center_state where user_id=v_user for update;
 insert into public.bc_command_center_defense_state(user_id) values(v_user) on conflict(user_id) do nothing;
 select * into v_def from public.bc_command_center_defense_state where user_id=v_user for update;
 v_security:=coalesce((v_base.department_levels->>'security')::integer,0);
 if v_action='upgrade' then
  if v_module not in ('turret','shield','sensor') then raise exception 'Неизвестный оборонный модуль.'; end if;
  v_level:=case v_module when 'turret' then v_def.turret_level when 'shield' then v_def.shield_level else v_def.sensor_level end;
  if v_level>=5 then raise exception 'Модуль уже достиг максимального уровня.'; end if;
  if v_security<greatest(1,v_level+1) then raise exception 'Для этого улучшения нужен более высокий уровень отдела безопасности.'; end if;
  v_alloy:=60+v_level*55; v_data:=35+v_level*40; v_energy:=30+v_level*35;
  if v_base.alloy<v_alloy or v_base.data_cores<v_data or v_base.energy_cells<v_energy then raise exception 'Недостаточно ресурсов для модернизации обороны.'; end if;
  update public.bc_command_center_state set alloy=alloy-v_alloy,data_cores=data_cores-v_data,energy_cells=energy_cells-v_energy,updated_at=clock_timestamp() where user_id=v_user returning * into v_base;
  update public.bc_command_center_defense_state set turret_level=case when v_module='turret' then turret_level+1 else turret_level end,shield_level=case when v_module='shield' then shield_level+1 else shield_level end,sensor_level=case when v_module='sensor' then sensor_level+1 else sensor_level end,updated_at=clock_timestamp() where user_id=v_user returning * into v_def;
 elsif v_action='deploy' then
  if v_def.last_alert_date=current_date then raise exception 'Сегодняшняя тревога уже отражена. Следующая операция будет доступна после ежедневного обновления.'; end if;
  v_threat:=80+(mod(abs(hashtext(v_user::text||':'||current_date::text)::bigint),101))::integer;
  v_power:=v_security*12+v_def.turret_level*18+v_def.shield_level*15+v_def.sensor_level*10+case when coalesce(v_base.unlocked_technologies,'[]'::jsonb) ? 'fortress_grid' then 10 else 0 end;
  v_success:=v_power>=v_threat;
  v_reward:=case when v_success then jsonb_build_object('alloy',70,'data',40,'energy',25) when v_power>=v_threat*0.65 then jsonb_build_object('alloy',35,'data',20,'energy',10) else jsonb_build_object('alloy',15,'data',8,'energy',0) end;
  update public.bc_command_center_state set alloy=alloy+(v_reward->>'alloy')::integer,data_cores=data_cores+(v_reward->>'data')::integer,energy_cells=energy_cells+(v_reward->>'energy')::integer,updated_at=clock_timestamp() where user_id=v_user returning * into v_base;
  v_result:=jsonb_build_object('success',v_success,'power',v_power,'threat',v_threat,'reward',v_reward,'resolvedAt',clock_timestamp());
  update public.bc_command_center_defense_state set last_alert_date=current_date,last_alert_result=v_result,updated_at=clock_timestamp() where user_id=v_user returning * into v_def;
 elsif v_action<>'load' then raise exception 'Неизвестное действие обороны штаба.'; end if;
 v_threat:=80+(mod(abs(hashtext(v_user::text||':'||current_date::text)::bigint),101))::integer;
 v_power:=v_security*12+v_def.turret_level*18+v_def.shield_level*15+v_def.sensor_level*10+case when coalesce(v_base.unlocked_technologies,'[]'::jsonb) ? 'fortress_grid' then 10 else 0 end;
 return jsonb_build_object('modules',jsonb_build_object('turret',v_def.turret_level,'shield',v_def.shield_level,'sensor',v_def.sensor_level),
 'moduleCosts',jsonb_build_object('turret',jsonb_build_object('alloy',60+v_def.turret_level*55,'data',35+v_def.turret_level*40,'energy',30+v_def.turret_level*35),'shield',jsonb_build_object('alloy',60+v_def.shield_level*55,'data',35+v_def.shield_level*40,'energy',30+v_def.shield_level*35),'sensor',jsonb_build_object('alloy',60+v_def.sensor_level*55,'data',35+v_def.sensor_level*40,'energy',30+v_def.sensor_level*35)),
 'securityLevel',v_security,'defensePower',v_power,'threatPower',v_threat,'alertAvailable',v_def.last_alert_date is distinct from current_date,'lastAlert',case when v_def.last_alert_date=current_date then v_def.last_alert_result else null end,
 'resources',jsonb_build_object('alloy',v_base.alloy,'data',v_base.data_cores,'energy',v_base.energy_cells),'updatedAt',v_def.updated_at);
end;$function$;
revoke all on function public.bc_command_center_defense_action(text,text) from public,anon;
grant execute on function public.bc_command_center_defense_action(text,text) to authenticated;
