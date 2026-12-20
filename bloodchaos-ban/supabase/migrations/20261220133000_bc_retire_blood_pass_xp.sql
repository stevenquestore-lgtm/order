-- BLOODCHAOS BC ECONOMY 2.0
-- Retire legacy XP-based Blood Pass listeners without deleting historical progress or rewards.
drop trigger if exists bc_commander_training_pass_xp on public.bc_commander_training_state;
drop trigger if exists bc_underground_campaign_pass_xp on public.bc_underground_story_state;
drop trigger if exists bc_season_casino_request_progress on public.bc_casino_requests;

CREATE OR REPLACE FUNCTION public.bc_season_add_activity(p_user_id uuid, p_source text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  -- Legacy Blood Pass progression is retired. Historical rows are retained.
  return;
end;
$function$;

CREATE OR REPLACE FUNCTION public.bc_season_action(p_action text, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user uuid:=auth.uid();
  v_account public.bc_season_accounts%rowtype;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.' using errcode='42501'; end if;
  if p_action not in ('load','daily_login') then raise exception 'Сезонный пропуск выведен из игры.'; end if;
  select * into v_account from public.bc_season_accounts where user_id=v_user;
  return jsonb_build_object(
    'retired',true,
    'lastVisit',coalesce(to_char(v_account.last_visit_date,'YYYY-MM-DD'),''),
    'visits',coalesce(v_account.visits,0),
    'day',coalesce(to_char(v_account.task_day,'YYYY-MM-DD'),''),
    'daily',coalesce(v_account.daily_tasks,'{}'::jsonb),
    'unlocked',coalesce(to_jsonb(v_account.unlocked),'[]'::jsonb)
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.bc_commander_weekly_exam_action(p_action text DEFAULT 'load'::text, p_answer_id text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user uuid:=auth.uid();
  v_week date:=date_trunc('week',current_date)::date;
  v_state public.bc_commander_weekly_exam_state%rowtype;
  v_questions jsonb;
  v_q jsonb;
  v_answers jsonb;
  v_score integer:=0;
  v_medals jsonb;
begin
  if v_user is null then raise exception 'Войди в аккаунт командира.' using errcode='42501'; end if;
  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;

  v_questions:=jsonb_build_array(
    jsonb_build_object('q','Какой принцип важнее при обнаружении неизвестного исполняемого файла?','options',jsonb_build_array(jsonb_build_object('id','a','label','Запустить на основном сервере'),jsonb_build_object('id','b','label','Изолировать и проверить'),jsonb_build_object('id','c','label','Отключить резервное копирование')),'correct','b','explain','Неизвестный файл сначала проверяют в изолированной среде.'),
    jsonb_build_object('q','Ряд: 3 · 8 · 15 · 24 · 35 · ?','options',jsonb_build_array(jsonb_build_object('id','a','label','46'),jsonb_build_object('id','b','label','48'),jsonb_build_object('id','c','label','50')),'correct','b','explain','Разности 5, 7, 9, 11; следующая 13. Ответ 48.'),
    jsonb_build_object('q','Код A=1, B=2… Что означает 2–3–15?','options',jsonb_build_array(jsonb_build_object('id','a','label','BCO'),jsonb_build_object('id','b','label','BGO'),jsonb_build_object('id','c','label','BCL')),'correct','a','explain','2=B, 3=C, 15=O.'),
    jsonb_build_object('q','Связь с группой потеряна, а эвакуационный путь открыт. Твой первый шаг?','options',jsonb_build_array(jsonb_build_object('id','a','label','Подтвердить безопасность пути и восстановить связь'),jsonb_build_object('id','b','label','Игнорировать датчики'),jsonb_build_object('id','c','label','Закрыть все выходы')),'correct','a','explain','Сначала безопасность маршрута и координация.'),
    jsonb_build_object('q','Какое действие лучше защищает целостность архива?','options',jsonb_build_array(jsonb_build_object('id','a','label','Одна копия без проверки'),jsonb_build_object('id','b','label','Удалять старые журналы'),jsonb_build_object('id','c','label','Контрольная сумма и резервная копия')),'correct','c','explain','Контрольная сумма выявляет изменения, резервная копия помогает восстановлению.')
  );

  insert into public.bc_commander_weekly_exam_state(user_id,week_start)
  values(v_user,v_week)
  on conflict(user_id) do update set
    week_start=excluded.week_start,attempt=1,question_index=0,answers='[]'::jsonb,
    completed=false,best_score=0,passed=false,updated_at=clock_timestamp()
  where public.bc_commander_weekly_exam_state.week_start<>excluded.week_start;
  select * into v_state from public.bc_commander_weekly_exam_state where user_id=v_user for update;

  if p_action='answer' then
    if v_state.passed then raise exception 'Недельный экзамен уже сдан.'; end if;
    if v_state.completed then
      if v_state.attempt>=2 then raise exception 'Обе попытки на этой неделе использованы.'; end if;
      update public.bc_commander_weekly_exam_state set attempt=attempt+1,question_index=0,answers='[]'::jsonb,completed=false,updated_at=clock_timestamp()
      where user_id=v_user returning * into v_state;
    end if;
    if v_state.question_index>=5 then raise exception 'Экзамен завершён.'; end if;
    v_q:=v_questions->v_state.question_index;
    if not exists(select 1 from jsonb_array_elements(v_q->'options') o where o->>'id'=p_answer_id) then
      raise exception 'Выбери один из вариантов ответа.';
    end if;
    v_answers:=v_state.answers||jsonb_build_array(jsonb_build_object('answer',p_answer_id,'correct',p_answer_id=v_q->>'correct'));
    if v_state.question_index=4 then
      select count(*)::integer into v_score from jsonb_array_elements(v_answers) a where coalesce((a->>'correct')::boolean,false);
      update public.bc_commander_weekly_exam_state
      set answers=v_answers,question_index=5,completed=true,best_score=greatest(best_score,v_score),
          passed=(passed or v_score>=4),updated_at=clock_timestamp()
      where user_id=v_user returning * into v_state;
      if v_score>=4 then
        insert into public.bc_commander_medal_unlocks(user_id,medal_id) values(v_user,'weekly_exam_pass')
        on conflict(user_id,medal_id) do nothing;
      end if;
      if v_score=5 then
        insert into public.bc_commander_medal_unlocks(user_id,medal_id) values(v_user,'perfect_exam')
        on conflict(user_id,medal_id) do nothing;
      end if;
    else
      update public.bc_commander_weekly_exam_state
      set answers=v_answers,question_index=question_index+1,updated_at=clock_timestamp()
      where user_id=v_user returning * into v_state;
    end if;
  elsif p_action<>'load' then
    raise exception 'Неизвестное действие недельного экзамена.';
  end if;

  -- Evaluate persistent medals from authoritative campaign/training records.
  if exists(select 1 from public.bc_commander_training_state t where t.user_id=v_user and t.training_date=current_date and jsonb_array_length(t.solved)=3) then
    insert into public.bc_commander_medal_unlocks(user_id,medal_id) values(v_user,'daily_training_master') on conflict do nothing;
  end if;
  if exists(select 1 from public.bc_underground_story_state s where s.user_id=v_user and s.ending_id is not null) then
    insert into public.bc_commander_medal_unlocks(user_id,medal_id) values(v_user,'truth_unsealed') on conflict do nothing;
  end if;
  if exists(
    select 1 from public.bc_underground_room_progress r
    where r.user_id=v_user and r.reward_claimed
    group by r.difficulty having count(distinct r.room_id)>=3
  ) then
    insert into public.bc_commander_medal_unlocks(user_id,medal_id) values(v_user,'secret_room_master') on conflict do nothing;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id',m.medal_id,
    'title',case m.medal_id when 'weekly_exam_pass' then 'ЭКЗАМЕН СДАН' when 'perfect_exam' then 'БЕЗУПРЕЧНЫЙ КОМАНДИР' when 'daily_training_master' then 'МАСТЕР ТРЕНИРОВКИ' when 'truth_unsealed' then 'ИСТИНА РАСКРЫТА' else 'ХОЗЯИН СЕКРЕТНЫХ КОМНАТ' end,
    'description',case m.medal_id when 'weekly_exam_pass' then 'Набери минимум 4 правильных ответа в недельном экзамене.' when 'perfect_exam' then 'Пройди недельный экзамен без ошибок.' when 'daily_training_master' then 'Заверши все три ежедневных испытания.' when 'truth_unsealed' then 'Заверши сюжет UNDERGROUND.' else 'Открой три секретные комнаты на одной сложности.' end,
    'rarity',case m.medal_id when 'perfect_exam' then 'mythic' when 'truth_unsealed' then 'legendary' else 'epic' end,
    'unlockedAt',m.unlocked_at
  ) order by m.unlocked_at),'[]'::jsonb)
  into v_medals from public.bc_commander_medal_unlocks m where m.user_id=v_user;

  return jsonb_build_object(
    'weekStart',v_state.week_start,'attempt',v_state.attempt,'questionIndex',v_state.question_index,
    'answers',v_state.answers,'completed',v_state.completed,'bestScore',v_state.best_score,
    'passed',v_state.passed,'canRetry',v_state.completed and not v_state.passed and v_state.attempt<2,
    'question',case when not v_state.completed and v_state.question_index<5 then
      jsonb_build_object('text',v_questions->v_state.question_index->>'q','options',v_questions->v_state.question_index->'options',
        'number',v_state.question_index+1,'total',5)
      else null end,
    'lastResult',case when v_state.completed then jsonb_build_object('score',v_score,'bestScore',v_state.best_score,'passed',v_state.passed) else null end,
    'medals',v_medals
  );
end;
$function$



-- The dormant BCoin season track also exposed XP as its progression currency.
-- Keep claimed levels/reward history readable, but disable its XP response contract.
CREATE OR REPLACE FUNCTION public.bc_coin_season_action(p_action text DEFAULT 'load'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user uuid:=auth.uid();
  v_account public.bc_coin_season_accounts%rowtype;
  v_balance bigint:=0;
begin
  if v_user is null then raise exception 'Войди в аккаунт, чтобы открыть BCOIN CENTRAL.' using errcode='42501'; end if;
  if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  if p_action<>'load' then raise exception 'Старая сезонная система выведена из игры.'; end if;
  select * into v_account from public.bc_coin_season_accounts where user_id=v_user;
  select coalesce(balance,0) into v_balance from public.bc_coin_accounts where user_id=v_user;
  return jsonb_build_object(
    'retired',true,'seasonKey',v_account.season_key,
    'unlockedLevels',coalesce(to_jsonb(v_account.unlocked_levels),'[]'::jsonb),
    'balance',v_balance,
    'rewards',(select coalesce(jsonb_agg(jsonb_build_object(
      'level',n,'amount',public.bc_coin_season_reward_amount(n),
      'unlocked',n=any(coalesce(v_account.unlocked_levels,'{}'::integer[])),
      'itemId',case n when 5 then 'winter_frost_emblem' when 10 then 'commander_gold_frame' when 15 then 'winter_snow_globe' else null end,
      'itemTitle',(select c.title from public.bc_coin_catalog c where c.id=case n when 5 then 'winter_frost_emblem' when 10 then 'commander_gold_frame' when 15 then 'winter_snow_globe' else null end)
    ) order by n),'[]'::jsonb) from generate_series(1,30) n)
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.bc_coin_season_award_from_ledger()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  return new;
end;
$function$;
