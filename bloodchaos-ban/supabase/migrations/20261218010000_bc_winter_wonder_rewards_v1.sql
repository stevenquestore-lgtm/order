-- WINTER WONDER 2.0: server-authoritative holiday rewards and persistent album.
create table if not exists public.bc_winter_wonder_claims (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  rarity text not null check (rarity in ('common','rare','epic','legendary','mythic')),
  reward_code text not null,
  reward_title text not null,
  bcoin_awarded integer not null default 0 check (bcoin_awarded >= 0),
  created_at timestamptz not null default clock_timestamp(),
  unique(user_id, request_id)
);
alter table public.bc_winter_wonder_claims enable row level security;
revoke all on public.bc_winter_wonder_claims from public, anon, authenticated;

create or replace function public.bc_winter_wonder_action(
  p_action text default 'load',
  p_request_id uuid default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_action text := lower(coalesce(p_action,'load'));
  v_roll integer;
  v_rarity text;
  v_code text;
  v_title text;
  v_coins integer;
  v_claim public.bc_winter_wonder_claims%rowtype;
  v_account public.bc_coin_accounts%rowtype;
  v_history jsonb;
begin
  if v_user is null then raise exception 'Войди в аккаунт, чтобы получить новогодний подарок.' using errcode='42501'; end if;
  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if exists (select 1 from public.bc_user_sanctions s where s.user_id=v_user and s.kind='account_lock' and s.revoked_at is null and (s.expires_at is null or s.expires_at>clock_timestamp())) then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  insert into public.bc_coin_accounts(user_id) values(v_user) on conflict(user_id) do nothing;
  select * into v_account from public.bc_coin_accounts where user_id=v_user for update;

  if v_action='load' then
    select coalesce(jsonb_agg(jsonb_build_object(
      'rarity',q.rarity,'rewardCode',q.reward_code,'title',q.reward_title,
      'bcoin',q.bcoin_awarded,'createdAt',q.created_at
    ) order by q.created_at desc),'[]'::jsonb)
    into v_history
    from (select * from public.bc_winter_wonder_claims where user_id=v_user order by created_at desc limit 100) q;
    return jsonb_build_object('balance',v_account.balance,'album',v_history,
      'totalClaims',(select count(*) from public.bc_winter_wonder_claims where user_id=v_user));
  end if;
  if v_action<>'claim' then raise exception 'Неизвестное действие зимнего события.'; end if;
  if p_request_id is null then raise exception 'Не передан идентификатор подарка.'; end if;

  select * into v_claim from public.bc_winter_wonder_claims
    where user_id=v_user and request_id=p_request_id;
  if found then
    return jsonb_build_object('claimed',true,'replayed',true,'rarity',v_claim.rarity,
      'rewardCode',v_claim.reward_code,'title',v_claim.reward_title,
      'bcoin',v_claim.bcoin_awarded,'balance',v_account.balance);
  end if;

  v_roll := floor((('x'||encode(extensions.gen_random_bytes(4),'hex'))::bit(32)::bigint)::numeric * 10000 / 4294967296)::integer;
  if v_roll<7000 then
    v_rarity:='common'; v_code:='winter_jolly'; v_title:='Новогодний сюрприз'; v_coins:=25;
  elsif v_roll<9000 then
    v_rarity:='rare'; v_code:='winter_music'; v_title:='Музыкальный подарок'; v_coins:=75;
  elsif v_roll<9700 then
    v_rarity:='epic'; v_code:='winter_frost_emblem'; v_title:='Ледяная эмблема'; v_coins:=150;
  elsif v_roll<9950 then
    v_rarity:='legendary'; v_code:='winter_gold_relic'; v_title:='Золотая зимняя реликвия'; v_coins:=350;
  else
    v_rarity:='mythic'; v_code:='winter_heart_of_snow'; v_title:='Сердце зимы'; v_coins:=1000;
  end if;

  update public.bc_coin_accounts
    set balance=balance+v_coins,lifetime_earned=lifetime_earned+v_coins,updated_at=clock_timestamp()
    where user_id=v_user returning * into v_account;
  insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
    values(v_user,v_coins,v_account.balance,'earn','winter_wonder',
      'winter-wonder:'||p_request_id::text,'Награда WINTER WONDER 2.0: '||v_title);
  insert into public.bc_winter_wonder_claims(user_id,request_id,rarity,reward_code,reward_title,bcoin_awarded)
    values(v_user,p_request_id,v_rarity,v_code,v_title,v_coins) returning * into v_claim;

  return jsonb_build_object('claimed',true,'replayed',false,'rarity',v_rarity,
    'rewardCode',v_code,'title',v_title,'bcoin',v_coins,'balance',v_account.balance);
end;
$$;
revoke all on function public.bc_winter_wonder_action(text,uuid) from public, anon;
grant execute on function public.bc_winter_wonder_action(text,uuid) to authenticated;
