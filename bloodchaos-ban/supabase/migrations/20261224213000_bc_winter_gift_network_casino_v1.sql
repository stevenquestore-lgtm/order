create table if not exists public.bc_winter_gift_network_state (
  singleton boolean primary key default true check (singleton),
  event_id uuid, visitor text, starts_at timestamptz, ends_at timestamptz,
  next_drop_at timestamptz not null default (clock_timestamp() + interval '30 seconds'),
  updated_at timestamptz not null default clock_timestamp()
);
insert into public.bc_winter_gift_network_state(singleton) values(true) on conflict(singleton) do nothing;
create table if not exists public.bc_winter_gift_casino_runs (
  id uuid primary key default extensions.gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  gift_event_id uuid not null, stake bigint not null check(stake>0),
  bank numeric(30,0) not null check(bank>=0), rounds integer not null default 0 check(rounds>=0),
  status text not null default 'open' check(status in ('open','lost','cashed_out')),
  last_request_id uuid, last_response jsonb,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  unique(user_id,gift_event_id)
);
create index if not exists bc_winter_gift_casino_user_status_idx on public.bc_winter_gift_casino_runs(user_id,status);
alter table public.bc_winter_gift_network_state enable row level security;
alter table public.bc_winter_gift_casino_runs enable row level security;
revoke all on public.bc_winter_gift_network_state from anon,authenticated;
revoke all on public.bc_winter_gift_casino_runs from anon,authenticated;
create or replace function public.bc_winter_gift_network_action(p_action text default 'sync',p_event_id uuid default null,p_request_id uuid default null,p_run_id uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $function$
declare
 v_action text:=lower(coalesce(p_action,'sync'));v_user uuid:=auth.uid();
 v_state public.bc_winter_gift_network_state%rowtype;v_roll integer;v_visitor text;
 v_claim jsonb;v_claim_row public.bc_winter_wonder_claims%rowtype;
 v_account public.bc_coin_accounts%rowtype;v_run public.bc_winter_gift_casino_runs%rowtype;
 v_result text;v_new_bank numeric(30,0);v_amount bigint;
begin
 if v_action='sync' then
  insert into public.bc_winter_gift_network_state(singleton) values(true) on conflict(singleton) do nothing;
  select * into v_state from public.bc_winter_gift_network_state where singleton=true for update;
  if v_state.next_drop_at<=clock_timestamp() and (v_state.ends_at is null or v_state.ends_at<=clock_timestamp()) then
   v_roll:=floor(random()*100)::integer;
   v_visitor:=case when v_roll<44 then 'santa' when v_roll<88 then 'maiden' else 'courier' end;
   update public.bc_winter_gift_network_state set event_id=extensions.gen_random_uuid(),visitor=v_visitor,
    starts_at=clock_timestamp(),ends_at=clock_timestamp()+interval '18 seconds',
    next_drop_at=clock_timestamp()+interval '75 seconds'+random()*interval '75 seconds',
    updated_at=clock_timestamp() where singleton=true returning * into v_state;
  end if;
  return jsonb_build_object('serverTime',clock_timestamp(),'event',
   case when v_state.ends_at>clock_timestamp() then jsonb_build_object('id',v_state.event_id,'visitor',v_state.visitor,'startsAt',v_state.starts_at,'endsAt',v_state.ends_at) else null end,
   'nextDropAt',v_state.next_drop_at);
 end if;
 if v_user is null then raise exception 'Войди в аккаунт, чтобы получить подарок и играть в зимнее казино.' using errcode='42501'; end if;
 if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
 if v_action='claim' then
  if p_event_id is null then raise exception 'Не указан ID общего подарка.'; end if;
  select * into v_state from public.bc_winter_gift_network_state where singleton=true;
  if v_state.event_id is distinct from p_event_id or v_state.ends_at is null or v_state.ends_at<=clock_timestamp() then
   raise exception 'Этот подарок уже улетел. Лови следующий общий дроп.';
  end if;
  v_claim:=public.bc_winter_wonder_action('claim',p_event_id);return v_claim;
 end if;
 if v_action='casino_start' then
  if p_event_id is null then raise exception 'Не указан подарок для игры.'; end if;
  select * into v_claim_row from public.bc_winter_wonder_claims where user_id=v_user and request_id=p_event_id;
  if not found then raise exception 'Сначала получи этот подарок.'; end if;
  select * into v_run from public.bc_winter_gift_casino_runs where user_id=v_user and gift_event_id=p_event_id;
  if found then return jsonb_build_object('runId',v_run.id,'stake',v_run.stake,'bank',v_run.bank,'rounds',v_run.rounds,'status',v_run.status,'replayed',true); end if;
  perform 1 from public.profiles where id=v_user for update;
  insert into public.bc_coin_accounts(user_id) values(v_user) on conflict(user_id) do nothing;
  select * into v_account from public.bc_coin_accounts where user_id=v_user for update;
  v_amount:=v_claim_row.bcoin_awarded::bigint;
  if v_amount<=0 or v_account.balance<v_amount then raise exception 'На балансе уже недостаточно BCoin для ставки из подарка.'; end if;
  update public.bc_coin_accounts set balance=balance-v_amount,lifetime_spent=lifetime_spent+v_amount,updated_at=clock_timestamp() where user_id=v_user returning * into v_account;
  insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
   values(v_user,-v_amount,v_account.balance,'spend','winter_gift_casino','winter-casino-stake:'||p_event_id::text,'Ставка зимнего подарка в казино');
  insert into public.bc_winter_gift_casino_runs(user_id,gift_event_id,stake,bank) values(v_user,p_event_id,v_amount,v_amount) returning * into v_run;
  return jsonb_build_object('runId',v_run.id,'stake',v_run.stake,'bank',v_run.bank,'rounds',v_run.rounds,'status',v_run.status,'replayed',false);
 end if;
 if v_action='casino_roll' then
  if p_run_id is null or p_request_id is null then raise exception 'Не хватает данных раунда.'; end if;
  select * into v_run from public.bc_winter_gift_casino_runs where id=p_run_id and user_id=v_user for update;
  if not found then raise exception 'Раунд не найден.'; end if;
  if v_run.last_request_id=p_request_id and v_run.last_response is not null then return v_run.last_response; end if;
  if v_run.status<>'open' then raise exception 'Раунд уже завершён. Забери доступный выигрыш или начни новую игру.'; end if;
  v_roll:=floor((('x'||encode(extensions.gen_random_bytes(4),'hex'))::bit(32)::bigint)::numeric*100/4294967296)::integer;
  if v_roll<50 then v_result:='continue';v_new_bank:=v_run.bank;
  elsif v_roll<80 then v_result:='burn';v_new_bank:=0;
  else v_result:='x5';v_new_bank:=v_run.bank*5;end if;
  if v_new_bank>999999999999999999999999999999 then raise exception 'Достигнут технический предел банка. Забери выигрыш.';end if;
  update public.bc_winter_gift_casino_runs set bank=v_new_bank,rounds=rounds+1,status=case when v_result='burn' then 'lost' else 'open' end,
   last_request_id=p_request_id,last_response=jsonb_build_object('result',v_result,'bank',v_new_bank,'rounds',v_run.rounds+1,'status',case when v_result='burn' then 'lost' else 'open' end),
   updated_at=clock_timestamp() where id=v_run.id returning * into v_run;
  return v_run.last_response;
 end if;
 if v_action='casino_cashout' then
  if p_run_id is null then raise exception 'Не указан раунд.'; end if;
  select * into v_run from public.bc_winter_gift_casino_runs where id=p_run_id and user_id=v_user for update;
  if not found then raise exception 'Раунд не найден.'; end if;
  if v_run.status='lost' then return jsonb_build_object('status','lost','paid',0,'bank',0); end if;
  if v_run.status='cashed_out' then return jsonb_build_object('status','cashed_out','paid',v_run.bank,'bank',v_run.bank,'replayed',true); end if;
  if v_run.bank>9223372036854775807 then raise exception 'Слишком большой выигрыш для зачисления. Забери банк до продолжения.'; end if;
  v_amount:=v_run.bank::bigint;
  insert into public.bc_coin_accounts(user_id) values(v_user) on conflict(user_id) do nothing;
  select * into v_account from public.bc_coin_accounts where user_id=v_user for update;
  update public.bc_coin_accounts set balance=balance+v_amount,lifetime_earned=lifetime_earned+v_amount,updated_at=clock_timestamp() where user_id=v_user returning * into v_account;
  insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
   values(v_user,v_amount,v_account.balance,'earn','winter_gift_casino','winter-casino-payout:'||v_run.id::text,'Выигрыш зимнего казино');
  update public.bc_winter_gift_casino_runs set status='cashed_out',updated_at=clock_timestamp() where id=v_run.id;
  return jsonb_build_object('status','cashed_out','paid',v_amount,'balance',v_account.balance,'rounds',v_run.rounds);
 end if;
 raise exception 'Неизвестное действие зимней сети подарков.';
end;$function$;
revoke all on function public.bc_winter_gift_network_action(text,uuid,uuid,uuid) from public;
grant execute on function public.bc_winter_gift_network_action(text,uuid,uuid,uuid) to anon,authenticated;