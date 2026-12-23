-- HIKARI DURAK RULES V2: full podkidnoy, perevodnoy and hidden-trump variants.
-- Existing wallets, ledgers and player progress are intentionally untouched.

create or replace function public.bc_hikari_durak_can_beat(p_card integer,p_attack integer,p_trump integer)
returns boolean language sql immutable set search_path=''
as $$
  select p_card is not null and p_attack is not null and (
    (p_card/9=p_attack/9 and p_card%9>p_attack%9)
    or (p_card/9=p_trump and p_attack/9<>p_trump)
    or (p_card/9=p_trump and p_attack/9=p_trump and p_card%9>p_attack%9)
  );
$$;

create or replace function public.bc_hikari_durak_action_snapshot(p_state jsonb)
returns jsonb language sql immutable security definer set search_path=''
as $$
  select jsonb_build_object(
    'playerHand',coalesce(p_state->'player_hand','[]'::jsonb),
    'aiHandCount',jsonb_array_length(coalesce(p_state->'ai_hand','[]'::jsonb)),
    'deckCount',jsonb_array_length(coalesce(p_state->'deck','[]'::jsonb)),
    'trumpSuit',case when coalesce((p_state->>'trump_hidden')::boolean,false) then null else p_state->'trump_suit' end,
    'trumpHidden',coalesce((p_state->>'trump_hidden')::boolean,false),
    'phase',p_state->>'phase',
    'table',coalesce(p_state->'table','[]'::jsonb),
    'message',coalesce(p_state->'message','""'::jsonb),
    'event',coalesce(p_state->'event','""'::jsonb),
    'winner',p_state->'winner',
    'mode',coalesce(p_state->>'mode','podkidnoy'),
    'attackLimit',coalesce((p_state->>'defender_limit')::integer,0),
    'legalAttackCards',coalesce((
      select jsonb_agg(c::integer order by c::integer)
      from jsonb_array_elements_text(coalesce(p_state->'player_hand','[]'::jsonb)) c
      where coalesce(p_state->>'phase','')='player_attack'
        and (
          jsonb_array_length(coalesce(p_state->'table','[]'::jsonb))=0
          or (
            not exists(select 1 from jsonb_array_elements(coalesce(p_state->'table','[]'::jsonb)) e where e->'defense'='null'::jsonb)
            and jsonb_array_length(coalesce(p_state->'table','[]'::jsonb))<coalesce((p_state->>'defender_limit')::integer,0)
            and exists(select 1 from jsonb_array_elements(coalesce(p_state->'table','[]'::jsonb)) e
              where (e->>'attack')::integer%9=c::integer%9
                or (e->'defense'<>'null'::jsonb and (e->>'defense')::integer%9=c::integer%9))
          )
        )
    ),'[]'::jsonb),
    'legalDefenseCards',coalesce((
      select jsonb_agg(c::integer order by c::integer)
      from jsonb_array_elements_text(coalesce(p_state->'player_hand','[]'::jsonb)) c
      where coalesce(p_state->>'phase','')='player_defend'
        and public.bc_hikari_durak_can_beat(c::integer,
          (select (e->>'attack')::integer from jsonb_array_elements(coalesce(p_state->'table','[]'::jsonb)) with ordinality t(e,n)
           where e->'defense'='null'::jsonb order by n limit 1),
          (p_state->>'trump_suit')::integer)
    ),'[]'::jsonb),
    'legalTransferCards',coalesce((
      select jsonb_agg(c::integer order by c::integer)
      from jsonb_array_elements_text(coalesce(p_state->'player_hand','[]'::jsonb)) c
      where coalesce(p_state->>'phase','')='player_defend'
        and coalesce(p_state->>'mode','podkidnoy')='perevodnoy'
        and not exists(select 1 from jsonb_array_elements(coalesce(p_state->'table','[]'::jsonb)) e where e->'defense'<>'null'::jsonb)
        and jsonb_array_length(coalesce(p_state->'player_hand','[]'::jsonb))>jsonb_array_length(coalesce(p_state->'table','[]'::jsonb))+1
        and exists(select 1 from jsonb_array_elements(coalesce(p_state->'table','[]'::jsonb)) e where (e->>'attack')::integer%9=c::integer%9)
    ),'[]'::jsonb),
    'modeLabel',case coalesce(p_state->>'mode','podkidnoy')
      when 'perevodnoy' then 'ПЕРЕВОДНОЙ'
      when 'potainoy' then 'ПОТАЙНОЙ'
      else 'ПОДКИДНОЙ' end,
    'canFinish',coalesce(p_state->>'phase','')='player_attack'
      and jsonb_array_length(coalesce(p_state->'table','[]'::jsonb))>0
      and not exists(select 1 from jsonb_array_elements(coalesce(p_state->'table','[]'::jsonb)) e where e->'defense'='null'::jsonb),
    'canFinishDefense',coalesce(p_state->>'phase','')='player_defend'
      and jsonb_array_length(coalesce(p_state->'table','[]'::jsonb))>0
      and not exists(select 1 from jsonb_array_elements(coalesce(p_state->'table','[]'::jsonb)) e where e->'defense'='null'::jsonb),
    'canPickup',coalesce(p_state->>'phase','')='player_defend'
      and exists(select 1 from jsonb_array_elements(coalesce(p_state->'table','[]'::jsonb)) e where e->'defense'='null'::jsonb),
    'canTransfer',coalesce(p_state->>'phase','')='player_defend'
      and coalesce(p_state->>'mode','podkidnoy')='perevodnoy'
      and not exists(select 1 from jsonb_array_elements(coalesce(p_state->'table','[]'::jsonb)) e where e->'defense'<>'null'::jsonb)
      and jsonb_array_length(coalesce(p_state->'ai_hand','[]'::jsonb))>=jsonb_array_length(coalesce(p_state->'table','[]'::jsonb))+1
      and exists(select 1 from jsonb_array_elements_text(coalesce(p_state->'player_hand','[]'::jsonb)) c
        where exists(select 1 from jsonb_array_elements(coalesce(p_state->'table','[]'::jsonb)) e where (e->>'attack')::integer%9=c::integer%9))
  );
