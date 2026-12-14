-- BLOODCHAOS ACCOUNT CLOUD BACKUP
-- Run once in Supabase Dashboard -> SQL Editor -> New query.
-- Stores the signed-in user's local app progress/settings. Passwords and Supabase auth tokens are never uploaded.
create table if not exists public.user_backups (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint user_backups_payload_is_object check (jsonb_typeof(payload) = 'object'),
  constraint user_backups_payload_size check (pg_column_size(payload) <= 1048576)
);

alter table public.user_backups enable row level security;

drop policy if exists "users read own backup" on public.user_backups;
create policy "users read own backup"
  on public.user_backups for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "users create own backup" on public.user_backups;
create policy "users create own backup"
  on public.user_backups for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "users update own backup" on public.user_backups;
create policy "users update own backup"
  on public.user_backups for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant select, insert, update on public.user_backups to authenticated;
revoke all on public.user_backups from anon;


-- Conflict-safe server-side cloud backup merge.
-- Conflict-safe cloud backup merging.
-- Devices submit only keys changed locally; the server merges those deltas under
-- a row lock so concurrent devices cannot overwrite unrelated newer keys.

alter table public.user_backups
  add column if not exists revision bigint not null default 1 check (revision>0);

create or replace function public.bc_merge_user_backup(
  p_changes jsonb,
  p_deleted_keys text[] default '{}'::text[]
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $backup$
declare
  v_user uuid:=auth.uid();
  v_profile_lock integer;
  v_locked boolean;
  v_payload jsonb;
  v_original_payload jsonb;
  v_key text;
  v_value jsonb;
  v_entry record;
  v_updated_at timestamptz;
  v_revision bigint;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.' using errcode='42501'; end if;
  if to_regclass('public.profiles') is not null then
    execute 'select 1 from public.profiles where id=$1 for update' into v_profile_lock using v_user;
    if v_profile_lock is null then raise exception 'Профиль командира не найден.'; end if;
  end if;
  if to_regprocedure('public.bc_user_is_locked(uuid)') is not null then
    execute 'select public.bc_user_is_locked($1)' into v_locked using v_user;
    if coalesce(v_locked,false) then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  end if;
  if p_changes is null or jsonb_typeof(p_changes)<>'object' then
    raise exception 'Некорректный формат облачного сохранения.';
  end if;
  if pg_column_size(p_changes)>850000 then raise exception 'Слишком большой пакет изменений.'; end if;
  if coalesce(cardinality(p_deleted_keys),0)>1000 then raise exception 'Слишком много удалений за одну синхронизацию.'; end if;

  insert into public.user_backups(user_id,payload,revision)
  values(v_user,'{}'::jsonb,1)
  on conflict(user_id) do nothing;

  select b.payload,b.updated_at,b.revision
    into v_payload,v_updated_at,v_revision
    from public.user_backups b
    where b.user_id=v_user
    for update;

  v_original_payload:=v_payload;

  -- Remove legacy secrets and server-owned progress from older backup payloads.
  for v_key in select k from jsonb_object_keys(v_payload) as keys(k) loop
    if v_key='bc_supabase_config'
       or v_key in ('bc_casino_v1','bc_casino_pending','bc_tank_pet_v1','bc_tank_pet_local_v1',
         'bc_pet_brain_v1','bc_pet_pending_v1','bc_steel_garage_v1','bc_steel_pending_run_v1',
         'bc_last_blood_2026','bc_backup_base_v1')
       or v_key like 'bc_backup_pending_local_v1:%'
       or v_key ~* '^sb-.*-auth-token then
      v_payload:=v_payload-v_key;
    end if;
  end loop;

  for v_entry in select e.key,e.value from jsonb_each(p_changes) as e(key,value) loop
    v_key:=v_entry.key;
    v_value:=v_entry.value;
    if v_key is null or char_length(v_key)<1 or char_length(v_key)>256 then
      raise exception 'Недопустимый ключ облачного сохранения.';
    end if;
    if v_key='bc_supabase_config'
       or v_key in ('bc_casino_v1','bc_casino_pending','bc_tank_pet_v1','bc_tank_pet_local_v1',
         'bc_pet_brain_v1','bc_pet_pending_v1','bc_steel_garage_v1','bc_steel_pending_run_v1',
         'bc_last_blood_2026','bc_backup_base_v1')
       or v_key like 'bc_backup_pending_local_v1:%'
       or v_key ~ '^sb-.*-auth-token$' then
      continue;
    end if;
    if jsonb_typeof(v_value)<>'string' then
      raise exception 'Значения облачного сохранения должны быть строками.';
    end if;
    v_payload:=jsonb_set(v_payload,array[v_key],v_value,true);
  end loop;

  foreach v_key in array coalesce(p_deleted_keys,'{}'::text[]) loop
    if v_key is null or char_length(v_key)<1 or char_length(v_key)>256 then
      raise exception 'Недопустимый ключ удаления.';
    end if;
    if v_key='bc_supabase_config'
       or v_key in ('bc_casino_v1','bc_casino_pending','bc_tank_pet_v1','bc_tank_pet_local_v1',
         'bc_pet_brain_v1','bc_pet_pending_v1','bc_steel_garage_v1','bc_steel_pending_run_v1',
         'bc_last_blood_2026','bc_backup_base_v1')
       or v_key like 'bc_backup_pending_local_v1:%'
       or v_key ~ '^sb-.*-auth-token$' then
      continue;
    end if;
    v_payload:=v_payload-v_key;
  end loop;

  if pg_column_size(v_payload)>1048576 then raise exception 'Облачное сохранение превышает допустимый размер.'; end if;
  if v_payload=v_original_payload then
    return jsonb_build_object('payload',v_payload,'updated_at',v_updated_at,'revision',v_revision);
  end if;

  update public.user_backups
  set payload=v_payload,revision=revision+1,updated_at=clock_timestamp()
  where user_id=v_user
  returning payload,updated_at,revision into v_payload,v_updated_at,v_revision;

  return jsonb_build_object('payload',v_payload,'updated_at',v_updated_at,'revision',v_revision);
end;
$backup$;
revoke all on function public.bc_merge_user_backup(jsonb,text[]) from public,anon;
grant execute on function public.bc_merge_user_backup(jsonb,text[]) to authenticated;
 then
      v_payload:=v_payload-v_key;
    end if;
  end loop;

  for v_entry in select e.key,e.value from jsonb_each(p_changes) as e(key,value) loop
    v_key:=v_entry.key;
    v_value:=v_entry.value;
    if v_key is null or char_length(v_key)<1 or char_length(v_key)>256 then
      raise exception 'Недопустимый ключ облачного сохранения.';
    end if;
    if v_key='bc_supabase_config'
       or v_key in ('bc_casino_v1','bc_casino_pending','bc_tank_pet_v1','bc_tank_pet_local_v1',
         'bc_pet_brain_v1','bc_pet_pending_v1','bc_steel_garage_v1','bc_steel_pending_run_v1',
         'bc_last_blood_2026','bc_backup_base_v1')
       or v_key like 'bc_backup_pending_local_v1:%'
       or v_key ~* '^sb-.*-auth-token then
      continue;
    end if;
    if jsonb_typeof(v_value)<>'string' then
      raise exception 'Значения облачного сохранения должны быть строками.';
    end if;
    v_payload:=jsonb_set(v_payload,array[v_key],v_value,true);
  end loop;

  foreach v_key in array coalesce(p_deleted_keys,'{}'::text[]) loop
    if v_key is null or char_length(v_key)<1 or char_length(v_key)>256 then
      raise exception 'Недопустимый ключ удаления.';
    end if;
    if v_key='bc_supabase_config'
       or v_key in ('bc_casino_v1','bc_casino_pending','bc_tank_pet_v1','bc_tank_pet_local_v1',
         'bc_pet_brain_v1','bc_pet_pending_v1','bc_steel_garage_v1','bc_steel_pending_run_v1',
         'bc_last_blood_2026','bc_backup_base_v1')
       or v_key like 'bc_backup_pending_local_v1:%'
       or v_key ~ '^sb-.*-auth-token$' then
      continue;
    end if;
    v_payload:=v_payload-v_key;
  end loop;

  if pg_column_size(v_payload)>1048576 then raise exception 'Облачное сохранение превышает допустимый размер.'; end if;
  if v_payload=v_original_payload then
    return jsonb_build_object('payload',v_payload,'updated_at',v_updated_at,'revision',v_revision);
  end if;

  update public.user_backups
  set payload=v_payload,revision=revision+1,updated_at=clock_timestamp()
  where user_id=v_user
  returning payload,updated_at,revision into v_payload,v_updated_at,v_revision;

  return jsonb_build_object('payload',v_payload,'updated_at',v_updated_at,'revision',v_revision);
end;
$backup$;
revoke all on function public.bc_merge_user_backup(jsonb,text[]) from public,anon;
grant execute on function public.bc_merge_user_backup(jsonb,text[]) to authenticated;
 then
      continue;
    end if;
    if jsonb_typeof(v_value)<>'string' then
      raise exception 'Значения облачного сохранения должны быть строками.';
    end if;
    v_payload:=jsonb_set(v_payload,array[v_key],v_value,true);
  end loop;

  foreach v_key in array coalesce(p_deleted_keys,'{}'::text[]) loop
    if v_key is null or char_length(v_key)<1 or char_length(v_key)>256 then
      raise exception 'Недопустимый ключ удаления.';
    end if;
    if v_key='bc_supabase_config'
       or v_key in ('bc_casino_v1','bc_casino_pending','bc_tank_pet_v1','bc_tank_pet_local_v1',
         'bc_pet_brain_v1','bc_pet_pending_v1','bc_steel_garage_v1','bc_steel_pending_run_v1',
         'bc_last_blood_2026','bc_backup_base_v1')
       or v_key like 'bc_backup_pending_local_v1:%'
       or v_key ~* '^sb-.*-auth-token then
      continue;
    end if;
    v_payload:=v_payload-v_key;
  end loop;

  if pg_column_size(v_payload)>1048576 then raise exception 'Облачное сохранение превышает допустимый размер.'; end if;
  if v_payload=v_original_payload then
    return jsonb_build_object('payload',v_payload,'updated_at',v_updated_at,'revision',v_revision);
  end if;

  update public.user_backups
  set payload=v_payload,revision=revision+1,updated_at=clock_timestamp()
  where user_id=v_user
  returning payload,updated_at,revision into v_payload,v_updated_at,v_revision;

  return jsonb_build_object('payload',v_payload,'updated_at',v_updated_at,'revision',v_revision);
end;
$backup$;
revoke all on function public.bc_merge_user_backup(jsonb,text[]) from public,anon;
grant execute on function public.bc_merge_user_backup(jsonb,text[]) to authenticated;
 then
      continue;
    end if;
    v_payload:=v_payload-v_key;
  end loop;

  if pg_column_size(v_payload)>1048576 then raise exception 'Облачное сохранение превышает допустимый размер.'; end if;
  if v_payload=v_original_payload then
    return jsonb_build_object('payload',v_payload,'updated_at',v_updated_at,'revision',v_revision);
  end if;

  update public.user_backups
  set payload=v_payload,revision=revision+1,updated_at=clock_timestamp()
  where user_id=v_user
  returning payload,updated_at,revision into v_payload,v_updated_at,v_revision;

  return jsonb_build_object('payload',v_payload,'updated_at',v_updated_at,'revision',v_revision);
end;
$backup$;
revoke all on function public.bc_merge_user_backup(jsonb,text[]) from public,anon;
grant execute on function public.bc_merge_user_backup(jsonb,text[]) to authenticated;
