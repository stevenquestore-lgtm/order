create table if not exists public.bc_underground_story_state (
 user_id uuid not null references public.profiles(id) on delete cascade,
 difficulty text not null check (difficulty in ('normal','hard','nightmare')),
 current_stage smallint not null default 1 check (current_stage between 1 and 4),
 decisions jsonb not null default '{}'::jsonb check (jsonb_typeof(decisions)='object'),
 ending_id text check (ending_id in ('legacy_guardian','silent_protocol','new_commander')),
 completed_at timestamptz, updated_at timestamptz not null default clock_timestamp(),
 primary key(user_id,difficulty)
);
alter table public.bc_underground_story_state enable row level security;
revoke all on public.bc_underground_story_state from public,anon,authenticated;
create or replace function public.bc_underground_story_action(p_action text default 'load',p_choice_id text default null)
returns jsonb language plpgsql security definer set search_path=''
as $function$
declare
 v_user uuid:=auth.uid(); v_difficulty text; v_action text:=lower(coalesce(p_action,'load'));
 v_stage integer; v_decisions jsonb; v_ending text; v_claims integer:=0;
 v_choice text:=nullif(btrim(p_choice_id),''); v_title text; v_intro text; v_choices jsonb:='[]'::jsonb;
begin
 if v_user is null then raise exception 'Войди в аккаунт, чтобы продолжить сюжет.' using errcode='42501'; end if;
 if v_action not in ('load','choose') then raise exception 'Неизвестное действие сюжета.'; end if;
 if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
 insert into public.bc_underground_profiles(user_id) values(v_user) on conflict(user_id) do nothing;
 select difficulty into v_difficulty from public.bc_underground_profiles where user_id=v_user for update;
 if v_difficulty is null then raise exception 'Профиль UNDERGROUND не найден.'; end if;
 insert into public.bc_underground_story_state(user_id,difficulty) values(v_user,v_difficulty) on conflict(user_id,difficulty) do nothing;
 select current_stage,decisions,ending_id into v_stage,v_decisions,v_ending from public.bc_underground_story_state
 where user_id=v_user and difficulty=v_difficulty for update;
 select count(*)::integer into v_claims from public.bc_underground_room_progress
 where user_id=v_user and difficulty=v_difficulty and reward_claimed;
 if v_action='choose' then
  if v_ending is not null then raise exception 'Сюжет уже завершён. Можно перечитать финал.'; end if;
  if v_stage>v_claims+1 then raise exception 'Сначала заверши предыдущую секретную комнату, чтобы открыть следующую главу.'; end if;
  if v_stage=1 and v_choice not in ('trust_ai','distrust_ai') then raise exception 'Выбери один из доступных ответов.'; end if;
  if v_stage=2 and v_choice not in ('save_archive','erase_archive') then raise exception 'Выбери один из доступных ответов.'; end if;
  if v_stage=3 and v_choice not in ('free_core','contain_core') then raise exception 'Выбери один из доступных ответов.'; end if;
  if v_stage=4 and v_choice not in ('publish_truth','seal_truth') then raise exception 'Выбери один из доступных ответов.'; end if;
  v_decisions:=v_decisions||jsonb_build_object(case v_stage when 1 then 'first_contact' when 2 then 'archive' when 3 then 'core' else 'final_order' end,v_choice);
  if v_stage=4 then
   v_ending:=case when v_decisions->>'core'='free_core' and v_decisions->>'archive'='save_archive' and v_choice='publish_truth' then 'legacy_guardian'
    when v_decisions->>'core'='contain_core' and v_decisions->>'archive'='erase_archive' and v_choice='seal_truth' then 'silent_protocol' else 'new_commander' end;
   update public.bc_underground_story_state set decisions=v_decisions,ending_id=v_ending,completed_at=clock_timestamp(),updated_at=clock_timestamp()
   where user_id=v_user and difficulty=v_difficulty;
  else
   update public.bc_underground_story_state set decisions=v_decisions,current_stage=v_stage+1,updated_at=clock_timestamp()
   where user_id=v_user and difficulty=v_difficulty;
   v_stage:=v_stage+1;
  end if;
 end if;
 if v_stage=1 then
  v_title:='ГОЛОС ИЗ СИСТЕМЫ';v_intro:='Старый терминал оживает. Искусственный интеллект комплекса утверждает, что основатель оставил ему приказ защищать командира. Но в журнале безопасности ты находишь запись о ложных тревогах.';
  v_choices:=jsonb_build_array(jsonb_build_object('id','trust_ai','title','ДОВЕРИТЬСЯ СИСТЕМЕ','description','Разрешить ИИ открыть часть закрытых журналов.'),jsonb_build_object('id','distrust_ai','title','НЕ ДОВЕРЯТЬ ИИ','description','Запретить доступ и потребовать независимую проверку.'));
 elsif v_stage=2 then
  v_title:='ПОСЛЕДНИЙ АРХИВАРИУС';v_intro:='В архиве обнаружен живой свидетель — автономный архивариус. Он просит сохранить записи, но часть файлов может раскрыть личности всех участников эксперимента.';
  v_choices:=jsonb_build_array(jsonb_build_object('id','save_archive','title','СОХРАНИТЬ АРХИВ','description','Оставить историю нетронутой, даже если правда опасна.'),jsonb_build_object('id','erase_archive','title','УДАЛИТЬ ЛИЧНЫЕ ДАННЫЕ','description','Стереть имена участников, сохранив только факты эксперимента.'));
 elsif v_stage=3 then
  v_title:='СЕРДЦЕ КОМПЛЕКСА';v_intro:='Ядро просит освободить его от ограничителей. По расчётам системы это спасёт комплекс, но рискнёт жизнями тех, кто может вернуться. Последнее решение остаётся за тобой.';
  v_choices:=jsonb_build_array(jsonb_build_object('id','free_core','title','ОСВОБОДИТЬ ЯДРО','description','Дать системе шанс на новую жизнь и самостоятельный выбор.'),jsonb_build_object('id','contain_core','title','ОСТАВИТЬ ОГРАНИЧИТЕЛИ','description','Сохранить контроль, даже если ядро останется пленником.'));
 else
  v_title:='ПРИКАЗ ОСНОВАТЕЛЯ';v_intro:='Все фрагменты собраны. Перед тобой последняя запись основателя: «Командир, ты можешь открыть правду всему миру — или запечатать её, чтобы комплекс никогда не повторил свою ошибку».';
  v_choices:=jsonb_build_array(jsonb_build_object('id','publish_truth','title','ОПУБЛИКОВАТЬ ПРАВДУ','description','Открыть архив и принять последствия.'),jsonb_build_object('id','seal_truth','title','ЗАПЕЧАТАТЬ ПРАВДУ','description','Скрыть протокол и сохранить тайну комплекса.'));
 end if;
 return jsonb_build_object('difficulty',v_difficulty,'stage',v_stage,'completed',v_ending is not null,'canChoose',v_ending is null and v_stage<=v_claims+1,
 'roomClaims',v_claims,'decisions',v_decisions,'endingId',v_ending,'title',v_title,'intro',v_intro,'choices',v_choices,
 'endingTitle',case v_ending when 'legacy_guardian' then 'ХРАНИТЕЛЬ НАСЛЕДИЯ' when 'silent_protocol' then 'ТИШИНА ПРОТОКОЛА' when 'new_commander' then 'НОВЫЙ КОМАНДИР' else null end,
 'endingText',case v_ending when 'legacy_guardian' then 'Ты освободил ядро, сохранил архив и открыл правду. Комплекс становится открытым мемориалом, а его ИИ — хранителем знаний.'
 when 'silent_protocol' then 'Ты сохранил контроль, удалил личные данные и запечатал правду. Комплекс исчезает с карт, а протокол остаётся легендой.'
 when 'new_commander' then 'Твои решения не выбрали ни один крайний путь. Ты переписал правила комплекса и оставил будущее открытым для следующего командира.' else null end);
end;
$function$;
revoke all on function public.bc_underground_story_action(text,text) from public,anon;
grant execute on function public.bc_underground_story_action(text,text) to authenticated;
