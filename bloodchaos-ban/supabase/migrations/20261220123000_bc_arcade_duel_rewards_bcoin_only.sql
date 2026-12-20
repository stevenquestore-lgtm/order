-- BLOODCHAOS BC ECONOMY 2.0
-- Arcade and duel completion now pay BCoin; legacy XP values remain historical only.
CREATE OR REPLACE FUNCTION public.bc_arcade_action(p_action text, p_payload jsonb DEFAULT '{}'::jsonb, p_request_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user uuid:=auth.uid();
  v_account public.bc_arcade_accounts%rowtype;
  v_session public.bc_arcade_sessions%rowtype;
  v_request_action text;
  v_cached jsonb;
  v_response jsonb;
  v_state jsonb;
  v_session_id uuid;
  v_game text;
  v_elapsed integer;
  v_min_elapsed integer;
  v_coin_reward integer := 0;
  v_created_today integer;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.' using errcode='42501'; end if;
  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  if p_payload is null or jsonb_typeof(p_payload)<>'object' then raise exception 'Некорректные данные аркады.'; end if;
  if p_action is null or p_action not in ('load','start','finish','abandon') then raise exception 'Неизвестное действие аркады.'; end if;

  insert into public.bc_arcade_accounts(user_id) values(v_user) on conflict(user_id) do nothing;
  select * into v_account from public.bc_arcade_accounts where user_id=v_user for update;
  if v_account.daily_date<>current_date then
    update public.bc_arcade_accounts set daily_date=current_date,daily_sessions=0,updated_at=clock_timestamp()
    where user_id=v_user returning * into v_account;
  end if;

  if p_action='load' then
    v_state:=jsonb_build_object('verifiedSessions',v_account.verified_sessions,
      'dailySessions',v_account.daily_sessions);
    return jsonb_build_object('state',v_state);
  end if;

  if p_request_id is null then raise exception 'Не передан идентификатор запроса аркады.'; end if;
  insert into public.bc_arcade_requests(user_id,request_id,action) values(v_user,p_request_id,p_action)
  on conflict(user_id,request_id) do nothing;
  select action,response into v_request_action,v_cached from public.bc_arcade_requests
  where user_id=v_user and request_id=p_request_id for update;
  if v_request_action<>p_action then raise exception 'Идентификатор уже использован для другого действия аркады.'; end if;
  if v_cached is not null then return v_cached; end if;

  if p_action='start' then
    v_game:=p_payload->>'game';
    if v_game is null or v_game not in ('range','quiz') then raise exception 'Неизвестный режим аркады.'; end if;
    if v_account.daily_sessions>=10 then raise exception 'Дневной лимит подтверждённых аркадных сессий исчерпан.'; end if;
    update public.bc_arcade_sessions set status='expired',finished_at=clock_timestamp()
    where user_id=v_user and status='active' and started_at<clock_timestamp()-interval '30 minutes';
    if exists(select 1 from public.bc_arcade_sessions s where s.user_id=v_user and s.status='active') then
      raise exception 'Сначала заверши или закрой предыдущую аркадную сессию.';
    end if;
    select count(*) into v_created_today from public.bc_arcade_sessions s where s.user_id=v_user and s.started_at>=current_date;
    if v_created_today>=20 then raise exception 'Слишком много запусков аркады за сегодня.'; end if;
    insert into public.bc_arcade_sessions(user_id,game) values(v_user,v_game) returning * into v_session;
    v_state:=jsonb_build_object('verifiedSessions',v_account.verified_sessions,
      'dailySessions',v_account.daily_sessions);
    v_response:=jsonb_build_object('session_id',v_session.id,'state',v_state);
  elsif p_action='finish' or p_action='abandon' then
    begin v_session_id:=nullif(p_payload->>'session_id','')::uuid;
    exception when others then raise exception 'Некорректный идентификатор аркадной сессии.'; end;
    if v_session_id is null then raise exception 'Не передан идентификатор аркадной сессии.'; end if;
    select * into v_session from public.bc_arcade_sessions s where s.id=v_session_id and s.user_id=v_user for update;
    if not found then raise exception 'Аркадная сессия не найдена.'; end if;

    if p_action='abandon' then
      if v_session.status='active' then
        update public.bc_arcade_sessions set status='abandoned',finished_at=clock_timestamp() where id=v_session.id;
      end if;
      v_response:=jsonb_build_object('confirmed',false,'reason','abandoned','state',jsonb_build_object(
        'verifiedSessions',v_account.verified_sessions,
        'dailySessions',v_account.daily_sessions));
    elsif v_session.status<>'active' then
      v_response:=jsonb_build_object('confirmed',v_session.status='completed','reason',v_session.status,
        'reward_bc',coalesce((select l.amount from public.bc_coin_ledger l where l.user_id=v_user and l.source_key='arcade-session:'||v_session.id::text),0),'state',jsonb_build_object(
        'verifiedSessions',v_account.verified_sessions,
        'dailySessions',v_account.daily_sessions));
    else
      v_elapsed:=greatest(0,floor(extract(epoch from (clock_timestamp()-v_session.started_at)))::integer);
      v_min_elapsed:=case v_session.game when 'range' then 10 else 8 end;
      if v_elapsed<v_min_elapsed then
        update public.bc_arcade_sessions set status='rejected',finished_at=clock_timestamp(),elapsed_seconds=v_elapsed where id=v_session.id;
        v_response:=jsonb_build_object('confirmed',false,'reason','too_short','elapsed_seconds',v_elapsed,'reward_bc',0);
      elsif v_elapsed>1800 then
        update public.bc_arcade_sessions set status='expired',finished_at=clock_timestamp(),elapsed_seconds=v_elapsed where id=v_session.id;
        v_response:=jsonb_build_object('confirmed',false,'reason','expired','elapsed_seconds',v_elapsed,'reward_bc',0);
      else
        update public.bc_arcade_accounts set verified_sessions=verified_sessions+1,
          daily_sessions=daily_sessions+1,updated_at=clock_timestamp()
        where user_id=v_user returning * into v_account;
        update public.bc_arcade_sessions set status='completed',finished_at=clock_timestamp(),elapsed_seconds=v_elapsed
        where id=v_session.id;
        select coalesce(l.amount,0)::integer into v_coin_reward
        from public.bc_coin_ledger l where l.user_id=v_user and l.source_key='arcade-session:'||v_session.id::text;
        v_coin_reward:=coalesce(v_coin_reward,0);
        v_response:=jsonb_build_object('confirmed',true,'reason','completed','elapsed_seconds',v_elapsed,'reward_bc',v_coin_reward);
      end if;
      v_response:=jsonb_set(v_response,'{state}',jsonb_build_object('verifiedSessions',v_account.verified_sessions,
        'dailySessions',v_account.daily_sessions),true);
    end if;
  end if;

  update public.bc_arcade_requests set response=v_response where user_id=v_user and request_id=p_request_id;
  return v_response;
end;
$function$;

CREATE OR REPLACE FUNCTION public.bc_award_duel_rewards(p_room_id uuid, p_host_id uuid, p_guest_id uuid, p_winner_id uuid)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
begin
  if p_room_id is null or p_host_id is null or p_guest_id is null
     or p_host_id = p_guest_id
     or (p_winner_id is not null and p_winner_id not in (p_host_id,p_guest_id)) then
    raise exception 'Invalid duel reward participants';
  end if;
  if not exists (
    select 1 from public.duel_rooms r
    where r.id=p_room_id and r.host_id=p_host_id and r.guest_id=p_guest_id
      and r.status='finished' and r.winner_id is not distinct from p_winner_id
  ) then raise exception 'Duel reward participants do not match the room'; end if;
  perform p.id from public.profiles p where p.id in (p_host_id,p_guest_id) order by p.id for update;
  with participants(user_id) as (values (p_host_id),(p_guest_id)),
  eligible as (
    select x.user_id from participants x
    where not exists (select 1 from public.bc_user_sanctions s
      where s.user_id=x.user_id and s.kind='account_lock' and s.revoked_at is null
        and (s.expires_at is null or s.expires_at>clock_timestamp()))
  )
  insert into public.duel_rewards(room_id,user_id,xp_awarded)
  select p_room_id,e.user_id,0 from eligible e
  on conflict(room_id,user_id) do nothing;
end;
$function$;

CREATE OR REPLACE FUNCTION public.bc_coin_award_tank_duel()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
begin
  perform public.bc_coin_award_verified_game(new.user_id,'tank_duel','duel-room:'||new.room_id::text,5,'Завершение серверной танковой дуэли');
  return new;
end;
$function$;

revoke all on function public.bc_coin_award_tank_duel() from public,anon,authenticated;
drop trigger if exists bc_coin_award_tank_duel on public.duel_rewards;
create trigger bc_coin_award_tank_duel
after insert on public.duel_rewards
for each row execute function public.bc_coin_award_tank_duel();
