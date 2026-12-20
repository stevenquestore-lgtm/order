-- BLOODCHAOS BC ECONOMY 2.0
-- Replace XP-derived Commander progression with a server-computed combat rating.
-- Forward-only and non-destructive: legacy XP columns/history remain untouched.

-- Preserve the rank already earned before XP retirement without keeping XP in the live progression path.
-- The offset is a one-time snapshot; subsequent rating comes only from verified server-side results.
create table if not exists public.bc_commander_rating_accounts (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  legacy_rating_offset integer not null default 0 check (legacy_rating_offset between 0 and 100000),
  seeded_at timestamptz not null default clock_timestamp()
);
alter table public.bc_commander_rating_accounts enable row level security;
revoke all on public.bc_commander_rating_accounts from public, anon, authenticated;

insert into public.bc_commander_rating_accounts(user_id,legacy_rating_offset)
select p.id,greatest(0,least(100000,coalesce(p.xp,0)::bigint-
  ((select count(*)::bigint*10 from public.bc_arcade_sessions s
    where s.user_id=p.id and s.status='completed' and s.finished_at is not null)
   +(select count(*)::bigint*40 from public.duel_rewards d
     join public.duel_rooms r on r.id=d.room_id and r.status='finished' and r.winner_id=d.user_id
     where d.user_id=p.id)
   +(select count(*)::bigint*20 from public.bc_steel_rewards r
     join public.bc_steel_runs s on s.id=r.run_id and s.user_id=r.user_id
     where r.user_id=p.id and s.status='finished'
       and s.elapsed_seconds>=case s.mode when 'capture' then 45 when 'defense' then 90 else 60 end)
  ))::integer)
from public.profiles p
on conflict(user_id) do nothing;

create or replace function public.bc_commander_progress_action(p_action text default 'load')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_arcade integer := 0;
  v_duels integer := 0;
  v_steel integer := 0;
  v_rating integer := 0;
  v_legacy_offset integer := 0;
  v_rank integer := 1;
  v_next integer := 100;
  v_unlocked text[] := array[]::text[];
  v_achievements jsonb;
  v_leaderboard jsonb;
