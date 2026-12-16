-- BLOODCHAOS BCoin economy v1
create table if not exists public.bc_coin_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  balance bigint not null default 0 check (balance >= 0),
  lifetime_earned bigint not null default 0 check (lifetime_earned >= 0),
  lifetime_spent bigint not null default 0 check (lifetime_spent >= 0),
  daily_date date not null default current_date,
  daily_earned integer not null default 0 check (daily_earned >= 0),
  daily_claimed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.bc_coin_catalog (
  id text primary key,title text not null,description text not null default '',
  price integer not null check (price > 0),category text not null default 'collectible',
  rarity text not null default 'common',reward_type text not null default 'collectible',
  active boolean not null default false,max_per_user integer not null default 1 check (max_per_user > 0),
  sort_order integer not null default 100,created_at timestamptz not null default now()
);
create table if not exists public.bc_coin_inventory (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  item_id text not null references public.bc_coin_catalog(id),
  price_paid integer not null check (price_paid > 0),purchased_at timestamptz not null default now(),
  unique(user_id,item_id)
);
create table if not exists public.bc_coin_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  amount bigint not null check (amount <> 0),balance_after bigint not null check (balance_after >= 0),
  kind text not null check (kind in ('earn','spend','adjustment')),
  source text not null,source_key text not null,description text not null default '',
  created_at timestamptz not null default now(),unique(user_id,source_key)
);
create table if not exists public.bc_coin_requests (
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,action text not null,response jsonb,created_at timestamptz not null default now(),
  primary key(user_id,request_id)
);
alter table public.bc_coin_accounts enable row level security;
alter table public.bc_coin_catalog enable row level security;
alter table public.bc_coin_inventory enable row level security;
alter table public.bc_coin_ledger enable row level security;
alter table public.bc_coin_requests enable row level security;
revoke all on public.bc_coin_accounts,public.bc_coin_catalog,public.bc_coin_inventory,public.bc_coin_ledger,public.bc_coin_requests from anon,authenticated;
insert into public.bc_coin_catalog(id,title,description,price,category,rarity,reward_type,active,max_per_user,sort_order)
values('anime_gold','ANIME GIRL · GOLD','Эксклюзивная золотая коллекционная награда BLOODCHAOS.',300,'characters','legendary','collectible',true,1,10)
on conflict(id) do update set title=excluded.title,description=excluded.description,price=excluded.price,category=excluded.category,rarity=excluded.rarity,reward_type=excluded.reward_type,active=excluded.active,max_per_user=excluded.max_per_user,sort_order=excluded.sort_order;
create or replace function public.bc_coin_action(p_action text,p_payload jsonb default '{}'::jsonb,p_request_id uuid default null)
returns jsonb language plpgsql security definer set search_path=''
as $function$
declare
 v_user uuid:=auth.uid();v_account public.bc_coin_accounts%rowtype;v_item public.bc_coin_catalog%rowtype;
 v_action text:=lower(trim(coalesce(p_action,'')));v_cached jsonb;v_cached_action text;v_response jsonb;
 v_catalog jsonb;v_inventory jsonb;v_ledger jsonb;v_item_id text;v_daily_bonus integer:=5;
