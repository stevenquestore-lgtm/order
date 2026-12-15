-- Server-authoritative LAST BLOOD 2026 season pass.
-- Daily login and casino task progress are calculated inside PostgreSQL.
-- Local arcade events and browser storage are never accepted as XP sources.

create table if not exists public.bc_season_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  xp integer not null default 0 check (xp >= 0 and xp <= 2000000),
  last_visit_date date,
  visits integer not null default 0 check (visits >= 0),
  task_day date not null default current_date,
  daily_tasks jsonb not null default '{}'::jsonb check (jsonb_typeof(daily_tasks)='object'),
  unlocked text[] not null default '{}'::text[],
  last_action_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.bc_season_accounts enable row level security;
revoke all on public.bc_season_accounts from public,anon,authenticated;

create or replace function public.bc_season_unlock_rewards(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $season$
declare
  v_xp integer;
  v_unlocked text[];
  v_reward record;
begin
  select a.xp,a.unlocked into v_xp,v_unlocked
  from public.bc_season_accounts a
  where a.user_id=p_user_id
  for update;
  if not found then return; end if;

  for v_reward in
    select * from (values
      ('frost_recruit',75,0),
      ('tokens_100',150,100),
      ('winter_recruit',225,0),
      ('tokens_150',300,150),
      ('winter_elite_frame',375,0),
      ('blood_santa',450,0),
      ('tokens_200',525,200),
      ('crimson_snow',600,0),
      ('night_raider',675,0),
      ('last_blood_badge',750,0),
      ('tokens_250',825,250),
      ('red_command_frame',900,0),
      ('frostbite',975,0),
      ('tokens_300',1050,300),
      ('winter_veteran',1125,0),
      ('blood_emperor',1200,0),
      ('tokens_400',1275,400),
      ('black_label_bg',1350,0),
      ('gold_reaper',1425,0),
      ('last_blood_2026',1500,0),
      ('frost_warden',1575,0),
      ('tokens_500',1650,500),
      ('crimson_commander',1725,0),
      ('obsidian_frame',1800,0),
      ('aurora_bg',1875,0),
      ('tokens_600',1950,600),
      ('blood_monarch',2025,0),
      ('eternal_winter',2100,0),
      ('mythic_red_frame',2175,0),
      ('eternal_blood_set',2250,0)
    ) as rewards(reward_id,required_xp,token_bonus)
    order by required_xp
  loop
    if v_xp>=v_reward.required_xp and not (v_unlocked @> array[v_reward.reward_id]) then
      v_unlocked:=array_append(v_unlocked,v_reward.reward_id);
      if v_reward.token_bonus>0 then
        insert into public.bc_casino_accounts(user_id) values(p_user_id)
        on conflict(user_id) do nothing;
        update public.bc_casino_accounts
        set balance=least(9000000000000000::bigint,balance+v_reward.token_bonus),
            updated_at=clock_timestamp()
        where user_id=p_user_id;
      end if;
    end if;
  end loop;

  update public.bc_season_accounts
  set unlocked=v_unlocked,updated_at=clock_timestamp()
  where user_id=p_user_id;
end;
$season$;
revoke all on function public.bc_season_unlock_rewards(uuid) from public,anon,authenticated;

create or replace function public.bc_season_add_activity(p_user_id uuid,p_source text)
returns void
language plpgsql
security definer
set search_path = ''
as $season$
declare
  v_cap integer;
  v_xp integer;
  v_count integer;
  v_tasks jsonb;
begin
  if p_user_id is null then return; end if;
  case p_source
    when 'login' then v_cap:=1;v_xp:=35;
    when 'slot' then v_cap:=5;v_xp:=4;
    when 'wheel' then v_cap:=5;v_xp:=5;
    when 'case' then v_cap:=2;v_xp:=8;
    when 'blackjack' then v_cap:=3;v_xp:=5;
    else return;
  end case;

  insert into public.bc_season_accounts(user_id) values(p_user_id)
  on conflict(user_id) do nothing;
  select a.daily_tasks into v_tasks
  from public.bc_season_accounts a
  where a.user_id=p_user_id
  for update;

  update public.bc_season_accounts
  set task_day=current_date,daily_tasks='{}'::jsonb
  where user_id=p_user_id and task_day<>current_date
  returning daily_tasks into v_tasks;
  if v_tasks is null then
    select a.daily_tasks into v_tasks
    from public.bc_season_accounts a
    where a.user_id=p_user_id;
  end if;

  v_count:=greatest(0,coalesce((v_tasks->>p_source)::integer,0));
  if v_count>=v_cap then return; end if;

  update public.bc_season_accounts
  set xp=least(2000000,xp+v_xp),
      daily_tasks=jsonb_set(coalesce(daily_tasks,'{}'::jsonb),array[p_source],to_jsonb(v_count+1),true),
      updated_at=clock_timestamp()
  where user_id=p_user_id;

  perform public.bc_season_unlock_rewards(p_user_id);
end;
$season$;
revoke all on function public.bc_season_add_activity(uuid,text) from public,anon,authenticated;

create or replace function public.bc_season_track_casino_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $season$
declare
  v_source text;
begin
  v_source:=case new.action
    when 'slot' then 'slot'
    when 'wheel' then 'wheel'
    when 'case' then 'case'
    when 'blackjack_deal' then 'blackjack'
    else null
  end;
  -- A full collection returns a free refund without opening a case; it must not
  -- advance the server-authoritative season task counter.
  if v_source='case' and coalesce((new.response #>> '{result,complete}')::boolean,false) then
    v_source:=null;
  end if;
  if v_source is not null then
    perform public.bc_season_add_activity(new.user_id,v_source);
    -- The casino response was assembled immediately before this AFTER INSERT trigger.
    -- Refresh its cached balance so idempotent retries include any season-token bonus.
    update public.bc_casino_requests r
    set response=jsonb_set(r.response,'{state,balance}',to_jsonb(a.balance),true)
    from public.bc_casino_accounts a
    where r.user_id=new.user_id and r.request_id=new.request_id and a.user_id=new.user_id;
  end if;
  return new;
end;
$season$;
revoke all on function public.bc_season_track_casino_request() from public,anon,authenticated;

drop trigger if exists bc_season_casino_request_progress on public.bc_casino_requests;
create trigger bc_season_casino_request_progress
after insert on public.bc_casino_requests
for each row execute function public.bc_season_track_casino_request();

create or replace function public.bc_season_action(p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $season$
declare
  v_user uuid:=auth.uid();
  v_account public.bc_season_accounts%rowtype;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.'; end if;
  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  if p_action is null or p_action not in ('load','daily_login') then raise exception 'Неизвестное действие сезонного пропуска.'; end if;
  if p_payload is null or jsonb_typeof(p_payload)<>'object' then raise exception 'Некорректные данные сезонного пропуска.'; end if;

  -- Match casino transaction lock order (casino account -> season account)
  -- to avoid deadlocks when a pass level grants casino tokens.
  insert into public.bc_casino_accounts(user_id) values(v_user)
  on conflict(user_id) do nothing;
  perform 1 from public.bc_casino_accounts where user_id=v_user for update;
  insert into public.bc_season_accounts(user_id) values(v_user)
  on conflict(user_id) do nothing;
  select * into v_account from public.bc_season_accounts where user_id=v_user for update;
  if v_account.last_action_at is not null and clock_timestamp()-v_account.last_action_at<interval '100 milliseconds' then
    raise exception 'Слишком частые запросы сезонного пропуска.' using errcode='P0001';
  end if;
  update public.bc_season_accounts set last_action_at=clock_timestamp() where user_id=v_user;

  if v_account.task_day<>current_date then
    update public.bc_season_accounts
    set task_day=current_date,daily_tasks='{}'::jsonb,updated_at=clock_timestamp()
    where user_id=v_user;
  end if;

  if p_action='daily_login' and v_account.last_visit_date is distinct from current_date then
    update public.bc_season_accounts
    set last_visit_date=current_date,visits=visits+1,updated_at=clock_timestamp()
    where user_id=v_user;
    perform public.bc_season_add_activity(v_user,'login');
  end if;

  perform public.bc_season_unlock_rewards(v_user);
  select * into v_account from public.bc_season_accounts where user_id=v_user;
  return jsonb_build_object(
    'xp',v_account.xp,
    'lastVisit',coalesce(to_char(v_account.last_visit_date,'YYYY-MM-DD'),''),
    'visits',v_account.visits,
    'day',to_char(v_account.task_day,'YYYY-MM-DD'),
    'daily',v_account.daily_tasks,
    'unlocked',to_jsonb(v_account.unlocked)
  );
end;
$season$;
revoke all on function public.bc_season_action(text,jsonb) from public,anon,authenticated;
grant execute on function public.bc_season_action(text,jsonb) to authenticated;
