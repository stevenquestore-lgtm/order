-- HIKARI: DURAK · isolated server-authoritative game and generous capped BCoin rewards.
create table if not exists public.bc_hikari_durak_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'active' check (status in ('active','completed','abandoned','expired')),
  state jsonb not null,
  turn_count integer not null default 0 check (turn_count >= 0),
  winner text check (winner in ('player','ai')),
  reward_bc integer not null default 0 check (reward_bc between 0 and 400),
  reward_reason text not null default 'not_a_win' check (reward_reason in ('not_a_win','awarded','daily_cap','too_fast')),
  started_at timestamptz not null default clock_timestamp(),
  finished_at timestamptz,
  updated_at timestamptz not null default clock_timestamp()
);
create index if not exists bc_hikari_durak_sessions_user_active_idx
  on public.bc_hikari_durak_sessions(user_id,started_at desc) where status='active';
create table if not exists public.bc_hikari_durak_daily (
  user_id uuid not null references auth.users(id) on delete cascade,
  reward_date date not null default current_date,
  wins integer not null default 0 check (wins between 0 and 3),
  rewarded_bc integer not null default 0 check (rewarded_bc between 0 and 1050),
  primary key(user_id,reward_date)
);
create table if not exists public.bc_hikari_durak_requests (
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  action text not null,
  response jsonb,
  created_at timestamptz not null default clock_timestamp(),
  primary key(user_id,request_id)
);
alter table public.bc_hikari_durak_sessions enable row level security;
alter table public.bc_hikari_durak_daily enable row level security;
alter table public.bc_hikari_durak_requests enable row level security;
revoke all on public.bc_hikari_durak_sessions,public.bc_hikari_durak_daily,public.bc_hikari_durak_requests from public,anon,authenticated;

create or replace function public.bc_hikari_durak_action_snapshot(p_state jsonb)
returns jsonb language sql immutable security definer set search_path=''
as $function$
  select jsonb_build_object(
    'playerHand',coalesce(p_state->'player_hand','[]'::jsonb),
    'aiHandCount',jsonb_array_length(coalesce(p_state->'ai_hand','[]'::jsonb)),
    'deckCount',jsonb_array_length(coalesce(p_state->'deck','[]'::jsonb)),
    'trumpSuit',p_state->'trump_suit',
    'phase',p_state->'phase',
    'table',coalesce(p_state->'table','[]'::jsonb),
    'message',coalesce(p_state->'message','""'::jsonb),
    'winner',p_state->'winner'
  );
$function$;
create or replace function public.bc_hikari_durak_action(
  p_action text, p_payload jsonb default '{}'::jsonb, p_request_id uuid default null
) returns jsonb
language plpgsql security definer set search_path=''
as $function$
declare
  v_user uuid:=auth.uid();
  v_session public.bc_hikari_durak_sessions%rowtype;
  v_action text:=lower(trim(coalesce(p_action,'')));
  v_cached jsonb;
  v_request_action text;
  v_response jsonb;
  v_state jsonb;
  v_deck integer[];
  v_ph integer[];
  v_ah integer[];
  v_card integer;
  v_attack integer;
  v_cover integer;
  v_trump integer;
  v_phase text;
  v_ai_can_cover boolean;
  v_player_can_cover boolean;
  v_winner text;
  v_reward integer:=0;
  v_reward_reason text:='not_a_win';
  v_daily_wins integer:=0;
  v_elapsed integer:=0;
  v_hand_count integer;
  v_balance bigint;
  v_session_id uuid;
  v_table jsonb;
  v_i integer;