begin
 if v_user is null then raise exception 'Войди в аккаунт, чтобы использовать BCoin.' using errcode='42501';end if;
 if p_payload is null or jsonb_typeof(p_payload)<>'object' then raise exception 'Некорректные данные BCoin.';end if;
 if v_action not in ('load','daily_claim','purchase') then raise exception 'Неизвестное действие BCoin.';end if;
 perform 1 from public.profiles p where p.id=v_user for update;
 if not found then raise exception 'Профиль командира не найден.';end if;
 if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501';end if;
 insert into public.bc_coin_accounts(user_id) values(v_user) on conflict(user_id) do nothing;
 select * into v_account from public.bc_coin_accounts where user_id=v_user for update;
 if v_account.daily_date<>current_date then
  update public.bc_coin_accounts set daily_date=current_date,daily_earned=0,daily_claimed=false,updated_at=clock_timestamp()
  where user_id=v_user returning * into v_account;
 end if;
 if v_action='load' then
  select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'title',c.title,'description',c.description,'price',c.price,
   'category',c.category,'rarity',c.rarity,'rewardType',c.reward_type,
   'owned',exists(select 1 from public.bc_coin_inventory i where i.user_id=v_user and i.item_id=c.id)
  ) order by c.sort_order,c.id),'[]'::jsonb) into v_catalog from public.bc_coin_catalog c where c.active;
  select coalesce(jsonb_agg(i.item_id order by i.purchased_at desc),'[]'::jsonb) into v_inventory
   from public.bc_coin_inventory i where i.user_id=v_user;
  select coalesce(jsonb_agg(jsonb_build_object('amount',l.amount,'kind',l.kind,'source',l.source,
   'description',l.description,'createdAt',l.created_at,'balanceAfter',l.balance_after) order by l.created_at desc),'[]'::jsonb)
   into v_ledger from (select * from public.bc_coin_ledger where user_id=v_user order by created_at desc limit 25) l;
  return jsonb_build_object('state',jsonb_build_object('balance',v_account.balance,'earned',v_account.lifetime_earned,
   'spent',v_account.lifetime_spent,'dailyEarned',v_account.daily_earned,'dailyClaimed',v_account.daily_claimed,
   'catalog',v_catalog,'inventory',v_inventory,'ledger',v_ledger));
 end if;
 if p_request_id is null then raise exception 'Не передан идентификатор операции BCoin.';end if;
 insert into public.bc_coin_requests(user_id,request_id,action) values(v_user,p_request_id,v_action) on conflict(user_id,request_id) do nothing;
 select action,response into v_cached_action,v_cached from public.bc_coin_requests
  where user_id=v_user and request_id=p_request_id for update;
 if v_cached_action<>v_action then raise exception 'Идентификатор уже использован для другой операции BCoin.';end if;
 if v_cached is not null then return v_cached;end if;
 if v_action='daily_claim' then
  if v_account.daily_claimed then v_response:=jsonb_build_object('claimed',false,'reason','already_claimed');
  else
   update public.bc_coin_accounts set balance=balance+v_daily_bonus,lifetime_earned=lifetime_earned+v_daily_bonus,
    daily_earned=daily_earned+v_daily_bonus,daily_claimed=true,updated_at=clock_timestamp()
    where user_id=v_user returning * into v_account;
   insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
    values(v_user,v_daily_bonus,v_account.balance,'earn','daily_login','daily:'||current_date::text,'Ежедневный вход');
   v_response:=jsonb_build_object('claimed',true,'reward',v_daily_bonus);
  end if;
 elsif v_action='purchase' then
  v_item_id:=nullif(trim(p_payload->>'item_id'),'');
  if v_item_id is null then raise exception 'Не выбран предмет витрины.';end if;
  select * into v_item from public.bc_coin_catalog c where c.id=v_item_id and c.active for update;
  if not found then raise exception 'Эта награда сейчас недоступна.';end if;
  if (select count(*) from public.bc_coin_inventory i where i.user_id=v_user and i.item_id=v_item.id)>=v_item.max_per_user then
   raise exception 'Эта награда уже есть в твоей коллекции.';
  end if;
  if v_account.balance<v_item.price then raise exception 'Недостаточно BCoin для покупки.';end if;
  update public.bc_coin_accounts set balance=balance-v_item.price,lifetime_spent=lifetime_spent+v_item.price,updated_at=clock_timestamp()
   where user_id=v_user returning * into v_account;
  insert into public.bc_coin_inventory(user_id,item_id,price_paid) values(v_user,v_item.id,v_item.price);
  insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
   values(v_user,-v_item.price,v_account.balance,'spend','store_purchase','purchase:'||v_item.id,'Покупка: '||v_item.title);
  v_response:=jsonb_build_object('purchased',true,'item_id',v_item.id,'title',v_item.title,'price',v_item.price);
 end if;
 update public.bc_coin_requests set response=v_response where user_id=v_user and request_id=p_request_id;
 return v_response||jsonb_build_object('state',jsonb_build_object('balance',v_account.balance,
  'earned',v_account.lifetime_earned,'spent',v_account.lifetime_spent,'dailyEarned',v_account.daily_earned,
  'dailyClaimed',v_account.daily_claimed));
end;$function$;
revoke all on function public.bc_coin_action(text,jsonb,uuid) from public,anon;
grant execute on function public.bc_coin_action(text,jsonb,uuid) to authenticated;
create or replace function public.bc_coin_award_arcade() returns trigger
language plpgsql security definer set search_path=''
as $function$
declare v_account public.bc_coin_accounts%rowtype;v_reward integer;v_balance bigint;
begin
 if old.status is distinct from new.status and new.status='completed' then
  v_reward:=case new.game when 'range' then 5 when 'quiz' then 7 else 0 end;
  if v_reward<=0 then return new;end if;
  insert into public.bc_coin_accounts(user_id) values(new.user_id) on conflict(user_id) do nothing;
  select * into v_account from public.bc_coin_accounts where user_id=new.user_id for update;
  if v_account.daily_date<>current_date then
   update public.bc_coin_accounts set daily_date=current_date,daily_earned=0,daily_claimed=false,updated_at=clock_timestamp()
    where user_id=new.user_id returning * into v_account;
  end if;
  v_reward:=least(v_reward,greatest(0,25-v_account.daily_earned));
  if v_reward<=0 then return new;end if;
  update public.bc_coin_accounts set balance=balance+v_reward,lifetime_earned=lifetime_earned+v_reward,
   daily_earned=daily_earned+v_reward,updated_at=clock_timestamp()
   where user_id=new.user_id returning balance into v_balance;
  insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
   values(new.user_id,v_reward,v_balance,'earn','mini_game','arcade-session:'||new.id::text,
    case new.game when 'range' then 'Завершение боевого тира' else 'Завершение тактической викторины' end)
   on conflict(user_id,source_key) do nothing;
 end if;
 return new;
end;$function$;
revoke all on function public.bc_coin_award_arcade() from public,anon,authenticated;
drop trigger if exists bc_coin_arcade_reward on public.bc_arcade_sessions;
create trigger bc_coin_arcade_reward after update of status on public.bc_arcade_sessions
for each row when (old.status is distinct from new.status and new.status='completed')
execute function public.bc_coin_award_arcade();
