-- WINTER WONDER: ten riddles per UTC day; a wrong answer consumes only that question.
-- Preserve old attempt rows: each legacy daily attempt becomes question 1 for that day.
alter table public.bc_winter_riddle_attempts
  add column if not exists riddle_number integer not null default 1;

alter table public.bc_winter_riddle_attempts
  drop constraint if exists bc_winter_riddle_attempts_pkey;
alter table public.bc_winter_riddle_attempts
  add constraint bc_winter_riddle_attempts_pkey
  primary key (user_id, riddle_day, riddle_number);
alter table public.bc_winter_riddle_attempts
  add constraint bc_winter_riddle_attempts_riddle_number_check
  check (riddle_number between 1 and 10);

create or replace function bc_private.bc_winter_riddle_content(p_n integer)
returns table(question text, answers text[])
language sql
immutable
set search_path = ''
as $$
  select q.question, q.answers
  from (values
    (1,'Пять станков за пять минут изготавливают пять деталей. За сколько минут сто станков изготовят сто деталей?',array['5','5 минут','пять минут']),
    (2,'Ты обогнал бегуна, который шёл вторым. На каком месте ты теперь?',array['второе место','второе','2','на втором месте']),
    (3,'У фермера было 17 овец. Все, кроме девяти, погибли. Сколько овец осталось?',array['9','девять','девять овец']),
    (4,'В ящике лежат чёрные и белые носки вперемешку. Сколько носков нужно достать в темноте, чтобы гарантированно получить пару одного цвета?',array['3','три','три носка']),
    (5,'Улитка ползёт по стене высотой 10 метров: днём поднимается на 3 метра, ночью сползает на 2. На какой день она достигнет вершины?',array['8','восьмой','восьмой день','на восьмой день']),
    (6,'Часы отбивают шесть ударов за пять секунд. За сколько секунд они отобьют двенадцать ударов?',array['11','11 секунд','одиннадцать секунд']),
    (7,'Два отца и два сына разделили три яблока так, что каждому досталось по одному. Сколько всего было людей?',array['3','три','три человека','трое']),
    (8,'Есть три закрытые коробки с надписями «Яблоки», «Апельсины» и «Смешанные». Все три надписи неверны. Из какой коробки нужно вынуть один фрукт, чтобы затем правильно определить содержимое всех коробок?',array['смешанные','из коробки смешанные','из коробки с надписью смешанные','из коробки с надписью смешанные фрукты']),
    (9,'Есть две верёвки. Каждая полностью сгорает ровно за час, но горит неравномерно. Как отмерить ровно 45 минут?',array['45 минут','45','первую верёвку поджечь с двух концов, вторую с одного, а когда первая сгорит поджечь второй конец второй верёвки','первую с двух концов вторую с одного затем вторую с двух концов']),
    (10,'Две монеты вместе дают 15 рублей. Одна из них не пятирублёвая. Какого достоинства эта монета?',array['10','10 рублей','десять рублей']),
    (11,'За дверью лампочка, перед тобой три выключателя. Только один включает её. В комнату с лампочкой разрешено войти один раз. Какой признак поможет определить нужный выключатель, кроме света?',array['тепло','нагрев','температура','горячая лампочка']),
    (12,'Сто закрытых дверей пронумерованы от 1 до 100. Сто человек по очереди переключают двери: первый — каждую, второй — каждую вторую, третий — каждую третью и так далее. Сколько дверей останется открытыми?',array['10','десять','десять дверей'])
  ) as q(n,question,answers)
  where q.n = p_n;
$$;

