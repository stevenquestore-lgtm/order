-- COMMANDER 2.0: weekly exams, permanent medals, and verified BLOOD PASS XP.
create table if not exists public.bc_commander_weekly_exam_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  week_start date not null,
  attempt smallint not null default 1 check (attempt between 1 and 2),
  question_index smallint not null default 0 check (question_index between 0 and 5),
  answers jsonb not null default '[]'::jsonb,
  completed boolean not null default false,
  best_score smallint not null default 0 check (best_score between 0 and 5),
  passed boolean not null default false,
  updated_at timestamptz not null default clock_timestamp()
);
alter table public.bc_commander_weekly_exam_state enable row level security;
revoke all on public.bc_commander_weekly_exam_state from public,anon,authenticated;

create table if not exists public.bc_commander_medal_unlocks (
  user_id uuid not null references auth.users(id) on delete cascade,
  medal_id text not null,
  unlocked_at timestamptz not null default clock_timestamp(),
  primary key(user_id,medal_id)
);
alter table public.bc_commander_medal_unlocks enable row level security;
revoke all on public.bc_commander_medal_unlocks from public,anon,authenticated;

CREATE OR REPLACE FUNCTION public.bc_season_add_activity(p_user_id uuid, p_source text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_cap integer;
  v_xp integer;
  v_count integer;
  v_tasks jsonb;
begin
  if p_user_id is null then return; end if;
  case p_source
    when 'login' then v_cap:=1;v_xp:=35;
    when 'slot' then v_cap:=5;v_xp:=4;
    when 'wheel' then v_cap:=5;v_xp:=5;
    when 'case' then v_cap:=2;v_xp:=8;
    when 'blackjack' then v_cap:=3;v_xp:=5;
    when 'training' then v_cap:=3;v_xp:=12;
    when 'campaign' then v_cap:=5;v_xp:=15;
    when 'exam' then v_cap:=1;v_xp:=50;
    else return;
  end case;

  insert into public.bc_season_accounts(user_id) values(p_user_id)
  on conflict(user_id) do nothing;
  select a.daily_tasks into v_tasks
  from public.bc_season_accounts a
  where a.user_id=p_user_id
  for update;

  update public.bc_season_accounts
  set task_day=current_date,daily_tasks='{}'::jsonb
  where user_id=p_user_id and task_day<>current_date
  returning daily_tasks into v_tasks;
  if v_tasks is null then
    select a.daily_tasks into v_tasks
    from public.bc_season_accounts a
    where a.user_id=p_user_id;
  end if;

  v_count:=greatest(0,coalesce((v_tasks->>p_source)::integer,0));
  if v_count>=v_cap then return; end if;

  update public.bc_season_accounts
  set xp=least(2000000,xp+v_xp),
      daily_tasks=jsonb_set(coalesce(daily_tasks,'{}'::jsonb),array[p_source],to_jsonb(v_count+1),true),
      updated_at=clock_timestamp()
  where user_id=p_user_id;

  perform public.bc_season_unlock_rewards(p_user_id);
end;
$function$

CREATE OR REPLACE FUNCTION public.bc_commander_training_pass_xp_trigger()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_delta integer;
begin
  if new.training_date is distinct from old.training_date then return new; end if;
  v_delta:=greatest(0,jsonb_array_length(coalesce(new.solved,'[]'::jsonb))-jsonb_array_length(coalesce(old.solved,'[]'::jsonb)));
  if v_delta>0 then
    for i in 1..least(v_delta,3) loop
      perform public.bc_season_add_activity(new.user_id,'training');
    end loop;
  end if;
  return new;
end;
$function$

drop trigger if exists bc_commander_training_pass_xp on public.bc_commander_training_state;
create trigger bc_commander_training_pass_xp after update of solved on public.bc_commander_training_state
for each row execute function public.bc_commander_training_pass_xp_trigger();

CREATE OR REPLACE FUNCTION public.bc_underground_campaign_pass_xp_trigger()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_delta integer;
begin
  v_delta:=greatest(0,coalesce(new.current_stage,0)-coalesce(old.current_stage,0));
  if v_delta>0 then
    for i in 1..least(v_delta,5) loop
      perform public.bc_season_add_activity(new.user_id,'campaign');
    end loop;
  end if;
  if old.ending_id is null and new.ending_id is not null then
    perform public.bc_season_add_activity(new.user_id,'campaign');
  end if;
  return new;
end;
$function$

drop trigger if exists bc_underground_campaign_pass_xp on public.bc_underground_story_state;
create trigger bc_underground_campaign_pass_xp after update of current_stage,ending_id on public.bc_underground_story_state
for each row execute function public.bc_underground_campaign_pass_xp_trigger();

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
        perform public.bc_season_add_activity(v_user,'exam');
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

revoke all on function public.bc_commander_weekly_exam_action(text,text) from public,anon;
grant execute on function public.bc_commander_weekly_exam_action(text,text) to authenticated;
