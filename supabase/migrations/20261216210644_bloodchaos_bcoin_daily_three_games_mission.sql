-- Server-authoritative daily mission: complete three confirmed mini-games for +15 BC.
alter table public.bc_coin_accounts add column if not exists daily_mission_claimed boolean not null default false;

CREATE OR REPLACE FUNCTION public.bc_coin_action(p_action text, p_payload jsonb DEFAULT '{}'::jsonb, p_request_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_user uuid:=auth.uid();v_account public.bc_coin_accounts%rowtype;v_item public.bc_coin_catalog%rowtype;
 v_action text:=lower(trim(coalesce(p_action,'')));v_daily_sessions integer:=0;v_cached jsonb;v_cached_action text;v_response jsonb;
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
  update public.bc_coin_accounts set daily_date=current_date,daily_earned=0,daily_claimed=false,daily_mission_claimed=false,updated_at=clock_timestamp()
  where user_id=v_user returning * into v_account;
 end if;
 if v_action='load' then
  select coalesce(a.daily_sessions,0) into v_daily_sessions from public.bc_arcade_accounts a where a.user_id=v_user and a.daily_date=current_date;
  v_daily_sessions:=coalesce(v_daily_sessions,0);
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
   'dailySessions',v_daily_sessions,'dailyMissionClaimed',v_account.daily_mission_claimed,'catalog',v_catalog,'inventory',v_inventory,'ledger',v_ledger));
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
    daily_claimed=true,updated_at=clock_timestamp()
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
  'dailyClaimed',v_account.daily_claimed,'dailyMissionClaimed',v_account.daily_mission_claimed));
end;$function$;


revoke all on function public.bc_coin_action(text,jsonb,uuid) from public,anon;
grant execute on function public.bc_coin_action(text,jsonb,uuid) to authenticated;

CREATE OR REPLACE FUNCTION public.bc_coin_award_arcade()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_account public.bc_coin_accounts%rowtype;v_reward integer;v_balance bigint;v_daily_sessions integer:=0;
begin
 if old.status is distinct from new.status and new.status='completed' then
  v_reward:=case new.game when 'range' then 5 when 'quiz' then 7 else 0 end;
  if v_reward<=0 then return new;end if;
  insert into public.bc_coin_accounts(user_id) values(new.user_id) on conflict(user_id) do nothing;
  select * into v_account from public.bc_coin_accounts where user_id=new.user_id for update;
  if v_account.daily_date<>current_date then
   update public.bc_coin_accounts set daily_date=current_date,daily_earned=0,daily_claimed=false,daily_mission_claimed=false,updated_at=clock_timestamp()
    where user_id=new.user_id returning * into v_account;
  end if;
  v_reward:=least(v_reward,greatest(0,25-v_account.daily_earned));
  if v_reward>0 then
   update public.bc_coin_accounts set balance=balance+v_reward,lifetime_earned=lifetime_earned+v_reward,
    daily_earned=daily_earned+v_reward,updated_at=clock_timestamp()
    where user_id=new.user_id returning balance into v_balance;
   insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
    values(new.user_id,v_reward,v_balance,'earn','mini_game','arcade-session:'||new.id::text,
     case new.game when 'range' then 'Завершение боевого тира' else 'Завершение тактической викторины' end)
    on conflict(user_id,source_key) do nothing;
  end if;
  select coalesce(a.daily_sessions,0) into v_daily_sessions from public.bc_arcade_accounts a
   where a.user_id=new.user_id and a.daily_date=current_date;
  if coalesce(v_daily_sessions,0)>=3 and not v_account.daily_mission_claimed then
   update public.bc_coin_accounts set balance=balance+15,lifetime_earned=lifetime_earned+15,
    daily_mission_claimed=true,updated_at=clock_timestamp()
    where user_id=new.user_id returning balance into v_balance;
   insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
    values(new.user_id,15,v_balance,'earn','daily_mission','mission:three-games:'||current_date::text,
     'Ежедневное задание: 3 мини-игры')
    on conflict(user_id,source_key) do nothing;
  end if;
 end if;
 return new;
end;$function$;


revoke all on function public.bc_coin_award_arcade() from public,anon,authenticated;
