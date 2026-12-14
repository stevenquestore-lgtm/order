-- Server-owned arcade stats, daily challenges and Last Blood season pass.
create table if not exists public.bc_progression_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  arcade_xp bigint not null default 0 check (arcade_xp >= 0),
  arcade_best integer not null default 0 check (arcade_best >= 0),
  arcade_played bigint not null default 0 check (arcade_played >= 0),
  arcade_daily_date date,
  arcade_daily_xp bigint not null default 0 check (arcade_daily_xp >= 0),
  arcade_daily_bonus_date date,
  challenge_date date,
  challenge_ids text[] not null default '{}',
  challenge_progress jsonb not null default '{}'::jsonb,
  challenge_claimed boolean not null default false,
  pass_xp bigint not null default 0 check (pass_xp >= 0),
  pass_last_visit date,
  pass_visits bigint not null default 0 check (pass_visits >= 0),
  pass_daily_date date,
  pass_daily jsonb not null default '{}'::jsonb,
  pass_unlocked jsonb not null default '[]'::jsonb check (jsonb_typeof(pass_unlocked)='array'),
  updated_at timestamptz not null default now()
);
alter table public.bc_progression_accounts enable row level security;
revoke all on public.bc_progression_accounts from public,anon,authenticated;

create table if not exists public.bc_arcade_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  game text not null check (game in ('range','quiz')),
  status text not null default 'active' check (status in ('active','finished','abandoned')),
  question_order integer[] not null default '{}',
  option_orders jsonb not null default '[]'::jsonb,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  elapsed_seconds integer not null default 0 check (elapsed_seconds >= 0),
  claimed_score integer not null default 0 check (claimed_score >= 0),
  validated_score integer not null default 0 check (validated_score >= 0),
  claimed_hits integer not null default 0 check (claimed_hits >= 0),
  validated_hits integer not null default 0 check (validated_hits >= 0),
  claimed_misses integer not null default 0 check (claimed_misses >= 0),
  correct_answers integer not null default 0 check (correct_answers >= 0),
  xp_awarded bigint not null default 0 check (xp_awarded >= 0),
  daily_bonus bigint not null default 0 check (daily_bonus >= 0),
  challenge_bonus bigint not null default 0 check (challenge_bonus >= 0)
);
create unique index if not exists bc_arcade_one_active_run_idx on public.bc_arcade_runs(user_id) where status='active';
create index if not exists bc_arcade_runs_user_created_idx on public.bc_arcade_runs(user_id,started_at desc);
alter table public.bc_arcade_runs enable row level security;
revoke all on public.bc_arcade_runs from public,anon,authenticated;

create table if not exists public.bc_arcade_requests (
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  action text not null,
  response jsonb,
  created_at timestamptz not null default now(),
  primary key(user_id,request_id)
);
alter table public.bc_arcade_requests enable row level security;
revoke all on public.bc_arcade_requests from public,anon,authenticated;

create table if not exists public.bc_arcade_rewards (
  run_id uuid primary key references public.bc_arcade_runs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  game text not null,
  score integer not null default 0,
  xp bigint not null default 0,
  daily_bonus bigint not null default 0,
  challenge_bonus bigint not null default 0,
  created_at timestamptz not null default now()
);
alter table public.bc_arcade_rewards enable row level security;
revoke all on public.bc_arcade_rewards from public,anon,authenticated;

