-- Expand profile-frame cosmetics while keeping ownership and equip server-authoritative.
alter table public.bc_coin_catalog drop constraint if exists bc_coin_catalog_category_check;
-- Preserve any existing category values while allowing additional profile-frame cosmetics.
alter table public.bc_coin_catalog
  add constraint bc_coin_catalog_category_check
  check (category in ('collectible','characters','holiday','profile'));

insert into public.bc_coin_catalog
  (id,title,description,price,category,rarity,reward_type,active,max_per_user,sort_order)
values
  ('commander_frost_frame','РАМКА КОМАНДИРА · FROST','Ледяная рамка профиля с холодным свечением. Эпическая серия FROST.',260,'profile','epic','collectible',true,1,5),
  ('commander_ember_frame','РАМКА КОМАНДИРА · EMBER','Огненная рамка профиля с янтарным свечением. Легендарная серия EMBER.',320,'profile','legendary','collectible',true,1,6),
  ('commander_void_frame','РАМКА КОМАНДИРА · VOID','Тёмная рамка профиля с фиолетовой аурой. Легендарная серия VOID.',450,'profile','legendary','collectible',true,1,7)
on conflict (id) do update set
  title=excluded.title,description=excluded.description,price=excluded.price,
  category=excluded.category,rarity=excluded.rarity,reward_type=excluded.reward_type,
  active=true,max_per_user=1,sort_order=excluded.sort_order;

create or replace function public.bc_coin_equipment_action(
  p_action text,
  p_item_id text default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_action text := lower(trim(coalesce(p_action, '')));
  v_item_id text;
begin
  if v_user is null then
    raise exception 'Войди в аккаунт, чтобы управлять экипировкой.' using errcode = '42501';
  end if;

  perform 1 from public.profiles p where p.id = v_user for update;
  if not found then
    raise exception 'Профиль командира не найден.';
  end if;

  if public.bc_user_is_restricted('account_lock') then
    raise exception 'Аккаунт ограничен.' using errcode = '42501';
  end if;

  if v_action = 'load' then
    select e.item_id into v_item_id
    from public.bc_coin_equipment e
    where e.user_id = v_user and e.slot = 'profile_frame';
    return jsonb_build_object('equipped_frame', v_item_id);
  elsif v_action = 'equip' then
    v_item_id := nullif(trim(coalesce(p_item_id, '')), '');
    if v_item_id is null then
      raise exception 'Не выбрана рамка профиля.';
    end if;

    if not exists (
      select 1 from public.bc_coin_catalog c
      where c.id = v_item_id and c.active and c.category = 'profile'
    ) then
      raise exception 'Этот предмет нельзя использовать как рамку профиля.';
    end if;

    if not exists (
      select 1 from public.bc_coin_inventory i
      where i.user_id = v_user and i.item_id = v_item_id
    ) then
      raise exception 'Сначала получи эту награду на витрине.';
    end if;

    insert into public.bc_coin_equipment(user_id, slot, item_id, updated_at)
    values (v_user, 'profile_frame', v_item_id, clock_timestamp())
    on conflict (user_id, slot) do update
      set item_id = excluded.item_id, updated_at = excluded.updated_at;

    return jsonb_build_object('equipped', true, 'equipped_frame', v_item_id);
  elsif v_action = 'unequip' then
    delete from public.bc_coin_equipment
    where user_id = v_user and slot = 'profile_frame';
    return jsonb_build_object('equipped', false, 'equipped_frame', null);
  else
    raise exception 'Неизвестное действие экипировки.';
  end if;
end;
$$;

revoke all on function public.bc_coin_equipment_action(text,text) from public, anon;
grant execute on function public.bc_coin_equipment_action(text,text) to authenticated;