create or replace function bc_private.bc_winter_riddle_round_action(
  p_action text default 'load',
  p_answer text default null,
  p_question_number integer default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_day date := (clock_timestamp() at time zone 'UTC')::date;
  v_start integer;
  v_index integer;
  v_id text;
  v_question text;
  v_answers text[];
  v_normalized text;
  v_correct boolean;
  v_attempt public.bc_winter_riddle_attempts%rowtype;
  v_account public.bc_coin_accounts%rowtype;
  v_question_number integer;
  v_completed integer;
  v_correct_count integer;
  v_total_bcoin integer;
  v_action text := lower(coalesce(p_action,'load'));
begin
  if v_user is null then
    raise exception 'Войди в аккаунт, чтобы решить загадки дня.' using errcode='42501';
  end if;
  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then
    raise exception 'Аккаунт ограничен.' using errcode='42501';
  end if;

  v_start := mod((v_day - date '2026-12-23'),12);

  select count(*)::integer,
         count(*) filter (where answer_correct)::integer,
         coalesce(sum(bcoin_awarded),0)::integer
    into v_completed,v_correct_count,v_total_bcoin
    from public.bc_winter_riddle_attempts
   where user_id=v_user and riddle_day=v_day;

  if v_action='load' then
    select s.pos,q.question
      into v_question_number,v_question
      from generate_series(1,10) as s(pos)
      cross join lateral (select mod(v_start+s.pos-1,12)+1 as n) pick
      join lateral bc_private.bc_winter_riddle_content(pick.n) q on true
      left join public.bc_winter_riddle_attempts a
        on a.user_id=v_user and a.riddle_day=v_day and a.riddle_number=s.pos
     where a.user_id is null
     order by s.pos
     limit 1;

    if v_question_number is null then
      return jsonb_build_object(
        'completed',true,'questionNumber',10,'totalQuestions',10,
        'completedCount',v_completed,'correctCount',v_correct_count,
        'bcoinAwarded',v_total_bcoin,'question',null
      );
    end if;

    return jsonb_build_object(
      'completed',false,'questionNumber',v_question_number,'totalQuestions',10,
      'completedCount',v_completed,'correctCount',v_correct_count,
      'bcoinAwarded',v_total_bcoin,'question',v_question
    );
  end if;

  if v_action<>'answer' then
    raise exception 'Неизвестное действие загадок.';
  end if;
  if p_question_number is null or p_question_number<1 or p_question_number>10 then
    raise exception 'Не удалось определить номер загадки.';
  end if;
  if p_answer is null or length(trim(p_answer))=0 or length(p_answer)>160 then
    raise exception 'Введи ответ длиной от 1 до 160 символов.';
  end if;

  select min(s.pos)::integer into v_question_number
    from generate_series(1,10) as s(pos)
    left join public.bc_winter_riddle_attempts a
      on a.user_id=v_user and a.riddle_day=v_day and a.riddle_number=s.pos
   where a.user_id is null;

  if v_question_number is null then
    return jsonb_build_object('completed',true,'alreadyCompleted',true,
      'completedCount',v_completed,'correctCount',v_correct_count,
      'bcoinAwarded',v_total_bcoin,'totalQuestions',10);
  end if;
  if p_question_number<>v_question_number then
    raise exception 'Эта загадка уже пройдена. Продолжай по порядку.';
  end if;

  v_index := mod(v_start+p_question_number-1,12)+1;
  v_id := 'winter_riddle_'||lpad(v_index::text,2,'0');
  select c.question,c.answers into v_question,v_answers
    from bc_private.bc_winter_riddle_content(v_index) c;

  v_normalized := regexp_replace(lower(trim(p_answer)),'[^[:alnum:]]','','g');
  v_correct := exists(
    select 1 from unnest(v_answers) as x(answer)
    where regexp_replace(lower(x.answer),'[^[:alnum:]]','','g')=v_normalized
  );

  insert into public.bc_winter_riddle_attempts
    (user_id,riddle_day,riddle_id,riddle_number,answer_correct,bcoin_awarded)
  values
    (v_user,v_day,v_id,p_question_number,v_correct,case when v_correct then 50 else 0 end)
  on conflict(user_id,riddle_day,riddle_number) do nothing
  returning * into v_attempt;

  if v_attempt.user_id is null then
    raise exception 'Ответ уже принят. Загрузи следующую загадку.';
  end if;

  if v_correct then
    insert into public.bc_coin_accounts(user_id)
    values(v_user) on conflict(user_id) do nothing;
    update public.bc_coin_accounts
       set balance=balance+50,
           lifetime_earned=lifetime_earned+50,
           updated_at=clock_timestamp()
     where user_id=v_user
     returning * into v_account;
    insert into public.bc_coin_ledger
      (user_id,amount,balance_after,kind,source,source_key,description)
    values
      (v_user,50,v_account.balance,'earn','winter_riddle',
       'winter-riddle:'||v_day::text||':'||p_question_number::text,
       'WINTER WONDER: правильный ответ на загадку '||p_question_number||' из 10');
  end if;

  select count(*)::integer,
         count(*) filter (where answer_correct)::integer,
         coalesce(sum(bcoin_awarded),0)::integer
    into v_completed,v_correct_count,v_total_bcoin
    from public.bc_winter_riddle_attempts
   where user_id=v_user and riddle_day=v_day;

  return jsonb_build_object(
    'completed',v_completed=10,'alreadyAttempted',false,
    'questionNumber',p_question_number,'totalQuestions',10,
    'completedCount',v_completed,'correctCount',v_correct_count,
    'bcoinAwarded',v_total_bcoin,'correct',v_correct,
    'questionReward',case when v_correct then 50 else 0 end
  );
end;
$$;

revoke all on function bc_private.bc_winter_riddle_content(integer) from public,anon,authenticated;
revoke all on function bc_private.bc_winter_riddle_round_action(text,text,integer) from public,anon;
grant usage on schema bc_private to authenticated;
grant execute on function bc_private.bc_winter_riddle_round_action(text,text,integer) to authenticated;

create or replace function public.bc_winter_riddle_round_action(
  p_action text default 'load',
  p_answer text default null,
  p_question_number integer default null
) returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select bc_private.bc_winter_riddle_round_action(p_action,p_answer,p_question_number);
$$;

revoke all on function public.bc_winter_riddle_round_action(text,text,integer) from public,anon;
grant execute on function public.bc_winter_riddle_round_action(text,text,integer) to authenticated;
