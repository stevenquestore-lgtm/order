-- Move the privileged riddle implementation out of the exposed public schema.
-- Keep the public PostgREST endpoint as SECURITY INVOKER only.
create schema if not exists bc_private;
revoke all on schema bc_private from public, anon, authenticated;
grant usage on schema bc_private to authenticated;

create or replace function bc_private.bc_winter_riddle_action(
  p_action text default 'load',
  p_answer text default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_day date := (clock_timestamp() at time zone 'utc')::date;
  v_index integer;
  v_id text;
  v_question text;
  v_answer text;
  v_normalized text;
  v_attempt public.bc_winter_riddle_attempts%rowtype;
  v_account public.bc_coin_accounts%rowtype;
  v_correct boolean;
  v_action text := lower(coalesce(p_action,'load'));
begin
  if v_user is null then raise exception 'Войди в аккаунт, чтобы решить загадку.' using errcode='42501'; end if;
  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  v_index := mod((v_day - date '2026-12-23'),12)+1;
  v_id := 'winter_riddle_'||lpad(v_index::text,2,'0');
  select q.question,q.answer into v_question,v_answer
  from (values
    (1,'Пять станков за пять минут изготавливают пять деталей. За сколько минут сто станков изготовят сто деталей?','5'),
    (2,'Ты обогнал бегуна, который шёл вторым. На каком месте ты теперь?','второе место'),
    (3,'У фермера было 17 овец. Все, кроме девяти, погибли. Сколько овец осталось?','9'),
    (4,'В ящике лежат чёрные и белые носки вперемешку. Сколько носков нужно достать в темноте, чтобы гарантированно получить пару одного цвета?','3'),
    (5,'Улитка ползёт по стене высотой 10 метров: днём поднимается на 3 метра, ночью сползает на 2. На какой день она достигнет вершины?','8'),
    (6,'Часы отбивают шесть ударов за пять секунд. За сколько секунд они отобьют двенадцать ударов?','11 секунд'),
    (7,'Два отца и два сына разделили три яблока так, что каждому досталось по одному. Сколько всего было людей?','три человека'),
    (8,'Есть три закрытые коробки с надписями «Яблоки», «Апельсины» и «Смешанные». Все три надписи неверны. Из какой коробки нужно вынуть один фрукт, чтобы затем правильно определить содержимое всех коробок?','смешанные'),
    (9,'Есть две верёвки. Каждая полностью сгорает ровно за час, но горит неравномерно. Как отмерить ровно 45 минут?','45 минут'),
    (10,'Две монеты вместе дают 15 рублей. Одна из них не пятирублёвая. Какого достоинства эта монета?','10 рублей'),
    (11,'За дверью лампочка, перед тобой три выключателя. Только один включает её. В комнату с лампочкой разрешено войти один раз. Какой признак поможет определить нужный выключатель, кроме света?','тепло'),
    (12,'Сто закрытых дверей пронумерованы от 1 до 100. Сто человек по очереди переключают двери: первый — каждую, второй — каждую вторую, третий — каждую третью и так далее. Сколько дверей останется открытыми?','10')
  ) as q(n,question,answer) where q.n=v_index;
  if v_action='load' then
    select * into v_attempt from public.bc_winter_riddle_attempts where user_id=v_user and riddle_day=v_day;
    return jsonb_build_object('day',v_day,'riddleId',v_id,'question',v_question,
      'attempted',found,'correct',coalesce(v_attempt.answer_correct,false),
      'bcoin',coalesce(v_attempt.bcoin_awarded,0));
  end if;
  if v_action<>'answer' then raise exception 'Неизвестное действие загадки.'; end if;
  if p_answer is null or length(trim(p_answer))=0 or length(p_answer)>80 then raise exception 'Введи ответ длиной от 1 до 80 символов.'; end if;
  select * into v_attempt from public.bc_winter_riddle_attempts where user_id=v_user and riddle_day=v_day for update;
  if found then
    return jsonb_build_object('attempted',true,'alreadyAttempted',true,
      'correct',v_attempt.answer_correct,'bcoin',v_attempt.bcoin_awarded);
  end if;
  v_normalized := regexp_replace(lower(trim(p_answer)),'[^[:alnum:]]','','g');
  v_correct := v_normalized=regexp_replace(lower(v_answer),'[^[:alnum:]]','','g');
  insert into public.bc_winter_riddle_attempts(user_id,riddle_day,riddle_id,answer_correct,bcoin_awarded)
    values(v_user,v_day,v_id,v_correct,case when v_correct then 50 else 0 end)
    on conflict(user_id,riddle_day) do nothing returning * into v_attempt;
  if v_attempt.user_id is null then
    select * into v_attempt from public.bc_winter_riddle_attempts where user_id=v_user and riddle_day=v_day;
    return jsonb_build_object('attempted',true,'alreadyAttempted',true,
      'correct',v_attempt.answer_correct,'bcoin',v_attempt.bcoin_awarded);
  end if;
  if v_correct then
    insert into public.bc_coin_accounts(user_id) values(v_user) on conflict(user_id) do nothing;
    update public.bc_coin_accounts set balance=balance+50,lifetime_earned=lifetime_earned+50,
      updated_at=clock_timestamp() where user_id=v_user returning * into v_account;
    insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
      values(v_user,50,v_account.balance,'earn','winter_riddle',
        'winter-riddle:'||v_day::text,'WINTER WONDER: правильный ответ на загадку дня');
  end if;
  return jsonb_build_object('attempted',true,'alreadyAttempted',false,
    'correct',v_correct,'bcoin',case when v_correct then 50 else 0 end);
end;
$$;

revoke all on function bc_private.bc_winter_riddle_action(text,text) from public,anon;
grant execute on function bc_private.bc_winter_riddle_action(text,text) to authenticated;

create or replace function public.bc_winter_riddle_action(
  p_action text default 'load',
  p_answer text default null
) returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select bc_private.bc_winter_riddle_action(p_action,p_answer);
$$;

revoke all on function public.bc_winter_riddle_action(text,text) from public,anon;
grant execute on function public.bc_winter_riddle_action(text,text) to authenticated;
