create table if not exists public.bc_underground_collection (
 user_id uuid not null references public.profiles(id) on delete cascade,
 difficulty text not null check(difficulty in ('normal','hard','nightmare')),
 collectible_id text not null check(collectible_id in ('engineer_token','zero_protocol_file','founder_capsule')),
 room_id text not null check(room_id in ('room01','room02','room03')),
 found_at timestamptz not null default clock_timestamp(),
 primary key(user_id,difficulty,collectible_id)
);
create table if not exists public.bc_underground_achievements (
 user_id uuid not null references public.profiles(id) on delete cascade,
 difficulty text not null check(difficulty in ('normal','hard','nightmare')),
 achievement_id text not null check(achievement_id in ('cipher_hunter','archive_rat','core_diver','underground_master')),
 unlocked_at timestamptz not null default clock_timestamp(),
 primary key(user_id,difficulty,achievement_id)
);
create table if not exists public.bc_underground_endings (
 user_id uuid not null references public.profiles(id) on delete cascade,
 difficulty text not null check(difficulty in ('normal','hard','nightmare')),
 ending_id text not null default 'truth_unsealed' check(ending_id='truth_unsealed'),
 unlocked_at timestamptz not null default clock_timestamp(),
 primary key(user_id,difficulty,ending_id)
);
alter table public.bc_underground_collection enable row level security;
alter table public.bc_underground_achievements enable row level security;
alter table public.bc_underground_endings enable row level security;
revoke all on public.bc_underground_collection,public.bc_underground_achievements,public.bc_underground_endings from public,anon,authenticated;

create or replace function public.bc_underground_room_codex_trigger()
returns trigger language plpgsql security definer set search_path=''
as $function$
declare
 v_collectible text;
 v_achievement text;
 v_count integer;
begin
 if new.reward_claimed is distinct from old.reward_claimed and new.reward_claimed then
  v_collectible:=case new.room_id when 'room01' then 'engineer_token' when 'room02' then 'zero_protocol_file' else 'founder_capsule' end;
  v_achievement:=case new.room_id when 'room01' then 'cipher_hunter' when 'room02' then 'archive_rat' else 'core_diver' end;
  insert into public.bc_underground_collection(user_id,difficulty,collectible_id,room_id)
  values(new.user_id,new.difficulty,v_collectible,new.room_id) on conflict do nothing;
  insert into public.bc_underground_achievements(user_id,difficulty,achievement_id)
  values(new.user_id,new.difficulty,v_achievement) on conflict do nothing;
  select count(*)::integer into v_count from public.bc_underground_room_progress p
  where p.user_id=new.user_id and p.difficulty=new.difficulty and p.reward_claimed;
  if v_count>=3 then
   insert into public.bc_underground_achievements(user_id,difficulty,achievement_id)
   values(new.user_id,new.difficulty,'underground_master') on conflict do nothing;
   insert into public.bc_underground_endings(user_id,difficulty,ending_id)
   values(new.user_id,new.difficulty,'truth_unsealed') on conflict do nothing;
  end if;
 end if;
 return new;
end;
$function$;
drop trigger if exists bc_underground_room_codex_after_claim on public.bc_underground_room_progress;
create trigger bc_underground_room_codex_after_claim
after update of reward_claimed on public.bc_underground_room_progress
for each row execute function public.bc_underground_room_codex_trigger();

create or replace function public.bc_underground_secret_codex()
returns jsonb language plpgsql security definer set search_path=''
as $function$
declare
 v_user uuid:=auth.uid();
 v_difficulty text;
 v_collection jsonb;
 v_achievements jsonb;
 v_endings jsonb;
begin
 if v_user is null then raise exception 'Войди в аккаунт, чтобы открыть секретное досье.' using errcode='42501'; end if;
 if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
 select difficulty into v_difficulty from public.bc_underground_profiles where user_id=v_user;
 if v_difficulty is null then raise exception 'Профиль UNDERGROUND не найден.'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',collectible_id,'roomId',room_id,'foundAt',found_at) order by found_at),'[]'::jsonb)
 into v_collection from public.bc_underground_collection where user_id=v_user and difficulty=v_difficulty;
 select coalesce(jsonb_agg(jsonb_build_object('id',achievement_id,'unlockedAt',unlocked_at) order by unlocked_at),'[]'::jsonb)
 into v_achievements from public.bc_underground_achievements where user_id=v_user and difficulty=v_difficulty;
 select coalesce(jsonb_agg(jsonb_build_object('id',ending_id,'unlockedAt',unlocked_at) order by unlocked_at),'[]'::jsonb)
 into v_endings from public.bc_underground_endings where user_id=v_user and difficulty=v_difficulty;
 return jsonb_build_object('difficulty',v_difficulty,'collection',v_collection,'achievements',v_achievements,'endings',v_endings);
end;
$function$;
revoke all on function public.bc_underground_secret_codex() from public,anon;
grant execute on function public.bc_underground_secret_codex() to authenticated;
