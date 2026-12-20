-- BLOODCHAOS BC ECONOMY 2.0
-- Retire the old pet progression system. Keep only the existing Hikari appearance adapter.
create or replace function public.bc_pet_action(
  p_action text,
  p_payload jsonb default '{}'::jsonb,
  p_request_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user uuid:=auth.uid();
  v_action text:=lower(trim(coalesce(p_action,'')));
  v_account public.bc_pet_accounts%rowtype;
  v_cached_action text;
  v_cached jsonb;
  v_skin text;
  v_accessory text;
  v_achievements text[];
  v_state jsonb;
  v_response jsonb;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.' using errcode='42501'; end if;
  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль пользователя не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  if p_payload is null or jsonb_typeof(p_payload)<>'object' then raise exception 'Invalid Hikari appearance payload'; end if;
  if v_action not in ('load','cosmetic_update') then
    raise exception 'Система питомца выведена из игры. Доступны только настройки внешнего вида Hikari.';
  end if;
  if v_action='cosmetic_update' and p_request_id is null then raise exception 'Missing Hikari appearance request id'; end if;

  insert into public.bc_pet_accounts(user_id) values(v_user) on conflict(user_id) do nothing;
  select * into v_account from public.bc_pet_accounts where user_id=v_user for update;

  if v_action<>'load' then
    select action,response into v_cached_action,v_cached
    from public.bc_pet_requests where user_id=v_user and request_id=p_request_id;
    if found then
      if v_cached_action<>v_action then raise exception 'Этот идентификатор уже использован для другого действия.'; end if;
      if v_cached is null then raise exception 'Этот запрос уже обработан. Обнови внешний вид Hikari.'; end if;
      return v_cached;
    end if;
  end if;

  v_skin:=v_account.skin;
  v_accessory:=v_account.accessory;
  v_achievements:=v_account.achievements;

  if v_action='cosmetic_update' then
    v_skin:=coalesce(p_payload->>'skin',v_skin);
    if v_skin not in ('standard','carbon','frost','inferno','royal') then raise exception 'Некорректный образ Hikari.'; end if;
    v_accessory:=coalesce(p_payload->>'accessory',v_accessory);
    if v_accessory not in ('none','crown','glasses','armor','santa') then raise exception 'Некорректный аксессуар Hikari.'; end if;
    update public.bc_pet_accounts
    set skin=v_skin,accessory=v_accessory,updated_at=clock_timestamp()
    where user_id=v_user
    returning skin,accessory,achievements into v_skin,v_accessory,v_achievements;
  end if;

  v_state:=jsonb_build_object(
    'skin',v_skin,
    'accessory',v_accessory,
    'achievements',to_jsonb(coalesce(v_achievements,'{}'::text[]))
  );
  v_response:=jsonb_build_object(
    'state',v_state,
    'result',jsonb_build_object('cosmeticUpdated',v_action='cosmetic_update')
  );
  if v_action<>'load' then
    insert into public.bc_pet_requests(user_id,request_id,action,response)
    values(v_user,p_request_id,v_action,v_response);
    update public.bc_pet_requests
    set response=null
    where user_id=v_user and created_at<clock_timestamp()-interval '7 days' and response is not null;
  end if;
  return v_response;
end;
$function$;
revoke all on function public.bc_pet_action(text,jsonb,uuid) from public,anon;
grant execute on function public.bc_pet_action(text,jsonb,uuid) to authenticated;


-- Retire the old broad legacy importer as well. Only Hikari cosmetics may cross
-- from a pre-retirement local save; companion level, XP, needs and gameplay state
-- remain untouched in the historical archive.
create or replace function public.bc_pet_import_legacy(p_state jsonb)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user uuid:=auth.uid();
  v_account public.bc_pet_accounts%rowtype;
  v_skin text;
  v_accessory text;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.' using errcode='42501'; end if;
  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  if p_state is null or jsonb_typeof(p_state)<>'object' or pg_column_size(p_state)>16384 then
    raise exception 'Некорректные данные внешнего вида Hikari.';
  end if;

  insert into public.bc_pet_accounts(user_id) values(v_user) on conflict(user_id) do nothing;
  select * into v_account from public.bc_pet_accounts where user_id=v_user for update;

  if v_account.legacy_imported_at is not null then
    return jsonb_build_object('imported',false,'reason','already_imported');
  end if;
  if v_account.skin<>'standard' or v_account.accessory<>'none' then
    update public.bc_pet_accounts set legacy_imported_at=clock_timestamp()
    where user_id=v_user;
    return jsonb_build_object('imported',false,'reason','server_progress_exists');
  end if;

  v_skin:=coalesce(p_state->>'skin','standard');
  v_accessory:=coalesce(p_state->>'accessory','none');
  if v_skin not in ('standard','carbon','frost','inferno','royal') then
    v_skin:='standard';
  end if;
  if v_accessory not in ('none','crown','glasses','armor','santa') then
    v_accessory:='none';
  end if;

  update public.bc_pet_accounts
  set skin=v_skin,accessory=v_accessory,legacy_imported_at=clock_timestamp(),updated_at=clock_timestamp()
  where user_id=v_user;

  return jsonb_build_object(
    'imported',true,
    'state',jsonb_build_object('skin',v_skin,'accessory',v_accessory)
  );
end;
$function$;
revoke all on function public.bc_pet_import_legacy(jsonb) from public,anon;
grant execute on function public.bc_pet_import_legacy(jsonb) to authenticated;