begin
  if v_user is null then
    raise exception 'Войди в аккаунт командира.' using errcode = '42501';
  end if;
  if lower(coalesce(p_action, 'load')) <> 'load' then
    raise exception 'Неизвестное действие ранга командира.';
  end if;
  perform 1 from public.profiles p where p.id = v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then
    raise exception 'Аккаунт ограничен.' using errcode = '42501';
  end if;

  -- Rating is based on the existence of server-created completed result rows,
  -- independently of legacy progression columns.
  select count(*)::integer into v_arcade
  from public.bc_arcade_sessions s
  where s.user_id = v_user and s.status = 'completed' and s.finished_at is not null;

  select count(*)::integer into v_duels
  from public.duel_rewards d
  join public.duel_rooms r on r.id = d.room_id
    and r.status = 'finished' and r.winner_id = d.user_id
  where d.user_id = v_user;

  select count(*)::integer into v_steel
  from public.bc_steel_rewards r
  join public.bc_steel_runs s on s.id = r.run_id and s.user_id = r.user_id
  where r.user_id = v_user and s.status = 'finished'
    and s.elapsed_seconds >= case s.mode when 'capture' then 45 when 'defense' then 90 else 60 end;

  insert into public.bc_commander_rating_accounts(user_id) values(v_user)
  on conflict(user_id) do nothing;
  select legacy_rating_offset into v_legacy_offset
  from public.bc_commander_rating_accounts where user_id=v_user for update;

  -- One-time legacy offset preserves the existing rank. No XP is read after this migration.
  v_rating := least(100000, v_legacy_offset + v_arcade * 10 + v_duels * 40 + v_steel * 20);
  v_rank := case
    when v_rating >= 14000 then 20 when v_rating >= 12000 then 19
    when v_rating >= 10500 then 18 when v_rating >= 9200 then 17
    when v_rating >= 8000 then 16 when v_rating >= 6900 then 15
    when v_rating >= 5900 then 14 when v_rating >= 5000 then 13
    when v_rating >= 4200 then 12 when v_rating >= 3500 then 11
    when v_rating >= 2900 then 10 when v_rating >= 2350 then 9
    when v_rating >= 1850 then 8 when v_rating >= 1400 then 7
    when v_rating >= 1000 then 6 when v_rating >= 700 then 5
    when v_rating >= 450 then 4 when v_rating >= 250 then 3
    when v_rating >= 100 then 2 else 1 end;
  v_next := case v_rank
    when 1 then 100 when 2 then 250 when 3 then 450 when 4 then 700
    when 5 then 1000 when 6 then 1400 when 7 then 1850 when 8 then 2350
    when 9 then 2900 when 10 then 3500 when 11 then 4200 when 12 then 5000
    when 13 then 5900 when 14 then 6900 when 15 then 8000 when 16 then 9200
    when 17 then 10500 when 18 then 12000 when 19 then 14000 else 14000 end;

  insert into public.bc_commander_achievement_unlocks(user_id, achievement_id)
  select v_user, a.id
  from (values
    ('first_duel', v_duels >= 1),
    ('duelist_10', v_duels >= 10),
    ('duelist_25', v_duels >= 25),
    ('arcade_10', v_arcade >= 10),
    ('arcade_50', v_arcade >= 50),
    ('arcade_100', v_arcade >= 100),
    ('steel_5', v_steel >= 5),
    ('steel_25', v_steel >= 25),
    ('steel_50', v_steel >= 50),
    ('combined_10', v_arcade + v_duels + v_steel >= 10),
    ('combined_50', v_arcade + v_duels + v_steel >= 50),
    ('blood_legend', v_rating >= 14000)
  ) as a(id, achieved)
  where a.achieved
  on conflict(user_id, achievement_id) do nothing;

  select coalesce(array_agg(u.achievement_id order by u.unlocked_at), array[]::text[])
  into v_unlocked
  from public.bc_commander_achievement_unlocks u where u.user_id = v_user;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id,
    'title', case when a.secret and not (a.id = any(v_unlocked)) then 'СЕКРЕТНОЕ ДОСТИЖЕНИЕ' else a.title end,
    'description', case when a.secret and not (a.id = any(v_unlocked)) then 'Условия скрыты. Продолжай службу.' else a.description end,
    'rarity', a.rarity,
    'secret', a.secret,
    'unlocked', a.id = any(v_unlocked)
  ) order by a.sort_order), '[]'::jsonb)
  into v_achievements
  from (values
    ('first_duel','ПЕРВАЯ ПОБЕДА','Выиграй первую подтверждённую танковую дуэль.','rare',false,1),
    ('duelist_10','ДУЭЛЯНТ','Одержи 10 подтверждённых побед в дуэлях.','epic',false,2),
    ('duelist_25','ГРОЗА АРЕНЫ','Одержи 25 подтверждённых побед в дуэлях.','legendary',false,3),
    ('arcade_10','ПЕРВАЯ ДЕСЯТКА','Заверши 10 подтверждённых аркадных сессий.','rare',false,4),
    ('arcade_50','МАСТЕР ТИРА','Заверши 50 подтверждённых аркадных сессий.','epic',false,5),
    ('arcade_100','СТАЛЬНАЯ ВОЛЯ','Заверши 100 подтверждённых аркадных сессий.','legendary',false,6),
    ('steel_5','СТАЛЬНОЙ СТАРТ','Заверши 5 проверенных операций Steel Arena.','rare',false,7),
    ('steel_25','СТАЛЬНОЙ ВЕТЕРАН','Заверши 25 проверенных операций Steel Arena.','epic',false,8),
    ('steel_50','СТАЛЬНОЙ ЛЕГЕНДАРИЙ','Заверши 50 проверенных операций Steel Arena.','legendary',false,9),
    ('combined_10','БОЕВОЕ БРАТСТВО','Набери 10 подтверждённых игровых результатов суммарно.','rare',false,10),
    ('combined_50','НЕОСТАНОВИМЫЙ','Набери 50 подтверждённых игровых результатов суммарно.','epic',false,11),
    ('blood_legend','BLOOD EMPEROR','Достигни 20-го ранга командира.','mythic',true,12)
  ) as a(id,title,description,rarity,secret,sort_order);

  with activity as (
    select p.id, p.username,
      coalesce((select a.legacy_rating_offset from public.bc_commander_rating_accounts a where a.user_id=p.id),0) as legacy_offset,
      (select count(*)::integer from public.bc_arcade_sessions s
       where s.user_id=p.id and s.status='completed' and s.finished_at is not null) as arcade,
      (select count(*)::integer from public.duel_rewards d
       join public.duel_rooms r on r.id=d.room_id and r.status='finished' and r.winner_id=d.user_id
       where d.user_id=p.id) as duels,
      (select count(*)::integer from public.bc_steel_rewards r
       join public.bc_steel_runs s on s.id=r.run_id and s.user_id=r.user_id
       where r.user_id=p.id and s.status='finished'
       and s.elapsed_seconds>=case s.mode when 'capture' then 45 when 'defense' then 90 else 60 end) as steel
    from public.profiles p where p.username is not null
  ), scored as (
    select username, least(100000,legacy_offset+arcade*10+duels*40+steel*20)::integer as rating
    from activity
  ), ranked as (
    select username,rating,
      case
        when rating>=14000 then 20 when rating>=12000 then 19
        when rating>=10500 then 18 when rating>=9200 then 17
        when rating>=8000 then 16 when rating>=6900 then 15
        when rating>=5900 then 14 when rating>=5000 then 13
        when rating>=4200 then 12 when rating>=3500 then 11
        when rating>=2900 then 10 when rating>=2350 then 9
        when rating>=1850 then 8 when rating>=1400 then 7
        when rating>=1000 then 6 when rating>=700 then 5
        when rating>=450 then 4 when rating>=250 then 3
        when rating>=100 then 2 else 1 end as rank
    from scored order by rating desc,username asc limit 10
  )
  select coalesce(jsonb_agg(jsonb_build_object('username',username,'rating',rating,'rank',rank)
    order by rating desc,username asc),'[]'::jsonb)
  into v_leaderboard from ranked;

  return jsonb_build_object(
    'rank', v_rank, 'rating', v_rating, 'nextRating', v_next,
    'progress', case when v_rank >= 20 then 100 else
      round(((v_rating - case v_rank when 1 then 0 when 2 then 100 when 3 then 250 when 4 then 450 when 5 then 700 when 6 then 1000 when 7 then 1400 when 8 then 1850 when 9 then 2350 when 10 then 2900 when 11 then 3500 when 12 then 4200 when 13 then 5000 when 14 then 5900 when 15 then 6900 when 16 then 8000 when 17 then 9200 when 18 then 10500 when 19 then 12000 else 14000 end)::numeric
      / greatest(1,v_next - case v_rank when 1 then 0 when 2 then 100 when 3 then 250 when 4 then 450 when 5 then 700 when 6 then 1000 when 7 then 1400 when 8 then 1850 when 9 then 2350 when 10 then 2900 when 11 then 3500 when 12 then 4200 when 13 then 5000 when 14 then 5900 when 15 then 6900 when 16 then 8000 when 17 then 9200 when 18 then 10500 when 19 then 12000 else 14000 end))*100)::integer end,
    'stats', jsonb_build_object('arcade',v_arcade,'duelWins',v_duels,'steel',v_steel),
    'achievements',v_achievements,'leaderboard',v_leaderboard
  );
end;
$function$;

revoke all on function public.bc_commander_progress_action(text) from public, anon;
grant execute on function public.bc_commander_progress_action(text) to authenticated;
