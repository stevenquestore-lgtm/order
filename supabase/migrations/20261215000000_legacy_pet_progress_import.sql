-- One-time, bounded import of legacy local pet progression.
-- The client may submit old local data only once; existing server progress always wins.
alter table public.bc_pet_accounts
  add column if not exists legacy_imported_at timestamptz;

create or replace function public.bc_pet_import_legacy(p_state jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $legacy$
declare
  v_user uuid := auth.uid();
  v_account public.bc_pet_accounts%rowtype;
  v_level integer;
  v_xp integer;
  v_rations integer;
  v_bond integer;
  v_happiness integer;
  v_energy integer;
  v_plays bigint;
  v_feeds bigint;
  v_dances bigint;
  v_tricks bigint;
  v_secret_events bigint;
  v_patrols bigint;
  v_skin text;
  v_accessory text;
  v_achievements text[];
  v_routine_actions text[];
  v_routine_claimed boolean;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.' using errcode='42501'; end if;
  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then
    raise exception 'Аккаунт ограничен.' using errcode='42501';
  end if;
  if p_state is null or jsonb_typeof(p_state)<>'object' or pg_column_size(p_state)>16384 then
    raise exception 'Некорректное или слишком большое старое сохранение питомца.';
  end if;

  insert into public.bc_pet_accounts(user_id) values(v_user)
  on conflict(user_id) do nothing;
  select * into v_account from public.bc_pet_accounts where user_id=v_user for update;

  if v_account.legacy_imported_at is not null then
    return jsonb_build_object('imported',false,'reason','already_imported');
  end if;
  if v_account.last_action_at is not null
     or v_account.level<>1 or v_account.xp<>0 or v_account.rations<>25
     or v_account.bond<>0 or v_account.happiness<>82 or v_account.energy<>100
     or v_account.plays<>0 or v_account.feeds<>0 or v_account.dances<>0 or v_account.tricks<>0
     or v_account.skin<>'standard' or v_account.accessory<>'none'
     or v_account.daily_gift_date is not null or v_account.secret_events<>0 or v_account.patrols<>0
     or v_account.routine_claimed or v_account.training_claimed or v_account.expedition_claimed
     or cardinality(v_account.achievements)>0 then
    return jsonb_build_object('imported',false,'reason','server_progress_exists');
  end if;

  v_level:=greatest(1,least(50,case when coalesce(p_state->>'level','') ~ '^[0-9]{1,3}$' then (p_state->>'level')::integer else 1 end));
  v_xp:=greatest(0,least(99,case when coalesce(p_state->>'xp','') ~ '^[0-9]{1,4}$' then (p_state->>'xp')::integer else 0 end));
  v_rations:=greatest(0,least(9999,case when coalesce(p_state->>'rations','') ~ '^[0-9]{1,8}$' then (p_state->>'rations')::integer else 25 end));
  v_bond:=greatest(0,least(100000,case when coalesce(p_state->>'bond','') ~ '^[0-9]{1,9}$' then (p_state->>'bond')::integer else 0 end));
  v_happiness:=greatest(0,least(100,case when coalesce(p_state->>'happiness','') ~ '^[0-9]{1,4}$' then (p_state->>'happiness')::integer else 82 end));
  v_energy:=greatest(0,least(100,case when coalesce(p_state->>'energy','') ~ '^[0-9]{1,4}$' then (p_state->>'energy')::integer else 100 end));
  v_plays:=least(1000000::bigint,greatest(0,case when coalesce(p_state->>'plays','') ~ '^[0-9]{1,18}$' then (p_state->>'plays')::bigint else 0 end));
  v_feeds:=least(1000000::bigint,greatest(0,case when coalesce(p_state->>'feeds','') ~ '^[0-9]{1,18}$' then (p_state->>'feeds')::bigint else 0 end));
  v_dances:=least(1000000::bigint,greatest(0,case when coalesce(p_state->>'dances','') ~ '^[0-9]{1,18}$' then (p_state->>'dances')::bigint else 0 end));
  v_tricks:=least(1000000::bigint,greatest(0,case when coalesce(p_state->>'tricks','') ~ '^[0-9]{1,18}$' then (p_state->>'tricks')::bigint else 0 end));
  v_secret_events:=least(100000::bigint,greatest(0,case when coalesce(p_state->>'secretEvents','') ~ '^[0-9]{1,18}$' then (p_state->>'secretEvents')::bigint else 0 end));
  v_patrols:=least(100000::bigint,greatest(0,case when coalesce(p_state->>'patrols','') ~ '^[0-9]{1,18}$' then (p_state->>'patrols')::bigint else 0 end));

  v_skin:=case p_state->>'skin'
    when 'carbon' then case when v_level>=5 then 'carbon' else 'standard' end
    when 'frost' then case when v_level>=12 then 'frost' else 'standard' end
    when 'inferno' then case when v_level>=20 then 'inferno' else 'standard' end
    when 'royal' then case when v_level>=30 then 'royal' else 'standard' end
    else 'standard' end;
  v_accessory:=case p_state->>'accessory'
    when 'crown' then case when v_level>=6 then 'crown' else 'none' end
    when 'glasses' then case when v_level>=11 then 'glasses' else 'none' end
    when 'armor' then case when v_level>=21 then 'armor' else 'none' end
    when 'santa' then 'santa'
    else 'none' end;

  v_achievements:=case when jsonb_typeof(p_state->'achievements')='array' then
    array(select distinct x from jsonb_array_elements_text(p_state->'achievements') as e(x)
      where x ~ '^[a-z0-9_]{1,48}$' order by x limit 100)
    else '{}'::text[] end;
  v_routine_actions:=case when p_state->>'routineDate'=to_char(current_date,'YYYY-MM-DD')
       and jsonb_typeof(p_state->'routineActions')='array' then
    array(select distinct x from jsonb_array_elements_text(p_state->'routineActions') as e(x)
      where x in ('feed','play','dance','sing','trick','patrol') order by x limit 6)
    else '{}'::text[] end;
  v_routine_claimed:=p_state->>'routineDate'=to_char(current_date,'YYYY-MM-DD')
       and p_state->>'routineClaimed'='true';

  update public.bc_pet_accounts set
    level=v_level,xp=v_xp,rations=v_rations,bond=v_bond,happiness=v_happiness,
    energy=v_energy,energy_updated_at=clock_timestamp(),
    plays=v_plays,feeds=v_feeds,dances=v_dances,tricks=v_tricks,
    skin=v_skin,accessory=v_accessory,
    daily_gift_date=case when p_state->>'dailyGift'=to_char(current_date,'YYYY-MM-DD') then current_date else null end,
    secret_events=v_secret_events,patrols=v_patrols,
    routine_date=current_date,routine_actions=v_routine_actions,routine_claimed=v_routine_claimed,
    training_date=current_date,training_active=false,training_round=0,
    training_hits=case when p_state->>'trainingDate'=to_char(current_date,'YYYY-MM-DD') and coalesce(p_state->>'trainingHits','') ~ '^[0-3]
    achievements=v_achievements,legacy_imported_at=clock_timestamp(),updated_at=clock_timestamp()
  where user_id=v_user;

  return jsonb_build_object('imported',true,'reason','imported');
end;
$legacy$;

revoke all on function public.bc_pet_import_legacy(jsonb) from public,anon,authenticated;
grant execute on function public.bc_pet_import_legacy(jsonb) to authenticated;
 then (p_state->>'trainingHits')::integer else 0 end,
    training_target=-1,training_claimed=p_state->>'trainingDate'=to_char(current_date,'YYYY-MM-DD') and p_state->>'trainingClaimed'='true',
    expedition_date=current_date,expedition_active=false,expedition_step=0,expedition_score=0,expedition_log='[]'::jsonb,
    expedition_claimed=p_state->>'expeditionDate'=to_char(current_date,'YYYY-MM-DD') and p_state->>'expeditionClaimed'='true',
    achievements=v_achievements,legacy_imported_at=clock_timestamp(),updated_at=clock_timestamp()
  where user_id=v_user;

  return jsonb_build_object('imported',true,'reason','imported');
end;
$legacy$;

revoke all on function public.bc_pet_import_legacy(jsonb) from public,anon,authenticated;
grant execute on function public.bc_pet_import_legacy(jsonb) to authenticated;
