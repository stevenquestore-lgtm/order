-- BLOODCHAOS Arcade and Steel Arena server-owned progression.
-- Client scores are display-only; rewards are fixed by server-verified session duration.

create table if not exists public.bc_arcade_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  xp bigint not null default 0 check (xp between 0 and 9000000000000000),
  played bigint not null default 0 check (played >= 0),
  daily_date date not null default current_date,
  sessions_today integer not null default 0 check (sessions_today between 0 and 20),
  daily_xp integer not null default 0 check (daily_xp between 0 and 500),
  daily_bonus_claimed boolean not null default false,
  challenge_claimed boolean not null default false,
  quiz_today integer not null default 0 check (quiz_today between 0 and 20),
  range_today integer not null default 0 check (range_today between 0 and 20),
  steel_today integer not null default 0 check (steel_today between 0 and 20),
  garage_credits bigint not null default 0 check (garage_credits between 0 and 9000000000000000),
  unlocked_tanks jsonb not null default '{"medium":true}'::jsonb,
  selected_tank text not null default 'medium' check (selected_tank in ('medium','scout','heavy')),
  unlocked_paints jsonb not null default '{"olive":true}'::jsonb,
  selected_paint text not null default 'olive' check (selected_paint in ('olive','desert','arctic','digital','overlord','wraith','abyss','toxin')),
  last_action_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.bc_arcade_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  activity text not null check (activity in ('range','quiz','steel')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  reward_xp integer,
  reward_credits integer,
  created_at timestamptz not null default now(),
  check (finished_at is null or finished_at>=started_at)
);
create index if not exists bc_arcade_sessions_user_started_idx
  on public.bc_arcade_sessions(user_id,started_at desc);

create table if not exists public.bc_arcade_requests (
  request_id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  action text not null,
  response jsonb,
  created_at timestamptz not null default now()
);
create index if not exists bc_arcade_requests_user_created_idx
  on public.bc_arcade_requests(user_id,created_at desc);

alter table public.bc_arcade_accounts enable row level security;
alter table public.bc_arcade_sessions enable row level security;
alter table public.bc_arcade_requests enable row level security;
revoke all on public.bc_arcade_accounts,public.bc_arcade_sessions,public.bc_arcade_requests from public,anon,authenticated;

create or replace function public.bc_arcade_public_state(p_user_id uuid)
returns jsonb
language sql stable security definer
set search_path = ''
as $function$
  select jsonb_build_object(
    'xp',a.xp,
    'played',a.played,
    'updatedAt',a.updated_at,
    'dailyBonusClaimed',a.daily_bonus_claimed,
    'challengeClaimed',a.challenge_claimed,
    'challengeProgress',jsonb_build_object(
      'games',a.sessions_today,
      'xp',a.daily_xp,
      'quiz',a.quiz_today,
      'range',a.range_today,
      'best',a.steel_today
    ),
    'garage',jsonb_build_object(
      'credits',a.garage_credits,
      'unlocked',a.unlocked_tanks,
      'selected',a.selected_tank,
      'unlockedPaints',a.unlocked_paints,
      'paint',a.selected_paint
    )
  )
  from public.bc_arcade_accounts a
  where a.user_id=p_user_id;
$function$;
revoke all on function public.bc_arcade_public_state(uuid) from public,anon,authenticated;

