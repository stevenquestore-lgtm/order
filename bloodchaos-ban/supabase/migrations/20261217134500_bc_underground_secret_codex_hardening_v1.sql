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
 insert into public.bc_underground_profiles(user_id) values(v_user) on conflict(user_id) do nothing;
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
revoke all on function public.bc_underground_room_codex_trigger() from public,anon,authenticated;