begin
  if v_user is null then raise exception 'Войди в аккаунт, чтобы играть за BCoin.' using errcode='42501'; end if;
  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  if p_payload is null or jsonb_typeof(p_payload)<>'object' then raise exception 'Некорректные данные игры.'; end if;
  if v_action not in ('start','load','attack','defend','pickup','abandon') then raise exception 'Неизвестное действие игры.'; end if;

  if v_action='start' then
    if p_request_id is null then raise exception 'Не передан идентификатор запуска.'; end if;
    insert into public.bc_hikari_durak_requests(user_id,request_id,action)
      values(v_user,p_request_id,v_action) on conflict do nothing;
    select action,response into v_request_action,v_cached from public.bc_hikari_durak_requests
      where user_id=v_user and request_id=p_request_id for update;
    if v_request_action<>v_action then raise exception 'Идентификатор запроса уже использован.'; end if;
    if v_cached is not null then return v_cached; end if;
    update public.bc_hikari_durak_sessions set status='expired',finished_at=clock_timestamp()
      where user_id=v_user and status='active' and started_at<clock_timestamp()-interval '30 minutes';
    if exists(select 1 from public.bc_hikari_durak_sessions where user_id=v_user and status='active') then
      raise exception 'У тебя уже есть незавершённая партия. Вернись к ней или закрой её.';
    end if;
    select array_agg(card order by random()) into v_deck from generate_series(0,35) card;
    v_ph:=v_deck[1:6]; v_ah:=v_deck[7:12]; v_deck:=v_deck[13:36];
    v_trump:=v_deck[cardinality(v_deck)]/9;
    -- The player with the lowest trump opens; ties are broken by the first card.
    if coalesce((select min(x%9) from unnest(v_ph) x where x/9=v_trump),99)
       <= coalesce((select min(x%9) from unnest(v_ah) x where x/9=v_trump),99) then
      v_phase:='player_attack';
    else v_phase:='ai_attack'; end if;
    v_state:=jsonb_build_object('deck',to_jsonb(v_deck),'player_hand',to_jsonb(v_ph),
      'ai_hand',to_jsonb(v_ah),'trump_suit',v_trump,'phase',v_phase,'table','[]'::jsonb,
      'message','Карты розданы. Удачи, командир!');
    if v_phase='ai_attack' then
      select x into v_attack from unnest(v_ah) x order by case when x/9=v_trump then 1 else 0 end,x%9 limit 1;
      v_ah:=array_remove(v_ah,v_attack);
      v_table:=jsonb_build_array(jsonb_build_object('attack',v_attack,'defense',null));
      v_phase:='player_defend';
      v_state:=jsonb_set(v_state,'{phase}',to_jsonb(v_phase),true);
      v_state:=jsonb_set(v_state,'{table}',v_table,true);
      v_state:=jsonb_set(v_state,'{ai_hand}',to_jsonb(v_ah),true);
      v_state:=jsonb_set(v_state,'{message}',to_jsonb('Хикари открывает атаку. Твоя защита!'::text),true);
    end if;
    insert into public.bc_hikari_durak_sessions(user_id,state) values(v_user,v_state) returning * into v_session;
    v_response:=jsonb_build_object('session_id',v_session.id,'game',public.bc_hikari_durak_action_snapshot(v_state));
    update public.bc_hikari_durak_requests set response=v_response where user_id=v_user and request_id=p_request_id;
    return v_response;
  end if;

  begin v_session_id:=nullif(p_payload->>'session_id','')::uuid;
  exception when others then raise exception 'Некорректная игровая сессия.'; end;
  if v_session_id is null then raise exception 'Игровая сессия не найдена.'; end if;
  select * into v_session from public.bc_hikari_durak_sessions
    where id=v_session_id and user_id=v_user for update;
  if not found then raise exception 'Игровая сессия не найдена.'; end if;
  if v_action='load' then
    return jsonb_build_object('session_id',v_session.id,'status',v_session.status,
      'game',public.bc_hikari_durak_action_snapshot(v_session.state),
      'winner',v_session.winner,'reward_bc',v_session.reward_bc,'reward_reason',v_session.reward_reason);
  end if;
  if v_action='abandon' then
    if v_session.status='active' then
      update public.bc_hikari_durak_sessions set status='abandoned',finished_at=clock_timestamp(),updated_at=clock_timestamp()
        where id=v_session.id;
    end if;
    return jsonb_build_object('ok',true,'status','abandoned');
  end if;
  if p_request_id is null then raise exception 'Не передан идентификатор хода.'; end if;
  insert into public.bc_hikari_durak_requests(user_id,request_id,action)
    values(v_user,p_request_id,v_action) on conflict do nothing;
  select action,response into v_request_action,v_cached from public.bc_hikari_durak_requests
    where user_id=v_user and request_id=p_request_id for update;
  if v_request_action<>v_action then raise exception 'Идентификатор запроса уже использован.'; end if;
  if v_cached is not null then return v_cached; end if;
  if v_session.status<>'active' then raise exception 'Эта партия уже завершена.'; end if;
  if v_session.started_at<clock_timestamp()-interval '30 minutes' then
    update public.bc_hikari_durak_sessions set status='expired',finished_at=clock_timestamp() where id=v_session.id;
    raise exception 'Время партии истекло. Начни новую игру.';
  end if;

  v_state:=v_session.state;
  select coalesce(array_agg(value::integer),'{}'::integer[]) into v_deck from jsonb_array_elements_text(v_state->'deck');
  select coalesce(array_agg(value::integer),'{}'::integer[]) into v_ph from jsonb_array_elements_text(v_state->'player_hand');
  select coalesce(array_agg(value::integer),'{}'::integer[]) into v_ah from jsonb_array_elements_text(v_state->'ai_hand');
  v_trump:=(v_state->>'trump_suit')::integer;
  v_phase:=v_state->>'phase';
  v_table:=coalesce(v_state->'table','[]'::jsonb);

  if v_action='attack' then
    if v_phase<>'player_attack' then raise exception 'Сейчас не твой ход атаки.'; end if;
    begin v_card:=(p_payload->>'card')::integer; exception when others then raise exception 'Выбери карту для атаки.'; end;
    if not (v_card=any(v_ph)) then raise exception 'Этой карты нет на руке.'; end if;
    if jsonb_array_length(v_table)>0 then raise exception 'Сначала заверши текущую атаку.'; end if;
    v_ph:=array_remove(v_ph,v_card);
    v_table:=jsonb_build_array(jsonb_build_object('attack',v_card,'defense',null));
    select x into v_cover from unnest(v_ah) x
      where ((x/9=v_card/9 and x%9>v_card%9) or (x/9=v_trump and v_card/9<>v_trump)
        or (x/9=v_trump and v_card/9=v_trump and x%9>v_card%9))
      order by case when x/9=v_trump then 1 else 0 end,x%9 limit 1;
    if v_cover is null then
      v_ah:=array_append(v_ah,v_card);
      v_state:=jsonb_set(v_state,'{message}',to_jsonb('Хикари не смогла отбиться и забирает карту!'::text));
      v_phase:='player_attack';
      -- The attacker keeps the initiative when the defender picks up.
      for v_i in 1..2 loop
        if cardinality(v_deck)=0 then exit; end if;
        if v_i=1 and cardinality(v_ph)<6 then v_ph:=array_append(v_ph,v_deck[1]);
        elsif v_i=2 and cardinality(v_ah)<6 then v_ah:=array_append(v_ah,v_deck[1]);
        else continue; end if;
        v_deck:=case when cardinality(v_deck)>1 then v_deck[2:cardinality(v_deck)] else '{}'::integer[] end;
      end loop;
    else
      v_ah:=array_remove(v_ah,v_cover);
      v_state:=jsonb_set(v_state,'{message}',to_jsonb('Хикари отбилась. Теперь её атака!'::text));
      v_phase:='ai_attack';
      if cardinality(v_deck)>0 and cardinality(v_ph)<6 then v_ph:=array_append(v_ph,v_deck[1]);v_deck:=case when cardinality(v_deck)>1 then v_deck[2:cardinality(v_deck)] else '{}'::integer[] end; end if;
      if cardinality(v_deck)>0 and cardinality(v_ah)<6 then v_ah:=array_append(v_ah,v_deck[1]);v_deck:=case when cardinality(v_deck)>1 then v_deck[2:cardinality(v_deck)] else '{}'::integer[] end; end if;
    end if;
    v_table:='[]'::jsonb;
  elsif v_action='defend' then
    if v_phase<>'player_defend' then raise exception 'Сейчас не время защищаться.'; end if;
    begin v_card:=(p_payload->>'card')::integer; exception when others then raise exception 'Выбери карту для защиты.'; end;
    v_attack:=(v_table->0->>'attack')::integer;
    if not (v_card=any(v_ph)) then raise exception 'Этой карты нет на руке.'; end if;
    if not ((v_card/9=v_attack/9 and v_card%9>v_attack%9)
      or (v_card/9=v_trump and v_attack/9<>v_trump)
      or (v_card/9=v_trump and v_attack/9=v_trump and v_card%9>v_attack%9)) then
      raise exception 'Этой картой нельзя побить атаку.';
    end if;
    v_ph:=array_remove(v_ph,v_card);
    v_table:='[]'::jsonb;v_phase:='player_attack';
    if cardinality(v_deck)>0 and cardinality(v_ah)<6 then v_ah:=array_append(v_ah,v_deck[1]);v_deck:=case when cardinality(v_deck)>1 then v_deck[2:cardinality(v_deck)] else '{}'::integer[] end; end if;
    if cardinality(v_deck)>0 and cardinality(v_ph)<6 then v_ph:=array_append(v_ph,v_deck[1]);v_deck:=case when cardinality(v_deck)>1 then v_deck[2:cardinality(v_deck)] else '{}'::integer[] end; end if;
    v_state:=jsonb_set(v_state,'{message}',to_jsonb('Красиво отбился! Твой ход.'::text));
  elsif v_action='pickup' then
    if v_phase<>'player_defend' then raise exception 'Сейчас нельзя брать карты.'; end if;
    v_attack:=(v_table->0->>'attack')::integer;
    v_ph:=array_append(v_ph,v_attack);
    v_table:='[]'::jsonb;v_phase:='ai_attack';
    if cardinality(v_deck)>0 and cardinality(v_ah)<6 then v_ah:=array_append(v_ah,v_deck[1]);v_deck:=case when cardinality(v_deck)>1 then v_deck[2:cardinality(v_deck)] else '{}'::integer[] end; end if;
    if cardinality(v_deck)>0 and cardinality(v_ph)<6 then v_ph:=array_append(v_ph,v_deck[1]);v_deck:=case when cardinality(v_deck)>1 then v_deck[2:cardinality(v_deck)] else '{}'::integer[] end; end if;
    v_state:=jsonb_set(v_state,'{message}',to_jsonb('Ты забрал карту. Хикари продолжает атаку.'::text));
  end if;

  -- Hikari takes her turn after the player has completed a defense or pickup,
  -- and immediately after she successfully defends the player's attack.
  if v_phase='ai_attack' and v_action in ('attack','defend','pickup') then
    if cardinality(v_ah)>0 then
      select x into v_attack from unnest(v_ah) x
        order by case when x/9=v_trump then 1 else 0 end,x%9 limit 1;
      v_ah:=array_remove(v_ah,v_attack);
      v_table:=jsonb_build_array(jsonb_build_object('attack',v_attack,'defense',null));
      v_phase:='player_defend';
      v_state:=jsonb_set(v_state,'{message}',to_jsonb('Хикари атакует. Твоя защита!'::text),true);
    else v_phase:='player_attack'; end if;
  end if;

  if cardinality(v_deck)=0 and cardinality(v_ph)=0 and jsonb_array_length(v_table)=0 then v_winner:='player';
  elsif cardinality(v_deck)=0 and cardinality(v_ah)=0 and jsonb_array_length(v_table)=0 then v_winner:='ai';
  else v_winner:=null; end if;

  v_state:=jsonb_set(v_state,'{deck}',to_jsonb(v_deck),true);
  v_state:=jsonb_set(v_state,'{player_hand}',to_jsonb(v_ph),true);
  v_state:=jsonb_set(v_state,'{ai_hand}',to_jsonb(v_ah),true);
  v_state:=jsonb_set(v_state,'{phase}',to_jsonb(case when v_winner is null then v_phase else 'finished' end),true);
  v_state:=jsonb_set(v_state,'{table}',v_table,true);
  v_state:=jsonb_set(v_state,'{winner}',coalesce(to_jsonb(v_winner),'null'::jsonb),true);
  v_elapsed:=greatest(0,floor(extract(epoch from(clock_timestamp()-v_session.started_at)))::integer);
  update public.bc_hikari_durak_sessions set state=v_state,turn_count=turn_count+1,updated_at=clock_timestamp(),
    status=case when v_winner is not null then 'completed' else 'active' end,
    winner=v_winner,finished_at=case when v_winner is not null then clock_timestamp() else null end
    where id=v_session.id returning * into v_session;

  if v_winner='player' then
    if v_elapsed<60 or v_session.turn_count<5 then
      v_reward_reason:='too_fast';
    else
      insert into public.bc_hikari_durak_daily(user_id,reward_date) values(v_user,current_date) on conflict do nothing;
      select wins into v_daily_wins from public.bc_hikari_durak_daily where user_id=v_user and reward_date=current_date for update;
      if v_daily_wins<3 then
        v_reward:=case v_daily_wins when 0 then 300 when 1 then 350 else 400 end;
        v_reward_reason:='awarded';
        update public.bc_hikari_durak_daily set wins=wins+1,rewarded_bc=rewarded_bc+v_reward
          where user_id=v_user and reward_date=current_date;
        insert into public.bc_coin_accounts(user_id) values(v_user) on conflict do nothing;
        update public.bc_coin_accounts set balance=balance+v_reward,lifetime_earned=lifetime_earned+v_reward,updated_at=clock_timestamp()
          where user_id=v_user returning balance into v_balance;
        insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
          values(v_user,v_reward,v_balance,'earn','hikari_durak','hikari-durak:'||v_session.id::text,
            'Победа над Хикари в Дурак · награда за победу')
          on conflict(user_id,source_key) do nothing;
      else
        v_reward_reason:='daily_cap';
      end if;
    end if;
  end if;
  update public.bc_hikari_durak_sessions set reward_bc=v_reward,reward_reason=v_reward_reason where id=v_session.id;
  v_response:=jsonb_build_object('session_id',v_session.id,'status',v_session.status,
    'game',public.bc_hikari_durak_action_snapshot(v_state),'winner',v_winner,'reward_bc',v_reward,'reward_reason',v_reward_reason);
  update public.bc_hikari_durak_requests set response=v_response where user_id=v_user and request_id=p_request_id;
  return v_response;
end;
$function$;

revoke all on function public.bc_hikari_durak_action(text,jsonb,uuid) from public,anon;
grant execute on function public.bc_hikari_durak_action(text,jsonb,uuid) to authenticated;
revoke all on function public.bc_hikari_durak_action_snapshot(jsonb) from public,anon,authenticated;
