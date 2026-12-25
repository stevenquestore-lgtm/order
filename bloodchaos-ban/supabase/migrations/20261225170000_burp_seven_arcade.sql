-- Add BLOOD SPACE (Blastar) as a server-timed arcade mode.
-- Existing wallet, idempotency, 25 BC daily cap, three-game mission and Season 2 activity remain authoritative.
alter table public.bc_arcade_sessions drop constraint if exists bc_arcade_sessions_game_check;
alter table public.bc_arcade_sessions add constraint bc_arcade_sessions_game_check
  check (game = any (array['range'::text,'quiz'::text,'blastar'::text,'brick_blast'::text,'snappy_frog'::text,'burp_seven'::text]));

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
    if v_game is null or v_game not in ('range','quiz','blastar','brick_blast','snappy_frog','burp_seven') then raise exception 'Неизвестный режим аркады.'; end if;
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
      v_min_elapsed:=case v_session.game when 'blastar' then 30 when 'brick_blast' then 30 when 'snappy_frog' then 30 when 'burp_seven' then 30 when 'range' then 10 else 8 end;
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

CREATE OR REPLACE FUNCTION public.bc_coin_award_verified_game(p_user uuid, p_source text, p_source_key text, p_reward integer, p_description text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_account public.bc_coin_accounts%rowtype;
  v_award integer;
begin
  if p_user is null or p_source_key is null or length(p_source_key)<8 then
    raise exception 'Invalid verified game reward identity';
  end if;
  if not (
    (p_source='mini_game' and p_reward in (5,7,10) and p_source_key like 'arcade-session:%')
    or (p_source='steel_arena' and p_reward=5 and p_source_key like 'steel-run:%')
    or (p_source='tank_duel' and p_reward=5 and p_source_key like 'duel-room:%')
  ) then
    raise exception 'Unapproved BCoin game reward';
  end if;

  insert into public.bc_coin_accounts(user_id) values(p_user) on conflict(user_id) do nothing;
  select * into v_account from public.bc_coin_accounts where user_id=p_user for update;
  if v_account.daily_date<>current_date then
    update public.bc_coin_accounts
    set daily_date=current_date,daily_earned=0,daily_claimed=false,daily_mission_claimed=false,updated_at=clock_timestamp()
    where user_id=p_user returning * into v_account;
  end if;

  insert into public.bc_coin_game_events(user_id,source,source_key,reward_requested)
  values(p_user,p_source,p_source_key,p_reward)
  on conflict(user_id,source_key) do nothing;
  if not found then return; end if;

  -- Activity is independent of the BCoin daily payout cap.
  perform public.bc_coin_season_award_verified_activity(p_user,p_source,p_source_key);

  v_award:=least(p_reward,greatest(0,25-v_account.daily_earned));
  if v_award>0 then
    update public.bc_coin_accounts
    set balance=balance+v_award,lifetime_earned=lifetime_earned+v_award,daily_earned=daily_earned+v_award,updated_at=clock_timestamp()
    where user_id=p_user returning balance into v_account.balance;
    insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
    values(p_user,v_award,v_account.balance,'earn',p_source,p_source_key,p_description)
    on conflict(user_id,source_key) do nothing;
  end if;
  update public.bc_coin_game_events set reward_awarded=v_award
  where user_id=p_user and source_key=p_source_key;
end;
$function$;

CREATE OR REPLACE FUNCTION public.bc_coin_award_arcade()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_reward integer;
  v_daily_sessions integer := 0;
  v_account public.bc_coin_accounts%rowtype;
  v_balance bigint;
begin
  if old.status is distinct from new.status and new.status = 'completed' then
    v_reward := case new.game when 'range' then 5 when 'quiz' then 7 when 'blastar' then 10 when 'brick_blast' then 5 when 'snappy_frog' then 5 when 'burp_seven' then 5 else 0 end;

    if v_reward > 0 then
      perform public.bc_coin_award_verified_game(
        new.user_id,
        'mini_game',
        'arcade-session:' || new.id::text,
        v_reward,
        case new.game when 'range' then 'Завершение боевого тира' when 'blastar' then 'Завершение BLOOD SPACE' when 'brick_blast' then 'Завершение BRICK BLAST' when 'snappy_frog' then 'Завершение SNAPPY FROG' when 'burp_seven' then 'Завершение ОТРЫЖКА: 7 УРОВНЕЙ' else 'Завершение тактической викторины' end
      );
    end if;

    select coalesce(a.daily_sessions,0)
    into v_daily_sessions
    from public.bc_arcade_accounts a
    where a.user_id = new.user_id and a.daily_date = current_date;

    insert into public.bc_coin_accounts(user_id)
    values (new.user_id)
    on conflict (user_id) do nothing;

    select * into v_account
    from public.bc_coin_accounts
    where user_id = new.user_id
    for update;

    if v_account.daily_date <> current_date then
      update public.bc_coin_accounts
      set daily_date = current_date,
          daily_earned = 0,
          daily_claimed = false,
          daily_mission_claimed = false,
          updated_at = clock_timestamp()
      where user_id = new.user_id
      returning * into v_account;
    end if;

    if coalesce(v_daily_sessions,0) >= 3 and not v_account.daily_mission_claimed then
      update public.bc_coin_accounts
      set balance = balance + 15,
          lifetime_earned = lifetime_earned + 15,
          daily_mission_claimed = true,
          updated_at = clock_timestamp()
      where user_id = new.user_id
      returning balance into v_balance;

      insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
      values (new.user_id,15,v_balance,'earn','daily_mission','mission:three-games:' || current_date::text,
              'Ежедневное задание: 3 мини-игры')
      on conflict (user_id,source_key) do nothing;
    end if;
  end if;
  return new;
end;
$function$;