create or replace function public.bc_progression_prepare(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $prep$
declare
  v_account public.bc_progression_accounts%rowtype;
  v_ids text[];
begin
  if p_user_id is null then raise exception 'Не указан аккаунт прогресса.'; end if;
  insert into public.bc_progression_accounts(user_id) values(p_user_id)
  on conflict(user_id) do nothing;
  select * into v_account from public.bc_progression_accounts where user_id=p_user_id for update;

  if v_account.challenge_date is distinct from current_date then
    select array_agg(x.id order by mod(ascii(substr(x.id,1,1))*extract(day from current_date)::integer,17),x.ord)
    into v_ids
    from unnest(array['games','xp','quiz','range','best']::text[]) with ordinality as x(id,ord);
    update public.bc_progression_accounts
    set challenge_date=current_date,challenge_ids=coalesce(v_ids,'{}'::text[]),
        challenge_progress='{}'::jsonb,challenge_claimed=false
    where user_id=p_user_id;
  end if;
  if v_account.pass_daily_date is distinct from current_date then
    update public.bc_progression_accounts set pass_daily_date=current_date,pass_daily='{}'::jsonb where user_id=p_user_id;
  end if;
  if v_account.arcade_daily_date is distinct from current_date then
    update public.bc_progression_accounts set arcade_daily_date=current_date,arcade_daily_xp=0 where user_id=p_user_id;
  end if;
end;
$prep$;
revoke all on function public.bc_progression_prepare(uuid) from public,anon,authenticated;

create or replace function public.bc_pass_unlock_rewards(p_user_id uuid,p_pass_xp bigint,p_unlocked jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $unlock$
declare
  v_unlocked jsonb:=coalesce(p_unlocked,'[]'::jsonb);
  v_reward record;
begin
  for v_reward in
    select * from (values
      ('frost_recruit',100,0),('tokens_100',200,100),('winter_recruit',300,0),
      ('tokens_150',400,150),('winter_elite_frame',500,0),('blood_santa',600,0),
      ('tokens_200',700,200),('crimson_snow',800,0),('night_raider',900,0),
      ('last_blood_badge',1000,0),('tokens_250',1100,250),('red_command_frame',1200,0),
      ('frostbite',1300,0),('tokens_300',1400,300),('winter_veteran',1500,0),
      ('blood_emperor',1600,0),('tokens_400',1700,400),('black_label_bg',1800,0),
      ('gold_reaper',1900,0),('last_blood_2026',2000,0)
    ) as r(reward_id text,required_xp integer,token_bonus integer)
    order by required_xp
  loop
    if p_pass_xp>=v_reward.required_xp and not (v_unlocked ? v_reward.reward_id) then
      v_unlocked:=v_unlocked||to_jsonb(v_reward.reward_id);
      if v_reward.token_bonus>0 then
        insert into public.bc_casino_accounts(user_id) values(p_user_id) on conflict(user_id) do nothing;
        update public.bc_casino_accounts
        set balance=least(9000000000000000::bigint,balance+v_reward.token_bonus)
        where user_id=p_user_id;
      end if;
    end if;
  end loop;
  return v_unlocked;
end;
$unlock$;
revoke all on function public.bc_pass_unlock_rewards(uuid,bigint,jsonb) from public,anon,authenticated;

create or replace function public.bc_progression_state(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $state$
declare
  v public.bc_progression_accounts%rowtype;
begin
  select * into v from public.bc_progression_accounts where user_id=p_user_id;
  if not found then return '{}'::jsonb; end if;
  return jsonb_build_object(
    'day',to_char(current_date,'YYYY-MM-DD'),
    'arcade',jsonb_build_object('xp',v.arcade_xp,'best',v.arcade_best,'played',v.arcade_played),
    'daily',jsonb_build_object('bonus_claimed',coalesce(v.arcade_daily_bonus_date=current_date,false)),
    'challenges',jsonb_build_object('ids',to_jsonb(v.challenge_ids),'progress',v.challenge_progress,'claimed',v.challenge_claimed),
    'pass',jsonb_build_object(
      'xp',v.pass_xp,'lastVisit',case when v.pass_last_visit is null then '' else to_char(v.pass_last_visit,'YYYY-MM-DD') end,
      'visits',v.pass_visits,'day',to_char(current_date,'YYYY-MM-DD'),
      'daily',v.pass_daily,'unlocked',v.pass_unlocked
    )
  );
end;
$state$;
revoke all on function public.bc_progression_state(uuid) from public,anon,authenticated;

create or replace function public.bc_pass_record_action(p_user_id uuid,p_source text,p_amount integer default 1)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $pass$
declare
  v_account public.bc_progression_accounts%rowtype;
  v_cap integer;
  v_xp integer;
  v_count integer;
  v_add integer;
  v_daily jsonb;
  v_pass_xp bigint;
  v_unlocked jsonb;
begin
  if p_source is null or p_source not in ('slot','wheel','case','blackjack','arcade') then raise exception 'Неизвестное действие сезонного пропуска.'; end if;
  perform public.bc_progression_prepare(p_user_id);
  select * into v_account from public.bc_progression_accounts where user_id=p_user_id for update;
  v_cap:=case p_source when 'slot' then 5 when 'wheel' then 5 when 'case' then 2 when 'blackjack' then 3 else 3 end;
  v_xp:=case p_source when 'slot' then 4 when 'wheel' then 5 when 'case' then 8 when 'blackjack' then 5 else 5 end;
  v_count:=greatest(0,coalesce((v_account.pass_daily->>p_source)::integer,0));
  v_add:=greatest(0,least(greatest(0,coalesce(p_amount,1)),v_cap-v_count));
  v_daily:=jsonb_set(v_account.pass_daily,array[p_source],to_jsonb(v_count+v_add),true);
  v_pass_xp:=v_account.pass_xp+(v_add::bigint*v_xp::bigint);
  v_unlocked:=public.bc_pass_unlock_rewards(p_user_id,v_pass_xp,v_account.pass_unlocked);
  update public.bc_progression_accounts
  set pass_daily=v_daily,pass_xp=v_pass_xp,pass_unlocked=v_unlocked,updated_at=now()
  where user_id=p_user_id;
  return public.bc_progression_state(p_user_id);
end;
$pass$;
revoke all on function public.bc_pass_record_action(uuid,text,integer) from public,anon,authenticated;

create or replace function public.bc_pass_daily_visit(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $visit$
declare
  v_account public.bc_progression_accounts%rowtype;
  v_pass_xp bigint;
  v_unlocked jsonb;
begin
  perform public.bc_progression_prepare(p_user_id);
  select * into v_account from public.bc_progression_accounts where user_id=p_user_id for update;
  if v_account.pass_last_visit is distinct from current_date then
    v_pass_xp:=v_account.pass_xp+35;
    v_unlocked:=public.bc_pass_unlock_rewards(p_user_id,v_pass_xp,v_account.pass_unlocked);
    update public.bc_progression_accounts
    set pass_xp=v_pass_xp,pass_last_visit=current_date,pass_visits=pass_visits+1,
        pass_unlocked=v_unlocked,updated_at=now()
    where user_id=p_user_id;
  end if;
  return public.bc_progression_state(p_user_id);
end;
$visit$;
revoke all on function public.bc_pass_daily_visit(uuid) from public,anon,authenticated;

create or replace function public.bc_progression_record_arcade(p_user_id uuid,p_game text,p_score integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $record$
declare
  v_account public.bc_progression_accounts%rowtype;
  v_score integer;
  v_score_award bigint;
  v_daily_bonus bigint:=0;
  v_daily_bonus_award bigint:=0;
  v_challenge_bonus bigint:=0;
  v_challenge_award bigint:=0;
  v_total_award bigint:=0;
  v_daily_remaining bigint;
  v_profile_xp bigint;
  v_profile_remaining bigint;
  v_progress jsonb;
  v_current integer;
  v_all_done boolean;
  v_challenge_ids text[];
  v_state jsonb;
begin
  if p_game is null or p_game not in ('range','quiz','steel') then raise exception 'Неизвестная аркадная операция.'; end if;
  perform public.bc_progression_prepare(p_user_id);
  select * into v_account from public.bc_progression_accounts where user_id=p_user_id for update;
  v_score:=greatest(0,least(coalesce(p_score,0),case p_game when 'range' then 3000 when 'quiz' then 100 else 1000 end));
  v_daily_remaining:=greatest(0,5000-v_account.arcade_daily_xp);
  select xp::bigint into v_profile_xp from public.profiles where id=p_user_id for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  v_profile_remaining:=greatest(0,2147483647-v_profile_xp);
  v_score_award:=least(v_score,v_daily_remaining,v_profile_remaining);
  v_daily_remaining:=v_daily_remaining-v_score_award;
  v_profile_remaining:=v_profile_remaining-v_score_award;
  if v_account.arcade_daily_bonus_date is distinct from current_date then
    v_daily_bonus:=25;
    v_daily_bonus_award:=least(v_daily_bonus,v_daily_remaining,v_profile_remaining);
  end if;
  v_progress:=v_account.challenge_progress;
  v_challenge_ids:=v_account.challenge_ids;
  if 'games'=any(v_challenge_ids) then
    v_current:=greatest(0,coalesce((v_progress->>'games')::integer,0));
    v_progress:=jsonb_set(v_progress,'{games}',to_jsonb(least(3,v_current+1)),true);
  end if;
  if 'xp'=any(v_challenge_ids) then
    v_current:=greatest(0,coalesce((v_progress->>'xp')::integer,0));
    v_progress:=jsonb_set(v_progress,'{xp}',to_jsonb(least(100,v_current+(v_score_award+v_daily_bonus_award)::integer)),true);
  end if;
  if p_game='quiz' and 'quiz'=any(v_challenge_ids) then
    v_current:=greatest(0,coalesce((v_progress->>'quiz')::integer,0));
    v_progress:=jsonb_set(v_progress,'{quiz}',to_jsonb(least(1,v_current+1)),true);
  end if;
  if p_game='range' then
    if 'range'=any(v_challenge_ids) then
      v_current:=greatest(0,coalesce((v_progress->>'range')::integer,0));
      v_progress:=jsonb_set(v_progress,'{range}',to_jsonb(greatest(v_current,v_score)),true);
    end if;
    if 'best'=any(v_challenge_ids) then
      v_current:=greatest(0,coalesce((v_progress->>'best')::integer,0));
      v_progress:=jsonb_set(v_progress,'{best}',to_jsonb(greatest(v_current,v_score)),true);
    end if;
  end if;
  select coalesce(bool_and(
    case challenge_id when 'games' then coalesce((v_progress->>'games')::integer,0)>=3
                      when 'xp' then coalesce((v_progress->>'xp')::integer,0)>=100
                      when 'quiz' then coalesce((v_progress->>'quiz')::integer,0)>=1
                      when 'range' then coalesce((v_progress->>'range')::integer,0)>=100
                      when 'best' then coalesce((v_progress->>'best')::integer,0)>=150
                      else false end
  ),false) into v_all_done
  from unnest(v_challenge_ids) as t(challenge_id);
  if v_all_done and not v_account.challenge_claimed then v_challenge_bonus:=40; end if;
  v_challenge_award:=least(v_challenge_bonus,greatest(0,v_daily_remaining-v_daily_bonus_award),greatest(0,v_profile_remaining-v_daily_bonus_award));
  v_total_award:=v_score_award+v_daily_bonus_award+v_challenge_award;

  update public.profiles set xp=(v_profile_xp+v_total_award)::integer where id=p_user_id;
  update public.bc_progression_accounts
  set arcade_xp=arcade_xp+v_total_award,
      arcade_best=case when p_game='range' then greatest(arcade_best,v_score) else arcade_best end,
      arcade_played=arcade_played+1,
      arcade_daily_date=current_date,
      arcade_daily_xp=arcade_daily_xp+v_total_award,
      arcade_daily_bonus_date=case when v_account.arcade_daily_bonus_date is distinct from current_date then current_date else arcade_daily_bonus_date end,
      challenge_progress=v_progress,
      challenge_claimed=case when v_all_done and not v_account.challenge_claimed then true else challenge_claimed end,
      updated_at=now()
  where user_id=p_user_id;

  perform public.bc_pass_record_action(p_user_id,'arcade',1);
  v_state:=public.bc_progression_state(p_user_id);
  return jsonb_build_object(
    'state',v_state,'score',v_score,'xp_awarded',v_total_award,
    'daily_bonus',v_daily_bonus_award,'challenge_bonus',v_challenge_award,
    'best',case when p_game='range' then greatest(v_account.arcade_best,v_score) else v_account.arcade_best end
  );
end;
$record$;
revoke all on function public.bc_progression_record_arcade(uuid,text,integer) from public,anon,authenticated;

create or replace function public.bc_progression_action(p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $progress$
declare
  v_user uuid:=auth.uid();
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.'; end if;
  perform public.bc_assert_account_active();
  if p_action='load' then
    perform public.bc_social_rate_limit('progression_load',30,10);
    perform public.bc_progression_prepare(v_user);
    return jsonb_build_object('state',public.bc_progression_state(v_user));
  elsif p_action='daily_visit' then
    perform public.bc_social_rate_limit('progression_visit',2,86400);
    return jsonb_build_object('state',public.bc_pass_daily_visit(v_user));
  else
    raise exception 'Неизвестное действие прогресса.';
  end if;
end;
$progress$;
revoke all on function public.bc_progression_action(text,jsonb) from public,anon;
grant execute on function public.bc_progression_action(text,jsonb) to authenticated;

create or replace function public.bc_arcade_action(p_action text,p_payload jsonb default '{}'::jsonb,p_request_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $arcade$
declare
  v_user uuid:=auth.uid();
  v_request_action text;
  v_cached jsonb;
  v_response jsonb;
  v_run public.bc_arcade_runs%rowtype;
  v_run_id uuid;
  v_order integer[];
  v_option_orders jsonb;
  v_perm integer[];
  v_correct_position integer;
  v_elapsed integer;
  v_max_targets integer;
  v_claimed_score integer;
  v_claimed_hits integer;
  v_claimed_misses integer;
  v_valid_hits integer;
  v_score integer;
  v_answers jsonb;
  v_answer integer;
  v_correct integer:=0;
  v_i integer;
  v_progression jsonb;
  v_state jsonb;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.'; end if;
  perform public.bc_assert_account_active();
  if p_action is null or p_action not in ('start_range','finish_range','start_quiz','finish_quiz','abandon') then
    raise exception 'Неизвестное действие аркады.';
  end if;
  if p_request_id is null then raise exception 'Не передан идентификатор запроса.'; end if;

  perform public.bc_progression_prepare(v_user);
  insert into public.bc_arcade_requests(user_id,request_id,action)
  values(v_user,p_request_id,p_action) on conflict(user_id,request_id) do nothing;
  select action,response into v_request_action,v_cached
  from public.bc_arcade_requests where user_id=v_user and request_id=p_request_id for update;
  if v_request_action<>p_action then raise exception 'Идентификатор уже использован для другого действия.'; end if;
  if v_cached is not null then return v_cached; end if;

  if p_action='start_range' or p_action='start_quiz' then
    perform public.bc_social_rate_limit('arcade_start',12,3600);
    update public.bc_arcade_runs set status='abandoned',finished_at=now()
    where user_id=v_user and status='active';
    if p_action='start_quiz' then
      select array_agg(q.id order by q.rnd) into v_order
      from (select generate_series(0,9) as id,extensions.gen_random_bytes(4) as rnd order by rnd limit 5) q;
      v_option_orders:='[]'::jsonb;
      for v_i in 1..5 loop
        select array_agg(q.id order by q.rnd) into v_perm
        from (select generate_series(0,2) as id,extensions.gen_random_bytes(4) as rnd order by rnd) q;
        v_option_orders:=v_option_orders||to_jsonb(v_perm);
      end loop;
    else
      v_order:='{}'::integer[];
      v_option_orders:='[]'::jsonb;
    end if;
    insert into public.bc_arcade_runs(user_id,game,question_order,option_orders)
    values(v_user,case when p_action='start_range' then 'range' else 'quiz' end,coalesce(v_order,'{}'::integer[]),v_option_orders)
    returning id into v_run_id;
    v_response:=jsonb_build_object('run_id',v_run_id,'question_order',to_jsonb(coalesce(v_order,'{}'::integer[])),'option_orders',v_option_orders);

  elsif p_action='abandon' then
    perform public.bc_social_rate_limit('arcade_abandon',20,3600);
    v_run_id:=nullif(p_payload->>'run_id','')::uuid;
    update public.bc_arcade_runs set status='abandoned',finished_at=now()
    where id=v_run_id and user_id=v_user and status='active';
    v_response:=jsonb_build_object('abandoned',found);

  elsif p_action='finish_range' then
    v_run_id:=nullif(p_payload->>'run_id','')::uuid;
    select * into v_run from public.bc_arcade_runs where id=v_run_id and user_id=v_user for update;
    if not found or v_run.status<>'active' or v_run.game<>'range' then raise exception 'Сессия полигона не найдена или уже закрыта.'; end if;
    v_elapsed:=greatest(0,floor(extract(epoch from (clock_timestamp()-v_run.started_at)))::integer);
    if v_elapsed>180 or v_elapsed<28 then
      update public.bc_arcade_runs set status='abandoned',finished_at=now(),elapsed_seconds=v_elapsed where id=v_run_id;
      v_response:=jsonb_build_object('state',public.bc_progression_state(v_user),'score',0,'xp_awarded',0,'abandoned',true);
    else
      v_claimed_score:=greatest(0,least(10000,coalesce(nullif(p_payload->>'score','')::integer,0)));
      v_claimed_hits:=greatest(0,least(1000,coalesce(nullif(p_payload->>'hits','')::integer,0)));
      v_claimed_misses:=greatest(0,least(1000,coalesce(nullif(p_payload->>'misses','')::integer,0)));
      v_max_targets:=least(57,greatest(0,floor(v_elapsed/0.54)::integer+2));
      v_valid_hits:=least(v_claimed_hits,v_max_targets);
      v_score:=case when v_elapsed<28 then 0 else least(v_claimed_score,v_valid_hits*52,v_max_targets*52,3000) end;
      v_progression:=public.bc_progression_record_arcade(v_user,'range',v_score);
      update public.bc_arcade_runs
      set status='finished',finished_at=now(),elapsed_seconds=v_elapsed,
          claimed_score=v_claimed_score,validated_score=v_score,
          claimed_hits=v_claimed_hits,validated_hits=v_valid_hits,
          claimed_misses=v_claimed_misses,
          xp_awarded=coalesce((v_progression->>'xp_awarded')::bigint,0),
          daily_bonus=coalesce((v_progression->>'daily_bonus')::bigint,0),
          challenge_bonus=coalesce((v_progression->>'challenge_bonus')::bigint,0)
      where id=v_run_id;
      insert into public.bc_arcade_rewards(run_id,user_id,game,score,xp,daily_bonus,challenge_bonus)
      values(v_run_id,v_user,'range',v_score,
        coalesce((v_progression->>'xp_awarded')::bigint,0),
        coalesce((v_progression->>'daily_bonus')::bigint,0),
        coalesce((v_progression->>'challenge_bonus')::bigint,0));
      v_response:=jsonb_build_object('state',v_progression->'state','score',v_score,
        'xp_awarded',v_progression->'xp_awarded','daily_bonus',v_progression->'daily_bonus',
        'challenge_bonus',v_progression->'challenge_bonus','best',v_progression->'best');
    end if;

  elsif p_action='finish_quiz' then
    v_run_id:=nullif(p_payload->>'run_id','')::uuid;
    select * into v_run from public.bc_arcade_runs where id=v_run_id and user_id=v_user for update;
    if not found or v_run.status<>'active' or v_run.game<>'quiz' then raise exception 'Сессия викторины не найдена или уже закрыта.'; end if;
    v_elapsed:=greatest(0,floor(extract(epoch from (clock_timestamp()-v_run.started_at)))::integer);
    if v_elapsed<8 then raise exception 'Время выполнения викторины не прошло серверную проверку.'; end if;
    if v_elapsed>600 then
      update public.bc_arcade_runs set status='abandoned',finished_at=now(),elapsed_seconds=v_elapsed where id=v_run_id;
      v_response:=jsonb_build_object('state',public.bc_progression_state(v_user),'score',0,'xp_awarded',0,'abandoned',true);
      update public.bc_arcade_requests set response=v_response where user_id=v_user and request_id=p_request_id;
      return v_response;
    end if;
    if coalesce(array_length(v_run.question_order,1),0)<>5 or jsonb_typeof(v_run.option_orders)<>'array' or jsonb_array_length(v_run.option_orders)<>5 then raise exception 'Порядок вопросов повреждён.'; end if;
    v_answers:=p_payload->'answers';
    if v_answers is null or jsonb_typeof(v_answers)<>'array' or jsonb_array_length(v_answers)<>5 then raise exception 'Нужно отправить ответы на все пять вопросов.'; end if;
    for v_i in 0..4 loop
      select array_agg(q.value::integer order by q.ordinality) into v_perm
      from jsonb_array_elements_text(v_run.option_orders->v_i) with ordinality as q(value,ordinality);
      if coalesce(array_length(v_perm,1),0)<>3 or array_position(v_perm,1) is null then raise exception 'Порядок вариантов ответа повреждён.'; end if;
      v_correct_position:=array_position(v_perm,1)-1;
      v_answer:=coalesce(nullif(v_answers->>v_i,'')::integer,-1);
      if v_answer not in (-1,0,1,2) then raise exception 'Недопустимый вариант ответа.'; end if;
      if v_answer=v_correct_position then v_correct:=v_correct+1; end if;
    end loop;
    v_score:=v_correct*20;
    v_progression:=public.bc_progression_record_arcade(v_user,'quiz',v_score);
    update public.bc_arcade_runs
    set status='finished',finished_at=now(),elapsed_seconds=v_elapsed,
        validated_score=v_score,correct_answers=v_correct,
        xp_awarded=coalesce((v_progression->>'xp_awarded')::bigint,0),
        daily_bonus=coalesce((v_progression->>'daily_bonus')::bigint,0),
        challenge_bonus=coalesce((v_progression->>'challenge_bonus')::bigint,0)
    where id=v_run_id;
    insert into public.bc_arcade_rewards(run_id,user_id,game,score,xp,daily_bonus,challenge_bonus)
    values(v_run_id,v_user,'quiz',v_score,
      coalesce((v_progression->>'xp_awarded')::bigint,0),
      coalesce((v_progression->>'daily_bonus')::bigint,0),
      coalesce((v_progression->>'challenge_bonus')::bigint,0));
    v_response:=jsonb_build_object('state',v_progression->'state','score',v_score,'correct',v_correct,
      'xp_awarded',v_progression->'xp_awarded','daily_bonus',v_progression->'daily_bonus',
      'challenge_bonus',v_progression->'challenge_bonus');
  end if;

  update public.bc_arcade_requests set response=v_response where user_id=v_user and request_id=p_request_id;
  return v_response;
end;
$arcade$;
revoke all on function public.bc_arcade_action(text,jsonb,uuid) from public,anon;
grant execute on function public.bc_arcade_action(text,jsonb,uuid) to authenticated;