create or replace function public.bc_arcade_action(p_action text,p_payload jsonb,p_request_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_uid uuid:=(select auth.uid());
  v_payload jsonb:=coalesce(p_payload,'{}'::jsonb);
  v_req public.bc_arcade_requests%rowtype;
  v_account public.bc_arcade_accounts%rowtype;
  v_session public.bc_arcade_sessions%rowtype;
  v_state jsonb;
  v_activity text;
  v_session_id uuid;
  v_elapsed numeric;
  v_min_seconds integer;
  v_base_xp integer:=0;
  v_bonus_xp integer:=0;
  v_challenge_xp integer:=0;
  v_reward_xp integer:=0;
  v_reward_credits integer:=0;
  v_sessions integer;
  v_daily_xp integer;
  v_quiz integer;
  v_range integer;
  v_steel integer;
  v_daily_bonus_claimed boolean;
  v_challenge_claimed boolean;
  v_challenges text[];
  v_challenge text;
  v_day_number integer;
  v_goal integer;
  v_progress integer;
  v_all_done boolean:=true;
  v_tank text;
  v_paint text;
  v_cost integer;
begin
  if v_uid is null then raise exception 'Нужно войти в аккаунт.' using errcode='28000'; end if;
  if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  if coalesce(p_action,'') not in ('load','start','finish','tank_unlock','paint_unlock','tank_select','paint_select') then
    raise exception 'Неизвестное действие Arcade.';
  end if;
  if p_request_id is null then raise exception 'Request ID is required.'; end if;
  if jsonb_typeof(v_payload)<>'object' then raise exception 'Invalid request payload.'; end if;

  select * into v_req from public.bc_arcade_requests r where r.request_id=p_request_id for update;
  if found then
    if v_req.user_id<>v_uid or v_req.action<>p_action then raise exception 'Request ID reuse rejected.' using errcode='42501'; end if;
    if v_req.response is null then raise exception 'Request is already processing.'; end if;
    return v_req.response;
  end if;
  insert into public.bc_arcade_requests(request_id,user_id,action,response)
    values(p_request_id,v_uid,p_action,null);

  insert into public.bc_arcade_accounts(user_id) values(v_uid) on conflict(user_id) do nothing;
  select * into v_account from public.bc_arcade_accounts a where a.user_id=v_uid for update;

  if v_account.daily_date<>current_date then
    update public.bc_arcade_accounts set
      daily_date=current_date,sessions_today=0,daily_xp=0,
      daily_bonus_claimed=false,challenge_claimed=false,
      quiz_today=0,range_today=0,steel_today=0,updated_at=now()
    where user_id=v_uid returning * into v_account;
  end if;

  if p_action='load' then
    v_state:=public.bc_arcade_public_state(v_uid);
    update public.bc_arcade_requests set response=jsonb_build_object('state',v_state) where request_id=p_request_id;
    return jsonb_build_object('state',v_state);
  end if;

  if p_action='start' then
    v_activity:=v_payload->>'activity';
    if coalesce(v_activity,'') not in ('range','quiz','steel') then raise exception 'Неизвестный тип игровой сессии.'; end if;
    if v_account.sessions_today>=20 then raise exception 'Дневной лимит игровых сессий достигнут.'; end if;
    if v_account.last_action_at is not null and clock_timestamp()-v_account.last_action_at<interval '1 second' then
      raise exception 'Подожди перед запуском следующей сессии.' using errcode='P0001';
    end if;
    delete from public.bc_arcade_sessions s where s.user_id=v_uid and s.finished_at is null and s.started_at<clock_timestamp()-interval '2 hours';
    select * into v_session from public.bc_arcade_sessions s
      where s.user_id=v_uid and s.activity=v_activity and s.finished_at is null
        and s.started_at>clock_timestamp()-interval '2 hours'
      order by s.started_at desc limit 1 for update;
    if v_session.id is null then
      insert into public.bc_arcade_sessions(user_id,activity,started_at)
        values(v_uid,v_activity,clock_timestamp()) returning * into v_session;
    end if;
    update public.bc_arcade_accounts set last_action_at=clock_timestamp(),updated_at=now() where user_id=v_uid;
    v_state:=public.bc_arcade_public_state(v_uid);
    v_req.response:=jsonb_build_object('sessionId',v_session.id,'state',v_state);
    update public.bc_arcade_requests set response=v_req.response where request_id=p_request_id;
    return v_req.response;
  end if;

  if p_action='finish' then
    begin v_session_id:=(v_payload->>'sessionId')::uuid;
    exception when others then raise exception 'Invalid arcade session.'; end;
    select * into v_session from public.bc_arcade_sessions s
      where s.id=v_session_id and s.user_id=v_uid for update;
    if v_session.id is null or v_session.finished_at is not null then
      raise exception 'Игровая сессия уже завершена или не найдена.';
    end if;
    v_elapsed:=extract(epoch from (clock_timestamp()-v_session.started_at));
    v_min_seconds:=case v_session.activity when 'range' then 25 when 'quiz' then 8 else 90 end;
    if v_elapsed<v_min_seconds then raise exception 'Сессия слишком короткая для награды.' using errcode='P0001'; end if;
    if v_elapsed>7200 then raise exception 'Время игровой сессии истекло.'; end if;
    if v_account.sessions_today>=20 then raise exception 'Дневной лимит игровых сессий достигнут.'; end if;

    v_base_xp:=case v_session.activity when 'range' then 10 when 'quiz' then 15 else 20 end;
    v_bonus_xp:=case when not v_account.daily_bonus_claimed then 25 else 0 end;
    v_sessions:=v_account.sessions_today+1;
    v_daily_xp:=v_account.daily_xp+v_base_xp+v_bonus_xp;
    v_quiz:=v_account.quiz_today+case when v_session.activity='quiz' then 1 else 0 end;
    v_range:=v_account.range_today+case when v_session.activity='range' then 1 else 0 end;
    v_steel:=v_account.steel_today+case when v_session.activity='steel' then 1 else 0 end;

    v_day_number:=extract(day from current_date)::integer;
    select array_agg(x.id order by ((ascii(substr(x.id,1,1))*v_day_number)%17),x.ordinal)
      into v_challenges
      from (values ('games',1),('xp',2),('quiz',3),('range',4),('best',5)) as x(id,ordinal);
    v_challenges:=v_challenges[1:3];
    foreach v_challenge in array v_challenges loop
      v_progress:=case v_challenge
        when 'games' then v_sessions
        when 'xp' then v_daily_xp
        when 'quiz' then v_quiz
        when 'range' then v_range
        when 'best' then v_steel
        else 0 end;
      v_goal:=case v_challenge when 'games' then 3 when 'xp' then 100 else 1 end;
      if v_progress<v_goal then v_all_done:=false; end if;
    end loop;
    v_challenge_claimed:=v_account.challenge_claimed;
    if v_all_done and not v_challenge_claimed then
      v_challenge_xp:=40;
      v_challenge_claimed:=true;
      v_daily_xp:=v_daily_xp+v_challenge_xp;
    end if;

    if v_session.activity='steel' and v_steel<=12 then v_reward_credits:=25; end if;
    v_reward_xp:=v_base_xp+v_bonus_xp+v_challenge_xp;

    update public.bc_arcade_accounts set
      xp=least(9000000000000000::bigint,xp+v_reward_xp),
      played=played+1,
      daily_date=current_date,
      sessions_today=v_sessions,daily_xp=least(500,v_daily_xp),
      daily_bonus_claimed=true,challenge_claimed=v_challenge_claimed,
      quiz_today=v_quiz,range_today=v_range,steel_today=v_steel,
      garage_credits=least(9000000000000000::bigint,garage_credits+v_reward_credits),
      last_action_at=clock_timestamp(),updated_at=now()
    where user_id=v_uid;
    update public.bc_arcade_sessions set finished_at=clock_timestamp(),
      reward_xp=v_reward_xp,reward_credits=v_reward_credits where id=v_session_id;
    v_state:=public.bc_arcade_public_state(v_uid);
    v_req.response:=jsonb_build_object('rewardXp',v_reward_xp,'rewardCredits',v_reward_credits,'state',v_state);
    update public.bc_arcade_requests set response=v_req.response where request_id=p_request_id;
    return v_req.response;
  end if;

  if p_action in ('tank_unlock','tank_select') then
    v_tank:=v_payload->>'tank';
    if coalesce(v_tank,'') not in ('medium','scout','heavy') then raise exception 'Unknown tank class.'; end if;
    if p_action='tank_unlock' then
      v_cost:=case v_tank when 'scout' then 350 when 'heavy' then 700 else 0 end;
      if coalesce((v_account.unlocked_tanks->>v_tank)::boolean,false) then
        v_state:=public.bc_arcade_public_state(v_uid);
      else
        if v_account.garage_credits<v_cost then raise exception 'Недостаточно жетонов гаража.'; end if;
        update public.bc_arcade_accounts set garage_credits=garage_credits-v_cost,
          unlocked_tanks=jsonb_set(unlocked_tanks,array[v_tank],'true'::jsonb,true),
          selected_tank=v_tank,updated_at=now()
        where user_id=v_uid;
        v_state:=public.bc_arcade_public_state(v_uid);
      end if;
    else
      if not coalesce((v_account.unlocked_tanks->>v_tank)::boolean,false) then raise exception 'Танк ещё не открыт.'; end if;
      update public.bc_arcade_accounts set selected_tank=v_tank,updated_at=now() where user_id=v_uid;
      v_state:=public.bc_arcade_public_state(v_uid);
    end if;
  elsif p_action in ('paint_unlock','paint_select') then
    v_paint:=v_payload->>'paint';
    if coalesce(v_paint,'') not in ('olive','desert','arctic','digital','overlord','wraith','abyss','toxin') then raise exception 'Unknown paint.'; end if;
    if p_action='paint_unlock' then
      v_cost:=case v_paint when 'desert' then 250 when 'arctic' then 250 when 'digital' then 500 when 'overlord' then 650 when 'wraith' then 700 when 'abyss' then 800 when 'toxin' then 650 else 0 end;
      if coalesce((v_account.unlocked_paints->>v_paint)::boolean,false) then
        v_state:=public.bc_arcade_public_state(v_uid);
      else
        if v_account.garage_credits<v_cost then raise exception 'Недостаточно жетонов гаража.'; end if;
        update public.bc_arcade_accounts set garage_credits=garage_credits-v_cost,
          unlocked_paints=jsonb_set(unlocked_paints,array[v_paint],'true'::jsonb,true),
          selected_paint=v_paint,updated_at=now()
        where user_id=v_uid;
        v_state:=public.bc_arcade_public_state(v_uid);
      end if;
    else
      if not coalesce((v_account.unlocked_paints->>v_paint)::boolean,false) then raise exception 'Окраска ещё не открыта.'; end if;
      update public.bc_arcade_accounts set selected_paint=v_paint,updated_at=now() where user_id=v_uid;
      v_state:=public.bc_arcade_public_state(v_uid);
    end if;
  end if;

  update public.bc_arcade_accounts set last_action_at=clock_timestamp() where user_id=v_uid;
  v_req.response:=jsonb_build_object('state',v_state);
  update public.bc_arcade_requests set response=v_req.response where request_id=p_request_id;
  return v_req.response;
end;
$function$;

revoke all on function public.bc_arcade_action(text,jsonb,uuid) from public,anon;
grant execute on function public.bc_arcade_action(text,jsonb,uuid) to authenticated;
