create table if not exists public.bc_commander_training_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  training_date date not null default current_date,
  attempts jsonb not null default '{}'::jsonb,
  solved jsonb not null default '[]'::jsonb,
  bonus_claimed boolean not null default false,
  updated_at timestamptz not null default clock_timestamp()
);
alter table public.bc_commander_training_state enable row level security;
revoke all on table public.bc_commander_training_state from public, anon, authenticated;

create or replace function public.bc_commander_training_action(
  p_action text default 'load',
  p_challenge_id text default null,
  p_answer_id text default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_action text := lower(coalesce(p_action,'load'));
  v_id text := coalesce(p_challenge_id,'');
  v_answer text := coalesce(p_answer_id,'');
  v_day_index integer := ((current_date - date '2026-01-01') % 3)::integer + 1;
  v_bank jsonb;
  v_item jsonb;
  v_options jsonb;
  v_attempts integer := 0;
  v_reward integer := 0;
  v_solved jsonb;
  v_attempt_map jsonb;
  v_state public.bc_commander_training_state%rowtype;
  v_account public.bc_coin_accounts%rowtype;
  v_bonus boolean := false;
begin
  if v_user is null then raise exception 'Войди в аккаунт командира.' using errcode='42501'; end if;
  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  insert into public.bc_coin_accounts(user_id) values(v_user) on conflict(user_id) do nothing;
  select * into v_account from public.bc_coin_accounts where user_id=v_user for update;
  insert into public.bc_commander_training_state(user_id,training_date)
  values(v_user,current_date)
  on conflict(user_id) do update set training_date=excluded.training_date,attempts='{}'::jsonb,solved='[]'::jsonb,bonus_claimed=false,updated_at=clock_timestamp()
  where public.bc_commander_training_state.training_date <> excluded.training_date;
  select * into v_state from public.bc_commander_training_state where user_id=v_user for update;

  v_bank := jsonb_build_object(
    'logic', case v_day_index
      when 1 then jsonb_build_object('title','ПОСЛЕДОВАТЕЛЬНОСТЬ','question','Продолжи ряд: 2 · 6 · 12 · 20 · 30 · ?','options',jsonb_build_array(jsonb_build_object('id','a','label','36'),jsonb_build_object('id','b','label','40'),jsonb_build_object('id','c','label','42')),'correct','c','explanation','Разница растёт на 2: +4, +6, +8, +10, затем +12. Ответ — 42.')
      when 2 then jsonb_build_object('title','ЛОГИКА СЕКТОРОВ','question','В трёх секторах по 4 терминала. Два терминала каждого сектора отключены. Сколько активных терминалов осталось?','options',jsonb_build_array(jsonb_build_object('id','a','label','4'),jsonb_build_object('id','b','label','6'),jsonb_build_object('id','c','label','8')),'correct','b','explanation','Всего 12 терминалов. Отключено 6, значит активны 6.')
      else jsonb_build_object('title','КОНТРОЛЬНАЯ СУММА','question','Код состоит из чисел 7, 11 и 13. Какое число должно идти следующим, если правило — простые числа по возрастанию?','options',jsonb_build_array(jsonb_build_object('id','a','label','15'),jsonb_build_object('id','b','label','17'),jsonb_build_object('id','c','label','19')),'correct','b','explanation','После 13 идёт простое число 17.')
    end,
    'cipher', case v_day_index
      when 1 then jsonb_build_object('title','ШИФР ЦЕЗАРЯ','question','Каждая буква сдвинута на одну вперёд по латинскому алфавиту. Расшифруй DBU.','options',jsonb_build_array(jsonb_build_object('id','a','label','CAT'),jsonb_build_object('id','b','label','CAR'),jsonb_build_object('id','c','label','BAT')),'correct','a','explanation','Сдвигаем каждую букву назад на одну: D→C, B→A, U→T. Получаем CAT.')
      when 2 then jsonb_build_object('title','ЦИФРОВОЙ КЛЮЧ','question','В системе A=1, B=2 и так далее. Какое слово образует код 3–15–4?','options',jsonb_build_array(jsonb_build_object('id','a','label','DOG'),jsonb_build_object('id','b','label','COD'),jsonb_build_object('id','c','label','DOC')),'correct','c','explanation','3=C, 15=O, 4=D. Получается COD.')
      else jsonb_build_object('title','ОБРАТНЫЙ СИГНАЛ','question','Сигнал записан наоборот: NOITACOL. Какое слово скрыто в нём?','options',jsonb_build_array(jsonb_build_object('id','a','label','LOCATION'),jsonb_build_object('id','b','label','ACTION'),jsonb_build_object('id','c','label','CONTROL')),'correct','a','explanation','Читаем последовательность справа налево: LOCATION.')
    end,
    'tactics', case v_day_index
      when 1 then jsonb_build_object('title','ТАКТИЧЕСКИЙ ВЫБОР','question','Система сообщает о перегреве ядра и просит выбрать безопасное действие. Что сделаешь первым?','options',jsonb_build_array(jsonb_build_object('id','a','label','Отключу аварийное охлаждение'),jsonb_build_object('id','b','label','Изолирую контур и запущу резервное охлаждение'),jsonb_build_object('id','c','label','Увеличу нагрузку на ядро')),'correct','b','explanation','Сначала изолируем опасный контур и переводим систему на резервное охлаждение.')
      when 2 then jsonb_build_object('title','ПРИОРИТЕТ КОМАНДИРА','question','Связь с отрядом пропала, но датчики показывают, что эвакуационный коридор открыт. Какой приоритет верный?','options',jsonb_build_array(jsonb_build_object('id','a','label','Проверить безопасный маршрут и восстановить связь'),jsonb_build_object('id','b','label','Игнорировать сигналы и продолжить маршрут'),jsonb_build_object('id','c','label','Закрыть все выходы комплекса')),'correct','a','explanation','Нужно подтвердить безопасность пути и восстановить координацию, не подвергая отряд риску.')
      else jsonb_build_object('title','ПРОТОКОЛ УГРОЗЫ','question','Обнаружен неизвестный файл в управляющей сети. Как поступить?','options',jsonb_build_array(jsonb_build_object('id','a','label','Открыть файл на основном сервере'),jsonb_build_object('id','b','label','Удалить все резервные копии'),jsonb_build_object('id','c','label','Изолировать файл в песочнице и проверить')),'correct','c','explanation','Неизвестный файл проверяют в изолированной среде, не затрагивая рабочую сеть.')
    end
  );

  if v_action='answer' then
    if v_id not in ('logic','cipher','tactics') then raise exception 'Неизвестное испытание.'; end if;
    v_item := v_bank -> v_id;
    v_options := v_item -> 'options';
    if not exists(select 1 from jsonb_array_elements(v_options) x where x->>'id'=v_answer) then raise exception 'Выбери один из предложенных вариантов.'; end if;
    if v_id = any(array(select jsonb_array_elements_text(v_state.solved))) then
      return jsonb_build_object('accepted',false,'reason','already_solved');
    end if;
    v_attempts := coalesce((v_state.attempts->>v_id)::integer,0);
    if v_attempts >= 2 then raise exception 'Попытки на сегодня закончились. Новые испытания появятся завтра.'; end if;
    v_attempts := v_attempts + 1;
    v_attempt_map := jsonb_set(v_state.attempts,array[v_id],to_jsonb(v_attempts),true);
    if v_answer = v_item->>'correct' then
      v_solved := v_state.solved || jsonb_build_array(v_id);
      v_reward := case v_id when 'logic' then 5 when 'cipher' then 7 else 8 end;
      update public.bc_coin_accounts set balance=balance+v_reward,lifetime_earned=lifetime_earned+v_reward,updated_at=clock_timestamp()
      where user_id=v_user returning * into v_account;
      insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
      values(v_user,v_reward,v_account.balance,'earn','commander_training','training:'||current_date::text||':'||v_id,
        case v_id when 'logic' then 'COMMANDER TRAINING: логика' when 'cipher' then 'COMMANDER TRAINING: криптография' else 'COMMANDER TRAINING: тактика' end)
      on conflict(user_id,source_key) do nothing;
      if jsonb_array_length(v_solved)=3 and not v_state.bonus_claimed then
        v_bonus:=true;
        update public.bc_coin_accounts set balance=balance+10,lifetime_earned=lifetime_earned+10,updated_at=clock_timestamp()
        where user_id=v_user returning * into v_account;
        insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
        values(v_user,10,v_account.balance,'earn','commander_training','training:'||current_date::text||':completion',
          'COMMANDER TRAINING: бонус за три ежедневных испытания')
        on conflict(user_id,source_key) do nothing;
      end if;
      update public.bc_commander_training_state set attempts=v_attempt_map,solved=v_solved,bonus_claimed=bonus_claimed or v_bonus,updated_at=clock_timestamp()
      where user_id=v_user returning * into v_state;
    else
      update public.bc_commander_training_state set attempts=v_attempt_map,updated_at=clock_timestamp()
      where user_id=v_user returning * into v_state;
    end if;
  elsif v_action <> 'load' then
    raise exception 'Неизвестное действие COMMANDER TRAINING.';
  end if;

  return jsonb_build_object(
    'date',v_state.training_date,'dayIndex',v_day_index,'solved',v_state.solved,'attempts',v_state.attempts,
    'bonusClaimed',v_state.bonus_claimed,'completed',jsonb_array_length(v_state.solved)=3,'balance',v_account.balance,
    'lastResult',case when v_action='answer' then jsonb_build_object(
      'correct',v_answer=(v_bank->v_id->>'correct'),'challengeId',v_id,
      'explanation',case when v_answer=(v_bank->v_id->>'correct') then v_bank->v_id->>'explanation' else 'Ответ неверный. Проверь логику и попробуй ещё раз.' end,
      'reward',v_reward,'bonus',case when v_bonus then 10 else 0 end,'attemptsUsed',v_attempts
    ) else null end,
    'challenges',jsonb_build_array(
      jsonb_build_object('id','logic','category','ЛОГИКА','reward',5,'title',v_bank->'logic'->>'title','question',v_bank->'logic'->>'question','options',v_bank->'logic'->'options','attempts',coalesce((v_state.attempts->>'logic')::integer,0),'solved','logic'=any(array(select jsonb_array_elements_text(v_state.solved)))),
      jsonb_build_object('id','cipher','category','КРИПТОГРАФИЯ','reward',7,'title',v_bank->'cipher'->>'title','question',v_bank->'cipher'->>'question','options',v_bank->'cipher'->'options','attempts',coalesce((v_state.attempts->>'cipher')::integer,0),'solved','cipher'=any(array(select jsonb_array_elements_text(v_state.solved)))),
      jsonb_build_object('id','tactics','category','ТАКТИКА','reward',8,'title',v_bank->'tactics'->>'title','question',v_bank->'tactics'->>'question','options',v_bank->'tactics'->'options','attempts',coalesce((v_state.attempts->>'tactics')::integer,0),'solved','tactics'=any(array(select jsonb_array_elements_text(v_state.solved))))
    )
  );
end;
$function$;
revoke all on function public.bc_commander_training_action(text,text,text) from public, anon;
grant execute on function public.bc_commander_training_action(text,text,text) to authenticated;