$$;

create or replace function public.bc_hikari_durak_action_legacy(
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
revoke all on function public.bc_hikari_durak_action_legacy(text,jsonb,uuid) from public,anon,authenticated;

create or replace function public.bc_hikari_durak_action(
  p_action text, p_payload jsonb default '{}'::jsonb, p_request_id uuid default null
) returns jsonb
language plpgsql security definer set search_path=''
as $function$
declare
  v_user uuid:=auth.uid();
  v_session public.bc_hikari_durak_sessions%rowtype;
  v_action text:=lower(trim(coalesce(p_action,'')));
  v_mode text;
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
  v_winner text;
  v_reward integer:=0;
  v_reward_reason text:='not_a_win';
  v_daily_wins integer:=0;
  v_elapsed integer:=0;
  v_balance bigint;
  v_session_id uuid;
  v_table jsonb;
  v_entry jsonb;
  v_i integer;
  v_j integer;
  v_open_index integer;
  v_attack_count integer;
  v_defender_limit integer;
  v_player_limit integer;
  v_has_defense boolean;
  v_has_legal_throw boolean;
  v_transfer_card integer;
  v_event text:='none';
  v_message text:='';
  v_hidden boolean;
begin
  if v_user is null then raise exception 'Войди в аккаунт, чтобы играть за BCoin.' using errcode='42501'; end if;
  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  if p_payload is null or jsonb_typeof(p_payload)<>'object' then raise exception 'Некорректные данные игры.'; end if;
  if v_action not in ('start','load','attack','defend','pickup','finish_attack','finish_defense','transfer','abandon') then
    raise exception 'Неизвестное действие игры.';
  end if;

  -- Older APKs send start without a mode; keep their original one-card protocol alive during rollout.
  if v_action='start' and not (p_payload ? 'mode') then
    return public.bc_hikari_durak_action_legacy(p_action,p_payload,p_request_id);
  end if;

  if v_action='start' then
    if p_request_id is null then raise exception 'Не передан идентификатор запуска.'; end if;
    insert into public.bc_hikari_durak_requests(user_id,request_id,action)
      values(v_user,p_request_id,v_action) on conflict do nothing;
    select action,response into v_request_action,v_cached from public.bc_hikari_durak_requests
      where user_id=v_user and request_id=p_request_id for update;
    if v_request_action<>v_action then raise exception 'Идентификатор запроса уже использован.'; end if;
    if v_cached is not null then return v_cached; end if;

    update public.bc_hikari_durak_sessions
      set status='abandoned',finished_at=clock_timestamp(),updated_at=clock_timestamp()
      where user_id=v_user and status='active' and state->>'engine_version' is distinct from '2';
    update public.bc_hikari_durak_sessions
      set status='expired',finished_at=clock_timestamp(),updated_at=clock_timestamp()
      where user_id=v_user and status='active' and state->>'engine_version'='2'
        and started_at<clock_timestamp()-interval '30 minutes';
    v_mode:=coalesce(p_payload->>'mode','podkidnoy');
    if v_mode not in ('podkidnoy','perevodnoy','potainoy') then raise exception 'Неизвестный режим Дурака.'; end if;
    -- Recover an active v2 match even if local storage was cleared or the player changed devices.
    select * into v_session from public.bc_hikari_durak_sessions
      where user_id=v_user and status='active' and state->>'engine_version'='2'
      order by started_at desc limit 1 for update;
    if found then
      v_response:=jsonb_build_object('session_id',v_session.id,'game',public.bc_hikari_durak_action_snapshot(v_session.state));
      update public.bc_hikari_durak_requests set response=v_response where user_id=v_user and request_id=p_request_id;
      return v_response;
    end if;
    select array_agg(card order by random()) into v_deck from generate_series(0,35) card;
    v_ph:=v_deck[1:6]; v_ah:=v_deck[7:12]; v_deck:=v_deck[13:36];
    v_trump:=v_deck[cardinality(v_deck)]/9;
    if coalesce((select min(x%9) from unnest(v_ph) x where x/9=v_trump),99)
       <= coalesce((select min(x%9) from unnest(v_ah) x where x/9=v_trump),99) then
      v_phase:='player_attack';
    else v_phase:='ai_attack';
    end if;
    v_state:=jsonb_build_object(
      'engine_version','2','mode',v_mode,'deck',to_jsonb(v_deck),
      'player_hand',to_jsonb(v_ph),'ai_hand',to_jsonb(v_ah),'trump_suit',v_trump,
      'trump_hidden',v_mode='potainoy','phase',v_phase,'table','[]'::jsonb,
      'defender_limit',0,'player_limit',0,'winner',null,'event','start',
      'message','Карты розданы. Смотрим, кто откроет партию.'
    );
    if v_phase='ai_attack' then
      select x into v_attack from unnest(v_ah) x
        order by case when x/9=v_trump then 1 else 0 end,x%9 limit 1;
      v_ah:=array_remove(v_ah,v_attack);
      v_table:=jsonb_build_array(jsonb_build_object('attack',v_attack,'defense',null));
      v_defender_limit:=least(6,cardinality(v_ph));
      for v_card in
        select x from unnest(v_ah) x
        where x%9=v_attack%9
        order by case when x/9=v_trump then 1 else 0 end,x%9
        limit greatest(0,least(5,v_defender_limit-1))
      loop
        v_ah:=array_remove(v_ah,v_card);
        v_table:=v_table||jsonb_build_array(jsonb_build_object('attack',v_card,'defense',null));
      end loop;
      v_state:=jsonb_set(v_state,'{table}',v_table,true);
      v_state:=jsonb_set(v_state,'{ai_hand}',to_jsonb(v_ah),true);
      v_state:=jsonb_set(v_state,'{phase}','"player_defend"'::jsonb,true);
      v_state:=jsonb_set(v_state,'{defender_limit}',to_jsonb(v_defender_limit),true);
      v_player_limit:=least(6,cardinality(v_ph));
      v_state:=jsonb_set(v_state,'{player_limit}',to_jsonb(v_player_limit),true);
      v_state:=jsonb_set(v_state,'{message}',to_jsonb('Хикари открывает атаку. Смотри на каждую карту и выбирай защиту.'::text),true);
      v_state:=jsonb_set(v_state,'{event}','"hikari_attack"'::jsonb,true);
      if v_mode='potainoy' and exists(
        select 1 from jsonb_array_elements(v_table) e
        where (e->>'attack')::integer/9=v_trump
      ) then v_state:=jsonb_set(v_state,'{trump_hidden}','false'::jsonb,true); end if;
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
  if v_session.state->>'engine_version' is distinct from '2' then
    if v_action='load' and p_payload->>'client_version'='2' then
      return jsonb_build_object('session_id',v_session.id,'status','legacy');
    end if;
    return public.bc_hikari_durak_action_legacy(p_action,p_payload,p_request_id);
  end if;

  if v_action='load' then
    if v_session.status='active' and v_session.state->>'engine_version'<>'2' then
      update public.bc_hikari_durak_sessions set status='abandoned',finished_at=clock_timestamp(),updated_at=clock_timestamp()
        where id=v_session.id;
      return jsonb_build_object('session_id',v_session.id,'status','legacy');
    end if;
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
  if v_session.status<>'active' then raise exception 'Эта партия уже завершена.'; end if;
  if v_session.started_at<clock_timestamp()-interval '30 minutes' then
    update public.bc_hikari_durak_sessions set status='expired',finished_at=clock_timestamp() where id=v_session.id;
    raise exception 'Время партии истекло. Начни новую игру.';
  end if;
  if p_request_id is null then raise exception 'Не передан идентификатор хода.'; end if;
  insert into public.bc_hikari_durak_requests(user_id,request_id,action)
    values(v_user,p_request_id,v_action) on conflict do nothing;
  select action,response into v_request_action,v_cached from public.bc_hikari_durak_requests
    where user_id=v_user and request_id=p_request_id for update;
  if v_request_action<>v_action then raise exception 'Идентификатор запроса уже использован.'; end if;
  if v_cached is not null then return v_cached; end if;

  v_state:=v_session.state;
  select coalesce(array_agg(value::integer),'{}'::integer[]) into v_deck from jsonb_array_elements_text(v_state->'deck');
  select coalesce(array_agg(value::integer),'{}'::integer[]) into v_ph from jsonb_array_elements_text(v_state->'player_hand');
  select coalesce(array_agg(value::integer),'{}'::integer[]) into v_ah from jsonb_array_elements_text(v_state->'ai_hand');
  v_trump:=(v_state->>'trump_suit')::integer;
  v_mode:=coalesce(v_state->>'mode','podkidnoy');
  v_phase:=v_state->>'phase';
  v_table:=coalesce(v_state->'table','[]'::jsonb);
  v_defender_limit:=coalesce((v_state->>'defender_limit')::integer,0);
  v_player_limit:=coalesce((v_state->>'player_limit')::integer,0);
  v_event:='none';

  if v_action='attack' then
    if v_phase<>'player_attack' then raise exception 'Сейчас не твоя атака.'; end if;
    begin v_card:=(p_payload->>'card')::integer; exception when others then raise exception 'Выбери карту для атаки.'; end;
    if not (v_card=any(v_ph)) then raise exception 'Этой карты нет на руке.'; end if;
    v_attack_count:=jsonb_array_length(v_table);
    if v_attack_count=0 then
      v_defender_limit:=least(6,cardinality(v_ah));
      v_table:=jsonb_build_array(jsonb_build_object('attack',v_card,'defense',null));
    else
      if exists(select 1 from jsonb_array_elements(v_table) e where e->'defense'='null'::jsonb) then
        raise exception 'Сначала Хикари должна завершить защиту предыдущей карты.';
      end if;
      if v_attack_count>=v_defender_limit then raise exception 'Больше подкинуть нельзя: достигнут лимит карт защиты.'; end if;
      if not exists(
        select 1 from jsonb_array_elements(v_table) e
        where (e->>'attack')::integer%9=v_card%9
           or (e->>'defense') is not null and e->>'defense'<>'null'
              and (e->>'defense')::integer%9=v_card%9
      ) then raise exception 'Подкидывать можно только карту того же достоинства, что уже лежит на столе.'; end if;
      v_table:=v_table||jsonb_build_array(jsonb_build_object('attack',v_card,'defense',null));
    end if;
    v_ph:=array_remove(v_ph,v_card);
    v_attack_count:=jsonb_array_length(v_table);
    v_has_defense:=false;
    for v_i in 0..v_attack_count-1 loop
      v_entry:=v_table->v_i;
      if v_entry->'defense'='null'::jsonb then
        v_attack:=(v_entry->>'attack')::integer;
        v_cover:=null;
        select x into v_cover from unnest(v_ah) x
          where public.bc_hikari_durak_can_beat(x,v_attack,v_trump)
          order by case when x/9=v_trump then 1 else 0 end,x%9 limit 1;
        if v_cover is null then
          v_has_defense:=true;
          exit;
        end if;
        v_ah:=array_remove(v_ah,v_cover);
        v_table:=jsonb_set(v_table,array[v_i::text,'defense'],to_jsonb(v_cover),true);
        v_event:='hikari_defended';
      end if;
    end loop;
    if v_has_defense then
      v_transfer_card:=null;
      if v_mode='perevodnoy'
        and not exists(select 1 from jsonb_array_elements(v_table) e where e->'defense'<>'null'::jsonb)
        and cardinality(v_ah)>jsonb_array_length(v_table)+1 then
        select x into v_transfer_card from unnest(v_ah) x
          where exists(select 1 from jsonb_array_elements(v_table) e where (e->>'attack')::integer%9=x%9)
          order by case when x/9=v_trump then 1 else 0 end,x%9 limit 1;
      end if;
      if v_transfer_card is not null then
        v_ah:=array_remove(v_ah,v_transfer_card);
        v_table:=v_table||jsonb_build_array(jsonb_build_object('attack',v_transfer_card,'defense',null));
        v_phase:='player_defend';
        v_player_limit:=least(6,cardinality(v_ph));
        v_state:=jsonb_set(v_state,'{player_limit}',to_jsonb(v_player_limit),true);
        v_event:='hikari_transfer';
        v_message:='Хикари переводит атаку обратно! Теперь защищайся от всех карт.';
      else
        for v_i in 0..jsonb_array_length(v_table)-1 loop
          v_entry:=v_table->v_i;
          v_ah:=array_append(v_ah,(v_entry->>'attack')::integer);
          if v_entry->'defense'<>'null'::jsonb then v_ah:=array_append(v_ah,(v_entry->>'defense')::integer); end if;
        end loop;
        v_table:='[]'::jsonb;
        v_phase:='player_attack';
        v_event:='hikari_pickup';
        v_message:='Не нашла чем побить — забираю всю атаку. Твой ход продолжается!';
        while cardinality(v_ph)<6 and cardinality(v_deck)>0 loop
          v_ph:=array_append(v_ph,v_deck[1]);
          v_deck:=case when cardinality(v_deck)>1 then v_deck[2:cardinality(v_deck)] else '{}'::integer[] end;
        end loop;
        while cardinality(v_ah)<6 and cardinality(v_deck)>0 loop
          v_ah:=array_append(v_ah,v_deck[1]);
          v_deck:=case when cardinality(v_deck)>1 then v_deck[2:cardinality(v_deck)] else '{}'::integer[] end;
        end loop;
        v_defender_limit:=0;
      end if;
    else
      v_phase:='player_attack';
      v_event:='hikari_defended';
      v_message:='Хикари побила карту. Можешь подкинуть ещё карту того же достоинства или завершить атаку.';
    end if;
    if v_mode='potainoy' and exists(
      select 1 from jsonb_array_elements(v_table) e
      where (e->>'attack')::integer/9=v_trump
         or (e->'defense'<>'null'::jsonb and (e->>'defense')::integer/9=v_trump)
    ) then v_state:=jsonb_set(v_state,'{trump_hidden}','false'::jsonb,true); end if;

  elsif v_action='finish_attack' then
    if v_phase<>'player_attack' or jsonb_array_length(v_table)=0 then raise exception 'Сейчас нечего завершать.'; end if;
    if exists(select 1 from jsonb_array_elements(v_table) e where e->'defense'='null'::jsonb) then
      raise exception 'Нельзя завершить атаку: Хикари ещё не отбила все карты.';
    end if;
    v_table:='[]'::jsonb;
    while cardinality(v_ph)<6 and cardinality(v_deck)>0 loop
      v_ph:=array_append(v_ph,v_deck[1]);
      v_deck:=case when cardinality(v_deck)>1 then v_deck[2:cardinality(v_deck)] else '{}'::integer[] end;
    end loop;
    while cardinality(v_ah)<6 and cardinality(v_deck)>0 loop
      v_ah:=array_append(v_ah,v_deck[1]);
      v_deck:=case when cardinality(v_deck)>1 then v_deck[2:cardinality(v_deck)] else '{}'::integer[] end;
    end loop;
    if cardinality(v_deck)=0 and cardinality(v_ph)=0 then
      v_winner:='player';v_phase:='finished';v_event:='player_win';v_message:='Ты вышел из партии без карт. Победа!';
    elsif cardinality(v_deck)=0 and cardinality(v_ah)=0 then
      v_winner:='ai';v_phase:='finished';v_event:='hikari_win';v_message:='Хикари закончила карты первой. На этот раз победа за ней!';
    else
      v_phase:='ai_attack';
      if cardinality(v_ah)>0 then
        select x into v_attack from unnest(v_ah) x
          order by case when x/9=v_trump then 1 else 0 end,x%9 limit 1;
        v_ah:=array_remove(v_ah,v_attack);
        v_table:=jsonb_build_array(jsonb_build_object('attack',v_attack,'defense',null));
        v_defender_limit:=least(6,cardinality(v_ph));
        for v_card in
          select x from unnest(v_ah) x
          where x%9=v_attack%9
          order by case when x/9=v_trump then 1 else 0 end,x%9
          limit greatest(0,least(5,v_defender_limit-1))
        loop
          v_ah:=array_remove(v_ah,v_card);
          v_table:=v_table||jsonb_build_array(jsonb_build_object('attack',v_card,'defense',null));
        end loop;
        v_phase:='player_defend';
        v_player_limit:=least(6,cardinality(v_ph));
        v_event:='hikari_attack';
        v_message:='Моя очередь. Попробуй отбить каждую карту!';
      else
        v_phase:='player_attack';v_table:='[]'::jsonb;
      end if;
    end if;

  elsif v_action='defend' then
    if v_phase<>'player_defend' then raise exception 'Сейчас не время защищаться.'; end if;
    begin v_card:=(p_payload->>'card')::integer; exception when others then raise exception 'Выбери карту для защиты.'; end;
    if not (v_card=any(v_ph)) then raise exception 'Этой карты нет на руке.'; end if;
    v_open_index:=-1;
    for v_i in 0..jsonb_array_length(v_table)-1 loop
      if v_table->v_i->'defense'='null'::jsonb then v_open_index:=v_i;exit;end if;
    end loop;
    if v_open_index<0 then raise exception 'Все карты уже побиты. Заверши защиту.'; end if;
    v_attack:=(v_table->v_open_index->>'attack')::integer;
    if not public.bc_hikari_durak_can_beat(v_card,v_attack,v_trump) then raise exception 'Этой картой нельзя побить выбранную карту.'; end if;
    v_ph:=array_remove(v_ph,v_card);
    v_table:=jsonb_set(v_table,array[v_open_index::text,'defense'],to_jsonb(v_card),true);

    -- Hikari may throw in only ranks already present on the table and never beyond the defender's original hand size.
    v_player_limit:=coalesce(nullif(v_state->>'player_limit','')::integer,least(6,cardinality(v_ph)+1));
    v_attack_count:=jsonb_array_length(v_table);
    v_cover:=null;
    if v_attack_count<v_player_limit then
      select x into v_cover from unnest(v_ah) x
      where exists(
        select 1 from jsonb_array_elements(v_table) e
        where (e->>'attack')::integer%9=x%9
           or (e->'defense'<>'null'::jsonb and (e->>'defense')::integer%9=x%9)
      )
      order by case when x/9=v_trump then 1 else 0 end,x%9 limit 1;
    end if;
    if v_cover is not null then
      v_ah:=array_remove(v_ah,v_cover);
      v_table:=v_table||jsonb_build_array(jsonb_build_object('attack',v_cover,'defense',null));
      v_event:='hikari_throwin';
      v_message:='Поймала достоинство на столе — подкидываю ещё одну. Не расслабляйся!';
    else
      v_event:='player_defended';
      v_message:='Хорошо отбился. Все карты на столе закрыты — можешь завершить защиту.';
    end if;
    if v_mode='potainoy' and (v_card/9=v_trump or (v_cover is not null and v_cover/9=v_trump)) then
      v_state:=jsonb_set(v_state,'{trump_hidden}','false'::jsonb,true);
    end if;

  elsif v_action='finish_defense' then
    if v_phase<>'player_defend' or jsonb_array_length(v_table)=0 then raise exception 'Сейчас нечего завершать.'; end if;
    if exists(select 1 from jsonb_array_elements(v_table) e where e->'defense'='null'::jsonb) then
      raise exception 'Сначала отбей все карты или забери их.';
    end if;
    v_table:='[]'::jsonb;
    while cardinality(v_ah)<6 and cardinality(v_deck)>0 loop
      v_ah:=array_append(v_ah,v_deck[1]);
      v_deck:=case when cardinality(v_deck)>1 then v_deck[2:cardinality(v_deck)] else '{}'::integer[] end;
    end loop;
    while cardinality(v_ph)<6 and cardinality(v_deck)>0 loop
      v_ph:=array_append(v_ph,v_deck[1]);
      v_deck:=case when cardinality(v_deck)>1 then v_deck[2:cardinality(v_deck)] else '{}'::integer[] end;
    end loop;
    if cardinality(v_deck)=0 and cardinality(v_ah)=0 then
      v_winner:='ai';v_phase:='finished';v_event:='hikari_win';v_message:='Хикари закончила карты первой. Партия за мной!';
    elsif cardinality(v_deck)=0 and cardinality(v_ph)=0 then
      v_winner:='player';v_phase:='finished';v_event:='player_win';v_message:='Ты закончил карты первым. Победа!';
    else
      if cardinality(v_ah)>0 then
        select x into v_attack from unnest(v_ah) x
          order by case when x/9=v_trump then 1 else 0 end,x%9 limit 1;
        v_ah:=array_remove(v_ah,v_attack);
        v_table:=jsonb_build_array(jsonb_build_object('attack',v_attack,'defense',null));
        v_defender_limit:=least(6,cardinality(v_ph));
        for v_card in
          select x from unnest(v_ah) x
          where x%9=v_attack%9
          order by case when x/9=v_trump then 1 else 0 end,x%9
          limit greatest(0,least(5,v_defender_limit-1))
        loop
          v_ah:=array_remove(v_ah,v_card);
          v_table:=v_table||jsonb_build_array(jsonb_build_object('attack',v_card,'defense',null));
        end loop;
        v_phase:='player_defend';v_player_limit:=least(6,cardinality(v_ph));v_event:='hikari_attack';v_message:='Хикари снова атакует. Сможешь отбиться?';
      else
        v_phase:='player_attack';v_table:='[]'::jsonb;v_event:='player_attack';v_message:='Твой ход. Стол чистый.';
      end if;
    end if;

  elsif v_action='pickup' then
    if v_phase<>'player_defend' then raise exception 'Сейчас нельзя брать карты.'; end if;
    if not exists(select 1 from jsonb_array_elements(v_table) e where e->'defense'='null'::jsonb) then
      raise exception 'Все карты уже побиты — можно завершить защиту.';
    end if;
    for v_i in 0..jsonb_array_length(v_table)-1 loop
      v_entry:=v_table->v_i;
      v_ph:=array_append(v_ph,(v_entry->>'attack')::integer);
      if v_entry->'defense'<>'null'::jsonb then v_ph:=array_append(v_ph,(v_entry->>'defense')::integer); end if;
    end loop;
    v_table:='[]'::jsonb;
    while cardinality(v_ah)<6 and cardinality(v_deck)>0 loop
      v_ah:=array_append(v_ah,v_deck[1]);
      v_deck:=case when cardinality(v_deck)>1 then v_deck[2:cardinality(v_deck)] else '{}'::integer[] end;
    end loop;
    while cardinality(v_ph)<6 and cardinality(v_deck)>0 loop
      v_ph:=array_append(v_ph,v_deck[1]);
      v_deck:=case when cardinality(v_deck)>1 then v_deck[2:cardinality(v_deck)] else '{}'::integer[] end;
    end loop;
    if cardinality(v_deck)=0 and cardinality(v_ah)=0 then
      v_winner:='ai';v_phase:='finished';v_event:='hikari_win';v_message:='Хикари закончила карты, пока ты забирал стол. Победа за ней!';
    else
      if cardinality(v_ah)>0 then
        select x into v_attack from unnest(v_ah) x
          order by case when x/9=v_trump then 1 else 0 end,x%9 limit 1;
        v_ah:=array_remove(v_ah,v_attack);
        v_table:=jsonb_build_array(jsonb_build_object('attack',v_attack,'defense',null));
        v_defender_limit:=least(6,cardinality(v_ph));
        for v_card in
          select x from unnest(v_ah) x
          where x%9=v_attack%9
          order by case when x/9=v_trump then 1 else 0 end,x%9
          limit greatest(0,least(5,v_defender_limit-1))
        loop
          v_ah:=array_remove(v_ah,v_card);
          v_table:=v_table||jsonb_build_array(jsonb_build_object('attack',v_card,'defense',null));
        end loop;
        v_phase:='player_defend';v_player_limit:=least(6,cardinality(v_ph));v_event:='hikari_attack';v_message:='Карты забрал — но атака продолжается. Защищайся!';
      else
        v_phase:='player_attack';v_event:='player_attack';v_message:='Хикари осталась без карт. Твой ход!';
      end if;
    end if;

  elsif v_action='transfer' then
    if v_mode<>'perevodnoy' then raise exception 'Перевод доступен только в режиме «Переводной». '; end if;
    if v_phase<>'player_defend' then raise exception 'Сейчас нельзя переводить атаку.'; end if;
    if exists(select 1 from jsonb_array_elements(v_table) e where e->'defense'<>'null'::jsonb) then
      raise exception 'Перевести можно только до того, как побита первая карта.';
    end if;
    begin v_card:=(p_payload->>'card')::integer; exception when others then raise exception 'Выбери карту для перевода.'; end;
    if not (v_card=any(v_ph)) then raise exception 'Этой карты нет на руке.'; end if;
    if not exists(select 1 from jsonb_array_elements(v_table) e where (e->>'attack')::integer%9=v_card%9) then
      raise exception 'Для перевода нужна карта того же достоинства.';
    end if;
    if cardinality(v_ah)<jsonb_array_length(v_table)+1 then raise exception 'У Хикари недостаточно карт на руке, чтобы принять перевод.'; end if;
    v_ph:=array_remove(v_ph,v_card);
    v_table:=v_table||jsonb_build_array(jsonb_build_object('attack',v_card,'defense',null));
    v_defender_limit:=least(6,cardinality(v_ah));
    v_has_defense:=false;
    for v_i in 0..jsonb_array_length(v_table)-1 loop
      v_entry:=v_table->v_i;
      v_attack:=(v_entry->>'attack')::integer;
      v_cover:=null;
      select x into v_cover from unnest(v_ah) x
        where public.bc_hikari_durak_can_beat(x,v_attack,v_trump)
        order by case when x/9=v_trump then 1 else 0 end,x%9 limit 1;
      if v_cover is null then v_has_defense:=true;exit;end if;
      v_ah:=array_remove(v_ah,v_cover);
      v_table:=jsonb_set(v_table,array[v_i::text,'defense'],to_jsonb(v_cover),true);
    end loop;
    if v_has_defense then
      for v_i in 0..jsonb_array_length(v_table)-1 loop
        v_entry:=v_table->v_i;v_ah:=array_append(v_ah,(v_entry->>'attack')::integer);
        if v_entry->'defense'<>'null'::jsonb then v_ah:=array_append(v_ah,(v_entry->>'defense')::integer);end if;
      end loop;
      v_table:='[]'::jsonb;v_phase:='player_attack';
      v_event:='hikari_pickup';v_message:='Даже перевод не спас — Хикари забирает весь стол. Ты продолжаешь атаку.';
      while cardinality(v_ph)<6 and cardinality(v_deck)>0 loop
        v_ph:=array_append(v_ph,v_deck[1]);v_deck:=case when cardinality(v_deck)>1 then v_deck[2:cardinality(v_deck)] else '{}'::integer[] end;
      end loop;
      while cardinality(v_ah)<6 and cardinality(v_deck)>0 loop
        v_ah:=array_append(v_ah,v_deck[1]);v_deck:=case when cardinality(v_deck)>1 then v_deck[2:cardinality(v_deck)] else '{}'::integer[] end;
      end loop;
    else
      v_phase:='player_attack';v_event:='player_transfer';v_message:='Перевод принят! Хикари отбилась, теперь можешь подкидывать или завершить атаку.';
    end if;
  end if;

  -- Update hidden-trump visibility as soon as any trump appears on the table.
  if v_mode='potainoy' and coalesce((v_state->>'trump_hidden')::boolean,false) then
    if exists(select 1 from jsonb_array_elements(v_table) e
      where (e->>'attack')::integer/9=v_trump
         or (e->'defense'<>'null'::jsonb and (e->>'defense')::integer/9=v_trump)) then
      v_state:=jsonb_set(v_state,'{trump_hidden}','false'::jsonb,true);
    end if;
  end if;

  if v_winner is null then
    v_state:=jsonb_set(v_state,'{deck}',to_jsonb(v_deck),true);
    v_state:=jsonb_set(v_state,'{player_hand}',to_jsonb(v_ph),true);
    v_state:=jsonb_set(v_state,'{ai_hand}',to_jsonb(v_ah),true);
    v_state:=jsonb_set(v_state,'{phase}',to_jsonb(v_phase),true);
    v_state:=jsonb_set(v_state,'{table}',v_table,true);
    v_state:=jsonb_set(v_state,'{defender_limit}',to_jsonb(v_defender_limit),true);
    v_state:=jsonb_set(v_state,'{event}',to_jsonb(v_event),true);
    if v_message<>'' then v_state:=jsonb_set(v_state,'{message}',to_jsonb(v_message),true); end if;
    if v_mode='potainoy' and coalesce((v_state->>'trump_hidden')::boolean,false) then
      v_state:=jsonb_set(v_state,'{trump_hidden}','true'::jsonb,true);
    end if;
    if cardinality(v_deck)=0 and cardinality(v_ph)=0 and jsonb_array_length(v_table)=0 then
      v_winner:='player';
    elsif cardinality(v_deck)=0 and cardinality(v_ah)=0 and jsonb_array_length(v_table)=0 then
      v_winner:='ai';
    end if;
  end if;
  if v_winner is not null then
    v_state:=jsonb_set(v_state,'{winner}',to_jsonb(v_winner),true);
    v_state:=jsonb_set(v_state,'{phase}','"finished"'::jsonb,true);
    v_state:=jsonb_set(v_state,'{event}',to_jsonb(case when v_winner='player' then 'player_win' else 'hikari_win' end),true);
  end if;

  update public.bc_hikari_durak_sessions set state=v_state,turn_count=turn_count+1,updated_at=clock_timestamp(),
    status=case when v_winner is not null then 'completed' else 'active' end,
    winner=v_winner,finished_at=case when v_winner is not null then clock_timestamp() else null end
    where id=v_session.id returning * into v_session;

  if v_winner='player' then
    v_elapsed:=greatest(0,floor(extract(epoch from(clock_timestamp()-v_session.started_at)))::integer);
    if v_elapsed<60 or v_session.turn_count<8 then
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
    'game',public.bc_hikari_durak_action_snapshot(v_state),'winner',v_winner,
    'reward_bc',v_reward,'reward_reason',v_reward_reason);
  update public.bc_hikari_durak_requests set response=v_response where user_id=v_user and request_id=p_request_id;
  return v_response;
end;
$function$;

revoke all on function public.bc_hikari_durak_can_beat(integer,integer,integer) from public,anon,authenticated;
revoke all on function public.bc_hikari_durak_action_snapshot(jsonb) from public,anon,authenticated;
revoke all on function public.bc_hikari_durak_action(text,jsonb,uuid) from public,anon;
grant execute on function public.bc_hikari_durak_action(text,jsonb,uuid) to authenticated;
